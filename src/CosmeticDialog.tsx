import { useEffect, useId, useRef, useState } from 'react';
import { ArrowLeft, Axe, Check, ChevronRight, Clock3, Crown, Crosshair, Disc, Fish, Flame, Footprints, Grid2X2, Layers, MapPin, MoveUpRight, Search, Shield, Shirt, Skull, Sparkles, Swords, Target, Trophy, Palette, X } from 'lucide-react';
import { api } from './lib';
import type { Room } from './types';

type Category = {
  slot: string;
  label: string;
  value: string;
  choices: { id: string; name: string; preview?: string }[];
};
type Menu = { immediate: boolean; categories: Category[] };

type Choice = Category['choices'][number];
const styles: Record<string, [string, string, string]> = {
  classic: ['#ffffff','#ccd6e6','#223048'], obsidian: ['#413954','#110f21','#ffce6a'],
  emerald: ['#42e7b9','#005438','#ffe178'], inferno: ['#fb6028','#4c0c13','#ffed9e'],
  celestial: ['#9471ff','#24155d','#92f8ff'], neon: ['#fd68e1','#6016d3','#96ffff'],
  planet: ['#ffd283','#ad3c50','#ffdbae'], crystal: ['#a3faff','#265bd6','#fff'],
  modern: ['#60edff','#1666c9','#abffff'], gameboy: ['#afc88a','#45613c','#d2e9b3'],
  arcade: ['#fccc6b','#b04a13','#fff'], flat: ['#26b69f','#26b69f','#99f5ee'],
  solar: ['#ffd58e','#b5680b','#fff'], violet: ['#c69bff','#6031b1','#fff'], jade: ['#71e5ce','#096b59','#fff'],
};

function Preview({slot, choice}: {slot: string; choice: Choice}) {
  const uid = useId().replace(/:/g, '');
  const [light,dark,ink] = styles[choice.id] ?? styles.classic;
  const [broken,setBroken] = useState<string>();
  if (choice.preview && /^\/(?!\/)/.test(choice.preview) && broken !== choice.preview)
    return <img className="look-art" src={choice.preview} alt="" onError={()=>setBroken(choice.preview)}/>;
  const Icon = ({victory:Trophy, deck:Layers, chess:Crown, makruk:Crown, caps:Disc, kill:Skull,
    axe:Axe, bow:Crosshair, arrow:MoveUpRight, rod:Fish, torch:Flame, armor:Shield, outfit:Shirt, cloak:Shirt,
    squares:Grid2X2, grid:Grid2X2, token:MapPin, disc:Disc, dart:Target, move:Footprints, capture:Swords} as Record<string, typeof Trophy>)[slot] ?? Sparkles;
  const fill = 'url(#'+uid+')';
  return <svg className="look-art" viewBox="0 0 84 84" aria-hidden="true">
    <defs><linearGradient id={uid} x2=".8" y2="1"><stop stopColor={light}/><stop offset="1" stopColor={dark}/></linearGradient></defs>
    {slot === 'dice' ? <g transform="rotate(-12 42 42)">
      <rect x="12" y="15" width="60" height="60" rx="14" fill={dark}/>
      <rect x="12" y="10" width="60" height="59" rx="14" fill={fill} stroke={ink} strokeWidth="2"/>
      {[[26,24],[58,24],[42,40],[26,56],[58,56]].map(([x,y])=><circle key={x+'-'+y} cx={x} cy={y} r="5" fill={ink}/>)}
    </g> : slot === 'blocks' ? [[9,41],[31,41],[53,41],[31,19]].map(([x,y])=>
      <rect key={x+'-'+y} x={x} y={y} width="20" height="20" rx={choice.id==='modern'?4:1} fill={fill} stroke={ink}/>)
    : slot === 'gems' ? choice.id==='planet'? <><circle cx="42" cy="42" r="26" fill={fill}/><ellipse cx="42" cy="42" rx="39" ry="9" fill="none" stroke={ink} strokeWidth="4" transform="rotate(-25 42 42)"/></>
    : <g fill={fill} stroke={ink} strokeWidth="2"><path d="M7 32 23 14H61L77 32 42 73Z"/><path d="M7 32H77M23 14 42 73 61 14M29 32 42 14 55 32" fill="none"/></g>
    : <Icon x="12" y="12" width="60" height="60" stroke={choice.id==='standard'?'currentColor':light} strokeWidth={1.6}/>}
  </svg>;
}

export default function CosmeticDialog({gameId, title, room, memberId, onClose}: {
  gameId: string;
  title: string;
  room: Room | null;
  memberId: string | null;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [slot,setSlot] = useState('');
  const [query,setQuery] = useState('');
  const opener = useRef<HTMLButtonElement>(null);
  const picker = useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if (slot) picker.current?.querySelector<HTMLElement>('input,button')?.focus();
    else opener.current?.focus({preventScroll:true});
  },[slot]);
  const [menu, setMenu] = useState<Menu>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [saved, setSaved] = useState('');
  const path = '/player/cosmetics/' + encodeURIComponent(gameId);
  const seat = room?.matchPlayerIds?.indexOf(memberId ?? '') ?? -1;
  const locked = room?.status === 'playing' && seat >= 0 && !menu?.immediate;
  const current = room?.cosmetics?.[seat];

  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  useEffect(() => {
    let alive = true;
    setError('');
    api<Menu>(path).then(data => { if (alive) setMenu(data); })
      .catch(() => { if (alive) setError('โหลดของตกแต่งไม่สำเร็จ'); });
    return () => { alive = false; };
  }, [path, reload]);

  async function select(category: Category, id: string) {
    if (busy || category.value === id) return;
    setBusy(true);
    setSaved('');
    setError('');
    try {
      const data = await api<Menu>(path, { slot: category.slot, id }, 'PUT');
      setMenu(data);
      setSaved(category.slot);
      setSlot(''); setQuery('');
    } catch {
      setError('บันทึกไม่สำเร็จ ยังใช้ค่าเดิมอยู่ กรุณาเลือกอีกครั้ง');
    } finally {
      setBusy(false);
    }
  }

  const activeId = (item: Category) => locked ? current?.[item.slot] ?? item.choices[0].id : item.value;
  const pending = menu?.categories.some(c => activeId(c) !== c.value);
  const category = menu?.categories.find(item => item.slot === slot);
  const filtered = category?.choices.filter(c=>c.name.toLowerCase().includes(query.trim().toLowerCase())) ?? [];
  function back() {
    if (busy) return;
    if (category) { setSlot(''); setQuery(''); setError(''); }
    else onClose();
  }
  return (
    <dialog ref={ref} className={'cosmetic-dialog'+(category?' is-catalog':'')} aria-labelledby="cosmetic-heading"
      onCancel={event => { event.preventDefault(); back(); }}
      onClick={event => { if (event.target === event.currentTarget) back(); }}>
      <div className="cosmetic-content">
        <header>
          {category ? <button type="button" aria-label="กลับไปที่หมวด" onClick={back}><ArrowLeft/></button> : <Palette size={23}/>}
          <div><h2 id="cosmetic-heading">{category?.label ?? 'ของตกแต่ง'}</h2><small>{title}</small></div>
          <button type="button" aria-label="ปิดของตกแต่ง" disabled={busy} onClick={onClose}><X size={20}/></button>
        </header>
        <div className="cosmetic-scroll" hidden={!!category}>
          {!menu && !error && <p role="status">กำลังโหลดของตกแต่ง…</p>}
          {menu?.categories.map(item => {
            const active = item.choices.find(c=>c.id===activeId(item)) ?? item.choices[0];
            const next = item.choices.find(c=>c.id===item.value && c.id!==active.id);
            return <section key={item.slot} aria-label={item.label}>
              <h3>{item.label}</h3>
              <div className="cosmetic-options">
                <button type="button" data-active="true" onClick={event=>{
                  opener.current=event.currentTarget;
                  setSlot(item.slot); setSaved(''); setError('');
                }}>
                  <Preview slot={item.slot} choice={active}/>
                  <span>{active.name}{next && <em>เกมถัดไป · {next.name}</em>}</span>
                  <small><Check size={14}/>ใช้งานอยู่</small><ChevronRight size={17}/>
                </button>
              </div>
            </section>;
          })}
        </div>
        {category && <div className="game-picker-modal" ref={picker}>
          {category.choices.length>1 && <label className="search-box game-picker-search">
            <Search size={18}/><input type="search" aria-label="ค้นหาของตกแต่ง" value={query} placeholder="ค้นหาของตกแต่ง" onChange={e=>setQuery(e.target.value)}/>
            <span className="game-picker-count">{filtered.length} แบบ</span>
          </label>}
          <div className="game-picker-grid">
            {filtered.map(choice=>{
              const active = activeId(category)===choice.id;
              const selected = category.value===choice.id;
              return <button type="button" className={'game-picker-card'+(selected?' is-selected':'')} key={choice.id} aria-pressed={selected}
                disabled={busy} onClick={()=>selected ? back() : void select(category,choice.id)}>
                <div className="game-picker-thumb">
                  <Preview slot={category.slot} choice={choice}/>
                  {(active||selected)&&<span className="game-picker-badge is-selected">
                    {active?<><Check size={12}/>ใช้งานอยู่</>:<><Clock3 size={12}/>เกมถัดไป</>}
                  </span>}
                </div>
                <div className="game-picker-info"><strong>{choice.name}</strong></div>
              </button>;
            })}
          </div>
          {!filtered.length&&<p role="status">ไม่พบของตกแต่งที่ค้นหา</p>}
        </div>}
        {error ? <footer role="alert">{error} {!menu && <button type="button" onClick={() => setReload(n => n + 1)}>ลองอีกครั้ง</button>}</footer>
          : menu && <footer role="status">{busy ? 'กำลังบันทึก…' : category ? 'เลือกภาพเพื่อใช้งาน' : pending ? 'บันทึกแล้ว · จะใช้เมื่อเริ่มเกมใหม่' :
            saved ? 'บันทึกแล้ว' : locked ? 'เลือกตอนนี้เพื่อใช้เมื่อเริ่มเกมใหม่' : 'การเลือกนี้มีผลเฉพาะเกมนี้'}</footer>}
      </div>
    </dialog>
  );
}
