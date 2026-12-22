import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { Fish, Package, ShoppingBag, Store } from 'lucide-react';
import { api, date, key } from './lib';
import type { Game } from './types';
import { Coin, Dialog, Empty } from './ui';
import GamePickerButton from './GamePickerButton';
import './shop.css';

type Slot = 'dice' | 'blocks' | 'victory';
type Item = {
  id: string; name: string; description: string; slot: Slot; games: string[]; style: string; color: string;
  coverUrl: string; festival: { id: string; name: string } | null;
};
type Product = Item & { price: number; owned: boolean; status: 'available' | 'scheduled'; startsAt: string | null; endsAt: string | null };
type FishItem = { id: string; name: string; species: string; image: string; rank: string; sex: string; growth: number };
type Listing = FishItem & { price: number; sellerName: string; mine: boolean };
type ShopState = { products: Product[]; cosmetics: Item[] };
type MarketState = { listings: Listing[]; bag: FishItem[]; usedSlots: number; totalSlots: number; tanks: { id: number; name: string; free: number }[] };
type Props = { view: 'shop' | 'bag'; games: Game[]; balance: number; coinEnabled: boolean; refreshPlayer: () => Promise<unknown> };
const slots: Record<Slot, string> = { dice: 'ลูกเต๋า', blocks: 'Block Drop', victory: 'Victory FX' };
const aquarium = 'g-aquarium';
const isProduct = (item: Item | Product): item is Product => 'price' in item;
const isListing = (item: FishItem | Listing): item is Listing => 'price' in item;

function ItemArt({ item }: { item: Item }) {
  const style = { '--item-color': item.color } as CSSProperties;
  return <div className="shop-art" style={style} aria-hidden="true">
    <img src={item.coverUrl} width={480} height={300} alt="" loading="lazy" decoding="async"/>
  </div>;
}

function FishArt({ fish }: { fish: FishItem }) {
  return <div className="shop-fish-art"><img src={fish.image} alt="" loading="lazy"/></div>;
}

export default function PlayerShop({ view, games, balance, coinEnabled, refreshPlayer }: Props) {
  const [marketView, setMarketView] = useState(false);
  const [mine, setMine] = useState(false);
  const [game, setGame] = useState('');
  const [category, setCategory] = useState('');
  const [festivalOnly, setFestivalOnly] = useState(false);
  const [shop, setShop] = useState<ShopState | null>(null);
  const [market, setMarket] = useState<MarketState | null>(null);
  const [product, setProduct] = useState<Item | Product | null>(null);
  const [fish, setFish] = useState<FishItem | Listing | null>(null);
  const [notice, setNotice] = useState<{ message: string; error?: boolean }>();
  const [dialogError, setDialogError] = useState('');
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const purchaseKey = useRef('');
  const isBag = view === 'bag';
  const showingMarket = !isBag && marketView;

  const load = useCallback(async () => {
    const results = await Promise.allSettled([
      api<ShopState>('/player/shop'), api<MarketState>('/player/aquarium-market'),
    ]);
    if (results[0].status === 'fulfilled') setShop(results[0].value);
    if (results[1].status === 'fulfilled') setMarket(results[1].value);
    const failed = results.find(result => result.status === 'rejected');
    if (failed?.status === 'rejected') setNotice({ message: (failed.reason as Error).message, error: true });
  }, []);

  useEffect(() => {
    if (!submitting.current) void load();
  }, [load, balance]);

  useEffect(() => {
    const refresh = () => { if (!submitting.current) void load(); };
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [load]);

  const openProduct = (item: Item | Product) => {
    purchaseKey.current = key();
    setDialogError('');
    setProduct(item);
  };
  const openFish = (item: FishItem | Listing) => {
    setDialogError('');
    setFish(item);
  };

  async function mutate(task: () => Promise<unknown>, done: (result: unknown) => string) {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setDialogError('');
    try {
      const result = await task();
      setProduct(null);
      setFish(null);
      setNotice({ message: done(result) });
      await Promise.allSettled([load(), refreshPlayer()]);
    } catch (error) {
      setDialogError((error as Error).message);
      await load();
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  const items = (isBag ? shop?.cosmetics : shop?.products) ?? [];
  const shown = items.filter(item => (!game || item.games.includes(game)) && (!category || item.slot === category) && (!festivalOnly || !!item.festival));
  const listings = market?.listings.filter(row => !mine || row.mine) ?? [];
  const bagFish = isBag && !festivalOnly && (!game || game === aquarium) && (!category || category === 'fish') ? market?.bag ?? [] : [];
  const filterGames = games.filter(row => items.some(item => item.games.includes(row.id)) || (isBag && row.id === aquarium));
  const activeProduct = product && isProduct(product) ? shop?.products.find(row => row.id === product.id) : undefined;
  const activeListing = fish && isListing(fish) ? market?.listings.find(row => row.id === fish.id) : undefined;
  const loading = showingMarket ? !market : !shop || (isBag && !market);

  return <section className="player-shop" aria-label={isBag ? 'กระเป๋า' : 'ร้านค้า'}>
    {!isBag && <div className="shop-switch" role="group" aria-label="เลือกร้านค้า">
      <button type="button" aria-pressed={!marketView} onClick={() => setMarketView(false)}><Store size={18}/>ร้านค้าระบบ</button>
      <button type="button" aria-pressed={marketView} onClick={() => { setMarketView(true); void load(); }}><Fish size={18}/>ตลาดผู้เล่น</button>
    </div>}
    <div className="shop-toolbar">
      {showingMarket ? <>
        <div><h2>Cozy Aquarium</h2><p>{market ? `ลงขายอยู่ ${market.usedSlots}/${market.totalSlots} ช่อง` : 'ตลาดปลา'} · ลงประกาศจากในเกม</p></div>
        <button type="button" className="button secondary" aria-pressed={mine} onClick={() => setMine(!mine)}>{mine ? 'ดูปลาทั้งหมด' : 'ประกาศของฉัน'}</button>
      </> : <>
        <GamePickerButton label="กรองตามเกม" title="เลือกเกม" description="เลือกเกมเพื่อดูไอเท็มที่ใช้กับเกมนั้น"
          games={filterGames} value={game} onChange={setGame} allOption={{id:'',label:'ทุกเกม'}}/>
        <select aria-label="เทศกาล" value={festivalOnly ? 'festival' : 'all'} onChange={event => setFestivalOnly(event.target.value === 'festival')}>
          <option value="all">{isBag ? 'ไอเท็มทั้งหมด' : 'สินค้าทั้งหมด'}</option>
          <option value="festival">เฉพาะเทศกาล</option>
        </select>
        {isBag && <select aria-label="ประเภทไอเท็ม" value={category} onChange={event => setCategory(event.target.value)}>
          <option value="">ทุกประเภท</option>
          {Object.entries(slots).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          <option value="fish">ปลา</option>
        </select>}
      </>}
    </div>
    {notice && <p className={notice.error ? 'error-banner' : 'notice'} role={notice.error ? 'alert' : 'status'}>{notice.message}{notice.error && <button className="text-button" type="button" onClick={() => { setNotice(undefined); void load(); }}>ลองอีกครั้ง</button>}</p>}
    {!coinEnabled && !isBag && <p className="notice">พักการซื้อด้วย Coin ชั่วคราว</p>}
    {loading && !notice?.error && <p className="muted" role="status">กำลังโหลดรายการ…</p>}
    {!loading && !(showingMarket ? listings.length : shown.length || bagFish.length) && <Empty
      title={showingMarket ? 'ยังไม่มีปลาลงขาย' : isBag ? 'ยังไม่มีไอเท็มในรายการนี้' : 'ยังไม่มีสินค้าสำหรับเกมนี้'}
      description={showingMarket ? 'ลงขายปลาได้จากเมนูขายปลาใน Cozy Aquarium' : 'ลองเปลี่ยนเกมหรือปรับตัวกรอง'}/>}
    <div className="shop-grid">
      {!showingMarket && shown.map(item => <button type="button" className="panel shop-card" key={item.id} onClick={() => openProduct(item)}>
        <ItemArt item={item}/><div className="shop-card-info"><small>{slots[item.slot]}{item.festival && ` · ${item.festival.name}`}</small><strong>{item.name}</strong>
          {!isBag && isProduct(item) && (item.owned ? <span>มีในกระเป๋า</span> : item.status === 'scheduled' ? <span>เปิดขาย {item.startsAt && date(item.startsAt)}</span> : <Coin value={item.price}/>)}</div>
      </button>)}
      {[...(showingMarket ? listings : []), ...bagFish].map(item => <button type="button" className="panel shop-card" key={item.id} onClick={() => openFish(item)}>
        <FishArt fish={item}/><div className="shop-card-info"><small>{item.rank}{item.species!==item.name && ` · ${item.species}`}</small><strong>{item.name}</strong>
          {isListing(item) ? <><Coin value={item.price}/><span>{item.mine ? 'ประกาศของคุณ' : item.sellerName}</span></> : <span>เลือกตู้ที่จะนำลง</span>}</div>
      </button>)}
    </div>
    {product && <Dialog title={product.name} description={product.description} onClose={() => { if (!busy) setProduct(null); }}>
      <iframe className="shop-preview" title={'ตัวอย่าง '+product.name} src={`/games/cosmetic-preview?slot=${product.slot}&style=${encodeURIComponent(product.style)}`}/>
      <p className="shop-compatibility">{games.filter(row => product.games.includes(row.id)).map(row => row.name).join(' · ')}</p>
      {activeProduct?.endsAt && <p>ปิดขาย {date(activeProduct.endsAt)} น. เวลาไทย</p>}
      {dialogError && <p className="error-banner" role="alert">{dialogError}</p>}
      {activeProduct ? <div className="shop-actions"><Coin value={activeProduct.price}/><button type="button" className="button primary"
        disabled={busy || activeProduct.owned || !coinEnabled || activeProduct.status !== 'available' || balance < activeProduct.price}
        onClick={() => void mutate(() => api(`/player/shop/${encodeURIComponent(activeProduct.id)}/buy`, { price: activeProduct.price, key: purchaseKey.current }), () => 'ซื้อแล้ว ดูของตกแต่งได้ในกระเป๋า')}>
        <ShoppingBag size={17}/>{activeProduct.owned ? 'มีในกระเป๋าแล้ว' : activeProduct.status === 'scheduled' ? 'ยังไม่เปิดขาย' : balance < activeProduct.price ? 'Coin ไม่เพียงพอ' : 'ซื้อของตกแต่ง'}</button></div>
        : <p><Package size={17}/> {isBag ? 'เลือกใส่ของตกแต่งได้จากเมนูของเกมที่รองรับ' : 'รายการนี้ออกจากร้านแล้ว'}</p>}
    </Dialog>}
    {fish && <Dialog title={fish.name} description={`${fish.species!==fish.name ? fish.species+' · ' : ''}${fish.rank} · ${fish.sex === 'female' ? 'เพศเมีย' : 'เพศผู้'} · เติบโต ${fish.growth}%`}
      onClose={() => { if (!busy) setFish(null); }}>
      <FishArt fish={fish}/>
      {dialogError && <p className="error-banner" role="alert">{dialogError}</p>}
      {isBag ? <div className="shop-tanks">
        <h3>เลือกตู้ปลา</h3>
        {!market?.tanks.length && <p>เปิด Cozy Aquarium เพื่อสร้างตู้ปลาก่อน ปลาจะรออยู่ในกระเป๋า</p>}
        {market?.tanks.map(tank => <button type="button" className="button secondary" key={tank.id} disabled={busy || !tank.free}
          onClick={() => void mutate(() => api(`/player/aquarium-market/${encodeURIComponent(fish.id)}/place`, { tankId: tank.id }), () => `นำปลาลง${tank.name} แล้ว`)}>
          <span>{tank.name}</span><small>{tank.free ? `ว่าง ${tank.free} ที่` : 'ตู้เต็ม'}</small>
        </button>)}
        {!!market?.tanks.length && market.tanks.every(tank => !tank.free) && <p role="status">ทุกตู้เต็ม ปลาจะรออยู่ในกระเป๋า</p>}
      </div> : activeListing ? <div className="shop-actions"><Coin value={activeListing.price}/><button type="button" className="button primary"
        disabled={busy || (!activeListing.mine && (!coinEnabled || balance < activeListing.price))}
        onClick={() => void mutate(() => api(`/player/aquarium-market/${encodeURIComponent(fish.id)}/${activeListing.mine ? 'cancel' : 'buy'}`, { price: activeListing.price }), result =>
          activeListing.mine ? ((result as { destination: string }).destination === 'tank' ? 'ถอนประกาศและคืนปลาเข้าตู้เดิมแล้ว' : 'ถอนประกาศแล้ว ปลารออยู่ในกระเป๋า') : 'ซื้อปลาแล้ว เลือกตู้ได้จากกระเป๋า')}>
        {activeListing.mine ? 'ถอนประกาศ' : balance < activeListing.price ? 'Coin ไม่เพียงพอ' : 'ซื้อปลาเข้ากระเป๋า'}</button></div>
        : <p>ปลาตัวนี้ออกจากตลาดแล้ว</p>}
    </Dialog>}
  </section>;
}
