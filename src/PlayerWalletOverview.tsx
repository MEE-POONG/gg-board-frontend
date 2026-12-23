import { useEffect, useState } from 'react';
import { Coins, Wallet } from 'lucide-react';
import type { Ledger, MemberEconomy } from './types';
import PlayerWallet from './PlayerWallet';
import PlayerMeCoinGameWallet from './PlayerMeCoinGameWallet';
import PlayerMeCoinWallet from './PlayerMeCoinWallet';
import { useMeCoinCatalog } from './MeCoinPackages';

export type WalletKind = 'gg-coin' | 'me-coin';

type WalletData = { economy: MemberEconomy; balance: number; ledger?: Ledger[] };

function OpenedMeCoinWallet({ memberId, initialOrderId, initialGameTopupId }: {
  memberId: string;
  initialOrderId: string | null;
  initialGameTopupId: string | null;
}) {
  const catalog = useMeCoinCatalog();
  return <div className="wallet-page">
    <PlayerMeCoinGameWallet memberId={memberId} initialTopupId={initialGameTopupId} catalog={catalog}/>
    <PlayerMeCoinWallet memberId={memberId} initialOrderId={initialOrderId} catalog={catalog}/>
  </div>;
}

export default function PlayerWalletOverview({ memberId, kind, onKind, initialOrderId, initialGameTopupId, data, loadError, refresh }: {
  memberId: string;
  kind: WalletKind;
  onKind: (kind: WalletKind) => void;
  initialOrderId: string | null;
  initialGameTopupId: string | null;
  data: WalletData | null;
  loadError: string;
  refresh: () => Promise<void>;
}) {
  const [openedMeCoin, setOpenedMeCoin] = useState(kind === 'me-coin');
  useEffect(() => {
    if (kind === 'me-coin') setOpenedMeCoin(true);
  }, [kind]);

  return <div className="wallet-page">
    <nav className="wallet-kind-switch" aria-label="เลือกกระเป๋า">
      <button type="button" aria-pressed={kind==='me-coin'} aria-controls="player-me-coin-wallet"
        onClick={()=>onKind('me-coin')}>
        <Wallet size={20} aria-hidden="true"/>
        <span><strong>Me Coin</strong><small>กระเป๋าเกมและแพ็กเกจเติมเหรียญ</small></span>
      </button>
      <button type="button" aria-pressed={kind==='gg-coin'} aria-controls="player-gg-wallet"
        onClick={()=>onKind('gg-coin')}>
        <Coins size={20} aria-hidden="true"/>
        <span><strong>G&amp;G Coin</strong><small>ยอดเกมและประวัติรายการเดิม</small></span>
      </button>
    </nav>
    <div id="player-me-coin-wallet" hidden={kind!=='me-coin'}>
      {(kind==='me-coin' || openedMeCoin)&&<OpenedMeCoinWallet memberId={memberId} initialOrderId={initialOrderId} initialGameTopupId={initialGameTopupId}/>}
    </div>
    <div id="player-gg-wallet" hidden={kind!=='gg-coin'}>
      {data ? <PlayerWallet {...data} refresh={refresh} active={kind==='gg-coin'}/> : loadError ? (
        <section className="panel settings-content wallet-load-error">
          <p role="alert">โหลดกระเป๋า G&amp;G Coin ไม่สำเร็จ</p>
          <button type="button" className="button secondary" onClick={()=>void refresh()}>โหลดใหม่</button>
        </section>
      ) : <section className="panel settings-content wallet-loading">
        <p role="status" className="muted">กำลังโหลดกระเป๋า G&amp;G Coin…</p>
        <div className="wallet-skeleton wallet-skeleton-balance" aria-hidden="true"/>
        <div className="wallet-skeleton" aria-hidden="true"/>
      </section>}
    </div>
  </div>;
}
