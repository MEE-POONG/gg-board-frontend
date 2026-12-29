import { FestivalContext } from './Festival';
import GameStage, { STAGE_WIDTH, STAGE_HEIGHT } from './GameStage';
import { useCallback, type ReactNode, useContext, useEffect, useEffectEvent, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { gameClientChannel, frameEvents, type GameClientState, type GameMessage, type HostMessage, type PlayerPreferences } from './game-client-protocol';
import { useDeviceContext } from './device';
import { useTheme } from './ThemeToggle';
import { getSiteTheme, subscribeSiteTheme } from './theme';
import './game-client-frame.css';
import './game-stage.css';

const roomActions = new Set([
  'chat:send',
  'game:action', 'game:refresh', 'game:resign',
  'room:close', 'room:set-friend-join', 'room:kick', 'room:leave', 'room:pause', 'room:pick-order',
  'room:bot', 'room:promote', 'room:ready', 'room:rematch', 'room:reopen', 'room:reset',
  'room:set-game', 'room:set-password', 'room:set-role', 'room:set-rules',
  'room:set-spectators', 'room:set-wager', 'room:shuffle-board', 'room:start',
]);
const standaloneActions = new Set([
  ...roomActions,
  'room:create', 'room:join', 'room:quick-join', 'room:spectate', 'room:unspectate',
]);

type Props = {
  url: string;
  state: GameClientState;
  socket?: Socket | null;
  send: (event: string, payload?: object, onError?: (message: string) => void) => Promise<boolean>;
  onLeft: () => void;
  onOpenProfile?: (memberId: string) => void;
  onResults?: (gameId: string, variant?: string) => void;
  onInvite?: (mode?: 'play' | 'spectate') => void;
  onPreferencesChange?: (patch: PlayerPreferences) => void;
  registerBackHandler?: (fn: (() => void) | null) => void;
  gameFullscreen?: boolean;
  onFullscreenChange?: (active: boolean) => void;
  social?: ReactNode;
  blockedIds?: string[];
};

export default function GameClientFrame({ url, state, socket, send, onLeft, onResults, onOpenProfile, onInvite, onPreferencesChange, registerBackHandler, gameFullscreen = false, onFullscreenChange, social, blockedIds = [] }: Props) {
  const blockedSetRef = useRef<Set<string>>(new Set(blockedIds));
  blockedSetRef.current = new Set(blockedIds);
  const iframe = useRef<HTMLIFrameElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const fitted = state.kind === 'standalone';
  const device = useDeviceContext();
  // Keep standalone games on the fixed 16:9 stage (1280×720 scaled) across all devices
  // so mobile portrait displays the game immediately without rotate overlays.
  const responsiveStage = false;
  const [sound, setSound] = useState<{ muted: boolean; volume: number } | null>(null);
  const [height, setHeight] = useState(280);
  const [frameSize, setFrameSize] = useState({ width: STAGE_WIDTH, height: STAGE_HEIGHT });
  const stageSize = useRef({ width: STAGE_WIDTH, height: STAGE_HEIGHT });
  const lastPostedJson = useRef<string>('');
  const activeRoomId = state.kind === 'room' ? state.room.id : state.kind === 'standalone' ? (state.room?.id ?? null) : null;
  const playing = state.kind !== 'create' && !state.spectating && state.room?.status === 'playing';
  useEffect(() => {
    if (!playing) return;
    function confirmExit(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener('beforeunload', confirmExit);
    return () => window.removeEventListener('beforeunload', confirmExit);
  }, [playing]);
  const activeRoomIdRef = useRef<string | null>(activeRoomId);
  activeRoomIdRef.current = activeRoomId;
  const theme = useTheme();
  const festival = useContext(FestivalContext);
  const [siteTheme, setSiteTheme] = useState(() => getSiteTheme());
  useEffect(() => subscribeSiteTheme(() => setSiteTheme(getSiteTheme())), []);
  const modal = state.kind === 'create';
  const src = typeof url === 'string' && /^\/(?![\/\\])[^\\]*$/.test(url) ? url : null;

  function post(message: HostMessage, target = iframe.current?.contentWindow) {
    target?.postMessage({ channel: gameClientChannel, message }, location.origin);
  }

  const postViewport = useCallback((target = iframe.current?.contentWindow) => {
    if (!target || typeof window === 'undefined') return;
    if (fitted) {
      post({
        type: 'viewport',
        width: Math.round(stageSize.current.width),
        height: Math.round(stageSize.current.height),
        fixedStage: true,
        responsiveStage,
        device,
      }, target);
      return;
    }
    const width = Math.round(window.visualViewport?.width || window.innerWidth);
    const vh = Math.round(window.visualViewport?.height || window.innerHeight);
    if (width > 0 && vh > 0) post({ type: 'viewport', width, height: vh, device }, target);
  }, [fitted, responsiveStage, device]);

  const handleFrameSizeChange = useCallback((width: number, height: number) => {
    if (!width || !height) return;
    setFrameSize(prev => (prev.width === width && prev.height === height ? prev : { width, height }));
  }, []);

  const resizeStage = useCallback((width: number, height: number) => {
    if (!width || !height) return;
    stageSize.current = { width, height };
    postViewport();
  }, [postViewport]);

  const receive = useEffectEvent(async (event: MessageEvent) => {
    const target = iframe.current?.contentWindow;
    if (!target || event.source !== target || event.origin !== location.origin || event.data?.channel !== gameClientChannel) return;
    const message: GameMessage = event.data.message;
    switch (message?.type) {
      case 'ready':
        setReady(true);
        setFailed(false);
        postViewport(target);
        lastPostedJson.current = JSON.stringify(state);
        post({ type: 'state', state }, target);
        post({ type: 'theme', theme, festival, siteTheme: siteTheme.id, siteThemeVersion: siteTheme.version }, target);
        post({ type: 'fullscreen', active: gameFullscreen }, target);
        break;
      case 'sound-state':
        if (fitted && Number.isFinite(message.volume)) setSound({ muted: message.muted, volume: message.volume });
        break;
      case 'resize':
        if (!fitted && Number.isFinite(message.height)) {
          const next = Math.max(1, Math.ceil(message.height));
          setHeight(prev => (Math.abs(prev - next) >= 2 ? next : prev));
        }
        break;
      case 'action': {
        const isRoomChatAction =
          message.event === 'chat:send' &&
          Boolean((message.payload as { channel?: unknown } | undefined)?.channel === 'room');
        const allowed = modal
          ? message.event === 'room:create'
          : message.event === 'chat:send'
            ? isRoomChatAction
            : state.kind === 'standalone'
              ? standaloneActions.has(message.event)
              : roomActions.has(message.event);
        let error: string | undefined;
        const ok = allowed && await send(message.event, message.payload, msg => { error = msg; }).catch(() => false);
        if (!allowed && !error) error = 'คำสั่งนี้ไม่ได้รับอนุญาตในโหมดปัจจุบัน';
        if (target === iframe.current?.contentWindow) post({ type: 'result', id: message.id, ok, ...(error ? { error } : {}) }, target);
        break;
      }
      case 'input': {
        const canInput =
          (state.kind === 'room' && !state.spectating) ||
          (state.kind === 'standalone' && Boolean(state.room) && !state.spectating);
        if (!canInput || !socket?.connected) break;
        if (message.event === 'pool:aim') socket.volatile.emit(message.event, message.payload);
        if (message.event === 'tank:input' || message.event === 'rt:input') socket.emit(message.event, message.payload);
        break;
      }
      case 'preferences':
        onPreferencesChange?.(message.patch);
        break;
      case 'fullscreen':
        onFullscreenChange?.(Boolean(message.active));
        break;
      case 'leave':
        onLeft();
        break;
      case 'results':
        onResults?.(message.gameId, message.variant);
        break;
      case 'open-profile': {
        const room = state.kind === 'create' ? null : state.room;
        if (!room || typeof message.memberId !== 'string') break;
        if (room.matchPlayerIds?.includes(message.memberId) || room.players.some(player => player.id === message.memberId)) {
          onOpenProfile?.(message.memberId);
        }
        break;
      }
      case 'invite':
        onInvite?.(message.mode);
        break;
    }
  });

  useEffect(() => {
    const handler = (event: MessageEvent) => { void receive(event); };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, []);

  useEffect(() => {
    if (!registerBackHandler) return;
    registerBackHandler(() => post({ type: 'request-back' }));
    return () => registerBackHandler(null);
  }, [registerBackHandler]);

  useEffect(() => {
    if (!ready) return;
    post({ type: 'fullscreen', active: gameFullscreen });
    postViewport();
  }, [ready, gameFullscreen, postViewport]);

  useEffect(() => {
    if (!ready || fitted) return;
    const syncViewport = () => postViewport();
    syncViewport();
    window.addEventListener('resize', syncViewport);
    window.addEventListener('orientationchange', syncViewport);
    window.visualViewport?.addEventListener('resize', syncViewport);
    return () => {
      window.removeEventListener('resize', syncViewport);
      window.removeEventListener('orientationchange', syncViewport);
      window.visualViewport?.removeEventListener('resize', syncViewport);
    };
  }, [ready, fitted, postViewport]);

  useEffect(() => {
    if (!ready) return;
    const nextJson = JSON.stringify(state);
    if (nextJson === lastPostedJson.current) return;
    lastPostedJson.current = nextJson;
    post({ type: 'state', state });
  }, [ready, state]);

  useEffect(() => {
    if (ready) post({ type: 'theme', theme, festival, siteTheme: siteTheme.id, siteThemeVersion: siteTheme.version });
  }, [ready, theme, festival, siteTheme.id, siteTheme.version]);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    return () => element.close();
  }, [modal]);

  useEffect(() => {
    if (!src || ready) return;
    const timer = window.setTimeout(() => setFailed(true), 15_000);
    return () => window.clearTimeout(timer);
  }, [attempt, ready, src]);

  useEffect(() => {
    if (!socket || !ready) return;
    const listeners = frameEvents.map(event => {
      const handler = (payload: unknown) => {
        if (event === 'chat:message') {
          const msg = payload as { channel?: string; roomId?: string; memberId?: string } | null | undefined;
          if (!msg || msg.channel !== 'room') return;
          if (msg.memberId && blockedSetRef.current.has(msg.memberId)) return;
          if (activeRoomIdRef.current && msg.roomId && msg.roomId !== activeRoomIdRef.current) return;
        }
        post({ type: 'frame', event, payload });
      };
      socket.on(event, handler);
      return () => socket.off(event, handler);
    });
    return () => listeners.forEach(unsubscribe => unsubscribe());
  }, [socket, ready]);

  const frame = <>
    {(!ready || failed || !src) && <div className="game-client-status" role="status">
      {failed || !src ? <>
        <p>เปิดหน้าจอเกมไม่สำเร็จ</p>
        {src && <button type="button" className="button secondary" onClick={() => {
          setFailed(false);
          setReady(false);
          setSound(null);
          setAttempt(value => value + 1);
        }}>ลองอีกครั้ง</button>}
        {modal && <button type="button" className="button secondary" onClick={onLeft}>ปิด</button>}
      </> : <p>กำลังเปิดหน้าจอเกม…</p>}
    </div>}
    {src && <iframe
      key={attempt}
      ref={iframe}
      src={src}
      title={state.kind === 'room' ? state.room.gameName : state.kind === 'standalone' ? state.game.name : 'สร้างห้องเล่น'}
      allow="fullscreen; autoplay"
      className={`game-client-frame${ready ? '' : ' game-client-pending'}`}
      style={fitted ? (responsiveStage ? undefined : { width: frameSize.width, height: frameSize.height }) : modal ? undefined : { height }}
      onError={() => setFailed(true)}
    />}
  </>;

  if (fitted) {
    return (
      <GameStage gameId={state.gameId} device={device} memberId={state.memberId} room={state.room}
        onOverlay={open => post({ type: 'cosmetic-overlay', open })} title={state.game.name} social={social} fullscreen={gameFullscreen}
        onFullscreen={active => onFullscreenChange?.(active)}
        onBack={() => ready ? post({ type: 'request-back' }) : onLeft()}
        sound={sound} onVolume={volume => post({ type: 'master-volume', volume })}
        onResize={resizeStage} onFrameSizeChange={handleFrameSizeChange} pending={!ready || failed}>
        {frame}
      </GameStage>
    );
  }

  return modal ? <dialog
    ref={dialog}
    className="game-client-dialog"
    aria-label="สร้างห้องเล่น"
    onCancel={event => { event.preventDefault(); if (!state.busy) onLeft(); }}
  >{frame}</dialog> : frame;
}
