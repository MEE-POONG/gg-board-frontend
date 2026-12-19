import { useEffect, useRef, useState } from 'react';
import { Check, Clock3, Palette, X } from 'lucide-react';
import { api } from './lib';
import type { Room } from './types';

type Category = {
  slot: string;
  label: string;
  value: string;
  choices: { id: string; name: string }[];
};
type Menu = { immediate: boolean; categories: Category[] };

export default function CosmeticDialog({gameId, title, room, memberId, onClose}: {
  gameId: string;
  title: string;
  room: Room | null;
  memberId: string | null;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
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
    } catch {
      setError('บันทึกไม่สำเร็จ ยังใช้ค่าเดิมอยู่ กรุณาเลือกอีกครั้ง');
    } finally {
      setBusy(false);
    }
  }

  const activeId = (item: Category) => locked ? current?.[item.slot] ?? item.choices[0].id : item.value;
  const pending = menu?.categories.some(c => activeId(c) !== c.value);
  return (
    <dialog ref={ref} className="cosmetic-dialog" aria-labelledby="cosmetic-heading"
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="cosmetic-content">
        <header>
          <Palette size={23}/>
          <div><h2 id="cosmetic-heading">ของตกแต่ง</h2><small>{title}</small></div>
          <button type="button" aria-label="ปิดของตกแต่ง" onClick={onClose}><X size={20}/></button>
        </header>
        <div className="cosmetic-scroll">
          {!menu && !error && <p role="status">กำลังโหลดของตกแต่ง…</p>}
          {menu?.categories.map(item => (
            <section key={item.slot} aria-label={item.label}>
              <h3>{item.label}</h3>
              <div className="cosmetic-options">
                {item.choices.map(choice => {
                  const active = activeId(item) === choice.id;
                  const selected = item.value === choice.id;
                  return <button type="button" key={choice.id} aria-pressed={selected}
                    disabled={busy || item.choices.length === 1}
                    data-active={active} data-pending={selected && !active}
                    onClick={() => void select(item, choice.id)}>
                    <i aria-hidden="true" data-look={choice.id}/>
                    <span>{choice.name}</span>
                    {active && <small><Check size={14}/>ใช้งานอยู่</small>}
                    {!active && selected && <small><Clock3 size={14}/>เกมถัดไป</small>}
                  </button>;
                })}
              </div>
            </section>
          ))}
        </div>
        {error ? <footer role="alert">{error} {!menu && <button type="button" onClick={() => setReload(n => n + 1)}>ลองอีกครั้ง</button>}</footer>
          : menu && <footer role="status">{busy ? 'กำลังบันทึก…' : pending ? 'บันทึกแล้ว · จะใช้เมื่อเริ่มเกมใหม่' :
            saved ? 'บันทึกแล้ว' : locked ? 'เลือกตอนนี้เพื่อใช้เมื่อเริ่มเกมใหม่' : 'การเลือกนี้มีผลเฉพาะเกมนี้'}</footer>}
      </div>
    </dialog>
  );
}
