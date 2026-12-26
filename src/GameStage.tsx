import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import CosmeticDialog from './CosmeticDialog';
import type { Room } from './types';
import type { DeviceContext } from './device';
import { getGameMobileSupport } from './mobileSupport';
import { Palette, ArrowLeft, Maximize2, Minimize2, RotateCw, Smartphone, Users, Volume2, VolumeX } from 'lucide-react';

type Props = {
  children: ReactNode;
  title: string;
  runtime?: string;
  device: DeviceContext;
  responsive: boolean;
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

// Desktop/tablet keeps a 1280×720 layout stage; phones use a native 1:1 responsive stage
// so game media queries, touch hit targets, and portrait layouts work at full clarity.
export const STAGE_WIDTH = 1280;
export const STAGE_HEIGHT = 720;

export default function GameStage({
  children, title, runtime, device, responsive, social, fullscreen, onFullscreen, onBack, sound, onVolume, onResize, pending, gameId, memberId, room, onOverlay,
}: Props) {
  const [open, setOpen] = useState(false);
  const [bypassRotate, setBypassRotate] = useState(false);
  function showCosmetics(value: boolean) {
    setOpen(value);
    onOverlay(value);
  }
  const screen = useRef<HTMLDivElement>(null);
  const mobileTier = getGameMobileSupport(runtime);
  const needsLandscapePrompt = device.formFactor === 'phone' && device.orientation === 'portrait' && mobileTier !== 'portrait';
  const rotate = needsLandscapePrompt && !bypassRotate;

  useEffect(() => {
    setBypassRotate(false);
  }, [gameId]);

  useEffect(() => {
    if (device.orientation === 'landscape' && bypassRotate) setBypassRotate(false);
  }, [device.orientation, bypassRotate]);

  useLayoutEffect(() => {
    const element = screen.current!;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      element.style.setProperty('--game-scale', responsive ? '1' : String(width / STAGE_WIDTH));
      onResize(width, height);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [onResize, responsive]);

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
    <section className={`game-stage${responsive ? ' is-responsive' : ''}`} aria-label={title}>
      <div className="stage-player" inert={rotate}>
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
      {rotate && (
        <div className="stage-rotate" role="status">
          <div><Smartphone /><RotateCw /></div>
          <strong>
            {mobileTier === 'desktop'
              ? 'เกมนี้แนะนำหมุนจอนอน หรือเล่นบน PC เพื่อความคล่องตัว'
              : 'แนะนำหมุนอุปกรณ์เป็นแนวนอนเพื่อพื้นที่เล่นกว้างขึ้น'}
          </strong>
          <div className="stage-rotate-actions">
            <button type="button" className="stage-rotate-continue" onClick={() => setBypassRotate(true)}>
              เล่นแนวตั้งต่อ
            </button>
            {fullscreen ? expand : back}
          </div>
        </div>
      )}
    </section>
  );
}
