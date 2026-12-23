import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { api, ApiError } from './lib';
import { copperFormat, type MeCoinCatalogView } from './MeCoinPackages';
import PlayerMeCoinGameTopups from './PlayerMeCoinGameTopups';
import PlayerMeCoinGameWalletLink, { isLinkedGameWallet, readSandboxPortalOrigin, type LinkedGameWallet } from './PlayerMeCoinGameWalletLink';

type GameWallet = { status: 'disabled' | 'not_created' } | {
  status: 'ready'; balanceCopper: string; topupAvailable?: boolean; linkStatus?: 'unlinked' | 'linked';
};
type WalletAction = 'load' | 'open';
export type PersonalWalletAccess = 'unknown' | 'separate' | 'linked';

const walletPath = '/player/me-coin/game-wallet';

export default function PlayerMeCoinGameWallet({ memberId, initialTopupId, catalog, onWalletAccessChange, refreshUnifiedBalance, coinEnabled = true }: {
  memberId: string;
  initialTopupId: string | null;
  catalog: MeCoinCatalogView;
  onWalletAccessChange: (access: PersonalWalletAccess) => void;
  refreshUnifiedBalance?: () => Promise<void>;
  coinEnabled?: boolean;
}) {
  const [wallet, setWallet] = useState<GameWallet | null>(null);
  const [pending, setPending] = useState<WalletAction | null>('load');
  const [error, setError] = useState('');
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
      setError('');
      onWalletAccessChange(linked ? 'linked' : 'separate');
      if (linkedNow) void refreshUnifiedBalance?.();
      return result;
    } catch (err) {
      if (operation.current !== request) return;
      if (!knownLinked.current && action === 'load' && err instanceof ApiError && err.status === 404) {
        setWallet({ status: 'disabled' });
        setError('');
        onWalletAccessChange('separate');
      } else if (knownLinked.current) {
        setError(unified ? 'อัปเดตสถานะกระเป๋า Me Coin ไม่สำเร็จ กรุณาลองอีกครั้ง' : 'อัปเดตยอดร่วมไม่สำเร็จ กำลังแสดงยอดล่าสุดที่ตรวจสอบได้');
      } else {
        if (action === 'load') onWalletAccessChange('unknown');
        setError(action === 'open' ? 'เปิดกระเป๋าทดลองไม่สำเร็จ กรุณาลองอีกครั้ง' : 'โหลดข้อมูลกระเป๋า Me Coin ไม่สำเร็จ');
      }
    } finally {
      if (operation.current === request) {
        operation.current = null;
        setPending(null);
      }
    }
  }, [onWalletAccessChange, refreshUnifiedBalance, unified]);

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
    setError('');
    setPending(null);
    onWalletAccessChange('linked');
    void refreshUnifiedBalance?.();
  }

  const disabled = wallet?.status === 'disabled';
  const ready = wallet?.status === 'ready';
  const linked = ready && wallet.linkStatus === 'linked';
  const canTopup = ready && !linked && coinEnabled && wallet.topupAvailable === true;
  const sandboxPortal = linked ? readSandboxPortalOrigin() : null;

  return <section className="panel settings-panel" aria-labelledby={titleId}>
    <div className="panel-heading me-coin-game-wallet-heading">
      <h2 id={titleId}>{unified ? 'เติมและเชื่อมกระเป๋า' : 'กระเป๋า G&G Coin'}</h2>
      {wallet && <span className="badge">{disabled ? 'รอเปิดใช้งาน' : 'Sandbox'}</span>}
    </div>
    <div className="settings-content me-coin-game-wallet">
      {disabled && <p className="muted" role="status">ระบบเติม Me Coin เข้ากระเป๋าเกมกำลังเตรียมเปิดให้บริการ</p>}
      {ready && !unified && <dl className="me-coin-game-balance" aria-live="polite">
        <dt>{linked ? 'ยอดร่วมกับ Me Coin ส่วนตัว' : 'ยอดกระเป๋าเกม Me Coin'}</dt>
        <dd><strong>{copperFormat.format(BigInt(wallet.balanceCopper))}</strong> Copper</dd>
      </dl>}
      {linked && <p className="muted" role="status">เชื่อมถาวรแล้ว หากต้องการเติมยอดร่วม ให้ใช้บัญชี Me Coin ส่วนตัวบัญชีเดียวกับที่เชื่อมไว้ในพอร์ทัลทดสอบ</p>}
      {unified && ready && !linked && <p className="muted">ใช้ G&amp;G Coin กับเกม ร้านค้า และรางวัลได้ด้วยบัญชี G&amp;G BOARD</p>}
      {sandboxPortal && <a className="button secondary small" href={new URL('/wallet/me-coins', sandboxPortal).href}
        target="_blank" rel="noopener noreferrer">เปิดกระเป๋าใน Me Coin Sandbox<ExternalLink size={16} aria-hidden="true"/></a>}
      {ready && !linked && coinEnabled && !canTopup && <p className="muted" role="status">ระบบเติมแพ็กเกจเข้ากระเป๋า G&amp;G Coin ยังไม่พร้อมใช้งาน</p>}
      {wallet?.status === 'not_created' && <p>{unified ? 'กำลังเตรียมกระเป๋า G&G Coin ของคุณ' : 'เปิดกระเป๋าทดลองด้วยบัญชี G&G BOARD ที่คุณเข้าสู่ระบบอยู่'}</p>}
      {!wallet && pending === 'load' && <div className="wallet-skeleton" aria-hidden="true" />}
      {error && !pending && <p className="form-error" role="alert">{error}</p>}
      {pending && <span className="sr-only" role="status">
        {pending === 'open' ? 'กำลังเปิดกระเป๋าทดลอง' : 'กำลังโหลดข้อมูลกระเป๋าทดลอง'}
      </span>}
      {wallet?.status === 'not_created' && !unified
        ? <button type="button" className="button primary" disabled={Boolean(pending)} onClick={() => void requestWallet('open')}>
          {pending === 'open' ? 'กำลังเปิดกระเป๋า…' : 'เปิดกระเป๋าทดลอง'}
        </button>
        : (ready || error || (unified && !disabled)) && <button type="button" className="button secondary small" disabled={Boolean(pending)} onClick={refreshBalance}>
          {pending ? 'กำลังโหลด…' : ready ? 'อัปเดตยอด' : 'โหลดใหม่'}
        </button>}
      {ready && wallet.linkStatus === 'unlinked' && <PlayerMeCoinGameWalletLink onLinked={applyLinkedWallet}
        verifyLinked={verifyLinked} disabled={Boolean(pending)} />}
      {ready && <PlayerMeCoinGameTopups memberId={memberId} initialTopupId={initialTopupId}
        available={canTopup} linked={linked} catalog={catalog} onBalanceChanged={refreshBalance} />}
    </div>
  </section>;
}
