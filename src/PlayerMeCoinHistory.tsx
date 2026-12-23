import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Badge } from './ui';
import { copperFormat, formatMeCoinPrice } from './MeCoinPackages';

type HistoryEntry = {
  id: string;
  kind: string;
  amountCopper: string;
  direction: 'credit' | 'debit' | 'transfer';
  postedAt: string;
  reference: string;
  entryReference: string | null;
  destination: 'scoped' | 'linked' | 'legacy';
  status: 'posted';
  balanceAfterCopper: string | null;
  description?: string | null;
};

type PackageEntry = {
  id: string;
  packageCode: string;
  priceSatang: string;
  grantedCopper: string;
  status: string;
  createdAt: string;
  expiresAt?: string | null;
  completedAt?: string | null;
};

type WalletEntry = HistoryEntry | PackageEntry;
type HistoryPage = { entries: WalletEntry[]; nextCursor: string | null };
type HistoryMode = 'ledger' | 'legacy' | 'packages';

const historyModes = {
  ledger: { title: 'ประวัติ G&G Coin', listLabel: 'ประวัติรับเข้าและใช้ G&G Coin', empty: 'ยังไม่มีรายการรับเข้าและใช้ G&G Coin' },
  legacy: { title: 'ประวัติก่อนย้ายยอด', listLabel: 'ประวัติก่อนย้ายยอด', empty: 'ไม่พบรายการก่อนย้ายยอด' },
  packages: { title: 'ประวัติชำระผ่านแพ็กเกจ', listLabel: 'ประวัติชำระผ่านแพ็กเกจ', empty: 'ยังไม่มีรายการชำระผ่านแพ็กเกจ' },
} as const;
const copper = /^(?:0|-?[1-9]\d{0,20})$/;
const unsignedAmount = /^(?:0|[1-9]\d{0,20})$/;
const dateInBangkok = new Intl.DateTimeFormat('th-TH', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok',
});
const labels: Readonly<Record<string, string>> = {
  migration: 'ย้ายยอดจาก G&G Coin เดิม',
  consolidation: 'รวมยอดเข้ากระเป๋า Me Coin',
  topup: 'เติม G&G Coin',
  refund: 'ปรับยอดจากการคืนเงิน',
  dispute: 'ปรับยอดจากข้อโต้แย้ง',
  dispute_restore: 'คืนยอดหลังยุติข้อโต้แย้ง',
  shop: 'ซื้อสินค้าในร้านค้า',
  game_entry: 'จ่ายค่าเข้าเกม',
  wager: 'ลงเดิมพัน',
  wager_payout: 'รับรางวัลจากเดิมพัน',
  wager_refund: 'รับยอดเดิมพันคืน',
  reward: 'รับรางวัล',
  manual_topup: 'อนุมัติคำขอเติม',
  admin_adjustment: 'ผู้ดูแลปรับยอด',
  economy: 'รายการ G&G Coin',
};
const packageStatusLabels: Readonly<Record<string, string>> = {
  creating: 'กำลังสร้างรายการ',
  pending: 'รอชำระหรือรอยืนยัน',
  completed: 'เติมสำเร็จ',
  expired: 'หมดอายุ',
  failed: 'ชำระไม่สำเร็จ',
  cancelled: 'ยกเลิกแล้ว',
  unavailable: 'โหลดสถานะไม่ได้',
  refunded: 'คืนเงินแล้ว',
  partially_refunded: 'คืนเงินบางส่วน',
  disputed: 'อยู่ระหว่างข้อโต้แย้ง',
};

const isDate = (value: unknown): value is string => typeof value === 'string' && Number.isFinite(Date.parse(value));

function isEntry(value: unknown): value is HistoryEntry {
  if (!value || typeof value !== 'object') return false;
  const row = value as Partial<HistoryEntry>;
  return typeof row.id === 'string' && row.id.length > 0
    && typeof row.kind === 'string'
    && typeof row.amountCopper === 'string' && copper.test(row.amountCopper)
    && (row.direction === 'credit' || row.direction === 'debit' || row.direction === 'transfer')
    && isDate(row.postedAt)
    && typeof row.reference === 'string' && (row.entryReference === null || typeof row.entryReference === 'string')
    && (row.destination === 'scoped' || row.destination === 'linked' || row.destination === 'legacy')
    && row.status === 'posted'
    && (row.description == null || typeof row.description === 'string')
    && (row.balanceAfterCopper === null || (typeof row.balanceAfterCopper === 'string' && copper.test(row.balanceAfterCopper)));
}

function isPackageEntry(value: unknown): value is PackageEntry {
  if (!value || typeof value !== 'object') return false;
  const row = value as Partial<PackageEntry>;
  return typeof row.id === 'string' && row.id.length > 0
    && typeof row.packageCode === 'string'
    && typeof row.priceSatang === 'string' && unsignedAmount.test(row.priceSatang)
    && typeof row.grantedCopper === 'string' && unsignedAmount.test(row.grantedCopper)
    && typeof row.status === 'string' && isDate(row.createdAt)
    && (row.expiresAt == null || isDate(row.expiresAt))
    && (row.completedAt == null || isDate(row.completedAt));
}

function readPage(value: unknown, mode: HistoryMode): HistoryPage {
  const page = value as Partial<HistoryPage> | null;
  if (!page || !Array.isArray(page.entries) ||
    (page.nextCursor !== null && (typeof page.nextCursor !== 'string' || !page.nextCursor || page.nextCursor.length > 1024))) {
    throw new Error('Invalid wallet history page');
  }
  const validEntries = mode === 'packages'
    ? page.entries.every(isPackageEntry)
    : page.entries.every(entry => isEntry(entry) && (entry.destination === 'legacy') === (mode === 'legacy'));
  if (!validEntries) throw new Error('Invalid wallet history entries');
  return { entries: page.entries, nextCursor: page.nextCursor };
}

function appendEntries(current: WalletEntry[], older: WalletEntry[]) {
  const byId = new Map(current.map(entry => [entry.id, entry]));
  for (const entry of older) if (!byId.has(entry.id)) byId.set(entry.id, entry);
  return [...byId.values()];
}

function HistoryRow({ entry }: { entry: HistoryEntry }) {
  const amount = BigInt(entry.amountCopper);
  const amountClass = entry.direction === 'transfer' || amount === 0n ? undefined : amount > 0n ? 'positive' : 'negative';
  const sign = entry.direction !== 'transfer' && amount > 0n ? '+' : '';
  const label = Object.hasOwn(labels, entry.kind) ? labels[entry.kind] : labels.economy;
  const wallet = entry.destination === 'linked' ? 'กระเป๋า Me Coin ส่วนตัว'
    : entry.destination === 'legacy' ? 'ก่อนย้ายยอด' : 'กระเป๋า G&G Coin';
  return <li className="wallet-activity-row">
    <div className="wallet-activity-summary">
      <strong>{label}</strong>
      {entry.description && entry.description !== label && <span>{entry.description}</span>}
      <time dateTime={entry.postedAt}>{dateInBangkok.format(new Date(entry.postedAt))} น.</time>
      <small>{wallet}</small>
    </div>
    <dl className="wallet-activity-trace">
      <div><dt>สถานะ</dt><dd><Badge active>ลงบัญชีแล้ว</Badge></dd></div>
      {entry.reference && <div><dt>เลขอ้างอิง</dt><dd><code>{entry.reference}</code></dd></div>}
      {entry.entryReference && entry.entryReference !== entry.reference &&
        <div><dt>รหัสรายการ</dt><dd><code>{entry.entryReference}</code></dd></div>}
    </dl>
    <div className="wallet-activity-amount">
      <strong className={amountClass}>{sign}{copperFormat.format(amount)} Copper</strong>
      {entry.balanceAfterCopper !== null &&
        <small>ยอดพร้อมใช้หลังรายการ {copperFormat.format(BigInt(entry.balanceAfterCopper))} Copper</small>}
    </div>
  </li>;
}

function PackageRow({ entry }: { entry: PackageEntry }) {
  const status = Object.hasOwn(packageStatusLabels, entry.status) ? packageStatusLabels[entry.status] : 'อยู่ระหว่างตรวจสอบสถานะ';
  const date = entry.completedAt ?? entry.expiresAt;
  return <li className="wallet-activity-row">
    <div className="wallet-activity-summary">
      <strong>แพ็กเกจ {entry.packageCode}</strong>
      <time dateTime={entry.createdAt}>เริ่มรายการ {dateInBangkok.format(new Date(entry.createdAt))} น.</time>
    </div>
    <dl className="wallet-activity-trace">
      <div><dt>สถานะ</dt><dd><Badge active={entry.status === 'completed' ? true : undefined}>{status}</Badge></dd></div>
      <div><dt>เลขอ้างอิง</dt><dd><code>{entry.id}</code></dd></div>
      {date && <div><dt>{entry.completedAt ? 'ยืนยันเมื่อ' : 'หมดอายุ'}</dt><dd>
        <time dateTime={date}>{dateInBangkok.format(new Date(date))} น.</time>
      </dd></div>}
    </dl>
    <div className="wallet-activity-amount">
      <strong>{formatMeCoinPrice(entry.priceSatang)}</strong>
      <small>{copperFormat.format(BigInt(entry.grantedCopper))} Copper ตามแพ็กเกจ</small>
    </div>
  </li>;
}

export default function PlayerMeCoinHistory({ balance, ledgerHead, hasRecent, mode = 'ledger', children }: {
  balance: number;
  ledgerHead: string | undefined;
  hasRecent?: boolean;
  mode?: HistoryMode;
  children?: ReactNode;
}) {
  const [history, setHistory] = useState<HistoryPage | null>(null);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<{ cursor: string | null } | null>(null);
  const [unsupported, setUnsupported] = useState(false);
  const requesting = useRef<AbortController | null>(null);
  const { title, listLabel, empty } = historyModes[mode];

  const load = useCallback(async (cursor: string | null = null) => {
    requesting.current?.abort();
    const request = new AbortController();
    requesting.current = request;
    setPending(true);
    setFailure(null);
    const path = mode === 'packages' ? 'game-topup-history' : 'history';
    const query = new URLSearchParams({ limit: mode === 'packages' ? '10' : '12' });
    if (mode === 'legacy') query.set('source', 'legacy');
    if (cursor) query.set('cursor', cursor);
    try {
      const response = await fetch(`/api/player/me-coin/${path}?${query}`, {
        credentials: 'same-origin', cache: 'no-store', signal: request.signal,
      });
      if (request.signal.aborted) return;
      if (!cursor && [404, 501].includes(response.status)) {
        setUnsupported(true);
        return;
      }
      if (!response.ok) throw new Error('Wallet history unavailable');
      const page = readPage(await response.json(), mode);
      if (request.signal.aborted) return;
      setUnsupported(false);
      setHistory(current => cursor && current ? {
        entries: appendEntries(current.entries, page.entries),
        nextCursor: page.nextCursor === cursor ? null : page.nextCursor,
      } : page);
    } catch {
      if (!request.signal.aborted) setFailure({ cursor });
    } finally {
      if (requesting.current === request) {
        requesting.current = null;
        setPending(false);
      }
    }
  }, [mode]);

  useEffect(() => {
    void load();
    return () => {
      const request = requesting.current;
      requesting.current = null;
      request?.abort();
    };
  }, [balance, ledgerHead, load]);

  if (unsupported && !history) return mode === 'ledger'
    ? children
    : <p className="settings-content muted">{title} ยังไม่พร้อมแสดง</p>;
  const firstLoad = !history && !failure;
  return <>
    {firstLoad && <div className="settings-content wallet-loading">
      <p role="status">กำลังโหลด{title}…</p>
      {!hasRecent && <div className="wallet-activity-skeleton" aria-hidden="true">
        {[0, 1, 2].map(key => <div key={key} className="wallet-skeleton"/>)}
      </div>}
    </div>}
    {failure && <div className="settings-content wallet-load-error">
      <p role="alert">{failure.cursor ? 'โหลดรายการเพิ่มเติมไม่สำเร็จ' : `โหลด${title} ไม่สำเร็จ`}</p>
      <button type="button" className="button secondary small" onClick={()=>void load(failure.cursor)}>ลองโหลดอีกครั้ง</button>
    </div>}
    {unsupported && history && <p className="settings-content muted" role="status">ประวัติยังไม่พร้อมอัปเดต กำลังแสดงรายการล่าสุดที่โหลดได้</p>}
    {(!history && hasRecent) && children}
    {history && <>
      {history.entries.length > 0 ? <ul className="wallet-activity-list" aria-label={listLabel} aria-busy={pending}>
        {history.entries.map(entry => 'kind' in entry
          ? <HistoryRow key={entry.id} entry={entry}/>
          : <PackageRow key={entry.id} entry={entry}/>)}
      </ul> : <p className="settings-content muted">{empty}</p>}
      <div className="wallet-activity-actions">
        {history.entries.length > 0 && <span className="muted" aria-live="polite">{history.entries.length} รายการ</span>}
        <button type="button" className="button secondary small" disabled={pending} onClick={()=>void load()}>อัปเดตประวัติ</button>
        {history.nextCursor && <button type="button" className="button secondary small"
          disabled={pending} onClick={()=>void load(history.nextCursor)}>โหลดรายการเพิ่มเติม</button>}
        {pending && <span className="sr-only" role="status">กำลังอัปเดตประวัติ</span>}
      </div>
    </>}
  </>;
}
