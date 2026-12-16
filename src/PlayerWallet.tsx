import { useEffect, useState, type FormEvent } from 'react';
import { Check, Copy, ExternalLink, RefreshCw } from 'lucide-react';
import { api, date, num } from './lib';
import { Badge, Coin } from './ui';
import PlayerQrTopup from './PlayerQrTopup';
import type { MemberEconomy } from './types';

export default function PlayerWallet({ economy, balance, refresh }: {
  economy: MemberEconomy; balance: number; refresh: ()=>Promise<void>;
}) {
  const [busy,setBusy] = useState(false);
  const [feedback,setFeedback] = useState('');
  const [error,setError] = useState('');
  const [adLink,setAdLink] = useState('');
  const [copied,setCopied] = useState(false);
  const coinEnabled = economy.coinEnabled !== false;
  const invite = new URL('/play',location.origin);
  invite.searchParams.set('ref',economy.referralCode);
  useEffect(()=>{
    function onFocus(){void refresh()}
    window.addEventListener('focus',onFocus);
    return ()=>window.removeEventListener('focus',onFocus);
  },[refresh]);
  async function topUp(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form=event.currentTarget;
    const data=new FormData(form);
    setBusy(true);setError('');setFeedback('');
    try {
      await api('/player/topups',{amount:Number(data.get('amount')),reference:data.get('reference')});
      form.reset();setFeedback('ส่งคำขอแล้ว ตรวจสอบสถานะได้ในประวัติการเติมพอยต์');
      await refresh();
    } catch(err){setError((err as Error).message)}
    finally{setBusy(false)}
  }
  async function prepareAd() {
    setBusy(true);setError('');setFeedback('');setAdLink('');
    try {
      const {url}=await api<{url:string}>('/player/rewarded-ads',{});
      const link = new URL(url);
      if (!['https:','http:'].includes(link.protocol)) throw new Error('ลิงก์โฆษณาไม่พร้อมใช้งาน');
      setAdLink(link.href);
    } catch(err){setError((err as Error).message)}
    finally{setBusy(false)}
  }
  async function copy(){
    try{await navigator.clipboard.writeText(invite.href);setCopied(true)}
    catch{setFeedback('เลือกและคัดลอกลิงก์จากช่องด้านบนได้เลย')}
  }
  return <section className="wallet-page">
    <div className="wallet-summary"><div className="wallet-total"><span>{coinEnabled?'พอยต์พร้อมใช้ (coin)':'พอยต์คงเหลือ'}<strong>{num(balance)} <small>พอยต์</small></strong></span></div>
      <div className="integration-summary"><div><strong>ฟรี</strong><span>สร้างห้องและเล่นเกมไม่เสีย coin</span></div>
        <button className="icon-button" aria-label="รีเฟรชยอดพอยต์" disabled={busy} onClick={()=>void refresh()}><RefreshCw size={18}/></button>
      </div></div>
    <PlayerQrTopup config={economy.qrTopup} coinEnabled={coinEnabled} refresh={refresh}/>
    {feedback&&<p className="notice" role="status">{feedback}</p>}{error&&<p className="error-banner" role="alert">{error}</p>}
    {!coinEnabled&&<p className="notice" role="status">ระบบ Coin ปิดให้บริการชั่วคราว คุณยังตรวจสอบยอดคงเหลือและประวัติได้</p>}
    {coinEnabled&&<div className="wallet-methods"><section className="panel settings-panel"><div className="panel-heading"><h2>ส่งคำขอเติมพอยต์</h2></div>
      <form className="settings-form" onSubmit={topUp}><label>จำนวนพอยต์<input required type="number" name="amount" min={1} max={1000000} step={1}/></label>
        <label>เลขอ้างอิงการชำระเงิน<input required name="reference" maxLength={180}/><small>ผู้ดูแลจะตรวจสอบเลขอ้างอิงก่อนเพิ่มพอยต์ให้คุณ</small></label>
        <button className="button primary" disabled={busy}>ส่งคำขอ</button></form></section>
      <section className="panel settings-panel"><div className="panel-heading"><h2>ชวนเพื่อนมาเล่น</h2></div><div className="settings-form">
        <p>รับ {num(economy.referralReward)} พอยต์ เมื่อเพื่อนที่สมัครผ่านลิงก์ของคุณเล่นเกมที่ใช้พอยต์จบรอบแรก</p>
        <label>ลิงก์ชวนเพื่อน<input value={invite.href} readOnly onFocus={event=>event.target.select()}/></label>
        <small>รับรางวัลจากเพื่อนแล้ว {num(economy.referralsRewarded)} คน</small>
        <button className="button secondary" onClick={()=>void copy()}>{copied?<Check size={16}/>:<Copy size={16}/>} {copied?'คัดลอกแล้ว':'คัดลอกลิงก์'}</button></div></section>
      <section className="panel settings-panel"><div className="panel-heading"><h2>ดูโฆษณารับพอยต์</h2></div><div className="settings-form">
        <p>รับ {num(economy.adReward)} พอยต์ เมื่อผู้ให้บริการยืนยันว่าคุณดูโฆษณาจบ</p>
        {economy.adsReady ? adLink ? <a href={adLink} target="_blank" rel="noreferrer" className="button primary" onClick={()=>setAdLink('')}>เปิดโฆษณา<ExternalLink size={16}/></a> :
          <button className="button secondary" disabled={busy} onClick={()=>void prepareAd()}>ขอรับโฆษณา</button> :
          <Badge>รอเปิดให้บริการ</Badge>}
      </div></section></div>}
    <section className="panel"><div className="panel-heading"><h2>ประวัติการเติมพอยต์</h2></div>{economy.topups.length?
      <div className="table-scroll"><table><thead><tr><th>วันและเวลา</th><th>เลขอ้างอิง</th><th>พอยต์</th><th>สถานะ</th></tr></thead><tbody>
        {economy.topups.map(row=><tr key={row.id}><td>{date(row.created)}</td><td>{row.reference}</td><td><Coin value={row.amount}/></td>
          <td><Badge active={row.status==='approved'}>{row.status==='approved'?'อนุมัติแล้ว':row.status==='pending'?'รอตรวจสอบ':'ปฏิเสธ'}</Badge></td></tr>)}
      </tbody></table></div>:<p className="settings-content">ยังไม่มีคำขอเติมพอยต์</p>}</section>
  </section>;
}
