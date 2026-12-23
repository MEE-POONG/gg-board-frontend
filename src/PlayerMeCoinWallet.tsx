import { useEffect, useState } from 'react';
import { api, ApiError, date } from './lib';
import { copperFormat, formatMeCoinPrice } from './MeCoinPackages';

const checkoutPath = '/player/me-coin/orders';

const orderStatusLabel = {
  creating:'กำลังเปิดรายการ',
  awaiting_confirmation:'รอยืนยันบัญชี Me Coin',
  awaiting_payment:'รอยืนยันการชำระ',
  completed:'เติมเหรียญเข้ากระเป๋า Me Coin ส่วนตัวแล้ว',
  failed:'ชำระไม่สำเร็จ',
  expired:'รายการหมดอายุ',
  cancelled:'ยกเลิกรายการแล้ว',
  refunded:'คืนเงินแล้ว',
  partially_refunded:'คืนเงินบางส่วน',
  disputed:'อยู่ระหว่างตรวจสอบข้อโต้แย้ง',
};
type OrderStatus = keyof typeof orderStatusLabel;
type PersonalOrder = {
  externalReference:string;
  priceSatang:string;
  grantedCopper:string;
  status:OrderStatus;
  completedAt:string|null;
};

export function readMeCoinOrderId(value:string|null) {
  return value&&/^ggo_[0-9a-f]{64}$/.test(value)?value:null;
}

function pendingOrder(status:OrderStatus) {
  return status==='creating'||status==='awaiting_confirmation'||status==='awaiting_payment';
}

export default function PlayerMeCoinWallet({orderId}:{orderId:string}) {
  const [order,setOrder] = useState<PersonalOrder|null>(null);
  const [orderError,setOrderError] = useState('');
  const [checkingOrder,setCheckingOrder] = useState(true);
  const [recheck,setRecheck] = useState(0);
  const currentOrder=order?.externalReference===orderId?order:null;

  useEffect(()=>{
    let active=true;
    let timer:ReturnType<typeof setTimeout>|undefined;
    setOrderError('');
    setCheckingOrder(true);
    async function loadOrder() {
      try {
        const {order:next}=await api<{order:PersonalOrder}>(`${checkoutPath}/${orderId}`);
        if(!active)return;
        if(next?.externalReference!==orderId||!Object.hasOwn(orderStatusLabel,next.status)||
          typeof next.priceSatang!=='string'||!/^[1-9]\d{0,20}$/.test(next.priceSatang)||
          typeof next.grantedCopper!=='string'||!/^[1-9]\d{0,20}$/.test(next.grantedCopper))throw new Error('Invalid personal order');
        setOrder(next);
        setOrderError('');
        if(pendingOrder(next.status))timer=setTimeout(()=>void loadOrder(),8_000);
      } catch(err) {
        if(active)setOrderError(err instanceof ApiError&&err.status===404
          ? 'ไม่พบรายการ Me Coin ที่เปิดดูได้ในบัญชีนี้'
          : 'ตรวจสอบสถานะรายการไม่ได้ กรุณาลองตรวจอีกครั้ง');
      } finally {
        if(active)setCheckingOrder(false);
      }
    }
    void loadOrder();
    return ()=>{active=false;clearTimeout(timer);};
  },[orderId,recheck]);

  return <section className="panel settings-panel" aria-labelledby="me-coin-wallet-title">
    <div className="panel-heading"><h2 id="me-coin-wallet-title">รายการเติม Me Coin ส่วนตัว</h2></div>
    <div className="settings-content me-coin-wallet-content">
      {currentOrder?<div role="status">
        <strong>{orderStatusLabel[currentOrder.status]}</strong>
        <p>{formatMeCoinPrice(currentOrder.priceSatang)} · {copperFormat.format(BigInt(currentOrder.grantedCopper))} Copper</p>
        {currentOrder.completedAt&&Number.isFinite(Date.parse(currentOrder.completedAt))&&<small>ยืนยันเมื่อ {date(currentOrder.completedAt)}</small>}
      </div>:checkingOrder&&<><p role="status">กำลังตรวจสอบรายการ…</p>
        <span className="me-coin-package-placeholder" aria-hidden="true"/></>}
      {orderError&&<p className="form-error" role="alert">{orderError}</p>}
      <div className="me-coin-actions">
        <button type="button" className="button secondary small" disabled={checkingOrder}
          onClick={()=>setRecheck(value=>value+1)}>{checkingOrder?'กำลังตรวจสอบ…':'ตรวจสถานะอีกครั้ง'}</button>
      </div>
    </div>
  </section>;
}
