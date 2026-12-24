import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowUpRight, Check, Link2, ShieldCheck } from 'lucide-react';
import { api } from './lib';
import type { WalletConnection } from './MeCoinPackages';

const connectionPath = '/player/me-coin/connection';
type Challenge = { authorizationUrl:string; expiresAt:string };
type VerifiedChallenge = Challenge & { token:string };
const codePattern = /^[A-HJ-NP-Z2-9]{8}$/;
const expiryFormatter = new Intl.DateTimeFormat('th-TH',{hour:'2-digit',minute:'2-digit'});

function verifyLink(challenge:Challenge, origin:string|undefined, test:boolean) {
  const url=URL.parse(challenge.authorizationUrl);
  if(!url || url.origin!==origin || url.username || url.password || url.search ||
    url.pathname!=='/wallet/gg-board-link' || !/^#ggl1_[A-Za-z0-9_-]{43}$/.test(url.hash) ||
    (url.protocol!=='https:' && !(test && url.protocol==='http:' && ['localhost','127.0.0.1'].includes(url.hostname))) ||
    !(Date.parse(challenge.expiresAt)>Date.now())) throw new Error('ตรวจสอบลิงก์เชื่อมบัญชี Me Coin ไม่สำเร็จ');
  return { ...challenge, token:url.hash.slice(1) };
}

export default function PlayerMeCoinConnection({ connection, loading, test, serviceClosed, onConnected }: {
  connection?:WalletConnection; loading:boolean; test:boolean; serviceClosed:boolean; onConnected:()=>Promise<void>;
}) {
  const [challenge,setChallenge]=useState<VerifiedChallenge|null>(null);
  const [code,setCode]=useState('');
  const [waiting,setWaiting]=useState<'start'|'confirm'|null>(null);
  const [error,setError]=useState('');
  const [confirmed,setConfirmed]=useState(false);
  const [expired,setExpired]=useState(false);
  const working=useRef(false);
  const connected=confirmed || connection?.state==='linked';
  useEffect(()=>{
    if(!challenge)return;
    const timer=window.setTimeout(()=>setExpired(true),Math.max(0,Date.parse(challenge.expiresAt)-Date.now()));
    return ()=>clearTimeout(timer);
  },[challenge]);

  async function start() {
    if(working.current || connection?.state!=='available')return;
    working.current=true;setWaiting('start');setError('');
    try {
      const next=verifyLink(await api<Challenge>(connectionPath,{}),connection.origin,test);
      setChallenge(next);setExpired(false);setCode('');
    } catch(failure){setError((failure as Error).message);}
    finally {working.current=false;setWaiting(null);}
  }

  async function confirm(event:FormEvent) {
    event.preventDefault();
    if(working.current||!challenge||Date.parse(challenge.expiresAt)<=Date.now()||!codePattern.test(code))return;
    working.current=true;setWaiting('confirm');setError('');
    try{
      const result=await api<{state:string}>(`${connectionPath}/confirm`,{token:challenge.token,confirmationCode:code});
      if(result.state!=='linked')throw new Error('ยังไม่ได้รับการยืนยันการเชื่อมบัญชี');
      setConfirmed(true);setChallenge(null);setCode('');
      await onConnected();
    }catch(failure){setError((failure as Error).message);}
    finally {working.current=false;setWaiting(null);}
  }

  return <section id="gg-wallet-me-coin" tabIndex={-1} className="wallet-connect-card" aria-labelledby="gg-wallet-connect-title">
    <div className={`wallet-connect-icon${connected?' is-connected':''}`}>{connected?<Check size={32}/>:<Link2 size={32}/>}</div>
    <h2 id="gg-wallet-connect-title">เชื่อมบัญชี Me Coin</h2>
    {connected?<div role="status" className="wallet-connect-success">
      <strong>เชื่อมบัญชีแล้ว</strong><p>G&G BOARD และ Me Coin ใช้ยอดจากกระเป๋าเดียวกัน</p>
    </div>:loading?<div className="wallet-loading">
      <p role="status">กำลังตรวจกระเป๋าที่เชื่อมได้…</p><div className="wallet-skeleton" aria-hidden="true"/>
    </div>:<>
      <p>รวมยอด G&G Coin เข้ากับกระเป๋า Me Coin ของคุณ และใช้ยอดเดียวกันทั้งสองระบบ</p>
      {!challenge || expired ? <>
        {expired && <p role="status">ลิงก์เดิมหมดอายุแล้ว เริ่มเชื่อมอีกครั้งเพื่อรับลิงก์ใหม่</p>}
        {connection?.state==='available' && <button type="button" className="wallet-connect-button" disabled={waiting!==null} onClick={()=>void start()}>
          {waiting==='start'?'กำลังขอลิงก์…':expired?'ขอลิงก์ใหม่':'เริ่มเชื่อมบัญชี'}<ArrowUpRight size={17}/>
        </button>}
        {connection?.state!=='available' && <p className="wallet-connect-status" role="status">
          {serviceClosed?'เว็บนี้ยังไม่เปิดให้เชื่อมบัญชี Me Coin':'การเชื่อมบัญชียังไม่พร้อมใช้งาน'}
        </p>}
      </>:<form className="wallet-connect-form" onSubmit={confirm}>
        <ol className="wallet-connect-steps">
          <li><a href={challenge.authorizationUrl} target="_blank" rel="noreferrer noopener">เปิด Me Coin เพื่อตรวจยอด <ArrowUpRight size={14}/></a></li>
          <li>ยืนยันยอดบน Me Coin แล้วนำรหัสที่ได้รับมากรอก</li>
        </ol>
        {test && <p className="wallet-test-note">บัญชีทดสอบ <strong>demo-wallet@gg-board.example.test</strong><br/>รหัสผ่าน <strong>GG-Wallet-Sandbox-2026</strong></p>}
        <label htmlFor="gg-wallet-connect-code">รหัสยืนยัน 8 ตัว</label>
        <input id="gg-wallet-connect-code" value={code} required autoComplete="one-time-code" autoCapitalize="characters"
          spellCheck={false} maxLength={8} pattern="[A-HJ-NP-Z2-9]{8}" disabled={waiting!==null}
          onChange={event=>{setCode(event.currentTarget.value.toUpperCase().replace(/[^A-HJ-NP-Z2-9]/g,'').slice(0,8));setError('');}}/>
        <small>รหัสใช้ได้ถึง {expiryFormatter.format(new Date(challenge.expiresAt))}</small>
        <button type="submit" className="wallet-connect-button" disabled={waiting!==null||!codePattern.test(code)}>
          {waiting==='confirm'?'กำลังยืนยัน…':'ยืนยันการเชื่อม'}<ShieldCheck size={17}/>
        </button>
      </form>}
      {error&&<p className="error-banner" role="alert">{error}</p>}
    </>}
  </section>;
}
