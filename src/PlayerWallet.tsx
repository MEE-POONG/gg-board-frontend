import { useEffect, useState, type FormEvent } from 'react';
import { api, date, num } from './lib';
import { Badge, Coin } from './ui';
import PlayerQrTopup from './PlayerQrTopup';
import PlayerRewardedAd from './PlayerRewardedAd';
import type { MemberEconomy } from './types';

export default function PlayerWallet({ economy, balance, refresh }: {
  economy: MemberEconomy; balance: number; refresh: ()=>Promise<void>;
}) {
  const [busy,setBusy] = useState(false);
  const [feedback,setFeedback] = useState('');
  const [error,setError] = useState('');
  const coinEnabled = economy.coinEnabled !== false;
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
      form.reset();setFeedback('ส่งคำขอแล้ว ตรวจสอบสถานะได้ในประวัติการเติม coin');
      await refresh();
    } catch(err){setError((err as Error).message)}
    finally{setBusy(false)}
  }
  return <section className="wallet-page">
    <div className="wallet-total"><span>{coinEnabled?'ยอด G&G Coin พร้อมใช้':'ยอด G&G Coin คงเหลือ'}<strong>{num(balance)} <small>G&G Coin</small></strong></span></div>
    <PlayerQrTopup config={economy.qrTopup} coinEnabled={coinEnabled} refresh={refresh}/>
    {feedback&&<p className="notice" role="status">{feedback}</p>}{error&&<p className="error-banner" role="alert">{error}</p>}
    {!coinEnabled&&<p className="notice" role="status">ระบบ coin ปิดให้บริการชั่วคราว คุณยังตรวจสอบยอดคงเหลือและประวัติได้</p>}
    {coinEnabled&&<div className="wallet-methods"><section className="panel settings-panel"><div className="panel-heading"><h2>ส่งคำขอเติม coin</h2></div>
      <form className="settings-form" onSubmit={topUp}><label>จำนวน coin<input required type="number" name="amount" min={1} max={1000000} step={1}/></label>
        <label>เลขอ้างอิงการชำระเงิน<input required name="reference" maxLength={180}/><small>ผู้ดูแลจะตรวจสอบเลขอ้างอิงก่อนเพิ่ม coin ให้คุณ</small></label>
        <button className="button primary" disabled={busy}>ส่งคำขอ</button></form></section>
      <PlayerRewardedAd economy={economy} refresh={refresh}/>
    </div>}
    <section className="panel"><div className="panel-heading"><h2>ประวัติการเติม coin</h2></div>{economy.topups.length?
      <div className="table-scroll"><table><thead><tr><th>วันและเวลา</th><th>เลขอ้างอิง</th><th>coin</th><th>สถานะ</th></tr></thead><tbody>
        {economy.topups.map(row=><tr key={row.id}><td>{date(row.created)}</td><td>{row.reference}</td><td><Coin value={row.amount}/></td>
          <td><Badge active={row.status==='approved'}>{row.status==='approved'?'อนุมัติแล้ว':row.status==='pending'?'รอตรวจสอบ':'ปฏิเสธ'}</Badge></td></tr>)}
      </tbody></table></div>:<p className="settings-content">ยังไม่มีคำขอเติม coin</p>}</section>
  </section>;
}
