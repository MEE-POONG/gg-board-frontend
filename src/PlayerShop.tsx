import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { Package, ShoppingBag, Wallet } from 'lucide-react';
import { api, date, key, num } from './lib';
import type { Game } from './types';
import { Coin, Dialog, Empty } from './ui';
import GamePickerButton from './GamePickerButton';
import './shop.css';

const slots = {
  dice: 'ลูกเต๋า', blocks: 'Block Drop', victory: 'Victory FX',
  'aquarium-fish': 'ปลา', 'aquarium-scene': 'ฉากตู้ปลา', 'aquarium-decor': 'ของแต่งตู้ปลา',
};
type Item = {
  id: string; name: string; description: string; slot: keyof typeof slots; games: string[]; style: string; color: string;
  coverUrl: string; festival: { id: string; name: string } | null;
};
type Product = Item & { price: number; owned: boolean; status: 'available' | 'scheduled'; startsAt: string | null; endsAt: string | null };
type ShopState = { products: Product[]; cosmetics: Item[] };
type Props = { view: 'shop' | 'bag'; games: Game[]; balance?: number; coinEnabled: boolean; unifiedWallet?: boolean; refreshPlayer: () => Promise<unknown>; onOpenWallet: () => void };
const isProduct = (item: Item | Product): item is Product => 'price' in item;
const fishSlot = 'aquarium-fish';

export default function PlayerShop({ view, games, balance, coinEnabled, unifiedWallet, refreshPlayer, onOpenWallet }: Props) {
  const [game, setGame] = useState('');
  const [category, setCategory] = useState('');
  const [festivalOnly, setFestivalOnly] = useState(false);
  const [shop, setShop] = useState<ShopState | null>(null);
  const [product, setProduct] = useState<Item | null>(null);
  const [notice, setNotice] = useState<{ message: string; error?: boolean }>();
  const [dialogError, setDialogError] = useState('');
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const purchaseKey = useRef('');
  const isBag = view === 'bag';
  const walletName = unifiedWallet ? 'G&G Coin' : 'ยอดเกมเดิม';
  const coinUnit = unifiedWallet ? 'Copper' : 'เหรียญเดิม';

  const load = useCallback(async () => {
    try {
      setShop(await api<ShopState>('/player/shop'));
    } catch (error) {
      setNotice({ message: (error as Error).message, error: true });
    }
  }, []);

  useEffect(() => {
    if (!submitting.current) void load();
  }, [load, balance]);

  useEffect(() => {
    const refresh = () => { if (!submitting.current) void load(); };
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [load]);

  async function buy(item: Product) {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setDialogError('');
    try {
      await api(`/player/shop/${encodeURIComponent(item.id)}/buy`, { price: item.price, key: purchaseKey.current });
      setProduct(null);
      const message = item.slot === fishSlot ? 'ส่งปลาเข้ากระเป๋าใน Cozy Aquarium แล้ว'
        : item.slot.startsWith('aquarium-') ? 'ซื้อแล้ว เลือกใช้ได้ใน Cozy Aquarium'
          : 'ซื้อแล้ว ดูของตกแต่งได้ในคลังไอเท็ม';
      setNotice({ message });
      await Promise.allSettled([load(), refreshPlayer()]);
    } catch (error) {
      setDialogError((error as Error).message);
      await load();
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  const items: (Item | Product)[] = (isBag ? shop?.cosmetics : shop?.products) ?? [];
  const shown = items.filter(item => (!game || item.games.includes(game)) && (!category || item.slot === category) && (!festivalOnly || !!item.festival));
  const activeProduct = product && !isBag ? shop?.products.find(row => row.id === product.id) : undefined;
  const receivedLabel = product?.slot === fishSlot ? 'ซื้อปลาแล้ว' : 'มีในคลังไอเท็มแล้ว';

  return <section className="player-shop" aria-label={isBag ? 'คลังไอเท็ม' : 'ร้านค้า'}>
    {!isBag && <div className="shop-wallet-strip panel">
      <p>ร้านค้าใช้ <strong>{walletName}</strong>{balance!==undefined&&<span>คงเหลือ {num(balance)} {coinUnit}</span>}</p>
      <button className="button secondary small" type="button" onClick={onOpenWallet}><Wallet size={16} aria-hidden="true"/>ดู{unifiedWallet ? 'ยอด G&G Coin' : walletName}</button>
    </div>}
    <div className="shop-toolbar">
      <GamePickerButton label="กรองตามเกม" title="เลือกเกม" description="เลือกเกมเพื่อดูไอเท็มที่ใช้กับเกมนั้น"
        games={games} value={game} onChange={setGame} allOption={{id:'',label:'ทุกเกม'}}/>
      <select aria-label="เทศกาล" value={festivalOnly ? 'festival' : 'all'} onChange={event => setFestivalOnly(event.target.value === 'festival')}>
        <option value="all">{isBag ? 'ไอเท็มทั้งหมด' : 'สินค้าทั้งหมด'}</option>
        <option value="festival">เฉพาะเทศกาล</option>
      </select>
      {isBag && <select aria-label="ประเภทไอเท็ม" value={category} onChange={event => setCategory(event.target.value)}>
        <option value="">ทุกประเภท</option>
        {Object.entries(slots).filter(([value])=>value!==fishSlot).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>}
    </div>
    {notice && <p className={notice.error ? 'error-banner' : 'notice'} role={notice.error ? 'alert' : 'status'}>{notice.message}{notice.error && <button className="text-button" type="button" onClick={() => { setNotice(undefined); void load(); }}>ลองอีกครั้ง</button>}</p>}
    {!coinEnabled && !isBag && <p className="notice">พักการซื้อด้วย {walletName} ชั่วคราว</p>}
    {!shop && !notice?.error && <div>
      <p className="muted" role="status">กำลังโหลดรายการ…</p>
      <div className="shop-grid" aria-hidden="true">{Array.from({length:4},(_,index)=><div key={index} className="wallet-skeleton shop-card-placeholder"/>)}</div>
    </div>}
    {shop && !shown.length && <Empty title={isBag ? 'ยังไม่มีไอเท็มในรายการนี้' : 'ยังไม่มีสินค้าตรงกับตัวกรอง'} description="ลองเปลี่ยนเกมหรือปรับตัวกรอง"/>}
    <div className="shop-grid">
      {shown.map(item => <button type="button" className="panel shop-card" key={item.id} onClick={() => {
        purchaseKey.current = key(); setDialogError(''); setProduct(item);
      }}>
        <div className="shop-art" style={{ '--item-color': item.color } as CSSProperties} aria-hidden="true">
          <img src={item.coverUrl} width={480} height={300} alt="" loading="lazy" decoding="async"/>
        </div>
        <div className="shop-card-info"><small>{slots[item.slot]}{item.festival && ` · ${item.festival.name}`}</small><strong>{item.name}</strong>
          {isProduct(item) && (item.owned ? <span>{item.slot === fishSlot ? 'ซื้อปลาแล้ว' : 'มีในคลังไอเท็ม'}</span> : item.status === 'scheduled' ? <span>เปิดขาย {item.startsAt && date(item.startsAt)}</span> : <span className="shop-coin-price"><Coin value={item.price}/> G&amp;G Coin</span>)}</div>
      </button>)}
    </div>
    {product && <Dialog title={product.name} description={product.description} onClose={() => { if (!busy) setProduct(null); }}>
      <iframe className="shop-preview" title={'ตัวอย่าง '+product.name} src={`/games/cosmetic-preview?slot=${product.slot}&style=${encodeURIComponent(product.style)}`}/>
      <p className="shop-compatibility">{games.filter(row => product.games.includes(row.id)).map(row => row.name).join(' · ')}</p>
      {product.slot === fishSlot && <p>ปลาที่ซื้อจะเข้ากระเป๋าภายใน Cozy Aquarium</p>}
      {activeProduct?.endsAt && <p>ปิดขาย {date(activeProduct.endsAt)} น. เวลาไทย</p>}
      {dialogError && <p className="error-banner" role="alert">{dialogError}</p>}
      {activeProduct ? <div className="shop-actions"><span className="shop-coin-price"><Coin value={activeProduct.price}/> {coinUnit}</span><button type="button" className="button primary"
        disabled={busy || activeProduct.owned || !coinEnabled || activeProduct.status !== 'available' || balance===undefined || balance < activeProduct.price}
        onClick={() => void buy(activeProduct)}>
        <ShoppingBag size={17}/>{activeProduct.owned ? receivedLabel : activeProduct.status === 'scheduled' ? 'ยังไม่เปิดขาย' : !coinEnabled ? 'พักการซื้อ' : balance===undefined ? 'กำลังโหลดยอด' : balance < activeProduct.price ? `${walletName} ไม่พอ` : product.slot === fishSlot ? 'ซื้อปลา' : 'ซื้อของตกแต่ง'}</button></div>
        : <p><Package size={17}/> {isBag ? 'เลือกใช้จากเมนูของเกมที่รองรับ' : 'รายการนี้ออกจากร้านแล้ว'}</p>}
    </Dialog>}
  </section>;
}
