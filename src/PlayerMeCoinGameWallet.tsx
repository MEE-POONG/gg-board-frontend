import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { api, ApiError } from './lib';
import { copperFormat, type MeCoinCatalogView } from './MeCoinPackages';
import PlayerMeCoinGameTopups from './PlayerMeCoinGameTopups';

type GameWallet = { status: 'disabled' | 'not_created' } | { status: 'ready'; balanceCopper: string; topupAvailable?: boolean };
type WalletAction = 'load' | 'open';

const walletPath = '/player/me-coin/game-wallet';

export default function PlayerMeCoinGameWallet({ memberId, initialTopupId, catalog }: {
  memberId: string;
  initialTopupId: string | null;
  catalog: MeCoinCatalogView;
}) {
  const [wallet, setWallet] = useState<GameWallet | null>(null);
  const [pending, setPending] = useState<WalletAction | null>('load');
  const [error, setError] = useState('');
  const operation = useRef<{ action: WalletAction } | null>(null);
  const titleId = useId();

  const requestWallet = useCallback(async (action: WalletAction, reloadAfterTopup = false) => {
    if (operation.current && (!reloadAfterTopup || operation.current.action !== 'load')) return;
    const request = { action };
    operation.current = request;
    setPending(action);

    try {
      const result = await api<GameWallet>(walletPath, action === 'open' ? {} : undefined);
      if (operation.current !== request) return;
      if (result?.status === 'ready') {
        if (typeof result.balanceCopper !== 'string' || !/^\d+$/.test(result.balanceCopper)) throw new Error();
      } else if (action === 'open' || (result?.status !== 'disabled' && result?.status !== 'not_created')) {
        throw new Error();
      }
      setWallet(result);
      setError('');
    } catch (err) {
      if (operation.current !== request) return;
      if (action === 'load' && err instanceof ApiError && err.status === 404) {
        setWallet({ status: 'disabled' });
        setError('');
      } else {
        setError(action === 'open' ? 'เปิดกระเป๋าทดลองไม่สำเร็จ กรุณาลองอีกครั้ง' : 'โหลดข้อมูลกระเป๋าทดลองไม่สำเร็จ');
      }
    } finally {
      if (operation.current === request) {
        operation.current = null;
        setPending(null);
      }
    }
  }, []);

  useEffect(() => {
    void requestWallet('load');
    return () => { operation.current = null; };
  }, [requestWallet]);
  const refreshBalance = useCallback(() => { void requestWallet('load', true); }, [requestWallet]);

  const disabled = wallet?.status === 'disabled';
  const ready = wallet?.status === 'ready';
  const canTopup = ready && wallet.topupAvailable === true;

  return <section className="panel settings-panel" aria-labelledby={titleId}>
    <div className="panel-heading me-coin-game-wallet-heading">
      <h2 id={titleId}>กระเป๋า Me Coin สำหรับเกม</h2>
      {wallet && <span className="badge">{disabled ? 'รอเปิดใช้งาน' : 'Sandbox'}</span>}
    </div>
    <div className="settings-content me-coin-game-wallet">
      {disabled && <p className="muted" role="status">ระบบเติม Me Coin เข้ากระเป๋าเกมกำลังเตรียมเปิดให้บริการ</p>}
      {ready && <dl className="me-coin-game-balance" aria-live="polite">
        <dt>ยอดกระเป๋าทดลอง</dt>
        <dd><strong>{copperFormat.format(BigInt(wallet.balanceCopper))}</strong> Copper</dd>
      </dl>}
      {ready && !canTopup && <p className="muted" role="status">เปิดกระเป๋าทดลองแล้ว ระบบเติมเข้ากระเป๋าเกมยังไม่พร้อมใช้งาน</p>}
      {wallet?.status === 'not_created' && <p>เปิดกระเป๋าทดลองด้วยบัญชี G&amp;G BOARD ที่คุณเข้าสู่ระบบอยู่</p>}
      {!wallet && pending === 'load' && <div className="wallet-skeleton" aria-hidden="true" />}
      {error && !pending && <p className="form-error" role="alert">{error}</p>}
      {pending && <span className="sr-only" role="status">
        {pending === 'open' ? 'กำลังเปิดกระเป๋าทดลอง' : 'กำลังโหลดข้อมูลกระเป๋าทดลอง'}
      </span>}
      {wallet?.status === 'not_created'
        ? <button type="button" className="button primary" disabled={Boolean(pending)} onClick={() => void requestWallet('open')}>
          {pending === 'open' ? 'กำลังเปิดกระเป๋า…' : 'เปิดกระเป๋าทดลอง'}
        </button>
        : (ready || error) && <button type="button" className="button secondary small" disabled={Boolean(pending)} onClick={() => void requestWallet('load')}>
          {pending ? 'กำลังโหลด…' : wallet?.status === 'ready' ? 'อัปเดตยอด' : 'โหลดใหม่'}
        </button>}
      {ready && <PlayerMeCoinGameTopups memberId={memberId} initialTopupId={initialTopupId}
        available={canTopup} catalog={catalog} onBalanceChanged={refreshBalance} />}
    </div>
  </section>;
}
