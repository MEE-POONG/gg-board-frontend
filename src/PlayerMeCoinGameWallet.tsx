import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { api, ApiError } from './lib';
import { copperFormat, type MeCoinCatalogView } from './MeCoinPackages';
import PlayerMeCoinGameTopups from './PlayerMeCoinGameTopups';
import PlayerMeCoinGameWalletLink, { isLinkedGameWallet, readSandboxPortalOrigin, type LinkedGameWallet } from './PlayerMeCoinGameWalletLink';

type GameWallet = ({ status: 'disabled' | 'not_created' } | {
  status: 'ready'; balanceCopper: string; topupAvailable?: boolean; linkStatus?: 'unlinked' | 'linked';
  cardTopupAvailable?: boolean;
  sandboxSimulationAvailable?: boolean;
}) & { topupUnavailableReason?: unknown };
type WalletError = { message: string; topupUnavailableReason?: unknown };
type WalletAction = 'load' | 'open';

const walletPath = '/player/me-coin/game-wallet';
const personalHistoryOrigin = 'https://me-coins.me-prompt-technology.com';

export default function PlayerMeCoinGameWallet({ memberId, initialTopupId, catalog, refreshUnifiedBalance, coinEnabled = true }: {
  memberId: string;
  initialTopupId: string | null;
  catalog: MeCoinCatalogView;
  refreshUnifiedBalance?: () => Promise<void>;
  coinEnabled?: boolean;
}) {
  const [wallet, setWallet] = useState<GameWallet | null>(null);
  const [pending, setPending] = useState<WalletAction | null>('load');
  const [error, setError] = useState<WalletError | null>(null);
  const operation = useRef<{ action: WalletAction } | null>(null);
  const knownLinked = useRef(false);
  const titleId = useId();
  const unified = Boolean(refreshUnifiedBalance);

  const requestWallet = useCallback(async (action: WalletAction, reloadAfterTopup = false) => {
    if (operation.current && (!reloadAfterTopup || operation.current.action !== 'load')) return;
    const request = { action };
    operation.current = request;
    setPending(action);

    try {
      const result = await api<GameWallet>(walletPath, action === 'open' ? {} : undefined);
      if (operation.current !== request) return;
      const linked = isLinkedGameWallet(result);
      if ((knownLinked.current || (result?.status === 'ready' && result.linkStatus === 'linked')) && !linked) throw new Error();
      if (result?.status === 'ready' && !linked) {
        if (typeof result.balanceCopper !== 'string' || !/^-?(?:0|[1-9]\d{0,18})$/.test(result.balanceCopper)) throw new Error();
      } else if (result?.status !== 'ready' && (action === 'open' || (result?.status !== 'disabled' && result?.status !== 'not_created'))) {
        throw new Error();
      }
      const linkedNow = linked && !knownLinked.current;
      knownLinked.current = linked;
      setWallet(result);
      setError(null);
      if (linkedNow) void refreshUnifiedBalance?.();
      return result;
    } catch (err) {
      if (operation.current !== request) return;
      if (!knownLinked.current && action === 'load' && err instanceof ApiError && err.status === 404) {
        setWallet({ status: 'disabled', topupUnavailableReason: 'wallet-api-missing' });
        setError(null);
      } else {
        const message = knownLinked.current
          ? (unified ? 'อัปเดตสถานะกระเป๋า Me Coin ไม่สำเร็จ กรุณาลองอีกครั้ง' : 'อัปเดตยอดร่วมไม่สำเร็จ กำลังแสดงยอดล่าสุดที่ตรวจสอบได้')
          : (action === 'open' ? 'เปิดกระเป๋าทดลองไม่สำเร็จ กรุณาลองอีกครั้ง' : 'โหลดข้อมูลกระเป๋า Me Coin ไม่สำเร็จ');
        setError({ message, topupUnavailableReason: err instanceof ApiError ? err.topupUnavailableReason : undefined });
      }
    } finally {
      if (operation.current === request) {
        operation.current = null;
        setPending(null);
      }
    }
  }, [refreshUnifiedBalance, unified]);

  useEffect(() => {
    void requestWallet('load');
    return () => { operation.current = null; };
  }, [requestWallet]);
  const refreshBalance = useCallback(() => {
    void requestWallet('load', true);
    void refreshUnifiedBalance?.();
  }, [requestWallet, refreshUnifiedBalance]);
  const verifyLinked = useCallback(async () => isLinkedGameWallet(await requestWallet('load', true)), [requestWallet]);

  function applyLinkedWallet(next: LinkedGameWallet) {
    operation.current = null;
    knownLinked.current = true;
    setWallet(next);
    setError(null);
    setPending(null);
    void refreshUnifiedBalance?.();
  }

  const disabled = wallet?.status === 'disabled';
  const ready = wallet?.status === 'ready';
  const linked = ready && wallet.linkStatus === 'linked';
  const paymentState = !coinEnabled ? 'paused' : pending ? 'checking'
    : ready && !error && wallet.topupAvailable === true ? 'available' : 'unavailable';
  const paymentUnavailableReason = error ? error.topupUnavailableReason
    : wallet?.status === 'not_created' ? 'wallet-required' : wallet?.topupUnavailableReason;
  const checkoutShowsRefresh = (paymentState === 'unavailable' || paymentState === 'checking') &&
    !catalog.failed && catalog.data?.catalogStatus === 'ready' && catalog.data.packages.length > 0;
  const historyOrigin = linked ? readSandboxPortalOrigin()
    : !unified && wallet && !error ? personalHistoryOrigin : null;

  return <section className="panel settings-panel" aria-labelledby={titleId}>
    <div className="panel-heading me-coin-game-wallet-heading">
      <h2 id={titleId}>{unified ? 'เติมและเชื่อมกระเป๋า' : 'กระเป๋า G&G Coin'}</h2>
      {wallet && <span className="badge">{disabled ? 'รอเปิดใช้งาน' : 'Sandbox'}</span>}
    </div>
    <div className="settings-content me-coin-game-wallet">
      {ready && !unified && <dl className="me-coin-game-balance" aria-live="polite">
        <dt>{linked ? 'ยอดร่วมกับ Me Coin ส่วนตัว' : 'ยอดกระเป๋าเกม Me Coin'}</dt>
        <dd><strong>{copperFormat.format(BigInt(wallet.balanceCopper))}</strong> Copper</dd>
      </dl>}
      {linked && <p className="muted" role="status">เชื่อมถาวรแล้ว G&amp;G BOARD และ Me Coin ใช้ยอดจากกระเป๋าเดียวกัน</p>}
      {unified && ready && !linked && <p className="muted">ใช้ G&amp;G Coin กับเกม ร้านค้า และรางวัลได้ด้วยบัญชี G&amp;G BOARD</p>}
      {historyOrigin && <a className="button secondary small" href={new URL('/wallet/history', historyOrigin).href}
        target="_blank" rel="noopener noreferrer">{linked ? 'ดูประวัติบน Me Coin Sandbox' : 'ดูประวัติ Me Coin ส่วนตัว'}<ExternalLink size={16} aria-hidden="true"/></a>}
      {wallet?.status === 'not_created' && <p>{unified ? 'กำลังเตรียมกระเป๋า G&G Coin ของคุณ' : 'เปิดกระเป๋าทดลองด้วยบัญชี G&G BOARD ที่คุณเข้าสู่ระบบอยู่'}</p>}
      {!wallet && pending === 'load' && <div className="wallet-skeleton" aria-hidden="true" />}
      {error && !pending && <p className="form-error" role="alert">{error.message}</p>}
      {pending && <span className="sr-only" role="status">
        {pending === 'open' ? 'กำลังเปิดกระเป๋าทดลอง' : 'กำลังโหลดข้อมูลกระเป๋าทดลอง'}
      </span>}
      {wallet?.status === 'not_created' && !unified
        ? <button type="button" className="button primary" disabled={Boolean(pending)} onClick={() => void requestWallet('open')}>
          {pending === 'open' ? 'กำลังเปิดกระเป๋า…' : 'เปิดกระเป๋าทดลอง'}
        </button>
        : !checkoutShowsRefresh && (wallet || error) && <button type="button" className="button secondary small" disabled={Boolean(pending)} onClick={refreshBalance}>
          {pending ? 'กำลังโหลด…' : 'อัปเดตสถานะกระเป๋า'}
        </button>}
      {ready && wallet.linkStatus === 'unlinked' && <PlayerMeCoinGameWalletLink onLinked={applyLinkedWallet}
        verifyLinked={verifyLinked} disabled={Boolean(pending)} />}
      <PlayerMeCoinGameTopups memberId={memberId} initialTopupId={initialTopupId}
        paymentState={paymentState} paymentUnavailableReason={paymentUnavailableReason}
        cardTopupAvailable={ready && coinEnabled && !pending && !error && wallet.cardTopupAvailable === true}
        sandboxSimulationAvailable={ready && !error && wallet.sandboxSimulationAvailable === true}
        linked={linked} catalog={catalog} onBalanceChanged={refreshBalance} />
    </div>
  </section>;
}
