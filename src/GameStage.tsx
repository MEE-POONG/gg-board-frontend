import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import CosmeticDialog from './CosmeticDialog';
import type { Room } from './types';
import { Palette, ArrowLeft, Maximize2, Minimize2, Users, Volume2, VolumeX } from 'lucide-react';

type Props = {
  children: ReactNode;
  title: string;
  social?: ReactNode;
  fullscreen: boolean;
  onFullscreen: (active: boolean) => void;
  onBack: () => void;
  sound: { muted: boolean; volume: number } | null;
  onVolume: (volume: number | 'toggle') => void;
  onResize: (width: number, height: number) => void;
  pending: boolean;
  gameId: string;
  room: Room | null;
  memberId: string | null;
  onOverlay: (open: boolean) => void;
};

// Keep a consistent 1280×720 (16:9) scaled stage across desktop, tablet, and phone
// so mobile portrait displays the complete game screen immediately while users can rotate freely.
export const STAGE_WIDTH = 1280;
export const STAGE_HEIGHT = 720;

export default function GameStage({
  children, title, social, fullscreen, onFullscreen, onBack, sound, onVolume, onResize, pending, gameId, memberId, room, onOverlay,
}: Props) {
  const [open, setOpen] = useState(false);
  function showCosmetics(value: boolean) {
    setOpen(value);
    onOverlay(value);
  }
  const screen = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const element = screen.current!;
    const sync = (width: number, height: number) => {
      if (width <= 0) return;
      element.style.setProperty('--game-scale', String(width / STAGE_WIDTH));
      onResize(width, height);
    };
    const rect = element.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) sync(rect.width, rect.height);
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      sync(width, height);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [onResize]);

  const silent = !sound || sound.muted || sound.volume === 0;
  const back = (
    <button type="button" className="stage-back" onClick={onBack} aria-label="กลับหน้ารวมเกม" title="กลับหน้ารวมเกม">
      <ArrowLeft />
    </button>
  );
  const expand = (
    <button type="button" className="stage-expand" aria-label={fullscreen ? 'ออกจากเต็มจอ' : 'เต็มจอ'}
      title={fullscreen ? 'ออกจากเต็มจอ' : 'เต็มจอ'} onClick={() => onFullscreen(!fullscreen)}>
      {fullscreen ? <Minimize2 /> : <Maximize2 />}
    </button>
  );

  return (
    <section className="game-stage" aria-label={title}>
      <div className="stage-player">
        <div className="stage-screen" ref={screen}>{children}</div>
          <div className="stage-toolbar" role="group" aria-label="แถบควบคุมเกม">
            {back}
            {social ? (
              <details className="stage-social" onBlur={e => {
                if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false;
              }} onKeyDown={e => {
                if (e.key === 'Escape') e.currentTarget.open = false;
              }}>
                <summary aria-label="ผู้เล่นและคำเชิญ" title="ผู้เล่นและคำเชิญ"><strong className="stage-title" title={title}>{title}</strong><Users /></summary>
                {social}
              </details>
            ) : <strong className="stage-title" title={title}>{title}</strong>}
            {gameId !== 'g-aquarium' && <button type="button" className="stage-cosmetics" aria-label="ของตกแต่ง Cosmetic" title="ของตกแต่ง" aria-haspopup="dialog" disabled={pending} onClick={() => showCosmetics(true)}>
              <Palette/>
            </button>}
            <button type="button" aria-label={silent ? 'เปิดเสียงเกม' : 'ปิดเสียงเกม'} disabled={!sound}
              title={silent ? 'เปิดเสียงเกม' : 'ปิดเสียงเกม'} onClick={() => onVolume('toggle')}>
              {silent ? <VolumeX /> : <Volume2 />}
            </button>
            <input type="range" min="0" max="100" step="5" aria-label="ระดับเสียงเกม" disabled={!sound}
              value={silent ? 0 : Math.round(sound.volume * 100)} onChange={e => onVolume(Number(e.target.value) / 100)} />
            {expand}
          </div>
        {gameId !== 'g-aquarium' && open && <CosmeticDialog key={gameId} gameId={gameId} title={title} memberId={memberId} room={room} onClose={() => showCosmetics(false)}/>}
      </div>
    </section>
  );
}
