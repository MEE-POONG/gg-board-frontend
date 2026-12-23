import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api, num } from './lib';
import { Badge, Coin, Pager } from './ui';
import PlayerQrTopup from './PlayerQrTopup';
import PlayerRewardedAd from './PlayerRewardedAd';
import type { Ledger, MemberEconomy } from './types';

const pageSize = 8;
const historyDate = new Intl.DateTimeFormat('th-TH',{
  day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Bangkok',
});

function transactionLabel(row:Ledger) {
  if(row.idempotency_key?.startsWith('admin:')) return 'ผู้ดูแลปรับยอด';
  if(row.idempotency_key?.startsWith('topup:') || row.reason==='เติม coin ผ่าน Me-Coin') return 'อนุมัติคำขอเติม G&G Coin';
  return row.reason;
}

export default function PlayerWallet({ economy, balance, ledger, refresh, active }: {
  economy: MemberEconomy; balance: number; ledger?: Ledger[]; refresh: ()=>Promise<void>; active: boolean;
}) {
  const [busy,setBusy] = useState(false);
  const [feedback,setFeedback] = useState('');
  const [error,setError] = useState('');
  const [history,setHistory] = useState<'ledger'|'topups'>('ledger');
  const [page,setPage] = useState(1);
  const [copyStatus,setCopyStatus] = useState('');
  const referralInput = useRef<HTMLInputElement>(null);
  const historyHeading = useRef<HTMLHeadingElement>(null);
  const coinEnabled = economy.coinEnabled !== false;
  const transactionCount = ledger?.length ?? 0;
  const count = history==='ledger' ? transactionCount : economy.topups.length;
  const currentPage = Math.min(page, Math.max(1,Math.ceil(count/pageSize)));
  const start = (currentPage-1)*pageSize;
  const referralUrl = new URL('/play',location.origin);
  referralUrl.searchParams.set('ref',economy.referralCode);
  useEffect(()=>{
    if(!active) return;
    function onFocus(){void refresh()}
    window.addEventListener('focus',onFocus);
    return ()=>window.removeEventListener('focus',onFocus);
  },[active,refresh]);
  async function topUp(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form=event.currentTarget;
    const data=new FormData(form);
    setBusy(true);setError('');setFeedback('');
    try {
      await api('/player/topups',{amount:Number(data.get('amount')),reference:data.get('reference')});
      form.reset();setFeedback('ส่งคำขอแล้ว ติดตามสถานะได้ที่แท็บคำขอเติม');
      setHistory('topups');setPage(1);
      await refresh();
    } catch(err){setError((err as Error).message)}
    finally{setBusy(false)}
  }
  async function copyReferral() {
    try {
      await navigator.clipboard.writeText(referralUrl.href);
      setCopyStatus('คัดลอกลิงก์แล้ว');
    } catch {
      referralInput.current?.select();
      setCopyStatus('เลือกลิงก์ไว้แล้ว คุณสามารถคัดลอกเองได้');
    }
  }
  return <section className="wallet-page" aria-labelledby="gg-wallet-title">
    <div className="wallet-total gg-wallet-balance">
      <div><h2 id="gg-wallet-title">{coinEnabled?'G&G Coin พร้อมใช้':'G&G Coin คงเหลือ'}</h2><strong>{num(balance)} <small>G&amp;G Coin</small></strong></div>
      <button type="button" className="button secondary small" onClick={()=>{
        historyHeading.current?.focus({preventScroll:true});
        historyHeading.current?.scrollIntoView({block:'start'});
      }}>ดูประวัติ G&amp;G Coin</button>
    </div>
    {!coinEnabled&&<p className="notice" role="status">พักการรับและใช้ G&amp;G Coin ชั่วคราว คุณยังดูยอดคงเหลือและประวัติได้</p>}
    {!coinEnabled&&economy.qrTopup?.mode==='demo'&&economy.qrTopup.checkouts.length>0&&
      <PlayerQrTopup config={economy.qrTopup} coinEnabled={coinEnabled} refresh={refresh}/>}
    {coinEnabled&&<div className="wallet-methods">
      <section className="panel settings-panel"><div className="panel-heading"><h2>ส่งคำขอเติม G&amp;G Coin</h2></div>
        <form className="settings-form" onSubmit={topUp}>
          <label>จำนวน G&amp;G Coin<input required type="number" name="amount" min={1} max={1000000} step={1}/></label>
          <label>เลขอ้างอิงการชำระเงิน<input required name="reference" maxLength={180}/><small>ยอดจะเพิ่มเมื่อผู้ดูแลตรวจสอบและอนุมัติคำขอ</small></label>
          <button className="button primary" disabled={busy}>{busy?'กำลังส่งคำขอ…':'ส่งคำขอ'}</button>
          {feedback&&<p className="notice" role="status">{feedback}</p>}
          {error&&<p className="error-banner" role="alert">{error}</p>}
        </form>
        {economy.qrTopup?.mode==='demo'&&<div className="settings-content wallet-qr-panel"><PlayerQrTopup config={economy.qrTopup} coinEnabled={coinEnabled} refresh={refresh}/></div>}
      </section>
      <PlayerRewardedAd economy={economy} refresh={refresh} active={active}/>
    </div>}
    {coinEnabled&&economy.referralCode&&<section className="panel settings-panel" aria-labelledby="wallet-referral-title">
      <div className="panel-heading"><h2 id="wallet-referral-title">ชวนเพื่อนรับ G&amp;G Coin</h2></div>
      <div className="settings-content wallet-referral">
        <p>รับ {num(economy.referralReward)} G&amp;G Coin เมื่อเพื่อนสมัครด้วยลิงก์นี้และเล่นจบรอบแรก รางวัลยึดตามอัตราตอนที่เพื่อนสมัคร</p>
        {economy.referralsRewarded>0&&<p className="muted">รับรางวัลจากเพื่อนแล้ว {num(economy.referralsRewarded)} คน</p>}
        <div><input ref={referralInput} aria-label="ลิงก์ชวนเพื่อน" value={referralUrl.href} readOnly/>
          <button type="button" className="button secondary small" onClick={()=>void copyReferral()}>คัดลอกลิงก์</button></div>
        {copyStatus&&<p role="status" className="muted">{copyStatus}</p>}
      </div>
    </section>}
    <section className="panel wallet-history" aria-labelledby="gg-wallet-history-title">
      <div className="panel-heading"><h2 id="gg-wallet-history-title" ref={historyHeading} tabIndex={-1}>ประวัติ G&amp;G Coin</h2></div>
      <div className="wallet-history-switch" role="group" aria-label="เลือกประเภทประวัติ">
        <button type="button" className="button secondary small" aria-pressed={history==='ledger'} onClick={()=>{setHistory('ledger');setPage(1);}}>รับเข้าและใช้ไป</button>
        <button type="button" className="button secondary small" aria-pressed={history==='topups'} onClick={()=>{setHistory('topups');setPage(1);}}>คำขอเติม</button>
      </div>
      {history==='ledger' ? transactionCount>0 ? <div className="table-scroll"><table aria-label="รายการรับเข้าและใช้ G&G Coin ล่าสุด">
        <thead><tr><th>วันและเวลา</th><th>รายการ</th><th>จำนวน</th></tr></thead>
        <tbody>{ledger?.slice(start,start+pageSize).map(row=><tr key={row.id}>
          <td>{historyDate.format(new Date(row.created))}</td><td>{transactionLabel(row)}</td><td><Coin value={row.amount} sign/></td>
        </tr>)}</tbody>
      </table></div> : <p className="settings-content muted">ยังไม่มีรายการรับเข้าและใช้ G&amp;G Coin</p> : economy.topups.length ? (
        <div className="table-scroll"><table aria-label="รายการคำขอเติม G&G Coin ล่าสุด"><thead><tr><th>วันและเวลา</th><th>เลขอ้างอิง</th><th>จำนวน</th><th>สถานะ</th></tr></thead><tbody>
          {economy.topups.slice(start,start+pageSize).map(row=><tr key={row.id}><td>{historyDate.format(new Date(row.created))}</td><td>{row.reference}</td><td><Coin value={row.amount}/></td>
            <td><Badge active={row.status==='approved'}>{row.status==='approved'?'อนุมัติแล้ว':row.status==='pending'?'รอตรวจสอบ':row.status==='rejected'?'ปฏิเสธ':row.status}</Badge></td></tr>)}
        </tbody></table></div>
      ) : <p className="settings-content muted">ยังไม่มีคำขอเติม G&amp;G Coin</p>}
      {count>pageSize&&<Pager count={count} page={currentPage} size={pageSize} onPage={setPage}/>}
    </section>
  </section>;
}
