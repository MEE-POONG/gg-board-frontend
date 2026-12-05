import { useState } from 'react';
import { ChevronDown, Gamepad2 } from 'lucide-react';
import type { Game } from './types';
import { GameArt } from './ui';
import { GamePickerModal } from './RoomLobby';

/** A game "dropdown" that opens the cover-grid game picker popup instead of a plain <select>. */
export default function GamePickerButton({ games, value, onChange, label, title = 'เลือกเกม', description, allOption, notes }: {
  games: Game[];
  value: string;
  onChange: (gameId: string) => void;
  label: string;
  title?: string;
  description?: string;
  allOption?: { id: string; label: string; description?: string };
  notes?: Record<string, string>;
}) {
  const [open, setOpen] = useState(false);
  const current = games.find(g => g.id === value);
  const isAll = !!allOption && value === allOption.id;
  return (
    <>
      <button type="button" className="game-picker-trigger" aria-haspopup="dialog" aria-label={`${label}: ${isAll ? allOption!.label : current?.name || 'ยังไม่ได้เลือก'}`} onClick={() => setOpen(true)}>
        <span className="game-picker-trigger-art">
          {current && !isAll ? <GameArt gameId={current.id} name={current.name} color={current.color} coverUrl={current.coverUrl} /> : <Gamepad2 size={18} />}
        </span>
        <span className="game-picker-trigger-text">
          <small>{label}</small>
          <strong>{isAll ? allOption!.label : current?.name || 'เลือกเกม'}</strong>
        </span>
        <ChevronDown size={16} />
      </button>
      {open && (
        <GamePickerModal
          title={title}
          description={description}
          games={games}
          selectedId={value}
          allOption={allOption}
          notes={notes}
          onSelect={id => { setOpen(false); onChange(id); }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
