import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useReducer, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { AtSign, Ban, BellOff, DoorOpen, Eye, EyeOff, Flag, Globe, Lock, MessageCircle, RefreshCw, RotateCcw, Send, ShieldAlert, Smile, UserPlus, UserRound, X } from 'lucide-react';
import type { Socket } from 'socket.io-client';
import type { ChatSenderRole } from './game-client-protocol';
import {
  DEFAULT_QUICK_EMOJI_COOLDOWN_MS,
  getCachedQuickEmojiCatalog,
  loadQuickEmojiCatalog,
  type QuickEmojiCatalogPayload,
  type QuickEmojiPreset,
} from './quickEmojis';
import type { ReportDraft, Room } from './types';
import { Avatar } from './ui';
import CustomSelect from './CustomSelect';
import './global-chat.css';

type Channel = 'global' | 'room' | 'whisper';
type Message = {
  id: string;
  channel?: Channel;
  roomId?: string;
  memberId: string;
  avatarUrl?: string | null;
  name: string;
  toMemberId?: string;
  toName?: string;
  senderRole?: ChatSenderRole;
  quickEmoji?: QuickEmojiPreset;
  text: string;
  createdAt: string;
};
type OnlinePlayer = { id: string; name: string; inRoom?: boolean };
type FloatingItem = { message: Message; fading: boolean };

type ChatState = {
  open: boolean;
  tab: Channel;
  unread: Record<Channel, number>;
  global: Message[];
  room: Message[];
  whisper: Message[];
};

type Change =
  | { type: 'open'; tab?: Channel }
  | { type: 'toggle' }
  | { type: 'close' }
  | { type: 'tab'; tab: Channel }
  | { type: 'mark-read'; channel: Channel }
  | { type: 'history'; channel: Channel; messages: Message[] }
  | { type: 'clear-room' }
  | { type: 'delete-message'; id: string }
  | { type: 'prune-expired'; nowMs: number }
  | { type: 'message'; message: Message; mine: boolean; globalHidden: boolean; blocked: boolean };

const maxLength = 280;
const historySize = 100;
const MESSAGE_TTL_MS = 24 * 60 * 60 * 1000;
const FLOAT_HOLD_MS = 5000;
const FLOAT_FADE_MS = 450;
const FLOAT_MAX_ITEMS = 5;
const HIDE_GLOBAL_KEY = 'gg-world-chat-hidden-v1';

const timeFormat = new Intl.DateTimeFormat('th-TH', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' });
const dateFormat = new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' });

function formatTimeSafe(iso: string) {
  const ts = Date.parse(iso);
  return Number.isFinite(ts) ? timeFormat.format(new Date(ts)) : '';
}
function formatDateSafe(iso: string) {
  const ts = Date.parse(iso);
  return Number.isFinite(ts) ? dateFormat.format(new Date(ts)) : '';
}

const initialChat: ChatState = {
  open: false,
  tab: 'global',
  unread: { global: 0, room: 0, whisper: 0 },
  global: [],
  room: [],
  whisper: [],
};

function isMessageFresh(message: Message, nowMs = Date.now()) {
  const ts = Date.parse(message.createdAt);
  return Number.isFinite(ts) && ts >= nowMs - MESSAGE_TTL_MS;
}

function mergeHistory(existing: Message[], incoming: Message[], nowMs = Date.now()) {
  const known = new Map<string, Message>();
  for (const m of incoming) if (isMessageFresh(m, nowMs)) known.set(m.id, m);
  for (const m of existing) if (isMessageFresh(m, nowMs) && !known.has(m.id)) known.set(m.id, m);
  return Array.from(known.values()).sort((a, b) => a.createdAt.localeCompare(b.createdAt)).slice(-historySize);
}

function readHiddenGlobal() {
  try { return localStorage.getItem(HIDE_GLOBAL_KEY) === '1'; } catch { return false; }
}

function updateChat(state: ChatState, change: Change): ChatState {
  switch (change.type) {
    case 'open': {
      const nextTab = change.tab ?? state.tab;
      return { ...state, open: true, tab: nextTab, unread: { ...state.unread, [nextTab]: 0 } };
    }
    case 'toggle': {
      const nextOpen = !state.open;
      return { ...state, open: nextOpen, unread: nextOpen ? { ...state.unread, [state.tab]: 0 } : state.unread };
    }
    case 'close':
      return { ...state, open: false };
    case 'tab':
      return { ...state, tab: change.tab, unread: { ...state.unread, [change.tab]: 0 } };
    case 'mark-read':
      if (state.unread[change.channel] === 0) return state;
      return { ...state, unread: { ...state.unread, [change.channel]: 0 } };
    case 'history':
      if (change.channel === 'room') return { ...state, room: change.messages.slice(-historySize) };
      if (change.channel === 'whisper') return { ...state, whisper: mergeHistory(state.whisper, change.messages) };
      return { ...state, global: mergeHistory(state.global, change.messages) };
    case 'clear-room':
      return {
        ...state,
        room: [],
        unread: { ...state.unread, room: 0 },
        tab: state.tab === 'room' ? 'global' : state.tab,
      };
    case 'delete-message':
      return {
        ...state,
        global: state.global.filter(m => m.id !== change.id),
        room: state.room.filter(m => m.id !== change.id),
        whisper: state.whisper.filter(m => m.id !== change.id),
      };
    case 'prune-expired': {
      const nextGlobal = state.global.filter(m => isMessageFresh(m, change.nowMs));
      const nextWhisper = state.whisper.filter(m => isMessageFresh(m, change.nowMs));
      if (nextGlobal.length === state.global.length && nextWhisper.length === state.whisper.length) return state;
      return { ...state, global: nextGlobal, whisper: nextWhisper };
    }
    case 'message': {
      const ch: Channel = change.message.channel === 'room' || change.message.channel === 'whisper' ? change.message.channel : 'global';
      const list = state[ch];
      if (list.some(m => m.id === change.message.id)) return state;
      const viewing = state.open && state.tab === ch;
      const suppressUnread = change.blocked || (ch === 'global' && change.globalHidden);
      const nextUnread = viewing || change.mine || suppressUnread
        ? state.unread[ch]
        : Math.min(100, state.unread[ch] + 1);
      return {
        ...state,
        [ch]: [...list, change.message].slice(-historySize),
        unread: { ...state.unread, [ch]: nextUnread },
      };
    }
  }
}

export default function GlobalChat({
  socket,
  memberId,
  connected,
  activeRoom = null,
  gameShowsEmoji = false,
  suppressFloating = false,
  portalTarget = null,
  blockedIds = [],
  invitedIds,
  isInActiveRoom,
  whisperRequest = null,
  onOpenProfile,
  onInviteFromChat,
  onReport,
  onBlockUser,
  onUnblockUser,
}: {
  socket: Socket | null;
  memberId: string | null;
  connected: boolean;
  activeRoom?: Room | null;
  gameShowsEmoji?: boolean;
  suppressFloating?: boolean;
  portalTarget?: Element | null;
  blockedIds?: string[];
  invitedIds?: Set<string>;
  isInActiveRoom?: (memberId: string) => boolean;
  whisperRequest?: { id: string; name: string; token: number } | null;
  onOpenProfile?: (memberId: string) => void;
  onInviteFromChat?: (target: { id: string; name: string }) => Promise<boolean>;
  onReport?: (draft: ReportDraft) => void;
  onBlockUser?: (memberId: string, name: string) => void;
  onUnblockUser?: (memberId: string, name: string) => void;
}) {
  const [state, dispatch] = useReducer(updateChat, initialChat);
  const { open, tab, unread } = state;
  const blockedSet = useMemo(() => new Set(blockedIds), [blockedIds]);
  const blockedSetRef = useRef(blockedSet);
  blockedSetRef.current = blockedSet;
  const [revealedBlockedKeys, setRevealedBlockedKeys] = useState<Set<string>>(() => new Set());
  const [activeUserMenuMsgId, setActiveUserMenuMsgId] = useState<string | null>(null);
  const [globalHidden, setGlobalHidden] = useState<boolean>(readHiddenGlobal);
  const globalHiddenRef = useRef(globalHidden);
  globalHiddenRef.current = globalHidden;
  const gameShowsEmojiRef = useRef(gameShowsEmoji);
  gameShowsEmojiRef.current = gameShowsEmoji;
  const suppressFloatingRef = useRef(suppressFloating);
  suppressFloatingRef.current = suppressFloating;
  const openRef = useRef(open);
  openRef.current = open;
  const activeRoomId = activeRoom?.id ?? null;
  const activeRoomIdRef = useRef(activeRoomId);
  activeRoomIdRef.current = activeRoomId;

  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [cooldownNow, setCooldownNow] = useState(Date.now());
  const [historyStatus, setHistoryStatus] = useState<'loading' | 'failed' | 'ready'>('loading');
  const [retry, setRetry] = useState(0);
  const [onlinePlayers, setOnlinePlayers] = useState<OnlinePlayer[]>([]);
  const [whisperTarget, setWhisperTarget] = useState<OnlinePlayer | null>(null);
  const [floating, setFloating] = useState<FloatingItem[]>([]);
  const [quickCatalog, setQuickCatalog] = useState<QuickEmojiCatalogPayload | null>(() => getCachedQuickEmojiCatalog());
  const [quickStatus, setQuickStatus] = useState<'idle' | 'loading' | 'ready' | 'failed'>(() =>
    getCachedQuickEmojiCatalog() ? 'ready' : 'idle',
  );
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickTab, setQuickTab] = useState<'emoji' | 'phrase'>('emoji');
  const [quickPending, setQuickPending] = useState(false);
  const [quickCooldownUntil, setQuickCooldownUntil] = useState(0);
  const [quickCooldownNow, setQuickCooldownNow] = useState(Date.now());

  const rootRef = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const quickArea = useRef<HTMLDivElement>(null);
  const followTail = useRef(true);
  const floatTimers = useRef<Map<string, { fade: number; drop: number }>>(new Map());
  const panelId = useId();
  const headingId = useId();
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  // Sync live visualViewport metrics onto `.world-chat` so mobile sheets never drop behind the virtual keyboard.
  const syncVisualViewport = useCallback(() => {
    const el = rootRef.current;
    if (!el || typeof window === 'undefined') return;
    const vv = window.visualViewport;
    const vvTop = vv ? Math.max(0, Math.round(vv.offsetTop)) : 0;
    const vvLeft = vv ? Math.max(0, Math.round(vv.offsetLeft)) : 0;
    const vvHeight = Math.max(160, Math.round(vv ? vv.height : window.innerHeight));
    const vvWidth = Math.max(240, Math.round(vv ? vv.width : window.innerWidth));
    el.style.setProperty('--wc-vv-top', `${vvTop}px`);
    el.style.setProperty('--wc-vv-left', `${vvLeft}px`);
    el.style.setProperty('--wc-vv-height', `${vvHeight}px`);
    el.style.setProperty('--wc-vv-width', `${vvWidth}px`);
    const isKb = window.innerHeight - vvHeight > 100;
    setKeyboardOpen(prev => (prev === isKb ? prev : isKb));
    if (followTail.current && log.current) {
      log.current.scrollTop = log.current.scrollHeight;
    }
  }, []);

  useEffect(() => {
    if (!open) {
      setKeyboardOpen(false);
      const el = rootRef.current;
      if (el) {
        el.style.removeProperty('--wc-vv-top');
        el.style.removeProperty('--wc-vv-left');
        el.style.removeProperty('--wc-vv-height');
        el.style.removeProperty('--wc-vv-width');
      }
      return;
    }
    syncVisualViewport();
    const vv = window.visualViewport;
    const onViewportChange = () => syncVisualViewport();
    vv?.addEventListener('resize', onViewportChange);
    vv?.addEventListener('scroll', onViewportChange);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('orientationchange', onViewportChange);
    return () => {
      vv?.removeEventListener('resize', onViewportChange);
      vv?.removeEventListener('scroll', onViewportChange);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('orientationchange', onViewportChange);
    };
  }, [open, syncVisualViewport]);

  const toggleGlobalHidden = useCallback(() => {
    setGlobalHidden(prev => {
      const next = !prev;
      try { localStorage.setItem(HIDE_GLOBAL_KEY, next ? '1' : '0'); } catch {}
      if (next) {
        // Immediately hide any currently visible global floating previews.
        setFloating(items => items.filter(it => (it.message.channel || 'global') !== 'global'));
      }
      return next;
    });
  }, []);

  const clearFloatTimers = useCallback(() => {
    for (const t of floatTimers.current.values()) {
      window.clearTimeout(t.fade);
      window.clearTimeout(t.drop);
    }
    floatTimers.current.clear();
  }, []);

  useEffect(() => () => clearFloatTimers(), [clearFloatTimers]);

  const pushFloating = useCallback((message: Message) => {
    const ch: Channel = message.channel === 'room' || message.channel === 'whisper' ? message.channel : 'global';
    // The game already renders room reactions. Keep their chat history without a second toast.
    if (openRef.current || suppressFloatingRef.current || (ch === 'room' && message.quickEmoji && gameShowsEmojiRef.current)) return;
    if (blockedSetRef.current.has(message.memberId)) return;
    if (ch === 'global' && globalHiddenRef.current) return;
    setFloating(prev => {
      if (prev.some(item => item.message.id === message.id)) return prev;
      const next = [...prev, { message, fading: false }];
      return next.slice(-FLOAT_MAX_ITEMS);
    });
    const prevT = floatTimers.current.get(message.id);
    if (prevT) {
      window.clearTimeout(prevT.fade);
      window.clearTimeout(prevT.drop);
    }
    const fade = window.setTimeout(() => {
      setFloating(prev => prev.map(item => (item.message.id === message.id ? { ...item, fading: true } : item)));
    }, FLOAT_HOLD_MS);
    const drop = window.setTimeout(() => {
      setFloating(prev => prev.filter(item => item.message.id !== message.id));
      floatTimers.current.delete(message.id);
    }, FLOAT_HOLD_MS + FLOAT_FADE_MS);
    floatTimers.current.set(message.id, { fade, drop });
  }, []);

  // When opening the full chat drawer, dismiss floating previews so they never double up.
  useEffect(() => {
    if (open) {
      clearFloatTimers();
      setFloating([]);
    }
  }, [open, clearFloatTimers]);

  const fetchOnlinePlayers = useCallback(() => {
    if (!socket?.connected) return;
    socket.timeout(4000).emit('chat:online-players', {}, (err: Error | null, res?: { ok: boolean; players?: OnlinePlayer[] }) => {
      if (!err && res?.ok && Array.isArray(res.players)) {
        setOnlinePlayers(res.players);
      }
    });
  }, [socket]);

  // Global + whisper history & incoming messages subscription
  useEffect(() => {
    if (!socket) return;
    const connection = socket;
    let live = true;
    function add(message: Message) {
      if (message.channel === 'room' && message.roomId && message.roomId !== activeRoomIdRef.current) return;
      const mine = message.memberId === memberId;
      const blocked = !mine && blockedSetRef.current.has(message.memberId);
      dispatch({ type: 'message', message, mine, globalHidden: globalHiddenRef.current, blocked });
      if (!blocked) pushFloating(message);
    }
    function onMessageDeleted(payload: { id?: string }) {
      if (!payload?.id) return;
      dispatch({ type: 'delete-message', id: payload.id });
      setFloating(prev => prev.filter(item => item.message.id !== payload.id));
    }
    function onRoomCleared(payload: { roomId?: string }) {
      if (!payload?.roomId || payload.roomId === activeRoomIdRef.current) {
        dispatch({ type: 'clear-room' });
        setFloating(prev => prev.filter(item => item.message.channel !== 'room'));
      }
    }
    function load() {
      setHistoryStatus('loading');
      connection.timeout(8000).emit('chat:history', {}, (error: Error | null, response: { ok: boolean; messages?: Message[] }) => {
        if (!live || !connection.connected) return;
        if (error || !response?.ok || !response.messages) { setHistoryStatus('failed'); return; }
        dispatch({ type: 'history', channel: 'global', messages: response.messages });
        setHistoryStatus('ready');
      });
      connection.timeout(8000).emit('chat:whispers', {}, (error: Error | null, response: { ok: boolean; messages?: Message[] }) => {
        if (!live || !connection.connected || error || !response?.ok || !response.messages) return;
        dispatch({ type: 'history', channel: 'whisper', messages: response.messages });
      });
    }
    socket.on('chat:message', add);
    socket.on('chat:message-deleted', onMessageDeleted);
    socket.on('chat:room-cleared', onRoomCleared);
    socket.on('connect', load);
    if (socket.connected || connected) load();
    return () => {
      live = false;
      socket.off('chat:message', add);
      socket.off('chat:message-deleted', onMessageDeleted);
      socket.off('chat:room-cleared', onRoomCleared);
      socket.off('connect', load);
    };
  }, [socket, connected, memberId, retry, pushFloating]);

  // Periodically remove global/whisper messages once they reach 24 hours old while tab stays open.
  useEffect(() => {
    const timer = window.setInterval(() => {
      dispatch({ type: 'prune-expired', nowMs: Date.now() });
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  // Auto-retry loading history when opening the panel if initial fetch had not succeeded yet.
  useEffect(() => {
    if (open && connected && historyStatus === 'failed') {
      setRetry(v => v + 1);
    }
  }, [open, connected, historyStatus]);

  // Load or clear ephemeral room chat whenever the player joins/leaves a room.
  useEffect(() => {
    if (!activeRoomId) {
      dispatch({ type: 'clear-room' });
      setFloating(prev => prev.filter(item => item.message.channel !== 'room'));
      return;
    }
    if (!socket?.connected) return;
    let live = true;
    socket.timeout(5000).emit('chat:room-history', {}, (err: Error | null, res?: { ok: boolean; roomId?: string | null; messages?: Message[] }) => {
      if (!live || err || !res?.ok || res.roomId !== activeRoomId) return;
      dispatch({ type: 'history', channel: 'room', messages: res.messages || [] });
    });
    return () => { live = false; };
  }, [socket, connected, activeRoomId]);

  // Refresh online players list when opening the Whisper tab.
  useEffect(() => {
    if (open && tab === 'whisper' && connected) fetchOnlinePlayers();
  }, [open, tab, connected, fetchOnlinePlayers]);

  // Cooldown countdown ticker for anti-spam visual feedback.
  useEffect(() => {
    if (cooldownUntil <= Date.now()) return;
    setCooldownNow(Date.now());
    const t = window.setInterval(() => {
      const now = Date.now();
      setCooldownNow(now);
      if (now >= cooldownUntil) window.clearInterval(t);
    }, 250);
    return () => window.clearInterval(t);
  }, [cooldownUntil]);

  // Independent Quick Emoji cooldown ticker (does not block normal text chat).
  useEffect(() => {
    if (quickCooldownUntil <= Date.now()) return;
    setQuickCooldownNow(Date.now());
    const t = window.setInterval(() => {
      const now = Date.now();
      setQuickCooldownNow(now);
      if (now >= quickCooldownUntil) window.clearInterval(t);
    }, 100);
    return () => window.clearInterval(t);
  }, [quickCooldownUntil]);

  const fetchQuickCatalog = useCallback((force = false) => {
    setQuickStatus('loading');
    void loadQuickEmojiCatalog(force).then(data => {
      if (data) {
        setQuickCatalog(data);
        setQuickStatus('ready');
      } else {
        setQuickStatus('failed');
      }
    });
  }, []);

  // Load Quick Emoji catalog from backoffice once chat opens (or retry when popover opens).
  useEffect(() => {
    if (!open) {
      setQuickOpen(false);
      return;
    }
    if (!quickCatalog && quickStatus === 'idle') {
      fetchQuickCatalog(false);
    }
  }, [open, quickCatalog, quickStatus, fetchQuickCatalog]);

  useEffect(() => {
    if (quickOpen && !quickCatalog && quickStatus === 'failed') {
      fetchQuickCatalog(true);
    }
  }, [quickOpen, quickCatalog, quickStatus, fetchQuickCatalog]);

  // Close Quick Emoji popover on outside click.
  useEffect(() => {
    if (!quickOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (quickArea.current && !quickArea.current.contains(event.target as Node)) {
        setQuickOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [quickOpen]);

  // Dismiss any floating previews from newly blocked users immediately.
  useEffect(() => {
    if (!blockedIds.length) return;
    setFloating(prev => prev.filter(item => !blockedSet.has(item.message.memberId)));
  }, [blockedIds, blockedSet]);

  // Support external whisper trigger (e.g., from Friends page or Player Profile).
  useEffect(() => {
    if (!whisperRequest) return;
    setWhisperTarget({ id: whisperRequest.id, name: whisperRequest.name });
    setSendError('');
    setQuickOpen(false);
    followTail.current = true;
    dispatch({ type: 'open', tab: 'whisper' });
    requestAnimationFrame(() => input.current?.focus({ preventScroll: true }));
  }, [whisperRequest]);

  // Combine online players + current room participants for instant whisper selection.
  const whisperCandidates = useMemo(() => {
    const map = new Map<string, OnlinePlayer>();
    if (activeRoom) {
      for (const p of activeRoom.players) {
        if (p.id !== memberId && !blockedSet.has(p.id)) map.set(p.id, { id: p.id, name: p.name, inRoom: true });
      }
      for (const s of activeRoom.spectators || []) {
        if (s.id !== memberId && !blockedSet.has(s.id) && !map.has(s.id)) map.set(s.id, { id: s.id, name: s.name, inRoom: true });
      }
    }
    for (const o of onlinePlayers) {
      if (o.id === memberId || blockedSet.has(o.id)) continue;
      if (!map.has(o.id)) map.set(o.id, o);
    }
    if (whisperTarget && !blockedSet.has(whisperTarget.id) && !map.has(whisperTarget.id)) {
      map.set(whisperTarget.id, whisperTarget);
    }
    return [...map.values()].sort((a, b) => Number(Boolean(b.inRoom)) - Number(Boolean(a.inRoom)) || a.name.localeCompare(b.name, 'th'));
  }, [activeRoom, onlinePlayers, memberId, blockedSet, whisperTarget]);

  const activeMessages = state[tab];
  // Group consecutive blocked messages in Global/Room channels like Discord.
  const renderedBlocks = useMemo(() => {
    type Block = { kind: 'normal'; message: Message } | { kind: 'blocked'; key: string; messages: Message[] };
    const blocks: Block[] = [];
    for (const message of activeMessages) {
      const isBlockedMsg = message.memberId !== memberId && blockedSet.has(message.memberId);
      if (isBlockedMsg) {
        const prev = blocks[blocks.length - 1];
        if (prev && prev.kind === 'blocked') {
          prev.messages.push(message);
        } else {
          blocks.push({ kind: 'blocked', key: message.id, messages: [message] });
        }
      } else {
        blocks.push({ kind: 'normal', message });
      }
    }
    return blocks;
  }, [activeMessages, blockedSet, memberId]);

  useEffect(() => {
    if (!open) return;
    const target = matchMedia('(pointer: coarse)').matches ? log.current : input.current;
    target?.focus({ preventScroll: true });
  }, [open, tab]);

  useLayoutEffect(() => {
    const list = log.current;
    if (open && list && followTail.current) list.scrollTop = list.scrollHeight;
  }, [open, tab, activeMessages]);

  function close() {
    setQuickOpen(false);
    dispatch({ type: 'close' });
    toggle.current?.focus({ preventScroll: true });
  }

  function startWhisperTo(target: OnlinePlayer) {
    setWhisperTarget(target);
    setSendError('');
    setQuickOpen(false);
    followTail.current = true;
    dispatch({ type: 'open', tab: 'whisper' });
    requestAnimationFrame(() => input.current?.focus({ preventScroll: true }));
  }

  const cooldownSec = Math.max(0, Math.ceil((cooldownUntil - cooldownNow) / 1000));
  const quickCooldownLeftMs = Math.max(0, quickCooldownUntil - quickCooldownNow);
  const quickCooldownLabel = quickCooldownLeftMs > 0 ? `${(quickCooldownLeftMs / 1000).toFixed(1)}s` : '';

  function sendQuickEmoji(preset: QuickEmojiPreset) {
    if (!socket?.connected || quickPending || quickCooldownLeftMs > 0) return;
    if (tab === 'whisper' && !whisperTarget) {
      setQuickOpen(false);
      setSendError('กรุณาเลือกผู้เล่นที่ต้องการกระซิบด้านบนก่อนส่ง Quick Emoji');
      return;
    }
    setQuickOpen(false);
    setQuickPending(true);
    setSendError('');
    const payload =
      tab === 'room'
        ? { channel: 'room', quickEmojiId: preset.id }
        : tab === 'whisper'
          ? { channel: 'whisper', toMemberId: whisperTarget?.id, toName: whisperTarget?.name, quickEmojiId: preset.id }
          : { channel: 'global', quickEmojiId: preset.id };
    socket.timeout(8000).emit('chat:send', payload, (error: Error | null, response: { ok: boolean; error?: string; message?: Message }) => {
      setQuickPending(false);
      if (error || !response?.ok) {
        const errMsg = response?.error || 'ส่ง Quick Emoji ไม่สำเร็จ กรุณาลองใหม่';
        setSendError(errMsg);
        const secMatch = errMsg.match(/(\d+)\s*วินาที/);
        if (secMatch) {
          const now = Date.now();
          setQuickCooldownUntil(now + Number(secMatch[1]) * 1000);
          setQuickCooldownNow(now);
        }
        return;
      }
      const now = Date.now();
      setQuickCooldownUntil(now + (quickCatalog?.cooldownMs ?? DEFAULT_QUICK_EMOJI_COOLDOWN_MS));
      setQuickCooldownNow(now);
      followTail.current = true;
      if (response.message) {
        const sentCh: Channel = response.message.channel === 'room' || response.message.channel === 'whisper' ? response.message.channel : 'global';
        dispatch({ type: 'message', message: response.message, mine: true, globalHidden: globalHiddenRef.current, blocked: false });
        if (sentCh !== tab) dispatch({ type: 'tab', tab: sentCh });
      }
      if (log.current) log.current.scrollTop = log.current.scrollHeight;
    });
  }

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || !socket?.connected || pending || cooldownSec > 0) return;
    const isSlashWhisper = /^\/(?:w|whisper)\s+/i.test(text);
    if (tab === 'whisper' && !isSlashWhisper && !whisperTarget) {
      setSendError('กรุณาเลือกผู้เล่นที่ต้องการกระซิบด้านบน หรือพิมพ์ /w ชื่อผู้เล่น ข้อความ');
      return;
    }
    setPending(true);
    setSendError('');
    const payload = isSlashWhisper
      ? { text }
      : tab === 'room'
        ? { channel: 'room', text }
        : tab === 'whisper'
          ? { channel: 'whisper', toMemberId: whisperTarget?.id, toName: whisperTarget?.name, text }
          : { channel: 'global', text };
    socket.timeout(8000).emit('chat:send', payload, (error: Error | null, response: { ok: boolean; error?: string; message?: Message }) => {
      setPending(false);
      if (error || !response?.ok) {
        const errMsg = response?.error || 'ส่งข้อความไม่สำเร็จ กรุณาลองใหม่';
        setSendError(errMsg);
        const secMatch = errMsg.match(/(\d+)\s*วินาที/);
        if (secMatch) {
          setCooldownUntil(Date.now() + Number(secMatch[1]) * 1000);
          setCooldownNow(Date.now());
        }
        return;
      }
      followTail.current = true;
      if (response.message) {
        const sentCh: Channel = response.message.channel === 'room' || response.message.channel === 'whisper' ? response.message.channel : 'global';
        dispatch({ type: 'message', message: response.message, mine: true, globalHidden: globalHiddenRef.current, blocked: false });
        if (sentCh !== tab) dispatch({ type: 'tab', tab: sentCh });
      }
      if (log.current) log.current.scrollTop = log.current.scrollHeight;
      setDraft(current => (current.trim() === text ? '' : current));
    });
  }

  const visibleUnread = (globalHidden ? 0 : unread.global) + unread.room + unread.whisper;
  const channelLabel = (ch?: Channel) => (ch === 'room' ? 'ห้อง' : ch === 'whisper' ? 'กระซิบ' : 'โลก');

  return createPortal(
    <div
      ref={rootRef}
      className={`world-chat${open ? ' is-open' : ''}${quickOpen ? ' is-quick-open' : ''}`}
      data-kb-open={keyboardOpen ? 'true' : undefined}
      onKeyDown={event => {
        if (open && event.key === 'Escape' && !event.nativeEvent.isComposing) {
          event.preventDefault();
          event.stopPropagation();
          if (quickOpen) {
            setQuickOpen(false);
          } else {
            close();
          }
        }
      }}
    >
      {/* Floating live message preview (holds 5s then fades out; capped max height; hides global when globalHidden is enabled) */}
      {!open && floating.length > 0 && (
        <div className="world-chat-feed" aria-live="polite" aria-label="ข้อความแชทล่าสุด">
          {floating.map(({ message, fading }) => {
            const ch: Channel = message.channel === 'room' || message.channel === 'whisper' ? message.channel : 'global';
            const mine = message.memberId === memberId;
            return (
              <div key={message.id} className={`world-chat-toast is-${ch}${message.quickEmoji ? ' is-quick-emoji' : ''}${fading ? ' is-fading' : ''}`}>
                <Avatar name={message.name} avatarUrl={message.avatarUrl} size="sm" index={mine ? 1 : 0}
                  onOpen={onOpenProfile && (() => onOpenProfile(message.memberId))} />
                <button type="button" className="world-chat-toast-body"
                onClick={() => {
                  if (ch === 'whisper' && !mine) {
                    startWhisperTo({ id: message.memberId, name: message.name });
                  } else {
                    followTail.current = true;
                    dispatch({ type: 'open', tab: ch });
                  }
                }}
              >
                <span className={`world-chat-toast-tag is-${ch}`}>{channelLabel(ch)}</span>
                {ch === 'room' && message.senderRole === 'spectator' && (
                  <span className="world-chat-toast-role">ผู้ชม</span>
                )}
                <strong>
                  {ch === 'whisper'
                    ? mine
                      ? `ถึง ${message.toName || 'ผู้เล่น'}`
                      : `${message.name} กระซิบ`
                    : message.name}
                  :
                </strong>
                {message.quickEmoji ? (
                  <span className="world-chat-toast-text is-quick">
                    <span className="world-chat-toast-emoji" aria-hidden="true">{message.quickEmoji.emoji}</span>
                    <span>{message.quickEmoji.label}</span>
                  </span>
                ) : (
                  <span className="world-chat-toast-text">{message.text}</span>
                )}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {open && (
        <section className="world-chat-panel" id={panelId} aria-labelledby={headingId}>
          <header className="world-chat-header">
            <span className="world-chat-symbol">
              {tab === 'room' ? <DoorOpen size={19} /> : tab === 'whisper' ? <Lock size={19} /> : <Globe size={19} />}
            </span>
            <div>
              <h2 id={headingId}>
                {tab === 'room' ? `แชทห้อง${activeRoom?.code ? ` (${activeRoom.code})` : ''}` : tab === 'whisper' ? 'กระซิบส่วนตัว' : 'แชทโลก'}
              </h2>
              <p role="status">
                {!connected
                  ? 'กำลังเชื่อมต่อ…'
                  : tab === 'room'
                    ? 'เห็นเฉพาะคนในห้อง · ลบอัตโนมัติเมื่อห้องยุบ'
                    : tab === 'whisper'
                      ? 'เห็นเฉพาะผู้ส่งและผู้รับ'
                      : globalHidden
                        ? 'ซ่อนแจ้งเตือนแชทโลกอยู่ (กดเปิดดูเองได้)'
                        : 'สมาชิกออนไลน์ทุกห้อง'}
              </p>
            </div>
            <div className="world-chat-head-actions">
              <button
                type="button"
                className={`icon-button ${globalHidden ? 'is-muted' : ''}`}
                aria-pressed={globalHidden}
                aria-label={globalHidden ? 'เปิดแสดงแจ้งเตือนแชทโลก' : 'ซ่อนแจ้งเตือนแชทโลก'}
                title={globalHidden ? 'แชทโลกถูกซ่อนอยู่ · คลิกเพื่อเปิดแสดงข้อความใหม่' : 'ซ่อนแชทโลก (ไม่แสดงข้อความใหม่จนกว่าจะเปิดอ่านเอง)'}
                onClick={toggleGlobalHidden}
              >
                {globalHidden ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
              <button type="button" className="icon-button" aria-label="ปิดแชท" onClick={close}>
                <X size={20} />
              </button>
            </div>
          </header>

          <div className="world-chat-tabs" role="tablist" aria-label="ช่องแชท">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'global'}
              className={`world-chat-tab ${tab === 'global' ? 'is-active' : ''}`}
              onClick={() => { followTail.current = true; setSendError(''); setQuickOpen(false); dispatch({ type: 'tab', tab: 'global' }); }}
            >
              <Globe size={14} />
              <span>แชทโลก</span>
              {!globalHidden && unread.global > 0 && <b className="world-chat-tab-badge">{unread.global === 100 ? '99+' : unread.global}</b>}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'room'}
              disabled={!activeRoomId}
              title={activeRoomId ? 'แชทเฉพาะผู้เล่นและผู้ชมในห้องนี้ (หายไปเมื่อห้องยุบ)' : 'เข้าห้องเล่นหรือเข้าชมก่อนเพื่อใช้แชทห้อง'}
              className={`world-chat-tab ${tab === 'room' ? 'is-active' : ''}`}
              onClick={() => { followTail.current = true; setSendError(''); setQuickOpen(false); dispatch({ type: 'tab', tab: 'room' }); }}
            >
              <DoorOpen size={14} />
              <span>แชทห้อง</span>
              {unread.room > 0 && <b className="world-chat-tab-badge">{unread.room === 100 ? '99+' : unread.room}</b>}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'whisper'}
              className={`world-chat-tab ${tab === 'whisper' ? 'is-active' : ''}`}
              onClick={() => { followTail.current = true; setSendError(''); setQuickOpen(false); dispatch({ type: 'tab', tab: 'whisper' }); }}
            >
              <AtSign size={14} />
              <span>กระซิบ</span>
              {unread.whisper > 0 && <b className="world-chat-tab-badge is-whisper">{unread.whisper === 100 ? '99+' : unread.whisper}</b>}
            </button>
          </div>

          {tab === 'global' && globalHidden && (
            <div className="world-chat-banner">
              <BellOff size={14} />
              <span>ปิดการเด้งแจ้งเตือนแชทโลกอยู่</span>
              <button type="button" className="text-button" onClick={toggleGlobalHidden}>เปิดแสดงใหม่</button>
            </div>
          )}

          {tab === 'whisper' && (
            <div className="world-chat-whisper-bar">
              <div className="world-chat-whisper-pick">
                <span>ถึง:</span>
                <CustomSelect
                  variant="compact"
                  ariaLabel="เลือกผู้เล่นที่จะกระซิบ"
                  placeholder="-- เลือกผู้เล่นที่ออนไลน์ --"
                  value={whisperTarget?.id || ''}
                  onChange={val => {
                    const found = whisperCandidates.find(p => p.id === val) || null;
                    setWhisperTarget(found);
                    setSendError('');
                  }}
                  options={[
                    { value: '', label: '-- เลือกผู้เล่นที่ออนไลน์ --' },
                    ...whisperCandidates.map(p => ({
                      value: p.id,
                      label: `${p.name}${p.inRoom ? ' (ในห้องนี้)' : ''}`,
                    })),
                  ]}
                />
              </div>
              <button type="button" className="icon-button" title="รีเฟรชรายชื่อผู้เล่นออนไลน์" aria-label="รีเฟรชรายชื่อผู้เล่นออนไลน์" onClick={fetchOnlinePlayers}>
                <RefreshCw size={14} />
              </button>
            </div>
          )}

          <div
            className="world-chat-log"
            role="log"
            aria-label={`ข้อความ${tab === 'room' ? 'แชทห้อง' : tab === 'whisper' ? 'กระซิบ' : 'แชทโลก'}`}
            aria-relevant="additions"
            tabIndex={0}
            ref={log}
            onScroll={event => {
              const list = event.currentTarget;
              followTail.current = list.scrollHeight - list.scrollTop - list.clientHeight < 36;
            }}
          >
            {renderedBlocks.map(block => {
              const renderSingleMessage = (message: Message, isRevealedBlocked = false) => {
                const mine = message.memberId === memberId;
                const isWhisper = message.channel === 'whisper';
                const partner: OnlinePlayer | null = isWhisper
                  ? mine && message.toMemberId
                    ? { id: message.toMemberId, name: message.toName || 'ผู้เล่น' }
                    : !mine
                      ? { id: message.memberId, name: message.name }
                      : null
                  : !mine
                    ? { id: message.memberId, name: message.name }
                    : null;
                const isMenuOpen = activeUserMenuMsgId === message.id;
                const partnerBlocked = partner ? blockedSet.has(partner.id) : false;
                return (
                  <article key={message.id} className={`world-chat-message${mine ? ' mine' : ''}${isWhisper ? ' is-whisper' : ''}${isRevealedBlocked ? ' is-blocked-revealed' : ''}`}>
                    <Avatar name={message.name} avatarUrl={message.avatarUrl} index={mine ? 1 : 0}
                      onOpen={onOpenProfile && (() => { setActiveUserMenuMsgId(null); onOpenProfile(message.memberId); })} />
                    <div className="world-chat-entry">
                      <div className="world-chat-byline">
                        {partner ? (
                          <button
                            type="button"
                            className="world-chat-name-btn"
                            title={`คลิกเพื่อดูตัวเลือกสำหรับ ${partner.name}`}
                            onClick={() => setActiveUserMenuMsgId(prev => (prev === message.id ? null : message.id))}
                          >
                            <strong>
                              {isWhisper
                                ? mine
                                  ? `คุณ → ${message.toName || 'ผู้เล่น'}`
                                  : `${message.name} → คุณ`
                                : message.name}
                            </strong>
                          </button>
                        ) : (
                          <strong>{message.name}{mine && ' (คุณ)'}</strong>
                        )}
                        {message.senderRole === 'spectator' && (
                          <span className="world-chat-role-pill">
                            <Eye size={10} aria-hidden="true" />
                            ผู้ชม
                          </span>
                        )}
                        <time dateTime={message.createdAt} title={formatDateSafe(message.createdAt)}>
                          {formatTimeSafe(message.createdAt)}
                        </time>
                        {!mine && onReport && (
                          <span className="world-chat-msg-actions">
                            <button
                              type="button"
                              className="world-chat-mini-action"
                              title="รายงานข้อความนี้"
                              aria-label={`รายงานข้อความของ ${message.name}`}
                              onClick={() =>
                                onReport({
                                  targetMemberId: message.memberId,
                                  targetName: message.name,
                                  targetType: 'message',
                                  messageId: message.id,
                                  channel: message.channel || tab,
                                  roomId: message.roomId || activeRoomId || undefined,
                                  messageText: message.text,
                                  messageCreatedAt: message.createdAt,
                                })
                              }
                            >
                              <Flag size={12} />
                            </button>
                          </span>
                        )}
                      </div>
                      {message.quickEmoji ? (
                        <div className={`world-chat-quick-bubble is-${message.quickEmoji.kind}`}>
                          <span className="world-chat-quick-emoji" aria-hidden="true">{message.quickEmoji.emoji}</span>
                          <span className="world-chat-quick-label">{message.quickEmoji.label}</span>
                        </div>
                      ) : (
                        <p>{message.text}</p>
                      )}
                      {isMenuOpen && partner && (
                        <div className="world-chat-user-menu" role="menu" aria-label={`ตัวเลือกสำหรับ ${partner.name}`}>
                          {onOpenProfile && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setActiveUserMenuMsgId(null);
                                onOpenProfile(partner.id);
                              }}
                            >
                              <UserRound size={12} />
                              โปรไฟล์
                            </button>
                          )}
                          {!partnerBlocked && activeRoom && onInviteFromChat && !isInActiveRoom?.(partner.id) &&
                            ((activeRoom.mode !== 'singleplayer' && activeRoom.status === 'waiting' && activeRoom.players.length < activeRoom.maxPlayers) || activeRoom.allowSpectators !== false) && (
                            <button
                              type="button"
                              role="menuitem"
                              disabled={Boolean(invitedIds?.has(partner.id))}
                              onClick={() => {
                                setActiveUserMenuMsgId(null);
                                void onInviteFromChat(partner);
                              }}
                            >
                              <UserPlus size={12} />
                              {invitedIds?.has(partner.id)
                                ? 'ส่งคำเชิญแล้ว'
                                : activeRoom.mode !== 'singleplayer' && activeRoom.status === 'waiting' && activeRoom.players.length < activeRoom.maxPlayers
                                  ? 'เชิญเข้าห้อง'
                                  : 'เชิญเข้าชม'}
                            </button>
                          )}
                          {!partnerBlocked && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setActiveUserMenuMsgId(null);
                                startWhisperTo(partner);
                              }}
                            >
                              <AtSign size={12} />
                              กระซิบ
                            </button>
                          )}
                          {partnerBlocked
                            ? onUnblockUser && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setActiveUserMenuMsgId(null);
                                    onUnblockUser(partner.id, partner.name);
                                  }}
                                >
                                  <RotateCcw size={12} />
                                  ปลดบล็อก
                                </button>
                              )
                            : onBlockUser && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  className="is-danger"
                                  onClick={() => {
                                    setActiveUserMenuMsgId(null);
                                    onBlockUser(partner.id, partner.name);
                                  }}
                                >
                                  <Ban size={12} />
                                  บล็อก
                                </button>
                              )}
                          {onReport && (
                            <button
                              type="button"
                              role="menuitem"
                              className="is-danger"
                              onClick={() => {
                                setActiveUserMenuMsgId(null);
                                onReport({
                                  targetMemberId: partner.id,
                                  targetName: partner.name,
                                  targetType: 'message',
                                  messageId: message.id,
                                  channel: message.channel || tab,
                                  roomId: message.roomId || activeRoomId || undefined,
                                  messageText: message.text,
                                  messageCreatedAt: message.createdAt,
                                });
                              }}
                            >
                              <Flag size={12} />
                              รายงาน
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </article>
                );
              };

              if (block.kind === 'normal') {
                return renderSingleMessage(block.message, false);
              }

              const expanded = revealedBlockedKeys.has(block.key);
              const count = block.messages.length;
              return (
                <div className="world-chat-blocked-group" key={`blk-${block.key}`}>
                  <div className="world-chat-blocked-bar">
                    <span className="world-chat-blocked-label">
                      <Ban size={13} aria-hidden="true" />
                      {count === 1 ? '1 ข้อความจากผู้ใช้ที่ถูกบล็อก' : `${count} ข้อความจากผู้ใช้ที่ถูกบล็อก`}
                    </span>
                    <button
                      type="button"
                      className="world-chat-blocked-toggle"
                      aria-expanded={expanded}
                      onClick={() =>
                        setRevealedBlockedKeys(prev => {
                          const next = new Set(prev);
                          if (next.has(block.key)) next.delete(block.key);
                          else next.add(block.key);
                          return next;
                        })
                      }
                    >
                      {expanded ? 'ซ่อนข้อความ' : 'แสดงข้อความ'}
                    </button>
                  </div>
                  {expanded && (
                    <div className="world-chat-blocked-revealed">
                      {block.messages.map(msg => renderSingleMessage(msg, true))}
                    </div>
                  )}
                </div>
              );
            })}
            {!activeMessages.length && (tab !== 'global' || historyStatus !== 'failed' || !connected) && (
              <p className="world-chat-empty">
                {!connected
                  ? 'แชทจะพร้อมเมื่อเชื่อมต่อแล้ว'
                  : tab === 'room'
                    ? 'ยังไม่มีข้อความในห้องนี้ · ข้อความห้องจะหายไปเมื่อห้องยุบ'
                    : tab === 'whisper'
                      ? 'ยังไม่มีข้อความกระซิบ · เลือกผู้เล่นด้านบน หรือคลิกชื่อผู้เล่นในแชทเพื่อกระซิบ'
                      : historyStatus === 'ready'
                        ? 'ยังไม่มีข้อความ'
                        : 'กำลังโหลดข้อความ…'}
              </p>
            )}
            {tab === 'global' && connected && historyStatus === 'failed' && (
              <div className="world-chat-empty">
                โหลดข้อความไม่สำเร็จ <button type="button" className="text-button" onClick={() => setRetry(value => value + 1)}>ลองอีกครั้ง</button>
              </div>
            )}
          </div>

          <form className="world-chat-compose" onSubmit={send}>
            {sendError && (
              <p className="form-error world-chat-error" role="alert">
                <ShieldAlert size={13} /> {sendError}
              </p>
            )}
            <div className="world-chat-compose-row" ref={quickArea}>
              {quickOpen && (
                <div className="world-chat-quick-popover" role="dialog" aria-label="เลือก Quick Emoji หรือข้อความด่วน">
                  <div className="world-chat-quick-head">
                    <div className="world-chat-quick-tabs" role="tablist" aria-label="หมวดหมู่ Quick Emoji">
                      <button
                        type="button"
                        role="tab"
                        aria-selected={quickTab === 'emoji'}
                        className={`world-chat-quick-tab ${quickTab === 'emoji' ? 'is-active' : ''}`}
                        onClick={() => setQuickTab('emoji')}
                      >
                        อีโมจิ
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={quickTab === 'phrase'}
                        className={`world-chat-quick-tab ${quickTab === 'phrase' ? 'is-active' : ''}`}
                        onClick={() => setQuickTab('phrase')}
                      >
                        ข้อความด่วน
                      </button>
                    </div>
                    {quickCooldownLabel && (
                      <span className="world-chat-quick-cd-pill">{quickCooldownLabel}</span>
                    )}
                  </div>

                  {quickCatalog ? (
                    quickTab === 'emoji' ? (
                      <div className="world-chat-quick-emoji-grid" role="tabpanel">
                        {quickCatalog.emojis.map(item => (
                          <button
                            key={item.id}
                            type="button"
                            className="world-chat-quick-emoji-tile"
                            disabled={!connected || quickPending || quickCooldownLeftMs > 0}
                            title={item.label}
                            onClick={() => sendQuickEmoji(item)}
                          >
                            <span className="world-chat-quick-emoji-char" aria-hidden="true">{item.emoji}</span>
                            <span className="world-chat-quick-emoji-caption">{item.label}</span>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="world-chat-quick-phrase-grid" role="tabpanel">
                        {quickCatalog.phrases.map(item => (
                          <button
                            key={item.id}
                            type="button"
                            className="world-chat-quick-phrase-btn"
                            disabled={!connected || quickPending || quickCooldownLeftMs > 0}
                            onClick={() => sendQuickEmoji(item)}
                          >
                            <span className="world-chat-quick-phrase-emoji" aria-hidden="true">{item.emoji}</span>
                            <span className="world-chat-quick-phrase-label">{item.label}</span>
                          </button>
                        ))}
                      </div>
                    )
                  ) : quickStatus === 'failed' ? (
                    <div className="world-chat-quick-empty">
                      <span>โหลด Quick Emoji ไม่สำเร็จ</span>
                      <button type="button" className="text-button" onClick={() => fetchQuickCatalog(true)}>
                        ลองอีกครั้ง
                      </button>
                    </div>
                  ) : (
                    <p className="world-chat-quick-empty">กำลังโหลด Quick Emoji…</p>
                  )}

                  {quickCooldownLabel && (
                    <div className="world-chat-quick-foot">
                      พร้อมส่ง Quick Emoji อีกครั้งใน {quickCooldownLabel}
                    </div>
                  )}
                </div>
              )}
              <button
                type="button"
                className={`world-chat-quick-trigger ${quickOpen ? 'is-open' : ''}`}
                aria-expanded={quickOpen}
                aria-haspopup="dialog"
                aria-label="ส่ง Quick Emoji หรือข้อความด่วน"
                title={quickCooldownLabel ? `รอ ${quickCooldownLabel}` : 'Quick Emoji / ข้อความด่วน'}
                disabled={!connected}
                onClick={() => {
                  setQuickOpen(prev => {
                    const next = !prev;
                    if (next && matchMedia('(pointer: coarse)').matches) {
                      input.current?.blur();
                    }
                    return next;
                  });
                }}
              >
                {quickCooldownLabel ? (
                  <span className="world-chat-cd">{quickCooldownLabel}</span>
                ) : (
                  <Smile size={18} />
                )}
              </button>
              <input
                ref={input}
                aria-label="ข้อความแชท"
                enterKeyHint="send"
                placeholder={
                  tab === 'room'
                    ? 'พิมพ์ถึงทุกคนในห้อง…'
                    : tab === 'whisper'
                      ? whisperTarget
                        ? `กระซิบถึง ${whisperTarget.name}…`
                        : 'เลือกผู้เล่นด้านบน หรือพิมพ์ /w ชื่อ ข้อความ'
                      : 'พิมพ์ข้อความ… (หรือ /w ชื่อ ข้อความ)'
                }
                autoComplete="off"
                value={draft}
                maxLength={maxLength}
                onFocus={() => {
                  setQuickOpen(false);
                  followTail.current = true;
                  syncVisualViewport();
                  window.setTimeout(syncVisualViewport, 120);
                  window.setTimeout(syncVisualViewport, 320);
                }}
                onBlur={() => {
                  window.setTimeout(syncVisualViewport, 120);
                }}
                onChange={event => setDraft(event.target.value)}
              />
              <button
                type="submit"
                className="button primary"
                aria-label="ส่งข้อความ"
                title={cooldownSec > 0 ? `รอ ${cooldownSec} วินาที` : 'ส่งข้อความ'}
                disabled={!connected || !draft.trim() || pending || cooldownSec > 0}
              >
                {cooldownSec > 0 ? <span className="world-chat-cd">{cooldownSec}s</span> : <Send size={17} />}
              </button>
            </div>
          </form>
        </section>
      )}

      <button
        type="button"
        className="button primary world-chat-toggle"
        ref={toggle}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={visibleUnread ? `แชท มี ${visibleUnread >= 100 ? '99+' : visibleUnread} ข้อความใหม่` : 'แชท'}
        title="แชท"
        onClick={() => { if (!open) followTail.current = true; dispatch({ type: 'toggle' }); }}
      >
        <MessageCircle size={20} aria-hidden="true" />
        {visibleUnread > 0 && <span className="world-chat-unread" aria-hidden="true">{visibleUnread >= 100 ? '99+' : visibleUnread}</span>}
      </button>
    </div>,
    portalTarget ?? document.body,
  );
}
