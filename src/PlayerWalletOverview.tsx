import type { Ledger, MemberEconomy } from './types';
import PlayerWallet from './PlayerWallet';

export type WalletSource = 'legacy' | 'me-coin';

type WalletData = { economy: MemberEconomy; balance: number; ledger?: Ledger[]; walletSource?: WalletSource };

export default function PlayerWalletOverview({ data, loadError, refresh, memberId }: {
  data: WalletData | null;
  loadError: string;
  refresh: () => Promise<void>;
  memberId: string;
}) {
  if (!data) return loadError ? (
    <section className="panel settings-content wallet-load-error">
      <p role="alert">โหลดยอดกระเป๋าไม่สำเร็จ</p>
      <button type="button" className="button secondary" onClick={()=>void refresh()}>โหลดใหม่</button>
    </section>
  ) : (
    <section className="panel settings-content wallet-loading">
      <p role="status" className="muted">กำลังโหลดยอดกระเป๋า…</p>
      <div className="wallet-skeleton wallet-skeleton-balance" aria-hidden="true"/>
      <div className="wallet-skeleton wallet-skeleton-balance" aria-hidden="true"/>
    </section>
  );

  return <PlayerWallet {...data} memberId={memberId} refresh={refresh} unified={data.walletSource==='me-coin'} loadError={loadError}/>;
}
