import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import CosmeticDialog from './CosmeticDialog';
import type { Room } from './types';
import type { DeviceContext } from './device';
import { Palette, ArrowLeft, Maximize2, Minimize2, Users, Volume2, VolumeX } from 'lucide-react';

type Props = {
  children: ReactNode;
  title: string;
  device: DeviceContext;
  social?: ReactNode;
  fullscreen: boolean;
  onFullscreen: (active: boolean) => void;
  onBack: () => void;
  sound: { muted: boolean; volume: number } | null;
  onVolume: (volume: number | 'toggle') => void;
  onResize: (width: number, height: number) => void;
  onFrameSizeChange?: (width: number, height: number) => void;
  pending: boolean;
  gameId: string;
  room: Room | null;
  memberId: string | null;
  onOverlay: (open: boolean) => void;
};

// Default 1280×720 (16:9) stage for normal/desktop view.
// In mobile fullscreen, dynamically matches the screen's exact aspect ratio (16:9, 19.5:9, 20:9, 21:9, etc.)
// so the game fills 100% edge-to-edge with zero black bars and zero distortion.
export const STAGE_WIDTH = 1280;
export const STAGE_HEIGHT = 720;

export function computeStageMetrics(screenW: number, screenH: number, fillEdgeToEdge: boolean): {
  frameWidth: number;
  frameHeight: number;
  scale: number;
} {
  if (screenW <= 0 || screenH <= 0) {
    return { frameWidth: STAGE_WIDTH, frameHeight: STAGE_HEIGHT, scale: 1 };
  }
  if (!fillEdgeToEdge) {
    return { frameWidth: STAGE_WIDTH, frameHeight: STAGE_HEIGHT, scale: screenW / STAGE_WIDTH };
  }
  const aspect = screenW / screenH;
  const baseAspect = STAGE_WIDTH / STAGE_HEIGHT;
  const frameWidth = aspect >= baseAspect ? Math.round(STAGE_HEIGHT * aspect) : STAGE_WIDTH;
  const frameHeight = aspect >= baseAspect ? STAGE_HEIGHT : Math.round(STAGE_WIDTH / aspect);
  // Math.max eliminates sub-pixel (0.5px) black hairline seams caused by rounding frameWidth/frameHeight.
  const scale = Math.max(screenW / frameWidth, screenH / frameHeight);
  return { frameWidth, frameHeight, scale };
}

export default function GameStage({
  children, title, device, social, fullscreen, onFullscreen, onBack, sound, onVolume, onResize, onFrameSizeChange, pending, gameId, memberId, room, onOverlay,
}: Props) {
  const [open, setOpen] = useState(false);
  const [fsRotateMode, setFsRotateMode] = useState<'none' | 'pending' | 'native' | 'css'>('none');
  function showCosmetics(value: boolean) {
    setOpen(value);
    onOverlay(value);
  }
  const stageRef = useRef<HTMLElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const isMobileDevice = device.formFactor === 'phone' || device.formFactor === 'tablet';
  const mobileFullscreen = fullscreen && isMobileDevice;
  const phoneFullscreen = fullscreen && device.formFactor === 'phone';

  // Track native screen.orientation.lock('landscape') result from Player.tsx.
  // Only engage CSS 90° rotate fallback if native orientation lock failed/unavailable (e.g. iPhone Safari)
  // AND the phone is still physically in portrait — prevents Android double-rotation glitches.
  useEffect(() => {
    if (!phoneFullscreen) {
      setFsRotateMode('none');
      return;
    }
    const readMode = () => {
      const attr = document.documentElement.dataset.fsRotate;
      if (attr === 'pending' || attr === 'native' || attr === 'css') return attr;
      return 'css' as const;
    };
    const syncMode = () => setFsRotateMode(readMode());
    syncMode();
    const observer = new MutationObserver(syncMode);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-fs-rotate'] });
    // Safety fallback: if native lock stayed pending > 450ms and phone is still portrait, switch to CSS rotate.
    const fallbackTimer = window.setTimeout(() => {
      if (document.documentElement.dataset.fsRotate === 'pending') {
        document.documentElement.dataset.fsRotate = 'css';
      }
    }, 450);
    return () => {
      observer.disconnect();
      window.clearTimeout(fallbackTimer);
    };
  }, [phoneFullscreen]);

  const cssRotated = phoneFullscreen && device.orientation === 'portrait' && fsRotateMode === 'css';

  // Sync exact live visualViewport pixels for CSS-rotated fullscreen on iOS Safari / Android WebViews.
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    if (!mobileFullscreen) {
      stage.style.removeProperty('--fs-w');
      stage.style.removeProperty('--fs-h');
      return;
    }
    const syncViewportVars = () => {
      const vw = Math.round(window.visualViewport?.width || window.innerWidth);
      const vh = Math.round(window.visualViewport?.height || window.innerHeight);
      if (vw > 0 && vh > 0) {
        stage.style.setProperty('--fs-w', `${vw}px`);
        stage.style.setProperty('--fs-h', `${vh}px`);
      }
    };
    syncViewportVars();
    window.addEventListener('resize', syncViewportVars);
    window.addEventListener('orientationchange', syncViewportVars);
    window.visualViewport?.addEventListener('resize', syncViewportVars);
    return () => {
      window.removeEventListener('resize', syncViewportVars);
      window.removeEventListener('orientationchange', syncViewportVars);
      window.visualViewport?.removeEventListener('resize', syncViewportVars);
    };
  }, [mobileFullscreen, cssRotated]);

  useLayoutEffect(() => {
    const element = screen.current!;
    let raf = 0;
    const sync = (width: number, height: number) => {
      if (width <= 0 || height <= 0) return;
      const metrics = computeStageMetrics(width, height, mobileFullscreen);
      element.style.setProperty('--game-scale', String(metrics.scale));
      onFrameSizeChange?.(metrics.frameWidth, metrics.frameHeight);
      onResize(metrics.frameWidth, metrics.frameHeight);
    };
    const syncFromClient = () => {
      if (element.clientWidth > 0 && element.clientHeight > 0) {
        sync(element.clientWidth, element.clientHeight);
      }
    };
    const scheduleSync = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        raf = 0;
        syncFromClient();
      });
    };
    // Measure clientWidth/clientHeight (pre-transform box) so CSS rotate(90deg) reports true landscape dimensions.
    syncFromClient();
    scheduleSync();
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      sync(width, height);
    });
    observer.observe(element);
    window.addEventListener('resize', scheduleSync);
    window.addEventListener('orientationchange', scheduleSync);
    window.visualViewport?.addEventListener('resize', scheduleSync);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener('resize', scheduleSync);
      window.removeEventListener('orientationchange', scheduleSync);
      window.visualViewport?.removeEventListener('resize', scheduleSync);
    };
  }, [onResize, onFrameSizeChange, mobileFullscreen, cssRotated]);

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
    <section ref={stageRef} className={`game-stage${mobileFullscreen ? ' is-phone-fullscreen' : ''}${cssRotated ? ' is-css-rotated' : ''}`} aria-label={title}>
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
