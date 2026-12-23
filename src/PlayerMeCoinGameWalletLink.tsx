import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ExternalLink } from 'lucide-react';
import { api, ApiError, date } from './lib';

export type LinkedGameWallet = {
  status: 'ready';
  balanceCopper: string;
  linkStatus: 'linked';
  topupAvailable?: boolean;
};

type Challenge = { href: string; token: string; expiresAt: string };
type LinkAction = 'start' | 'confirm';

const linkPath = '/player/me-coin/game-wallet/link';
const codePattern = /^[A-HJ-NP-Z2-9]{8}$/;
const balancePattern = /^-?(?:0|[1-9]\d{0,18})$/;
const loopbackHosts = new Set(['127.0.0.1', 'localhost', '[::1]']);
const productionHosts = new Set([
  'api-me-coins-wallet.me-prompt-technology.com',
  'me-coins-wallet.me-prompt-technology.com',
  'me-coins.me-prompt-technology.com',
]);

export function readSandboxPortalOrigin() {
  const url = URL.parse(process.env.NEXT_PUBLIC_ME_COIN_PORTAL_ORIGIN?.trim() ?? '');
  if (!url || url.username || url.password || url.pathname !== '/' || url.search || url.hash) return null;
  if (productionHosts.has(url.hostname.replace(/\.$/, ''))) return null;
  const localHttp = process.env.NODE_ENV !== 'production' && loopbackHosts.has(url.hostname) && url.protocol === 'http:';
  return url.protocol === 'https:' || localHttp ? url.origin : null;
}

function readChallenge(value: { authorizationUrl: string; expiresAt: string }, portalOrigin: string) {
  const url = URL.parse(value.authorizationUrl);
  if (!url || !/^#ggl1_[A-Za-z0-9_-]{43}$/.test(url.hash) || url.href !== `${portalOrigin}/wallet/gg-board-link${url.hash}` ||
    !Number.isFinite(Date.parse(value.expiresAt))) throw new Error('Invalid sandbox wallet link');
  return { href: url.href, token: url.hash.slice(1), expiresAt: value.expiresAt };
}

export function isLinkedGameWallet(value: unknown): value is LinkedGameWallet {
  if (!value || typeof value !== 'object') return false;
  const wallet = value as Partial<LinkedGameWallet>;
  return wallet.status === 'ready' && wallet.linkStatus === 'linked' &&
    (wallet.topupAvailable === undefined || typeof wallet.topupAvailable === 'boolean') &&
    typeof wallet.balanceCopper === 'string' && balancePattern.test(wallet.balanceCopper);
}

export default function PlayerMeCoinGameWalletLink({ onLinked, verifyLinked, disabled }: {
  onLinked: (wallet: LinkedGameWallet) => void;
  verifyLinked: () => Promise<boolean>;
  disabled: boolean;
}) {
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [code, setCode] = useState('');
  const [pending, setPending] = useState<LinkAction | null>(null);
  const [error, setError] = useState('');
  const operation = useRef<symbol | null>(null);
  const titleId = useId();
  const portalOrigin = readSandboxPortalOrigin();

  useEffect(() => () => { operation.current = null; }, []);

  async function startLink() {
    if (!portalOrigin || disabled || operation.current) return;
    const request = Symbol();
    operation.current = request;
    setPending('start');
    setError('');
    try {
      const result = await api<{ authorizationUrl: string; expiresAt: string }>(linkPath, {});
      if (operation.current !== request) return;
      setChallenge(readChallenge(result, portalOrigin));
      setCode('');
    } catch (err) {
      if (operation.current !== request) return;
      if (err instanceof ApiError && err.status === 409 && await verifyLinked()) return;
      if (operation.current === request) setError(err instanceof ApiError && err.status < 500
        ? err.message : 'เริ่มเชื่อมบัญชี Me Coin ไม่สำเร็จ กรุณาลองอีกครั้ง');
    } finally {
      if (operation.current === request) { operation.current = null; setPending(null); }
    }
  }

  async function confirmLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!challenge || disabled || operation.current || !codePattern.test(code)) return;
    const request = Symbol();
    operation.current = request;
    setPending('confirm');
    setError('');
    try {
      const result = await api(`${linkPath}/confirm`, { token: challenge.token, confirmationCode: code });
      if (operation.current !== request) return;
      if (!isLinkedGameWallet(result)) throw new Error('Invalid linked wallet');
      onLinked(result);
    } catch (err) {
      if (operation.current !== request) return;
      const checkStatus = !(err instanceof ApiError) || err.status >= 500 || err.status === 409;
      if (checkStatus && await verifyLinked()) return;
      if (operation.current === request) setError(err instanceof ApiError && err.status < 500
        ? err.message : 'ยังยืนยันสถานะการเชื่อมไม่ได้ กรุณาลองตรวจรหัสแล้วส่งอีกครั้ง');
    } finally {
      if (operation.current === request) { operation.current = null; setPending(null); }
    }
  }

  return <section className="me-coin-wallet-link" aria-labelledby={titleId}>
    <h3 id={titleId}>เชื่อมบัญชี Me Coin ส่วนตัว</h3>
    <p>เมื่อเชื่อมแล้ว Copper ในกระเป๋าเกมจะรวมเข้ากับบัญชี Me Coin ที่คุณยืนยัน และทั้งสองหน้าจะแสดงยอดเดียวกัน การเชื่อมเป็นแบบถาวร</p>
    {portalOrigin ? <>
      <div className="me-coin-actions">
        <button type="button" className={challenge ? 'button secondary small' : 'button primary'} disabled={disabled || Boolean(pending)}
          onClick={() => void startLink()}>{pending === 'start' ? 'กำลังขอลิงก์…' : challenge ? 'ขอลิงก์ใหม่' : 'เริ่มเชื่อมบัญชี'}</button>
        {challenge && <a className="button secondary small" href={challenge.href} target="_blank" rel="noopener noreferrer">
          เปิด Me Coin ในแท็บใหม่<ExternalLink size={16} aria-hidden="true"/>
        </a>}
      </div>
      {challenge && <form className="me-coin-wallet-link-form" onSubmit={confirmLink}>
        <p>ยืนยันใน Me Coin แล้วนำรหัส 8 ตัวกลับมากรอกที่นี่ ลิงก์ใช้ได้ถึง {date(challenge.expiresAt)} น.</p>
        <label>รหัสยืนยันจาก Me Coin
          <input name="confirmationCode" value={code} onChange={event => setCode(event.target.value.trim().toUpperCase())}
            autoComplete="one-time-code" autoCapitalize="characters" spellCheck={false} required disabled={Boolean(pending)}/>
        </label>
        <button type="submit" className="button primary" disabled={disabled || Boolean(pending) || !codePattern.test(code)}>
          {pending === 'confirm' ? 'กำลังยืนยัน…' : 'ยืนยันเชื่อมถาวร'}
        </button>
      </form>}
    </> : <p className="muted" role="status">การเชื่อมบัญชี Me Coin แบบทดสอบยังไม่พร้อมใช้งาน</p>}
    {error && <p className="form-error" role="alert">{error}</p>}
  </section>;
}
