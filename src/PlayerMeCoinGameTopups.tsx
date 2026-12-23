import { useEffect, useId, useRef, useState } from 'react';
import { api, ApiError, date, key } from './lib';
import { copperFormat, formatMeCoinPrice, MeCoinPackages, quoteMeCoinPackage, type MeCoinCatalogView, type MeCoinPackage, type MeCoinQuote } from './MeCoinPackages';

const topupPath = '/player/me-coin/game-topups';
const labels = {
  creating: 'กำลังเตรียมรายการเติมเงิน',
  pending: 'รอชำระหรือรอยืนยันผลจากผู้ให้บริการ',
  completed: 'เติม G&G Coin สำเร็จ',
  failed: 'ชำระไม่สำเร็จ',
  expired: 'รายการหมดอายุ',
  cancelled: 'ยกเลิกรายการแล้ว',
  partially_refunded: 'คืนเงินบางส่วน',
  refunded: 'คืนเงินแล้ว',
  disputed: 'อยู่ระหว่างตรวจสอบข้อโต้แย้ง',
};

type GameTopupOrder = MeCoinQuote & {
  externalReference: string;
  status: keyof typeof labels;
  expiresAt: string | null;
  completedAt: string | null;
  destination?: 'scoped' | 'linked';
};
type GameTopupResult = { order: GameTopupOrder; checkoutUrl?: string | null };
type Attempt = MeCoinQuote & { requestKey: string; externalReference?: string };
const paymentMessages = {
  available: 'ชำระผ่าน Stripe ในโหมดทดสอบ เมื่อเสร็จแล้วระบบจะพากลับมายัง G&G BOARD เพื่อตรวจผล',
  checking: 'กำลังตรวจสอบช่องทางชำระเงิน…',
  paused: 'พักการเติม G&G Coin ชั่วคราว',
  unavailable: 'ช่องทางชำระแพ็กเกจบน G&G BOARD ยังไม่พร้อมใช้งาน กรุณาอัปเดตสถานะกระเป๋าแล้วลองอีกครั้ง',
};

export function readMeCoinGameTopupId(value: string | null) {
  return value && /^ggt_[0-9a-f]{64}$/.test(value) ? value : null;
}

function readCheckoutUrl(value: string | null | undefined) {
  const url = value ? URL.parse(value) : null;
  return url && url.origin === 'https://checkout.stripe.com' && !url.username && !url.password &&
    /^\/c\/pay\/cs_test_[A-Za-z0-9_-]+$/.test(url.pathname) ? url.href : null;
}

function readGameTopup(result: GameTopupResult, reference?: string) {
  const order = result?.order;
  if (!order || !readMeCoinGameTopupId(order.externalReference) || (reference && order.externalReference !== reference) ||
    !Object.hasOwn(labels, order.status) || typeof order.priceSatang !== 'string' || !/^[1-9]\d*$/.test(order.priceSatang) ||
    typeof order.grantedCopper !== 'string' || !/^[1-9]\d*$/.test(order.grantedCopper) ||
    (order.destination !== undefined && order.destination !== 'scoped' && order.destination !== 'linked')) {
    throw new Error('Invalid game topup response');
  }
  return result;
}

function sameQuote(a: MeCoinQuote, b: MeCoinQuote) {
  return a.packageCode === b.packageCode && a.priceSatang === b.priceSatang && a.grantedCopper === b.grantedCopper;
}

export default function PlayerMeCoinGameTopups({ memberId, initialTopupId, paymentState, linked, catalog, onBalanceChanged }: {
  memberId: string;
  initialTopupId: string | null;
  paymentState: keyof typeof paymentMessages;
  linked: boolean;
  catalog: MeCoinCatalogView;
  onBalanceChanged: () => void;
}) {
  const [orderId, setOrderId] = useState(() =>
    readMeCoinGameTopupId(new URLSearchParams(location.search).get('mecoinGameTopup')) ?? initialTopupId);
  const [result, setResult] = useState<GameTopupResult | null>(null);
  const [placing, setPlacing] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [orderError, setOrderError] = useState('');
  const [checking, setChecking] = useState(Boolean(orderId));
  const [revision, setRevision] = useState(0);
  const submitting = useRef<symbol | null>(null);
  const attempt = useRef<Attempt | null>(null);
  const refreshed = useRef('');
  const titleId = useId();
  const attemptKey = `gg-me-coin-game-topup:${memberId}`;
  const currentResult = result?.order.externalReference === orderId ? result : null;
  const order = currentResult?.order;
  const available = paymentState === 'available';
  const resumeUrl = available && !orderError && order?.status === 'pending' ? readCheckoutUrl(currentResult?.checkoutUrl) : null;
  const waitingForOrder = checking || order?.status === 'creating' || order?.status === 'pending';

  useEffect(() => () => { submitting.current = null; }, []);

  useEffect(() => {
    if (!orderId) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    setChecking(true);
    setOrderError('');

    async function loadOrder(reference: string) {
      try {
        const next = readGameTopup(await api<GameTopupResult>(topupPath + '/' + reference), reference);
        if (!active) return;
        setResult(next);
        setOrderError('');
        if (next.order.status === 'creating' || next.order.status === 'pending') {
          timer = setTimeout(() => void loadOrder(reference), 8_000);
          return;
        }
        try {
          const saved = attempt.current ?? JSON.parse(sessionStorage.getItem(attemptKey) ?? 'null') as Attempt | null;
          if (saved?.externalReference === reference) {
            attempt.current = null;
            sessionStorage.removeItem(attemptKey);
          }
        } catch {}
        const currentStatus = reference + ':' + next.order.status;
        if (refreshed.current !== currentStatus) {
          refreshed.current = currentStatus;
          if (['completed', 'refunded', 'partially_refunded', 'disputed'].includes(next.order.status)) onBalanceChanged();
        }
      } catch (err) {
        if (active) setOrderError(err instanceof ApiError && err.status === 404
          ? 'ไม่พบรายการเติมเข้ากระเป๋าเกมของบัญชีนี้'
          : 'ตรวจสอบสถานะรายการเติมเข้ากระเป๋าเกมไม่สำเร็จ');
      } finally {
        if (active) setChecking(false);
      }
    }

    void loadOrder(orderId);
    return () => { active = false; clearTimeout(timer); };
  }, [orderId, revision, attemptKey, onBalanceChanged]);

  async function startTopup(pack: MeCoinPackage) {
    if (!available || waitingForOrder || submitting.current) return;
    const request = Symbol();
    submitting.current = request;
    setPlacing(true);
    setCheckoutError('');
    const quote = quoteMeCoinPackage(pack);
    let saved = attempt.current;
    try { saved ??= JSON.parse(sessionStorage.getItem(attemptKey) ?? 'null') as Attempt | null; } catch {}
    const next = saved && sameQuote(saved, quote) && typeof saved.requestKey === 'string' && /^[0-9a-f-]{32,36}$/.test(saved.requestKey)
      ? saved : { ...quote, requestKey: key() };
    attempt.current = next;
    try { sessionStorage.setItem(attemptKey, JSON.stringify(next)); } catch {}

    try {
      const created = readGameTopup(await api<GameTopupResult>(topupPath, { ...quote, requestKey: next.requestKey }));
      if (submitting.current !== request) return;
      if (!sameQuote(quote, created.order)) throw new Error('Game topup quote mismatch');
      const reference = created.order.externalReference;
      const knownAttempt = { ...next, externalReference: reference };
      attempt.current = knownAttempt;
      setOrderId(reference);
      setResult(created);
      try {
        sessionStorage.setItem(attemptKey, JSON.stringify(knownAttempt));
        const returnTo = new URL(location.href);
        returnTo.searchParams.set('mecoinGameTopup', reference);
        history.replaceState(history.state, '', returnTo);
      } catch {}
      if (created.order.status === 'pending') {
        const redirect = readCheckoutUrl(created.checkoutUrl);
        if (redirect) location.assign(redirect);
        else setCheckoutError('ลิงก์ชำระเงินทดสอบใช้ไม่ได้ กรุณาตรวจสถานะรายการ');
      }
    } catch (err) {
      if (submitting.current !== request) return;
      setCheckoutError(err instanceof ApiError && err.status < 500
        ? err.message : 'เปิดรายการเติมเข้ากระเป๋าเกมไม่สำเร็จ กรุณาลองอีกครั้ง');
      if (err instanceof ApiError && err.status === 409) catalog.refresh();
      if (err instanceof ApiError && err.status >= 500) onBalanceChanged();
    } finally {
      if (submitting.current === request) {
        submitting.current = null;
        setPlacing(false);
      }
    }
  }

  return <>
    {orderId && <section className="me-coin-order" aria-labelledby={titleId}>
      <h3 id={titleId}>สถานะการเติมเข้ากระเป๋าเกม</h3>
      {order ? <div role="status">
        <strong>{labels[order.status]}</strong>
        <p>{formatMeCoinPrice(order.priceSatang)} · {copperFormat.format(BigInt(order.grantedCopper))} Copper</p>
        {order.destination && <p className="muted"><small>{order.destination === 'linked' ? 'ยอดร่วม G&G Coin และ Me Coin' : 'กระเป๋า G&G Coin'}</small></p>}
        {order.completedAt && Number.isFinite(Date.parse(order.completedAt)) && <small>ยืนยันเมื่อ {date(order.completedAt)}</small>}
      </div> : checking && <>
        <p role="status">กำลังตรวจสอบรายการ…</p>
        <span className="me-coin-package-placeholder" aria-hidden="true" />
      </>}
      {orderError && <p className="form-error" role="alert">{orderError}</p>}
      <div className="me-coin-actions">
        <button className="button secondary small" type="button" disabled={checking} onClick={() => setRevision(value => value + 1)}>ตรวจสถานะอีกครั้ง</button>
        {resumeUrl && <a className="button primary small" href={resumeUrl}>ไปชำระต่อในโหมดทดสอบ</a>}
      </div>
    </section>}
    <p className="muted" role="status">{paymentMessages[paymentState]}</p>
    <MeCoinPackages key={catalog.revision} catalog={catalog} legend="เลือกแพ็กเกจเติม G&G Coin"
      recipient={linked ? 'ยอดร่วม G&G Coin และ Me Coin' : 'กระเป๋า G&G Coin'} disabled={placing || waitingForOrder}
      onSubmit={available ? startTopup : undefined} onSelect={() => setCheckoutError('')}
      actions={selected => <button type="submit" className="button primary" disabled={!available || !selected || placing || waitingForOrder}>
        {placing ? 'กำลังเปิดรายการ…' : 'ชำระผ่าน Stripe'}
      </button>}/>
    {checkoutError && <p className="form-error" role="alert">{checkoutError}</p>}
  </>;
}
