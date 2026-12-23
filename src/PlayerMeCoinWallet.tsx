import { useEffect, useRef, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { api, ApiError, date, key } from './lib';
import { copperFormat, formatMeCoinPrice, MeCoinPackages, quoteMeCoinPackage, type MeCoinCatalogView, type MeCoinPackage, type MeCoinQuote } from './MeCoinPackages';

const walletUrl = 'https://me-coins.me-prompt-technology.com/wallet/me-coins';
const checkoutPortalOrigin = process.env.NEXT_PUBLIC_ME_COIN_PORTAL_ORIGIN || new URL(walletUrl).origin;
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
type OrderResult = {
  order:{
    externalReference:string;
    packageCode:string;
    priceSatang:string;
    grantedCopper:string;
    status:OrderStatus;
    expiresAt:string|null;
    completedAt:string|null;
  };
  authorizationUrl:string|null;
};
type Attempt = MeCoinQuote & { requestKey:string };

export function readMeCoinOrderId(value:string|null) {
  return value&&/^ggo_[0-9a-f]{64}$/.test(value)?value:null;
}

function purchaseAuthorizationUrl(value:string|null) {
  if(!value)return null;
  const url=URL.parse(value);
  if(!url||url.origin!==checkoutPortalOrigin||url.username||url.password||url.search||
    url.pathname!=='/wallet/partner-coin-order'||!/^#pco1_[a-f0-9]{24}_[A-Za-z0-9_-]{43}$/.test(url.hash))return null;
  const localTest=process.env.NODE_ENV!=='production'&&url.protocol==='http:'&&
    ['localhost','127.0.0.1','[::1]'].includes(url.hostname);
  return url.protocol==='https:'||localTest?url.href:null;
}

function walletPackageUrl(code:string) {
  const url=new URL(walletUrl);
  url.searchParams.set('package',code);
  return url.href;
}

function pendingOrder(status:OrderStatus) {
  return status==='creating'||status==='awaiting_confirmation'||status==='awaiting_payment';
}

export default function PlayerMeCoinWallet({memberId,initialOrderId,catalog,allowCheckout}:{
  memberId:string;
  initialOrderId:string|null;
  catalog:MeCoinCatalogView;
  allowCheckout:boolean;
}) {
  const [placing,setPlacing] = useState(false);
  const [checkoutError,setCheckoutError] = useState('');
  const [orderId,setOrderId] = useState(()=>readMeCoinOrderId(new URLSearchParams(location.search).get('mecoinOrder'))??initialOrderId);
  const [orderResult,setOrderResult] = useState<OrderResult|null>(null);
  const [orderError,setOrderError] = useState('');
  const [checkingOrder,setCheckingOrder] = useState(false);
  const [recheck,setRecheck] = useState(0);
  const submitting=useRef<symbol|null>(null);
  const attempt=useRef<Attempt|null>(null);
  const attemptStorageKey=`gg-me-coin-attempt:${memberId}`;
  const checkoutAvailable=catalog.data?.checkoutAvailable===true&&catalog.data.checkoutMode==='test';
  const currentResult=orderResult?.order.externalReference===orderId?orderResult:null;
  const currentOrder=currentResult?.order;
  const resumeUrl=currentOrder?.status==='awaiting_confirmation'?purchaseAuthorizationUrl(currentResult?.authorizationUrl??null):null;

  useEffect(()=>()=>{submitting.current=null;},[]);
  useEffect(()=>{
    if(!allowCheckout){submitting.current=null;setPlacing(false);}
  },[allowCheckout]);

  useEffect(()=>{
    if(!orderId)return;
    let active=true;
    let timer:ReturnType<typeof setTimeout>|undefined;
    setOrderError('');
    setCheckingOrder(true);
    async function loadOrder() {
      try {
        const result=await api<OrderResult>(`${checkoutPath}/${orderId}`);
        if(!active)return;
        if(result.order.externalReference!==orderId)throw new Error('เลขรายการ Me Coin ไม่ตรงกับที่เปิดดู');
        setOrderResult(result);
        setOrderError('');
        if(pendingOrder(result.order.status))timer=setTimeout(()=>void loadOrder(),8_000);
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

  async function startCheckout(selected:MeCoinPackage) {
    if(!allowCheckout||!checkoutAvailable||submitting.current)return;
    const task=Symbol();
    submitting.current=task;
    setPlacing(true);
    setCheckoutError('');
    const quote=quoteMeCoinPackage(selected);
    let saved=attempt.current;
    if(!saved) {
      try{saved=JSON.parse(sessionStorage.getItem(attemptStorageKey)??'null') as Attempt|null;}catch{}
    }
    const requestKey=saved&&saved.packageCode===quote.packageCode&&saved.priceSatang===quote.priceSatang&&
      saved.grantedCopper===quote.grantedCopper&&typeof saved.requestKey==='string'&&/^[0-9a-f-]{32,36}$/.test(saved.requestKey)
      ? saved.requestKey : key();
    const next={...quote,requestKey};
    attempt.current=next;
    try{sessionStorage.setItem(attemptStorageKey,JSON.stringify(next));}catch{}

    try {
      const result=await api<OrderResult>(checkoutPath,next);
      if(submitting.current!==task)return;
      const id=readMeCoinOrderId(result.order.externalReference);
      if(!id)throw new Error('เลขรายการ Me Coin ไม่ถูกต้อง');
      setOrderResult(result);
      setOrderId(id);
      try {
        const url=new URL(location.href);
        url.searchParams.set('mecoinOrder',id);
        history.replaceState(history.state,'',url);
      }catch{}
      if(result.order.status!=='creating'){
        attempt.current=null;
        try{sessionStorage.removeItem(attemptStorageKey);}catch{}
      }
      const url=result.order.status==='awaiting_confirmation'?purchaseAuthorizationUrl(result.authorizationUrl):null;
      if(url)window.location.assign(url);
      else if(result.order.status==='awaiting_confirmation')setCheckoutError('ลิงก์ยืนยันรายการ Me Coin ไม่ถูกต้อง');
    } catch(err) {
      if(submitting.current===task){
        setCheckoutError(err instanceof ApiError&&err.status<500
          ? err.message
          : 'เปิดรายการ Me Coin ไม่สำเร็จ กรุณาลองอีกครั้ง');
        if(err instanceof ApiError&&err.status===409)catalog.refresh();
      }
    } finally {
      if(submitting.current===task){submitting.current=null;setPlacing(false);}
    }
  }

  return <section className="panel settings-panel" aria-labelledby="me-coin-wallet-title">
    <div className="panel-heading"><h2 id="me-coin-wallet-title">{allowCheckout?'เติมเข้ากระเป๋า Me Coin ส่วนตัว':'รายการเติม Me Coin ส่วนตัว'}</h2></div>
    <div className="settings-content me-coin-wallet-content">
      {allowCheckout&&<>
        <p>เลือกแพ็กเกจและยืนยันชำระบน Me Coin เพื่อรับ Copper เข้าบัญชีส่วนตัวของคุณ</p>
        <a className="button secondary" href={walletUrl} target="_blank" rel="noopener noreferrer">
          ดูยอดและประวัติบน Me Coin<ExternalLink size={16} aria-hidden="true"/>
        </a>
      </>}
      {orderId&&<section className="me-coin-order" aria-labelledby="me-coin-order-title">
        <h3 id="me-coin-order-title">สถานะการเติม Me Coin</h3>
        {currentOrder?<div role="status">
          <strong>{orderStatusLabel[currentOrder.status]}</strong>
          <p>{formatMeCoinPrice(currentOrder.priceSatang)} · {copperFormat.format(BigInt(currentOrder.grantedCopper))} Copper</p>
          {currentOrder.completedAt&&<small>ยืนยันเมื่อ {date(currentOrder.completedAt)}</small>}
        </div>:checkingOrder||!orderError?<><p role="status">กำลังตรวจสอบรายการ…</p>
          <span className="me-coin-package-placeholder" aria-hidden="true"/></>:null}
        {orderError&&<p className="form-error" role="alert">{orderError}</p>}
        <div className="me-coin-actions">
          {!checkingOrder&&<button type="button" className="button secondary" onClick={()=>setRecheck(value=>value+1)}>ตรวจสถานะอีกครั้ง</button>}
          {allowCheckout&&resumeUrl&&<a className="button primary" href={resumeUrl}>ไปยืนยันบน Me Coin</a>}
        </div>
      </section>}
      {allowCheckout&&<MeCoinPackages key={catalog.revision} catalog={catalog} legend="เลือกแพ็กเกจ Me Coin ส่วนตัว"
        notice={checkoutAvailable&&<p role="status">Sandbox · ยืนยันบัญชีและชำระเงินทดสอบบน Me Coin</p>}
        recipient="บัญชี Me Coin ส่วนตัว" disabled={placing}
        onSubmit={startCheckout} onSelect={()=>setCheckoutError('')}
        actions={selected=>checkoutAvailable
          ? <button type="submit" className="button primary" disabled={!selected||placing}>
            {placing?'กำลังเปิดรายการ…':'เริ่มเติม Me Coin'}
          </button>
          : selected?<a className="button primary" href={walletPackageUrl(selected.code)} target="_blank" rel="noopener noreferrer">
            ไปเติมแพ็กเกจนี้บน Me Coin<ExternalLink size={16} aria-hidden="true"/>
          </a>:<button type="button" className="button primary" disabled>ไปเติมแพ็กเกจนี้บน Me Coin</button>}/>}
      {allowCheckout&&checkoutError&&<p className="form-error" role="alert">{checkoutError}</p>}
    </div>
  </section>;
}
