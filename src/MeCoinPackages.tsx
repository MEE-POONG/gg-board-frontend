import { useCallback, useEffect, useId, useState, type ReactNode } from 'react';
import { api } from './lib';

export type MeCoinPackage = { code: string; name: string; coinCopper: string; bonusCopper: string; priceSatang: string };
export type WalletConnection = {state:'unavailable'|'available'|'linked'; origin?:string};
type MeCoinCatalog = {
  catalogStatus: 'ready' | 'unavailable';
  packages: MeCoinPackage[];
  promptpay: boolean;
  card: boolean;
  linked?: boolean;
  connection?: WalletConnection;
  mode?: 'test' | 'live' | null;
  simulationAvailable?: boolean;
};

export type MeCoinQuote = { packageCode: string; priceSatang: string; grantedCopper: string };
export const copperFormat = new Intl.NumberFormat('th-TH');
const previewCount = 3;

function packageCopper(pack: MeCoinPackage) {
  return BigInt(pack.coinCopper) + BigInt(pack.bonusCopper);
}

export function quoteMeCoinPackage(pack: MeCoinPackage): MeCoinQuote {
  return { packageCode: pack.code, priceSatang: pack.priceSatang, grantedCopper: packageCopper(pack).toString() };
}

export function formatMeCoinPrice(value: string) {
  const satang = BigInt(value);
  return `฿${copperFormat.format(satang / 100n)}.${String(satang % 100n).padStart(2, '0')}`;
}

function packageBaseRate(pack: MeCoinPackage) {
  const price = BigInt(pack.priceSatang);
  const hundredths = (BigInt(pack.coinCopper) * 10_000n + price / 2n) / price;
  const fraction = String(hundredths % 100n).padStart(2, '0').replace(/0+$/, '');
  return copperFormat.format(hundredths / 100n) + (fraction ? `.${fraction}` : '');
}

export function useMeCoinCatalog() {
  const [data, setData] = useState<MeCoinCatalog | null>(null);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    void api<MeCoinCatalog>('/player/me-coin/payment-options').then(result => {
      if (active) setData(result);
    }).catch(() => {
      if (active) setFailed(true);
    });
    return () => { active = false; };
  }, [revision]);

  const refresh = useCallback(() => {
    setFailed(false);
    setRevision(value => value + 1);
  }, []);

  return { data, failed, refresh };
}

export type MeCoinCatalogView = ReturnType<typeof useMeCoinCatalog>;

export function MeCoinPackages({ catalog, legend, recipient, disabled, onSubmit, onSelect, actions }: {
  catalog: MeCoinCatalogView;
  legend: string;
  recipient?: string;
  disabled: boolean;
  onSubmit?: (pack: MeCoinPackage) => void;
  onSelect: () => void;
  actions: (pack: MeCoinPackage | undefined) => ReactNode;
}) {
  const [showAll, setShowAll] = useState(false);
  const [selectedCode, setSelectedCode] = useState('');
  const listId = useId();
  const data = catalog.data;

  if (catalog.failed || data?.catalogStatus === 'unavailable') return <div className="me-coin-actions">
    <p className="muted" role="status">โหลดแพ็กเกจ Me Coin ไม่สำเร็จ</p>
    <button className="button secondary small" type="button" onClick={catalog.refresh}>โหลดใหม่</button>
  </div>;
  if (!data) return <>
    <p className="muted" role="status">กำลังโหลดแพ็กเกจ Me Coin…</p>
    <div className="me-coin-package-list" aria-hidden="true">
      {Array.from({ length: previewCount }, (_, index) => <span key={index} className="me-coin-package-placeholder" />)}
    </div>
  </>;
  if (!data.packages.length) return <p className="muted" role="status">ยังไม่มีแพ็กเกจให้แสดง</p>;

  const selected = data.packages.find(pack => pack.code === selectedCode);
  const packages = showAll ? data.packages : data.packages.filter((pack, index) => index < previewCount || pack === selected);

  return <form className="me-coin-package-form" onSubmit={event => {
    event.preventDefault();
    if (!disabled && selected) onSubmit?.(selected);
  }}>
    <fieldset className="me-coin-package-options" disabled={disabled}>
      <legend>{legend}</legend>
      <ul id={listId} className="me-coin-package-list">
        {packages.map((pack, index) => {
          const bonus = BigInt(pack.bonusCopper);
          return <li key={pack.code}>
            <label className="me-coin-package me-coin-package-choice" data-tint={index%3}>
              <input type="radio" name="meCoinPackage" value={pack.code} checked={selected === pack}
                onChange={() => { setSelectedCode(pack.code); onSelect(); }} />
              <span className="wallet-package-description">
                <strong className="wallet-package-amount">{copperFormat.format(packageCopper(pack))} <small>Copper</small></strong>
                <span className="wallet-package-name">{pack.name}{bonus > 0n && ` · โบนัส ${copperFormat.format(bonus)} Copper`}</span>
              </span>
              <strong className="wallet-package-price">{formatMeCoinPrice(pack.priceSatang)}</strong>
            </label>
          </li>;
        })}
      </ul>
    </fieldset>
    {data.packages.length > previewCount && <button type="button" className="button secondary" aria-expanded={showAll}
      aria-controls={listId} onClick={() => setShowAll(value => !value)}>{showAll ? 'แสดงน้อยลง' : `ดูทั้ง ${data.packages.length} แพ็กเกจ`}</button>}
    {selected && <div className="me-coin-package-summary" aria-live="polite">
      <strong>{selected.name}</strong>
      <dl>
        {recipient && <div><dt>กระเป๋าที่รับเหรียญ</dt><dd>{recipient}</dd></div>}
        <div><dt>ยอดชำระ</dt><dd>{formatMeCoinPrice(selected.priceSatang)}</dd></div>
        <div><dt>โบนัส</dt><dd>{copperFormat.format(BigInt(selected.bonusCopper))} Copper</dd></div>
        <div><dt>ได้รับทั้งหมด</dt><dd>{copperFormat.format(packageCopper(selected))} Copper</dd></div>
      </dl>
      <small>฿1 เท่ากับ {packageBaseRate(selected)} Copper ก่อนโบนัส</small>
    </div>}
    {actions(selected)}
  </form>;
}
