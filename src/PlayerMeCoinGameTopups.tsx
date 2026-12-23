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
  paymentMethod?: 'promptpay' | 'checkout';
};
type PromptPay = { qrImage: string; expiresAt: string };
type GameTopupResponse = { order: GameTopupOrder; promptpay?: PromptPay | null };
type GameTopupResult = { order: GameTopupOrder; promptpay: PromptPay | null; qrExpiresAt: string | null };
type Attempt = MeCoinQuote & { requestKey: string; externalReference?: string };
const paymentMessages = {
  available: 'สแกน PromptPay QR และตรวจผลในหน้านี้ Me Coin ใช้อีเมลจากบัญชี G&G BOARD เพื่อดำเนินการชำระเงิน',
  checking: 'กำลังตรวจสอบช่องทางชำระเงิน…',
  paused: 'พักการเติม G&G Coin ชั่วคราว',
  unavailable: 'ระบบชำระผ่าน PromptPay ยังไม่พร้อมใช้งาน',
};
const paymentUnavailableMessages = {
  'sandbox-disabled': 'ระบบหลังบ้าน G&G BOARD ยังไม่ได้เปิดการเติมผ่าน Sandbox',
  'sandbox-not-configured': 'ตั้งค่า Me Coin Sandbox ในระบบหลังบ้าน G&G BOARD ยังไม่ครบ กรุณาแจ้งผู้ดูแล',
  'wallet-api-missing': 'ระบบหลังบ้าน G&G BOARD ที่เชื่อมอยู่อาจเป็นเวอร์ชันที่ยังไม่รองรับการเติมผ่าน QR กรุณาแจ้งผู้ดูแล',
  'wallet-required': 'เปิดกระเป๋า G&G Coin ก่อนสร้าง QR',
  'economy-paused': paymentMessages.paused,
  'provider-route-missing': 'Me Coin Sandbox ยังไม่เปิด API สำหรับ PromptPay ของ G&G BOARD กรุณาแจ้งผู้ดูแล',
  'provider-not-authorized': 'Me Coin Sandbox ไม่อนุญาตการเชื่อมต่อ กรุณาแจ้งผู้ดูแลให้ตรวจสิทธิ์การเชื่อมต่อ',
  'provider-service-mismatch': 'ข้อมูลบริการหรือสิทธิ์ใน Me Coin Sandbox ไม่ตรงกับ G&G BOARD กรุณาแจ้งผู้ดูแล',
  'provider-not-ready': 'Me Coin Sandbox ยังไม่เปิดรับการชำระผ่าน PromptPay',
  'provider-unreachable': 'ตรวจสอบ Me Coin Sandbox ไม่สำเร็จ กรุณาอัปเดตสถานะอีกครั้ง',
  'linked-topups-disabled': 'Me Coin Sandbox ยังไม่เปิดการเติมผ่าน QR สำหรับกระเป๋าที่เชื่อมแล้ว',
};

export function readMeCoinGameTopupId(value: string | null) {
  return value && /^ggt_[0-9a-f]{64}$/.test(value) ? value : null;
}

function readPromptPay(raw: unknown, order: GameTopupOrder): PromptPay | null {
  if (order.paymentMethod !== 'promptpay' || order.status !== 'pending' || !raw || typeof raw !== 'object') return null;
  const { qrImage, expiresAt } = raw as Partial<PromptPay>;
  const prefix = 'data:image/gif;base64,';
  if (typeof qrImage !== 'string' || qrImage.length > 200_000 || !qrImage.startsWith(prefix)) return null;
  const base64 = qrImage.slice(prefix.length);
  if (base64.length % 4 !== 0 || !/^R0lGOD(?:dh|lh)[A-Za-z0-9+/]+={0,2}$/.test(base64)) return null;
  if (typeof expiresAt !== 'string' || !Number.isFinite(Date.parse(expiresAt)) || !order.expiresAt ||
    !Number.isFinite(Date.parse(order.expiresAt)) || Date.parse(expiresAt) > Date.parse(order.expiresAt)) return null;
  return { qrImage, expiresAt };
}

function readGameTopup(result: GameTopupResponse, reference?: string): GameTopupResult {
  const order = result?.order;
  if (!order || !readMeCoinGameTopupId(order.externalReference) || (reference && order.externalReference !== reference) ||
    !Object.hasOwn(labels, order.status) || typeof order.priceSatang !== 'string' || !/^[1-9]\d*$/.test(order.priceSatang) ||
    typeof order.grantedCopper !== 'string' || !/^[1-9]\d*$/.test(order.grantedCopper) ||
    (order.destination !== undefined && order.destination !== 'scoped' && order.destination !== 'linked') ||
    (order.paymentMethod !== undefined && order.paymentMethod !== 'promptpay' && order.paymentMethod !== 'checkout')) {
    throw new Error('Invalid game topup response');
  }
  const promptpay = readPromptPay(result.promptpay, order);
  return { order, promptpay, qrExpiresAt: promptpay?.expiresAt ?? null };
}

function sameQuote(a: MeCoinQuote, b: MeCoinQuote) {
  return a.packageCode === b.packageCode && a.priceSatang === b.priceSatang && a.grantedCopper === b.grantedCopper;
}

const expiryLabel = new Intl.DateTimeFormat('th-TH', {
  dateStyle: 'medium', timeStyle: 'medium', timeZone: 'Asia/Bangkok',
});

function PromptPayCode({ payment, expiresAt }: { payment: PromptPay | null; expiresAt: string | null }) {
  const expiry = expiresAt ? Date.parse(expiresAt) : NaN;
  const [clock, setClock] = useState(Date.now);
  useEffect(() => {
    if (!Number.isFinite(expiry)) return;
    const remaining = expiry - Date.now();
    const timer = window.setTimeout(() => setClock(Date.now()), Math.max(0, remaining + 1));
    return () => window.clearTimeout(timer);
  }, [expiry]);

  if (expiry <= clock) return <p className="notice" role="status">
    QR หมดอายุแล้ว หากชำระไปแล้ว ให้ตรวจผลจากรายการนี้
  </p>;
  if (!payment) return <p className="muted" role="status">ยังแสดง QR รายการนี้ไม่ได้ กรุณาตรวจสถานะอีกครั้ง</p>;
  return <div className="me-coin-promptpay-code">
    <img className="wallet-qr-image" src={payment.qrImage} alt="PromptPay QR สำหรับทดสอบการเติม G&G Coin" width={240} height={240}/>
    <p><strong>สแกน PromptPay QR</strong></p>
    <p className="muted">Sandbox · QR นี้ใช้สำหรับทดสอบการชำระ</p>
  </div>;
}

export default function PlayerMeCoinGameTopups({ memberId, initialTopupId, paymentState, paymentUnavailableReason, linked, catalog, onBalanceChanged }: {
  memberId: string;
  initialTopupId: string | null;
  paymentState: keyof typeof paymentMessages;
  paymentUnavailableReason?: unknown;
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
  const focusOrder = useRef(false);
  const orderHeading = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  const paymentNoteId = useId();
  const attemptKey = `gg-me-coin-game-topup:${memberId}`;
  const currentResult = result?.order.externalReference === orderId ? result : null;
  const order = currentResult?.order;
  const promptPay = currentResult?.promptpay ?? null;
  const available = paymentState === 'available';
  const paymentStatusMessage = paymentState === 'unavailable' && typeof paymentUnavailableReason === 'string' &&
    Object.hasOwn(paymentUnavailableMessages, paymentUnavailableReason)
    ? paymentUnavailableMessages[paymentUnavailableReason as keyof typeof paymentUnavailableMessages]
    : paymentMessages[paymentState];
  const waitingForOrder = checking || Boolean(orderId && (!order || order.status === 'creating' || order.status === 'pending'));
  const expiresAt = currentResult?.qrExpiresAt ?? order?.expiresAt ?? null;
  const busyReason = placing ? 'กำลังเปิดรายการชำระกับ Me Coin'
    : checking ? 'กำลังตรวจผลรายการเติมเดิม'
    : waitingForOrder ? 'รอผลรายการเติมเดิมก่อนสร้าง QR ใหม่' : null;
  const canRetryCapability = !busyReason && (paymentState === 'unavailable' || paymentState === 'checking');

  useEffect(() => () => { submitting.current = null; }, []);

  useEffect(() => {
    if (!orderId || !focusOrder.current) return;
    focusOrder.current = false;
    orderHeading.current?.focus({ preventScroll: true });
    orderHeading.current?.scrollIntoView({ block: 'start' });
  }, [orderId]);

  useEffect(() => {
    if (!orderId) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    setChecking(true);

    async function loadOrder(reference: string) {
      try {
        const next = readGameTopup(await api<GameTopupResponse>(topupPath + '/' + reference), reference);
        if (!active) return;
        setResult(current => current?.order.externalReference === reference && next.qrExpiresAt === null
          ? { ...next, qrExpiresAt: current.qrExpiresAt } : next);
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
        if (active) {
          setOrderError(err instanceof ApiError && err.status === 404
            ? 'ไม่พบรายการเติมเข้ากระเป๋าเกมของบัญชีนี้'
            : 'ตรวจสอบสถานะรายการเติมเข้ากระเป๋าเกมไม่สำเร็จ');
          if (!(err instanceof ApiError) || err.status >= 500) timer = setTimeout(() => void loadOrder(reference), 8_000);
        }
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
      const created = readGameTopup(await api<GameTopupResponse>(topupPath, { ...quote, requestKey: next.requestKey }));
      if (submitting.current !== request) return;
      if (!sameQuote(quote, created.order)) throw new Error('Game topup quote mismatch');
      const reference = created.order.externalReference;
      const knownAttempt = { ...next, externalReference: reference };
      attempt.current = knownAttempt;
      focusOrder.current = orderId !== reference;
      setOrderId(reference);
      setResult(created);
      setOrderError('');
      try {
        sessionStorage.setItem(attemptKey, JSON.stringify(knownAttempt));
        const returnTo = new URL(location.href);
        returnTo.searchParams.set('mecoinGameTopup', reference);
        history.replaceState(history.state, '', returnTo);
      } catch {}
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
      <h3 id={titleId} ref={orderHeading} tabIndex={-1}>
        {order?.paymentMethod === 'promptpay' ? 'ชำระด้วย PromptPay' : 'สถานะการเติม G&G Coin'}
      </h3>
      {order ? <div className={'me-coin-payment-details' + (promptPay && !orderError && order.status === 'pending' ? ' has-code' : '')}>
        <div className="me-coin-payment-overview">
          <p role="status"><strong>{labels[order.status]}</strong></p>
          <dl>
            <div><dt>ยอดชำระ</dt><dd><strong>{formatMeCoinPrice(order.priceSatang)}</strong></dd></div>
            <div><dt>เหรียญตามแพ็กเกจ</dt><dd>{copperFormat.format(BigInt(order.grantedCopper))} Copper</dd></div>
            {order.destination && <div><dt>กระเป๋าที่รับเหรียญ</dt>
              <dd>{order.destination === 'linked' ? 'ยอดร่วม G&G Coin และ Me Coin' : 'กระเป๋า G&G Coin'}</dd></div>}
            {expiresAt && Number.isFinite(Date.parse(expiresAt)) && ['pending', 'expired'].includes(order.status) &&
              <div><dt>{order.paymentMethod === 'promptpay' ? 'เวลา QR หมดอายุ' : 'เวลาหมดอายุ'}</dt>
                <dd><time dateTime={expiresAt}>{expiryLabel.format(new Date(expiresAt))} น.</time></dd></div>}
            {order.completedAt && Number.isFinite(Date.parse(order.completedAt)) &&
              <div><dt>เวลายืนยัน</dt><dd><time dateTime={order.completedAt}>{date(order.completedAt)} น.</time></dd></div>}
            <div><dt>เลขอ้างอิง</dt><dd><code className="wallet-qr-reference">{order.externalReference}</code></dd></div>
          </dl>
        </div>
        {!orderError && order.status === 'pending' && (order.paymentMethod === 'promptpay'
          ? <PromptPayCode key={orderId + ':' + expiresAt} payment={promptPay} expiresAt={expiresAt}/>
          : <p className="muted">รายการนี้เริ่มผ่านช่องทางเดิม คุณตรวจสถานะการชำระได้จากหน้านี้</p>)}
      </div> : checking && <>
        <p role="status">กำลังตรวจสอบรายการ…</p>
        <span className="me-coin-package-placeholder" aria-hidden="true" />
      </>}
      {orderError && <p className="form-error" role="alert">{orderError}</p>}
      <div className="me-coin-actions">
        <button className="button secondary small" type="button" disabled={checking} onClick={() => setRevision(value => value + 1)}>
          {checking ? 'กำลังตรวจสถานะ…' : 'ตรวจสถานะอีกครั้ง'}
        </button>
      </div>
    </section>}
    {available && <p className="muted">{paymentMessages.available}</p>}
    <MeCoinPackages key={catalog.revision} catalog={catalog} legend="เลือกแพ็กเกจเติม G&G Coin"
      recipient={linked ? 'ยอดร่วม G&G Coin และ Me Coin' : 'กระเป๋า G&G Coin'} disabled={placing || waitingForOrder}
      onSubmit={available ? startTopup : undefined} onSelect={() => setCheckoutError('')}
      actions={selected => {
        const disabledReason = busyReason ?? (!available ? paymentStatusMessage
          : !selected ? 'เลือกแพ็กเกจก่อนสร้าง QR' : null);
        return <div className="me-coin-package-actions">
          {disabledReason && <p id={paymentNoteId} className="muted" role="status">{disabledReason}</p>}
          <div className="me-coin-actions">
            <button type="submit" className="button primary" disabled={Boolean(disabledReason)}
              aria-describedby={disabledReason ? paymentNoteId : undefined}>
              {placing ? 'กำลังสร้าง QR…' : 'สร้าง PromptPay QR'}
            </button>
            {canRetryCapability && <button type="button" className="button secondary small" disabled={paymentState === 'checking'}
              onClick={onBalanceChanged}>ตรวจช่องทางชำระอีกครั้ง</button>}
          </div>
        </div>;
      }}/>
    {checkoutError && <p className="form-error" role="alert">{checkoutError}</p>}
  </>;
}
