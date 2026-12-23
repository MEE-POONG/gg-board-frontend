import { useEffect, useRef, useState, type FormEvent } from 'react';
import { QrCode } from 'lucide-react';
import { api, ApiError, date, key, num } from './lib';
import { Dialog } from './ui';
import type { QrTopupCheckout, QrTopupState } from './types';

const currency = new Intl.NumberFormat('th-TH',{style:'currency',currency:'THB'});
const path = '/player/topup-checkouts';
const checkoutStatus = {
  awaiting_payment:'รอชำระ', paid:'ชำระจำลองแล้ว รอส่งเลขอ้างอิง', expired:'หมดอายุ',
  pending:'รอแอดมินอนุมัติ', approved:'อนุมัติแล้ว', rejected:'ปฏิเสธ',
};

type Props = { config?:QrTopupState; coinEnabled:boolean; refresh:()=>Promise<void>; unified?:boolean };

export default function PlayerQrTopup(props:Props) {
  const [open,setOpen] = useState(false);
  return <div className="wallet-qr-action">
    <button className="button secondary" type="button" onClick={()=>setOpen(true)}><QrCode size={18} aria-hidden="true"/>ทดลองเติมผ่าน QR</button>
    {open&&<TopupDialog {...props} onClose={()=>setOpen(false)}/>}
  </div>;
}

function TopupDialog({config,coinEnabled,refresh,unified,onClose}:Props & {onClose:()=>void}) {
  const [amount,setAmount] = useState('');
  const [checkout,setCheckout] = useState<QrTopupCheckout|null>(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const request = useRef<{amount:number;rateSatang:number;key:string}|null>(null);
  const rateSatang = config?.rateSatang ?? null;
  const walletName = unified ? 'G&G Coin' : 'ยอดเกมเดิม';
  const coinUnit = unified ? 'Copper' : 'เหรียญเดิม';
  const quantity = Number(amount);
  const validAmount = Number.isInteger(quantity)&&quantity>=1&&quantity<=1_000_000;

  useEffect(()=>{
    if (checkout?.status!=='awaiting_payment') return;
    const expire = window.setTimeout(()=>{
      setCheckout(current=>current?.id===checkout.id&&current.status==='awaiting_payment' ? {...current,status:'expired',qrImage:null} : current);
    },Math.max(0,new Date(checkout.expiresAt).getTime()-Date.now()));
    return ()=>window.clearTimeout(expire);
  },[checkout]);

  async function perform(task:()=>Promise<QrTopupCheckout>, updateWallet=false) {
    setBusy(true);
    setError('');
    try {
      setCheckout(await task());
      if(updateWallet) await refresh();
    } catch (error) {
      setError((error as Error).message);
      if (error instanceof ApiError && [409,410].includes(error.status)) await refresh();
    } finally {
      setBusy(false);
    }
  }

  function create(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(!validAmount||rateSatang===null) return;
    if(request.current?.amount!==quantity||request.current.rateSatang!==rateSatang) {
      request.current={amount:quantity,rateSatang,key:key()};
    }
    const requestKey=request.current.key;
    void perform(async()=>{
      const result=await api<QrTopupCheckout>(path,{amount:quantity,rateSatang,requestKey});
      request.current=null;
      return result;
    },true);
  }

  function submit(event:FormEvent<HTMLFormElement>, id:string) {
    event.preventDefault();
    const reference=String(new FormData(event.currentTarget).get('reference')??'').trim();
    if(!reference) {setError('กรุณากรอกเลขอ้างอิงการชำระ');return;}
    void perform(()=>api(`${path}/${id}/submit`,{reference}),true);
  }

  return <Dialog title={`ทดลองเติมเข้า ${walletName} ผ่าน QR`} onClose={()=>{if(!busy)onClose();}}>
    {config?.mode!=='demo'?<p className="notice">การเติมผ่าน QR ยังไม่เปิดให้บริการ คุณส่งคำขอเติมจากหน้ากระเป๋าได้</p>:<>
      <p className="notice">โหมดทดสอบ · QR นี้ใช้จำลองการชำระเท่านั้น</p>
      {error&&<p className="form-error" role="alert">{error}</p>}
      {checkout?<div className="wallet-qr-step">
        <div className="wallet-qr-totals"><strong>{num(checkout.amount)} {coinUnit}</strong><strong>{currency.format(checkout.amountSatang/100)}</strong></div>
        <p role="status">{checkoutStatus[checkout.status]}</p>
        {checkout.status==='awaiting_payment'&&<>
          {checkout.qrImage&&<img className="wallet-qr-image" src={checkout.qrImage} alt={`QR สำหรับทดสอบการเติมเข้า ${walletName}`} width={216} height={216}/>}
          <p className="muted">หมดอายุ {date(checkout.expiresAt)}</p>
          <button className="button primary" disabled={busy||!coinEnabled} onClick={()=>void perform(()=>api(`${path}/${checkout.id}/simulate-payment`,{}),true)}>จำลองชำระเงิน</button>
        </>}
        {checkout.status==='paid'&&<form className="editor-form" onSubmit={event=>submit(event,checkout.id)}>
          <p>เลขอ้างอิงจำลอง <strong className="wallet-qr-reference">{checkout.reference}</strong></p>
          <label>เลขอ้างอิงการชำระ<input name="reference" required maxLength={180}/></label>
          <button className="button primary" disabled={busy}>ส่งให้แอดมินตรวจสอบ</button>
        </form>}
        <button className="button secondary" disabled={busy} onClick={()=>{setCheckout(null);setError('');}}>กลับไปรายการ QR</button>
      </div>:<div className="wallet-qr-step">
        {coinEnabled&&rateSatang!==null?<form className="editor-form" onSubmit={create}>
          <label>จำนวน {coinUnit}<input type="number" min={1} max={1_000_000} step={1} required value={amount} onChange={event=>setAmount(event.target.value)}/></label>
          {validAmount&&<p>ยอดชำระ <strong>{currency.format(quantity*rateSatang/100)}</strong></p>}
          <button className="button primary" disabled={busy}>สร้าง QR</button>
        </form>:<p className="muted">{coinEnabled?'รอผู้ดูแลตั้งอัตราทดลองเติม':'พักการรับและใช้เหรียญชั่วคราว'}</p>}
        {config.checkouts.length>0&&<div className="wallet-qr-open">
          <h3>รายการ QR ที่ยังส่งได้</h3>
          {config.checkouts.map(item=><button type="button" key={item.id} className="button secondary" disabled={busy} onClick={()=>void perform(()=>api(`${path}/${item.id}`))}>
            {num(item.amount)} {coinUnit} · {checkoutStatus[item.status]} · {date(item.created)}
          </button>)}
        </div>}
      </div>}
    </>}
  </Dialog>;
}
