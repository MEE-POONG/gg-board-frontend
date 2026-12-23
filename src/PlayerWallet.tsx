import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { api, num } from './lib';
import { Badge, Coin, Pager } from './ui';
import PlayerQrTopup from './PlayerQrTopup';
import PlayerRewardedAd from './PlayerRewardedAd';
import PlayerMeCoinHistory from './PlayerMeCoinHistory';
import type { Ledger, MemberEconomy } from './types';

const pageSize = 8;
const historyDate = new Intl.DateTimeFormat('th-TH',{
  day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Bangkok',
});

function transactionLabel(row:Ledger, walletName:string) {
  if(row.idempotency_key?.startsWith('admin:')) return 'ผู้ดูแลปรับยอด';
  if(row.idempotency_key?.startsWith('topup:') || row.reason==='เติม coin ผ่าน Me-Coin') return `อนุมัติคำขอเติมเข้า ${walletName}`;
  return row.reason;
}

export default function PlayerWallet({ economy, balance, ledger, refresh, active, unified, funding, loadError }: {
  economy: MemberEconomy; balance: number; ledger?: Ledger[]; refresh: ()=>Promise<void>; active: boolean;
  unified?: boolean; funding?: ReactNode; loadError?: string;
}) {
  const [busy,setBusy] = useState(false);
  const [feedback,setFeedback] = useState('');
  const [error,setError] = useState('');
  const [history,setHistory] = useState<'ledger'|'topups'|'legacy'>('ledger');
  const [topupHistory,setTopupHistory] = useState<'manual'|'packages'>('manual');
  const [page,setPage] = useState(1);
  const [copyStatus,setCopyStatus] = useState('');
  const referralInput = useRef<HTMLInputElement>(null);
  const historyHeading = useRef<HTMLHeadingElement>(null);
  const walletName = unified ? 'G&G Coin' : 'ยอดเกมเดิม';
  const coinUnit = unified ? 'Copper' : 'เหรียญเดิม';
  const coinEnabled = economy.coinEnabled !== false;
  const transactionCount = ledger?.length ?? 0;
  const count = history==='topups' ? economy.topups.length : transactionCount;
  const currentPage = Math.min(page, Math.max(1,Math.ceil(count/pageSize)));
  const start = (currentPage-1)*pageSize;
  const referralUrl = new URL('/play',location.origin);
  referralUrl.searchParams.set('ref',economy.referralCode);
  useEffect(()=>{
    if(!active || unified) return;
    function onFocus(){void refresh()}
    window.addEventListener('focus',onFocus);
    return ()=>window.removeEventListener('focus',onFocus);
  },[active,refresh,unified]);
  async function topUp(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form=event.currentTarget;
    const data=new FormData(form);
    setBusy(true);setError('');setFeedback('');
    try {
      await api('/player/topups',{amount:Number(data.get('amount')),reference:data.get('reference')});
      form.reset();setFeedback('ส่งคำขอแล้ว ติดตามสถานะได้ที่แท็บคำขอเติม');
      setHistory('topups');setTopupHistory('manual');setPage(1);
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
  const recentHistory = <>
    {transactionCount > 0 ? <div className="table-scroll"><table aria-label={`รายการรับเข้าและใช้ ${walletName} ล่าสุด`}>
      <thead><tr><th>วันและเวลา</th><th>รายการ</th><th>จำนวน</th></tr></thead>
      <tbody>{ledger?.slice(start,start+pageSize).map(row=><tr key={row.id}>
        <td>{historyDate.format(new Date(row.created))}</td><td>{transactionLabel(row,walletName)}</td><td><Coin value={row.amount} sign/></td>
      </tr>)}</tbody>
    </table></div> : <p className="settings-content muted">ยังไม่มีรายการรับเข้าและใช้ {walletName}</p>}
    {count>pageSize&&<Pager count={count} page={currentPage} size={pageSize} onPage={setPage}/>}
  </>;
  return <section className="wallet-page" aria-labelledby="gg-wallet-title">
    <div className="wallet-total gg-wallet-balance">
      <div><h2 id="gg-wallet-title">{walletName}</h2><strong aria-live="polite">{num(balance)} <small>{coinUnit}</small></strong></div>
      <button type="button" className="button secondary small" onClick={()=>{
        historyHeading.current?.focus({preventScroll:true});
        historyHeading.current?.scrollIntoView({block:'start'});
      }}>ดูประวัติ {walletName}</button>
    </div>
    {loadError&&<section className="panel settings-content wallet-load-error">
      <p role="status">อัปเดตยอดไม่สำเร็จ กำลังแสดงยอดล่าสุดที่ตรวจสอบได้</p>
      <button type="button" className="button secondary small" onClick={()=>void refresh()}>ลองอัปเดตยอดอีกครั้ง</button>
    </section>}
    {!coinEnabled&&<p className="notice" role="status">พักการรับและใช้เหรียญชั่วคราว คุณยังดูยอดคงเหลือและประวัติได้</p>}
    {funding}
    {!coinEnabled&&economy.qrTopup?.mode==='demo'&&economy.qrTopup.checkouts.length>0&&
      <PlayerQrTopup config={economy.qrTopup} coinEnabled={coinEnabled} refresh={refresh} unified={unified}/>}
    {coinEnabled&&<div className="wallet-methods">
      <section className="panel settings-panel"><div className="panel-heading"><h2>ส่งคำขอเติมเข้า {walletName}</h2></div>
        <form className="settings-form" onSubmit={topUp}>
          <label>จำนวน {coinUnit}<input required type="number" name="amount" min={1} max={1000000} step={1}/></label>
          <label>เลขอ้างอิงการชำระเงิน<input required name="reference" maxLength={180}/><small>ยอดจะเพิ่มเมื่อผู้ดูแลตรวจสอบและอนุมัติคำขอ</small></label>
          <button className="button primary" disabled={busy}>{busy?'กำลังส่งคำขอ…':'ส่งคำขอ'}</button>
          {feedback&&<p className="notice" role="status">{feedback}</p>}
          {error&&<p className="error-banner" role="alert">{error}</p>}
        </form>
        {economy.qrTopup?.mode==='demo'&&<div className="settings-content wallet-qr-panel"><PlayerQrTopup config={economy.qrTopup} coinEnabled={coinEnabled} refresh={refresh} unified={unified}/></div>}
      </section>
      <PlayerRewardedAd economy={economy} refresh={refresh} active={active} unified={unified}/>
    </div>}
    {coinEnabled&&economy.referralCode&&<section className="panel settings-panel" aria-labelledby="wallet-referral-title">
      <div className="panel-heading"><h2 id="wallet-referral-title">{unified ? 'ชวนเพื่อนรับ G&G Coin' : 'ชวนเพื่อนเพิ่มยอดเกมเดิม'}</h2></div>
      <div className="settings-content wallet-referral">
        <p>รับ {num(economy.referralReward)} {coinUnit} เมื่อเพื่อนสมัครด้วยลิงก์นี้และเล่นจบรอบแรก รางวัลยึดตามอัตราตอนที่เพื่อนสมัคร</p>
        {economy.referralsRewarded>0&&<p className="muted">รับรางวัลจากเพื่อนแล้ว {num(economy.referralsRewarded)} คน</p>}
        <div><input ref={referralInput} aria-label="ลิงก์ชวนเพื่อน" value={referralUrl.href} readOnly/>
          <button type="button" className="button secondary small" onClick={()=>void copyReferral()}>คัดลอกลิงก์</button></div>
        {copyStatus&&<p role="status" className="muted">{copyStatus}</p>}
      </div>
    </section>}
    <section className="panel wallet-history" aria-labelledby="gg-wallet-history-title">
      <div className="panel-heading"><h2 id="gg-wallet-history-title" ref={historyHeading} tabIndex={-1}>ประวัติ {walletName}</h2></div>
      <div className="wallet-history-switch" role="group" aria-label="เลือกประเภทประวัติ">
        <button type="button" className="button secondary small" aria-pressed={history==='ledger'} onClick={()=>{setHistory('ledger');setPage(1);}}>รับเข้าและใช้ไป</button>
        {unified&&<button type="button" className="button secondary small" aria-pressed={history==='legacy'} onClick={()=>setHistory('legacy')}>ก่อนย้ายยอด</button>}
        <button type="button" className="button secondary small" aria-pressed={history==='topups'} onClick={()=>{setHistory('topups');setPage(1);}}>คำขอเติม</button>
      </div>
      {history==='ledger' && (unified
        ? <PlayerMeCoinHistory key="current" balance={balance} ledgerHead={ledger?.[0]?.id} hasRecent={transactionCount>0}>{recentHistory}</PlayerMeCoinHistory>
        : recentHistory)}
      {history==='legacy' && unified && <PlayerMeCoinHistory key="legacy" balance={balance} ledgerHead={ledger?.[0]?.id} mode="legacy"/>}
      {history==='topups' && unified && <div className="wallet-history-switch wallet-history-topup-switch" role="group" aria-label="เลือกวิธีเติมเงิน">
        <button type="button" className="button secondary small" aria-pressed={topupHistory==='manual'} onClick={()=>{setTopupHistory('manual');setPage(1);}}>ส่งให้ผู้ดูแล</button>
        <button type="button" className="button secondary small" aria-pressed={topupHistory==='packages'} onClick={()=>setTopupHistory('packages')}>ชำระผ่านแพ็กเกจ</button>
      </div>}
      {history==='topups' && unified && topupHistory==='packages' && <PlayerMeCoinHistory key="packages"
        balance={balance} ledgerHead={ledger?.[0]?.id} mode="packages"/>}
      {history==='topups' && (!unified || topupHistory==='manual') && <>{economy.topups.length ? (
        <div className="table-scroll"><table aria-label={`รายการคำขอเติมเข้า ${walletName} ล่าสุด`}><thead><tr><th>วันและเวลา</th><th>เลขอ้างอิง</th><th>จำนวน</th><th>สถานะ</th></tr></thead><tbody>
          {economy.topups.slice(start,start+pageSize).map(row=><tr key={row.id}><td>{historyDate.format(new Date(row.created))}</td><td>{row.reference}</td><td><Coin value={row.amount}/></td>
            <td><Badge active={row.status==='approved'}>{row.status==='approved'?'อนุมัติแล้ว':row.status==='pending'?'รอตรวจสอบ':row.status==='rejected'?'ปฏิเสธ':row.status}</Badge></td></tr>)}
        </tbody></table></div>
      ) : <p className="settings-content muted">ยังไม่มีคำขอเติมเข้า {walletName}</p>}
      {count>pageSize&&<Pager count={count} page={currentPage} size={pageSize} onPage={setPage}/>}</>}
    </section>
  </section>;
}
