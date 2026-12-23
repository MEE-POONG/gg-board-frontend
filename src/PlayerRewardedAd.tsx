import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { api } from './lib';
import { Badge } from './ui';
import type { MemberEconomy } from './types';

type AdSession = {sessionId:string; videoUrl:string; durationMs:number};
type AdReceipt = {success:true; amount:number; availableAt:number};
type PlaybackState = 'playing' | 'paused' | 'finished';

export default function PlayerRewardedAd({ economy, refresh, active, unified }: {
  economy:MemberEconomy; refresh:()=>Promise<void>; active:boolean; unified?:boolean;
}) {
  const [session,setSession] = useState<AdSession|null>(null);
  const [receipt,setReceipt] = useState<AdReceipt|null>(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [clock,setClock] = useState(Date.now);
  const availableAt = Math.max(receipt?.availableAt ?? 0,economy.adAvailableAt ?? 0);
  const secondsLeft = Math.ceil(Math.max(0,availableAt-clock)/1000);
  const coolingDown = secondsLeft>0;
  const walletName = unified ? 'G&G Coin' : 'ยอดเกมเดิม';
  const coinUnit = unified ? 'Copper' : 'เหรียญ';

  useEffect(()=>{
    if (!coolingDown) return;
    const updateClock = ()=>setClock(Date.now());
    updateClock();
    const timer = window.setInterval(updateClock,1000);
    return ()=>window.clearInterval(timer);
  },[availableAt,coolingDown]);

  async function start() {
    setBusy(true);
    setError('');
    setReceipt(null);
    try {
      setSession(await api<AdSession>('/player/rewarded-ads',{}));
    } catch (err) {
      setError((err as Error).message);
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  function finish(result:AdReceipt) {
    setSession(null);
    setReceipt(result);
    setClock(Date.now());
    void refresh();
  }

  return <section className="panel settings-panel wallet-ad">
    <div className="panel-heading"><h2>{unified ? 'ดูโฆษณารับ G&G Coin' : 'ดูโฆษณาเพิ่มยอดเกมเดิม'}</h2></div>
    <div className="settings-form">
      <p>ดูจบรับ <strong>{economy.adReward} {coinUnit} เข้า {walletName}</strong> ดูได้ 1 ครั้งทุก {(economy.adCooldownMs ?? 600_000)/60_000} นาที</p>
      <p className="muted">ดูวิดีโอให้จบเพื่อรับรางวัล วิดีโอจะพักเมื่อออกจากหน้ากระเป๋า</p>
      {error&&<p role="alert" className="error-banner">{error}</p>}
      {receipt&&<p role="status" className="notice">ได้รับ {receipt.amount} {coinUnit} เข้า {walletName} แล้ว</p>}
      {session ? <AdVideo session={session} activePanel={active} onComplete={finish} onError={message=>{setSession(null);setError(message);}}/> :
        economy.adsReady ? <button type="button" className="button primary" disabled={busy||coolingDown} onClick={()=>void start()}>
          {coolingDown?`ดูได้อีกใน ${Math.floor(secondsLeft/60)}:${String(secondsLeft%60).padStart(2,'0')} นาที`:busy?'กำลังโหลดโฆษณา…':'ดูโฆษณา'}
        </button> : <Badge>รอเปิดให้บริการ</Badge>}
    </div>
  </section>;
}

function AdVideo({ session, activePanel, onComplete, onError }: {
  session:AdSession; activePanel:boolean; onComplete:(result:AdReceipt)=>void; onError:(message:string)=>void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const activePanelRef = useRef(activePanel);
  const syncPlayback = useRef<(()=>void)|null>(null);
  const [needsPlay,setNeedsPlay] = useState(false);
  const [status,setStatus] = useState('กำลังโหลดวิดีโอ…');
  const [position,setPosition] = useState(0);
  const complete = useEffectEvent(onComplete);
  const fail = useEffectEvent(onError);
  const play = useCallback(async()=>{
    if (!activePanelRef.current || document.hidden || !document.hasFocus()) return;
    try {
      await videoRef.current?.play();
    } catch (err) {
      if ((err as DOMException).name!=='NotAllowedError') return;
      if (activePanelRef.current && !document.hidden && document.hasFocus()) {
        setNeedsPlay(true);
        setStatus('พร้อมเล่นวิดีโอ');
      }
    }
  },[]);
  useEffect(()=>{
    activePanelRef.current=activePanel;
    syncPlayback.current?.();
  },[activePanel]);

  useEffect(()=>{
    const video = videoRef.current!;
    let live = true;
    let playing = false;
    let ending = false;
    let reports = Promise.resolve();
    const active = ()=>activePanelRef.current && !document.hidden && document.hasFocus();
    const positionMs = ()=>Math.min(session.durationMs,Math.round(video.currentTime*1000));

    function stopWithError(message:string) {
      if (!live) return;
      live = false;
      video.pause();
      fail(message);
    }
    function report(state:PlaybackState) {
      const body = {positionMs:positionMs(),state};
      reports = reports.then(async()=>{
        if (!live) return;
        const path = `/player/rewarded-ads/${encodeURIComponent(session.sessionId)}/progress`;
        const result = await api<AdReceipt|{success:false}>(path,body);
        if (live && result.success) complete(result);
      }).catch(err=>stopWithError(err.message));
    }
    function stopPlaying() {
      if (!playing || ending || video.ended) return;
      playing = false;
      report('paused');
    }
    function onPlaying() {
      if (!active()) {
        video.pause();
        return;
      }
      if (!playing) report('playing');
      playing = true;
      setNeedsPlay(false);
      setStatus('กำลังเล่นโฆษณา');
    }
    function onBackground() {
      if (ending || video.ended) return;
      stopPlaying();
      video.pause();
      setNeedsPlay(false);
      setStatus('พักวิดีโอไว้ กลับมาที่หน้ากระเป๋าเพื่อดูต่อ');
    }
    function onFocusChange() {
      if (ending || video.ended) return;
      if (active()) void play();
      else onBackground();
    }
    function onPause() {
      stopPlaying();
      if (active() && !ending && !video.ended) {
        setNeedsPlay(true);
        setStatus('วิดีโอหยุดชั่วคราว');
      }
    }
    function onEnded() {
      if (!active() || !playing) {
        stopWithError('เปิดวิดีโอไว้จนจบเพื่อรับรางวัล กรุณาเริ่มดูใหม่');
        return;
      }
      ending = true;
      setPosition(session.durationMs);
      setStatus('กำลังตรวจสอบรางวัล…');
      report('finished');
    }
    function onMetadata() {
      if (!Number.isFinite(video.duration) || Math.abs(video.duration*1000-session.durationMs)>250) onErrorLoading();
    }
    function onErrorLoading() { stopWithError('เล่นวิดีโอโฆษณาไม่ได้ กรุณาลองใหม่'); }
    function onSeek() { stopWithError('ต้องดูวิดีโอตั้งแต่ต้นจนจบ กรุณาเริ่มดูใหม่'); }
    function onRateChange() { if (video.playbackRate!==1) onSeek(); }
    function onProgress() { setPosition(positionMs()); }
    const listeners = {
      playing:onPlaying, pause:onPause, waiting:stopPlaying, ended:onEnded, loadedmetadata:onMetadata,
      error:onErrorLoading, seeking:onSeek, ratechange:onRateChange, timeupdate:onProgress,
    };
    for (const [name,handler] of Object.entries(listeners)) video.addEventListener(name,handler);
    document.addEventListener('visibilitychange',onFocusChange);
    window.addEventListener('focus',onFocusChange);
    window.addEventListener('blur',onBackground);
    window.addEventListener('pagehide',onBackground);
    syncPlayback.current=onFocusChange;
    const timer = window.setInterval(()=>{
      if (playing && active() && !video.paused && !video.ended && !ending) report('playing');
    },2000);
    video.src = session.videoUrl;
    onFocusChange();
    return ()=>{
      live = false;
      syncPlayback.current=null;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange',onFocusChange);
      window.removeEventListener('focus',onFocusChange);
      window.removeEventListener('blur',onBackground);
      window.removeEventListener('pagehide',onBackground);
      for (const [name,handler] of Object.entries(listeners)) video.removeEventListener(name,handler);
      video.pause();
      video.removeAttribute('src');
      video.load();
    };
  },[play,session]);

  return <>
    <video ref={videoRef} playsInline disablePictureInPicture disableRemotePlayback
      aria-label="วิดีโอโฆษณา" onContextMenu={event=>event.preventDefault()}/>
    <progress aria-label="ความคืบหน้าของวิดีโอโฆษณา" value={position} max={session.durationMs}/>
    <p role="status">{status}</p>
    {needsPlay&&<button type="button" className="button primary" onClick={()=>void play()}>เล่นวิดีโอโฆษณา</button>}
  </>;
}
