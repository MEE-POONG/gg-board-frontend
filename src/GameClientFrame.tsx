import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { gameClientChannel, frameEvents, type ChatChannel, type ChatSyncSnapshot, type GameClientState, type GameMessage, type HostMessage, type PlayerPreferences } from './game-client-protocol';
import type { GlobalChatBridge } from './GlobalChat';
import { useTheme } from './ThemeToggle';
import './game-client-frame.css';

const roomActions = new Set([
  'game:action', 'game:refresh', 'game:resign',
  'room:close', 'room:hex-partner', 'room:kick', 'room:leave', 'room:pause', 'room:pick-order',
  'room:promote', 'room:ready', 'room:rematch', 'room:reopen', 'room:reset',
  'room:set-game', 'room:set-password', 'room:set-role', 'room:set-rules',
  'room:set-spectators', 'room:shuffle-board', 'room:start',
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
  onResults?: (gameId: string, variant?: string) => void;
  onPreferencesChange?: (patch: PlayerPreferences) => void;
  registerBackHandler?: (fn: (() => void) | null) => void;
  chatBridgeRef?: React.RefObject<GlobalChatBridge | null>;
  registerChatSyncHandler?: (fn: ((chat: ChatSyncSnapshot) => void) | null) => void;
};

export default function GameClientFrame({ url, state, socket, send, onLeft, onResults, onPreferencesChange, registerBackHandler, chatBridgeRef, registerChatSyncHandler }: Props) {
  const iframe = useRef<HTMLIFrameElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [height, setHeight] = useState(state.kind === 'standalone' ? 660 : 280);
  const lastPostedJson = useRef<string>('');
  const theme = useTheme();
  const modal = state.kind === 'create';
  const src = typeof url === 'string' && /^\/(?![\/\\])[^\\]*$/.test(url) ? url : null;

  function post(message: HostMessage, target = iframe.current?.contentWindow) {
    target?.postMessage({ channel: gameClientChannel, message }, location.origin);
  }

  const receive = useEffectEvent(async (event: MessageEvent) => {
    const target = iframe.current?.contentWindow;
    if (!target || event.source !== target || event.origin !== location.origin || event.data?.channel !== gameClientChannel) return;
    const message: GameMessage = event.data.message;
    switch (message?.type) {
      case 'ready':
        setReady(true);
        setFailed(false);
        lastPostedJson.current = JSON.stringify(state);
        post({ type: 'state', state }, target);
        post({ type: 'theme', theme }, target);
        if (chatBridgeRef?.current) {
          post({ type: 'chat:sync', chat: chatBridgeRef.current.getSnapshot() }, target);
        }
        break;
      case 'resize':
        if (Number.isFinite(message.height)) {
          const next = Math.max(1, Math.ceil(message.height));
          setHeight(prev => (Math.abs(prev - next) >= 2 ? next : prev));
        }
        break;
      case 'action': {
        const allowed = modal
          ? message.event === 'room:create'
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
      case 'chat:send': {
        const res = chatBridgeRef?.current
          ? await chatBridgeRef.current.sendMessage(message.payload)
          : { ok: false, error: 'ระบบแชทยังไม่พร้อมใช้งาน' };
        if (target === iframe.current?.contentWindow) {
          post({ type: 'chat:send-result', reqId: message.reqId, ok: res.ok, error: res.error, message: res.message }, target);
        }
        break;
      }
      case 'chat:refresh-players':
        chatBridgeRef?.current?.refreshPlayers();
        break;
      case 'chat:mark-read':
        chatBridgeRef?.current?.markRead(message.channel as ChatChannel);
        break;
      case 'chat:toggle-global-hidden':
        chatBridgeRef?.current?.toggleGlobalHidden();
        break;
      case 'leave':
        onLeft();
        break;
      case 'results':
        onResults?.(message.gameId, message.variant);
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
    if (!registerChatSyncHandler) return;
    registerChatSyncHandler((chat: ChatSyncSnapshot) => {
      if (iframe.current?.contentWindow) post({ type: 'chat:sync', chat });
    });
    return () => registerChatSyncHandler(null);
  }, [registerChatSyncHandler]);

  useEffect(() => {
    if (!ready) return;
    const nextJson = JSON.stringify(state);
    if (nextJson === lastPostedJson.current) return;
    lastPostedJson.current = nextJson;
    post({ type: 'state', state });
  }, [ready, state]);

  useEffect(() => {
    if (ready) post({ type: 'theme', theme });
  }, [ready, theme]);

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
      const handler = (payload: unknown) => post({ type: 'frame', event, payload });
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
      allowFullScreen
      className={`game-client-frame${ready ? '' : ' game-client-pending'}`}
      style={modal ? undefined : { height }}
      onError={() => setFailed(true)}
    />}
  </>;

  return modal ? <dialog
    ref={dialog}
    className="game-client-dialog"
    aria-label="สร้างห้องเล่น"
    onCancel={event => { event.preventDefault(); if (!state.busy) onLeft(); }}
  >{frame}</dialog> : frame;
}
