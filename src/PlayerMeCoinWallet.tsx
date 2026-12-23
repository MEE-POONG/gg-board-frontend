import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ExternalLink } from 'lucide-react';
import { api, ApiError, date, key } from './lib';

const walletUrl = 'https://me-coins.me-prompt-technology.com/wallet/me-coins';
const checkoutPortalOrigin = process.env.NEXT_PUBLIC_ME_COIN_PORTAL_ORIGIN || new URL(walletUrl).origin;
const amountFormat = new Intl.NumberFormat('th-TH');
const previewCount = 3;
const checkoutPath = '/player/me-coin/orders';

type MeCoinPackage = {code:string;name:string;coinCopper:string;bonusCopper:string;priceSatang:string};
type MeCoinCatalog = {
  catalogStatus:'ready'|'unavailable';
  packages:MeCoinPackage[];
  checkoutAvailable:boolean;
  checkoutMode:'test'|null;
};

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
type Attempt = { packageCode:string; priceSatang:string; grantedCopper:string; requestKey:string };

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

function packageCopper(pack:MeCoinPackage) {
  return BigInt(pack.coinCopper)+BigInt(pack.bonusCopper);
}

function packageBaseRate(pack:MeCoinPackage) {
  const price=BigInt(pack.priceSatang);
  const hundredths=(BigInt(pack.coinCopper)*10_000n+price/2n)/price;
  const fraction=String(hundredths%100n).padStart(2,'0').replace(/0+$/,'');
  return amountFormat.format(hundredths/100n)+(fraction?`.${fraction}`:'');
}

function walletPackageUrl(code:string) {
  const url=new URL(walletUrl);
  url.searchParams.set('package',code);
  return url.href;
}

function pendingOrder(status:OrderStatus) {
  return status==='creating'||status==='awaiting_confirmation'||status==='awaiting_payment';
}

function formatPrice(satang:bigint) {
  const baht=amountFormat.format(satang/100n);
  const fraction=String(satang%100n).padStart(2,'0');
  return `฿${baht}.${fraction}`;
}

export default function PlayerMeCoinWallet({memberId,initialOrderId}:{
  memberId:string;
  initialOrderId:string|null;
}) {
  const [catalog,setCatalog] = useState<MeCoinCatalog|null>(null);
  const [catalogFailed,setCatalogFailed] = useState(false);
  const [catalogRevision,setCatalogRevision] = useState(0);
  const [showAll,setShowAll] = useState(false);
  const [selectedCode,setSelectedCode] = useState('');
  const [placing,setPlacing] = useState(false);
  const [checkoutError,setCheckoutError] = useState('');
  const [orderId,setOrderId] = useState(()=>readMeCoinOrderId(new URLSearchParams(location.search).get('mecoinOrder'))??initialOrderId);
  const [orderResult,setOrderResult] = useState<OrderResult|null>(null);
  const [orderError,setOrderError] = useState('');
  const [checkingOrder,setCheckingOrder] = useState(false);
  const [recheck,setRecheck] = useState(0);
  const submitting=useRef<symbol|null>(null);
  const attempt=useRef<Attempt|null>(null);
  const packageListId=useId();
  const attemptStorageKey=`gg-me-coin-attempt:${memberId}`;
  const checkoutAvailable=catalog?.checkoutAvailable===true&&catalog.checkoutMode==='test';
  const selected=catalog?.packages.find(pack=>pack.code===selectedCode);
  const currentResult=orderResult?.order.externalReference===orderId?orderResult:null;
  const currentOrder=currentResult?.order;
  const resumeUrl=currentOrder?.status==='awaiting_confirmation'?purchaseAuthorizationUrl(currentResult?.authorizationUrl??null):null;

  useEffect(()=>{
    let active=true;
    void api<MeCoinCatalog>('/player/me-coin')
      .then(result=>{if(active){setCatalog(result);setCatalogFailed(false);}})
      .catch(()=>{if(active)setCatalogFailed(true);});
    return ()=>{active=false;};
  },[catalogRevision]);

  useEffect(()=>()=>{submitting.current=null;},[]);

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

  async function startCheckout(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(!checkoutAvailable||!selected||submitting.current)return;
    const task=Symbol();
    submitting.current=task;
    setPlacing(true);
    setCheckoutError('');
    const quote={packageCode:selected.code,priceSatang:selected.priceSatang,grantedCopper:packageCopper(selected).toString()};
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
        if(err instanceof ApiError&&err.status===409){
          setSelectedCode('');
          setCatalogRevision(value=>value+1);
        }
      }
    } finally {
      if(submitting.current===task){submitting.current=null;setPlacing(false);}
    }
  }

  let offers:ReactNode;
  if(catalogFailed||catalog?.catalogStatus==='unavailable'){
    offers=<div className="me-coin-actions">
      <p className="muted" role="status">โหลดแพ็กเกจ Me Coin ไม่สำเร็จ</p>
      <button className="button secondary small" type="button" onClick={()=>{setCatalogFailed(false);setCatalog(null);setCatalogRevision(value=>value+1);}}>โหลดใหม่</button>
    </div>;
  }else if(!catalog){
    offers=<>
        <p className="muted" role="status">กำลังโหลดแพ็กเกจ Me Coin…</p>
        <div className="me-coin-package-list" aria-hidden="true">
          {Array.from({length:previewCount},(_,index)=><span key={index} className="me-coin-package-placeholder"/>)}
        </div>
    </>;
  }else if(!catalog.packages.length){
    offers=<p className="muted" role="status">ยังไม่มีแพ็กเกจให้แสดง</p>;
  }else{
    const packages=showAll?catalog.packages:catalog.packages.filter((pack,index)=>index<previewCount||pack.code===selectedCode);
    offers=<form className="me-coin-package-form" onSubmit={startCheckout}>
      {checkoutAvailable&&<p role="status">Sandbox · ยืนยันบัญชีและชำระเงินทดสอบบน Me Coin</p>}
      <fieldset className="me-coin-package-options" disabled={placing}>
        <legend>เลือกแพ็กเกจ Me Coin</legend>
        <ul id={packageListId} className="me-coin-package-list">
          {packages.map(pack=>{
            const bonus=BigInt(pack.bonusCopper);
            const total=packageCopper(pack);
            return <li key={pack.code}><label className="me-coin-package me-coin-package-choice">
              <input type="radio" name="meCoinPackage" value={pack.code} checked={selectedCode===pack.code}
                onChange={()=>{setSelectedCode(pack.code);setCheckoutError('');}}/>
              <span><strong>{pack.name}</strong><small>{amountFormat.format(total)} Copper{bonus>0n&&` (รวมโบนัส ${amountFormat.format(bonus)} Copper)`}</small></span>
              <strong>{formatPrice(BigInt(pack.priceSatang))}</strong>
            </label></li>;
          })}
        </ul>
      </fieldset>
      {catalog.packages.length>previewCount&&<button type="button" className="button secondary" aria-expanded={showAll}
        aria-controls={packageListId} onClick={()=>setShowAll(value=>!value)}>{showAll?'แสดงน้อยลง':`ดูทั้ง ${catalog.packages.length} แพ็กเกจ`}</button>}
      {selected&&<div className="me-coin-package-summary" aria-live="polite">
        <strong>{selected.name}</strong>
        <dl>
          <div><dt>ยอดชำระ</dt><dd>{formatPrice(BigInt(selected.priceSatang))}</dd></div>
          <div><dt>โบนัส</dt><dd>{amountFormat.format(BigInt(selected.bonusCopper))} Copper</dd></div>
          <div><dt>ได้รับทั้งหมด</dt><dd>{amountFormat.format(packageCopper(selected))} Copper</dd></div>
        </dl>
        <small>฿1 เท่ากับ {packageBaseRate(selected)} Copper ก่อนโบนัส</small>
      </div>}
      {checkoutAvailable
        ? <button type="submit" className="button primary" disabled={!selected||placing}>
          {placing?'กำลังเปิดรายการ…':'เริ่มเติม Me Coin'}
        </button>
        : selected?<a className="button primary" href={walletPackageUrl(selected.code)} target="_blank" rel="noopener noreferrer">
          ไปเติมแพ็กเกจนี้บน Me Coin<ExternalLink size={16} aria-hidden="true"/>
        </a>:<button type="button" className="button primary" disabled>ไปเติมแพ็กเกจนี้บน Me Coin</button>}
    </form>;
  }

  return <section className="panel settings-panel" aria-labelledby="me-coin-wallet-title">
    <div className="panel-heading"><h2 id="me-coin-wallet-title">เติมเข้ากระเป๋า Me Coin ส่วนตัว</h2></div>
    <div className="settings-content me-coin-wallet-content">
      <p>เลือกแพ็กเกจและยืนยันชำระบน Me Coin เพื่อรับ Copper เข้าบัญชีส่วนตัวของคุณ</p>
      <a className="button secondary" href={walletUrl} target="_blank" rel="noopener noreferrer">
        ดูยอดและประวัติบน Me Coin<ExternalLink size={16} aria-hidden="true"/>
      </a>
      {orderId&&<section className="me-coin-order" aria-labelledby="me-coin-order-title">
        <h3 id="me-coin-order-title">สถานะการเติม Me Coin</h3>
        {currentOrder?<div role="status">
          <strong>{orderStatusLabel[currentOrder.status]}</strong>
          <p>{formatPrice(BigInt(currentOrder.priceSatang))} · {amountFormat.format(BigInt(currentOrder.grantedCopper))} Copper</p>
          {currentOrder.completedAt&&<small>ยืนยันเมื่อ {date(currentOrder.completedAt)}</small>}
        </div>:checkingOrder||!orderError?<><p role="status">กำลังตรวจสอบรายการ…</p>
          <span className="me-coin-package-placeholder" aria-hidden="true"/></>:null}
        {orderError&&<p className="form-error" role="alert">{orderError}</p>}
        <div className="me-coin-actions">
          {!checkingOrder&&<button type="button" className="button secondary" onClick={()=>setRecheck(value=>value+1)}>ตรวจสถานะอีกครั้ง</button>}
          {resumeUrl&&<a className="button primary" href={resumeUrl}>ไปยืนยันบน Me Coin</a>}
        </div>
      </section>}
      {offers}
      {checkoutError&&<p className="form-error" role="alert">{checkoutError}</p>}
    </div>
  </section>;
}
