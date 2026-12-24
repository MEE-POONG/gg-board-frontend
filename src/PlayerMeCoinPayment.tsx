import { useEffect, useRef, useState } from 'react';
import { api, date, key } from './lib';
import { copperFormat, formatMeCoinPrice, MeCoinPackages, quoteMeCoinPackage, useMeCoinCatalog, type MeCoinPackage, type MeCoinQuote } from './MeCoinPackages';

const paymentsPath = '/player/me-coin/payments';
const orderReference = /^ggt_[a-f0-9]{64}$/;
const paymentStatus = {
  creating: 'กำลังเตรียมรายการ', pending: 'รอชำระหรือรอยืนยันผล', completed: 'เติม G&G Coin สำเร็จ',
  failed: 'ชำระไม่สำเร็จ', cancelled: 'ยกเลิกรายการแล้ว', expired: 'รายการหมดอายุ',
  partially_refunded: 'คืนเงินบางส่วน', refunded: 'คืนเงินแล้ว', disputed: 'อยู่ระหว่างตรวจสอบข้อโต้แย้ง',
};
type PaymentMethod = 'promptpay' | 'card';
type Order = MeCoinQuote & {
  externalReference: string; status: keyof typeof paymentStatus; paymentMethod: PaymentMethod;
  destination?: 'scoped' | 'linked'; expiresAt: string | null;
};
type Payment = { order: Order; promptpay: { qrImage: string; expiresAt: string } | null; checkoutUrl: string | null };
type Attempt = MeCoinQuote & { paymentMethod: PaymentMethod; requestKey: string };

export function meCoinPaymentReference(value: string | null) {
  return value && orderReference.test(value) ? value : null;
}

function isWaiting(order: Order) {
  return order.status === 'pending' || order.status === 'creating';
}

function sameQuote(a: MeCoinQuote, b: MeCoinQuote) {
  return a.packageCode === b.packageCode && a.priceSatang === b.priceSatang && a.grantedCopper === b.grantedCopper;
}

function checkPayment(data: Payment, reference?: string) {
  const order = data?.order;
  if (!order || !meCoinPaymentReference(order.externalReference) || (reference && order.externalReference !== reference)
    || !Object.hasOwn(paymentStatus, order.status) || !['promptpay', 'card'].includes(order.paymentMethod)
    || !/^[1-9]\d{0,7}$/.test(order.priceSatang) || !/^[1-9]\d{0,14}$/.test(order.grantedCopper)) {
    throw new Error('ตรวจสอบข้อมูลรายการชำระเงินไม่สำเร็จ');
  }
  const promptpay = order.paymentMethod === 'promptpay' && order.status === 'pending' && order.expiresAt && data.promptpay
    && Date.parse(data.promptpay.expiresAt) <= Date.parse(order.expiresAt)
    && data.promptpay.qrImage.length <= 200_000 && /^data:image\/gif;base64,R0lGOD(?:dh|lh)[A-Za-z0-9+/]+={0,2}$/.test(data.promptpay.qrImage)
    ? data.promptpay : null;
  const url = typeof data.checkoutUrl === 'string' && data.checkoutUrl.length <= 2500 ? URL.parse(data.checkoutUrl) : null;
  const checkoutUrl = order.paymentMethod === 'card' && order.status === 'pending'
    && url?.origin === 'https://checkout.stripe.com' && !url.username && !url.password && !url.search
    && /^\/c\/pay\/cs_live_[A-Za-z0-9]+$/.test(url.pathname) ? url.href : null;
  return { order, promptpay, checkoutUrl };
}

function showOrderInUrl(reference: string | null) {
  const url = new URL(location.href);
  if (reference) url.searchParams.set('mecoinGameTopup', reference);
  else url.searchParams.delete('mecoinGameTopup');
  window.history.replaceState(window.history.state, '', url.href);
}

export default function PlayerMeCoinPayment({ memberId, refreshBalance }: { memberId: string; refreshBalance: () => Promise<void> }) {
  const catalog = useMeCoinCatalog();
  const [reference, setReference] = useState(() => meCoinPaymentReference(new URLSearchParams(location.search).get('mecoinGameTopup')));
  const [payment, setPayment] = useState<Payment | null>(null);
  const [placing, setPlacing] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [clock, setClock] = useState(Date.now);
  const submitting = useRef(false);
  const orderHeading = useRef<HTMLHeadingElement>(null);
  const refreshed = useRef('');
  const refreshAction = useRef(refreshBalance);
  const attemptKey = `gg-live-payment:${memberId}`;
  const order = payment?.order;
  const expiresAt = payment?.promptpay?.expiresAt ?? order?.expiresAt;
  const expiry = expiresAt ? Date.parse(expiresAt) : NaN;
  const expired = Number.isFinite(expiry) && expiry <= clock;
  const data = catalog.data;
  const canPay = data?.catalogStatus === 'ready' && (data.promptpay || data.card);

  useEffect(() => { refreshAction.current = refreshBalance; }, [refreshBalance]);
  useEffect(() => {
    if (!Number.isFinite(expiry)) return;
    const timer = window.setTimeout(() => setClock(Date.now()), Math.max(0, expiry - Date.now() + 1));
    return () => window.clearTimeout(timer);
  }, [expiry]);

  useEffect(() => {
    if (!reference) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function read(visible = false) {
      if (visible) setChecking(true);
      try {
        const next = checkPayment(await api<Payment>(`${paymentsPath}/${reference}`), reference ?? undefined);
        if (!active) return;
        setPayment(next);
        setClock(Date.now());
        setError('');
        if (isWaiting(next.order)) {
          timer = setTimeout(read, 5000);
        } else {
          try { sessionStorage.removeItem(attemptKey); } catch {}
          if (refreshed.current !== `${reference}:${next.order.status}` && ['completed', 'partially_refunded', 'refunded', 'disputed'].includes(next.order.status)) {
            refreshed.current = `${reference}:${next.order.status}`;
            void refreshAction.current().catch(() => undefined);
          }
        }
      } catch (failure) {
        if (active) {
          setError((failure as Error).message);
          setPayment(current => current && { ...current, promptpay: null, checkoutUrl: null });
        }
      } finally { if (active) setChecking(false); }
    }
    void read(true);
    return () => { active = false; clearTimeout(timer); };
  }, [reference, revision, attemptKey]);

  async function start(pack: MeCoinPackage, paymentMethod: PaymentMethod) {
    if (submitting.current || !canPay || !data?.[paymentMethod]) return;
    submitting.current = true;
    setPlacing(true);
    setError('');
    const quote = quoteMeCoinPackage(pack);
    try {
      let previous: Attempt | null = null;
      try { previous = JSON.parse(sessionStorage.getItem(attemptKey) ?? 'null'); } catch {}
      const attempt = previous?.paymentMethod === paymentMethod && sameQuote(previous, quote) && previous.requestKey
        ? previous : { ...quote, paymentMethod, requestKey: key() };
      try { sessionStorage.setItem(attemptKey, JSON.stringify(attempt)); } catch {}
      const result = checkPayment(await api<Payment>(paymentsPath, attempt));
      if (!sameQuote(quote, result.order) || result.order.paymentMethod !== paymentMethod) {
        throw new Error('รายการหรือยอดที่ได้รับจาก Me Coin ต่างจากที่เลือก');
      }
      setClock(Date.now());
      setPayment(result);
      setReference(result.order.externalReference);
      showOrderInUrl(result.order.externalReference);
      if (result.checkoutUrl) {
        window.location.assign(result.checkoutUrl);
        return;
      }
      requestAnimationFrame(() => orderHeading.current?.scrollIntoView({ block: 'start' }));
    } catch (failure) { setError((failure as Error).message); }
    finally {
      setPlacing(false);
      submitting.current = false;
    }
  }

  function clearOrder() {
    showOrderInUrl(null);
    setReference(null);
    setPayment(null);
    setError('');
    catalog.refresh();
  }

  return <section className="panel settings-panel" aria-labelledby="mecoin-game-payment-title">
    <div className="panel-heading"><h2 id="mecoin-game-payment-title">เติม G&G Coin ผ่าน Me Coin</h2></div>
    <div className="settings-content me-coin-wallet-content">
      {reference ? <section className="me-coin-order" aria-labelledby="mecoin-game-payment-order">
        <h3 id="mecoin-game-payment-order" ref={orderHeading}>สถานะการชำระเงิน</h3>
        {order ? <>
          <p role="status"><strong>{paymentStatus[order.status]}</strong></p>
          <p>{formatMeCoinPrice(order.priceSatang)} · {copperFormat.format(BigInt(order.grantedCopper))} Copper</p>
          {order.destination && <p>กระเป๋าที่รับเหรียญ {order.destination === 'linked' ? 'Me Coin ที่เชื่อมไว้' : 'G&G Coin ของคุณ'}</p>}
          {!expired && payment.promptpay && <div className="me-coin-promptpay-code">
            {/* Stripe returns dynamic QR payloads through the verified game backend. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="wallet-qr-image" alt="สแกน PromptPay QR เพื่อชำระเงิน" src={payment.promptpay.qrImage} width={240} height={240}/>
            <p>สแกนชำระผ่านแอปธนาคาร · ใช้ได้ถึง {date(payment.promptpay.expiresAt)}</p>
          </div>}
          {!expired && payment.checkoutUrl && <div><a className="button primary" href={payment.checkoutUrl}>ไปชำระด้วยบัตร</a></div>}
          {expired && isWaiting(order) && <p role="status">ช่องทางชำระหมดเวลาแล้ว หากจ่ายไปแล้วให้ตรวจสถานะรายการนี้</p>}
        </> : checking && <div className="wallet-loading">
          <p role="status">กำลังตรวจสอบรายการกับ Me Coin…</p>
          <div className="wallet-skeleton wallet-skeleton-balance" aria-hidden="true"/>
        </div>}
        <div className="me-coin-actions">
          <button type="button" className="button secondary" disabled={checking} onClick={() => setRevision(previous => previous + 1)}>
            {checking ? 'กำลังตรวจสอบ…' : 'ตรวจสอบสถานะ'}</button>
          {((order && !isWaiting(order)) || (!order && error)) && <button type="button" className="button secondary" onClick={clearOrder}>กลับไปเลือกแพ็กเกจ</button>}
        </div>
      </section> : data && !data.promptpay && !data.card ? <>
        <p role="status">การชำระเงินออนไลน์ยังไม่พร้อมใช้งาน</p>
        <button type="button" className="button secondary small" onClick={catalog.refresh}>ตรวจสอบอีกครั้ง</button>
      </> : <MeCoinPackages catalog={catalog} legend="เลือกแพ็กเกจ" recipient={data?.linked ? 'Me Coin ที่เชื่อมไว้' : 'G&G Coin ของคุณ'}
        disabled={!canPay || placing} onSelect={() => setError('')} actions={selected => <div className="me-coin-actions">
          {data?.promptpay && <button type="button" className="button primary" disabled={!selected || !canPay || placing}
            onClick={() => selected && void start(selected, 'promptpay')}>สร้าง PromptPay QR</button>}
          {data?.card && <button type="button" className="button secondary" disabled={!selected || !canPay || placing}
            onClick={() => selected && void start(selected, 'card')}>ชำระด้วยบัตร</button>}
          {placing && <span role="status">กำลังสร้างรายการ…</span>}
        </div>}/>}
      {error && <p className="error-banner" role="alert">{error}</p>}
    </div>
  </section>;
}
