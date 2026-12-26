import { useRef, useState, type ReactNode } from 'react';
import { Check, DoorOpen, Eye, EyeOff, Gamepad2, KeyRound, Link2, Loader2, Lock, Plus, Search, Shuffle, User, Users } from 'lucide-react';
import type { Game, Room } from './types';
import type { PlayerPreferences } from './game-client-protocol';
import { buildRoomLink, copyText } from './lib';
import { Badge, Dialog, Empty, GameArt, Switch } from './ui';
import GamePickerButton from './GamePickerButton';
import PasswordInput from './PasswordInput';

type GamePickerProps = {
  title?: string;
  description?: string;
  games: Game[];
  selectedId?: string;
  controls?: ReactNode;
  currentPlayers?: number;
  allowOverflow?: boolean;
  showModeFilter?: boolean;
  busy?: boolean;
  /** Extra first card, e.g. "ทุกเกม" on the history page. */
  allOption?: { id: string; label: string; description?: string };
  /** Small note per game id, e.g. "เล่นแล้ว 12 ครั้ง". */
  notes?: Record<string, string>;
  onSelect: (gameId: string) => void;
  onClose: () => void;
};

export function GamePickerModal({
  title = 'เลือกเกม',
  description = 'เลือกเกมจากหน้าปกด้านล่างเพื่อเปลี่ยนเกมทันที',
  games,
  selectedId,
  controls,
  currentPlayers = 0,
  allowOverflow = false,
  showModeFilter = false,
  busy = false,
  allOption,
  notes,
  onSelect,
  onClose,
}: GamePickerProps) {
  const [search, setSearch] = useState('');
  const [modeFilter, setModeFilter] = useState<'all' | 'multiplayer' | 'singleplayer'>('all');
  const searchInput = useRef<HTMLInputElement>(null);
  const q = search.trim().toLowerCase();
  const list = games.filter(g => {
    if (showModeFilter && modeFilter !== 'all') {
      if (modeFilter === 'singleplayer' && g.mode !== 'singleplayer' && g.minPlayers !== 1) return false;
      if (modeFilter === 'multiplayer' && g.mode !== 'multiplayer') return false;
    }
    return !q || g.name.toLowerCase().includes(q) || g.description.toLowerCase().includes(q);
  });
  return (
    <Dialog centered wide title={title} description={description} initialFocus={searchInput} onClose={() => { if (!busy) onClose(); }}>
      <div className="game-picker-modal">
        <label className="search-box game-picker-search">
          <Search size={17} />
          <input ref={searchInput} aria-label="ค้นหาเกม" placeholder="ค้นหาชื่อเกม…" value={search} onChange={e => setSearch(e.target.value)} />
          <span className="game-picker-count" aria-live="polite">{list.length} เกม</span>
        </label>
        {showModeFilter && (
          <div className="game-picker-mode-tabs" role="tablist" aria-label="กรองตามประเภทเกม">
            {([
              ['all', 'ทุกเกม'],
              ['multiplayer', 'เล่นหลายคน'],
              ['singleplayer', 'เล่นคนเดียวได้'],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={modeFilter === id}
                className={`button ${modeFilter === id ? 'primary' : 'secondary'} small`}
                onClick={() => setModeFilter(id)}
              >
                {id === 'singleplayer' ? <User size={13} /> : id === 'multiplayer' ? <Users size={13} /> : <Gamepad2 size={13} />}
                {label}
              </button>
            ))}
          </div>
        )}
        {controls}
        {list.length || (allOption && !q) ? (
          <div className="game-picker-grid" role="listbox" aria-label="รายการเกม">
            {allOption && !q && (
              <button
                type="button"
                role="option"
                aria-selected={selectedId === allOption.id}
                className={`game-picker-card game-picker-all ${selectedId === allOption.id ? 'is-selected' : ''}`}
                disabled={busy}
                onClick={() => onSelect(allOption.id)}
              >
                <div className="game-picker-thumb game-picker-all-thumb">
                  <Gamepad2 size={44} strokeWidth={1.5} />
                  {selectedId === allOption.id && <span className="game-picker-badge is-selected"><Check size={12} />กำลังเลือก</span>}
                </div>
                <div className="game-picker-info">
                  <strong>{allOption.label}</strong>
                  {allOption.description && <span>{allOption.description}</span>}
                </div>
              </button>
            )}
            {list.map(g => {
              const selected = g.id === selectedId;
              const tooMany = currentPlayers > g.maxPlayers;
              const blocked = tooMany && !allowOverflow;
              const cap = g.minPlayers === g.maxPlayers ? `${g.maxPlayers} คน` : `${g.minPlayers}–${g.maxPlayers} คน`;
              return (
                <button
                  key={g.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  className={`game-picker-card ${selected ? 'is-selected' : ''} ${blocked ? 'is-disabled' : ''} ${tooMany && allowOverflow ? 'is-overflow' : ''}`}
                  disabled={busy || blocked}
                  onClick={() => onSelect(g.id)}
                >
                  <div className="game-picker-thumb">
                    <GameArt gameId={g.id} name={g.name} color={g.color} coverUrl={g.coverUrl} large />
                    {selected && <span className="game-picker-badge is-selected"><Check size={12} />กำลังเลือก</span>}
                    {tooMany && !allowOverflow && <span className="game-picker-badge is-full">คนเกิน ({currentPlayers}/{g.maxPlayers})</span>}
                    {tooMany && allowOverflow && <span className="game-picker-badge is-overflow">เกิน ({currentPlayers}/{g.maxPlayers}) · ตัดเป็นผู้ชมอัตโนมัติ</span>}
                  </div>
                  <div className="game-picker-info">
                    <strong title={g.name}>{g.name}</strong>
                    <span><Users size={12} />{cap}</span>
                    {notes?.[g.id] && <span className="game-picker-note">{notes[g.id]}</span>}
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <Empty title="ไม่พบเกมที่ค้นหา" description="ลองใช้คำค้นอื่นเพื่อดูรายชื่อเกมทั้งหมด" />
        )}
      </div>
    </Dialog>
  );
}

type Send = (event: string, payload?: object) => Promise<boolean>;
type LobbyProps = {
  games: Game[];
  rooms: Room[];
  memberId?: string | null;
  defaultAllowSpectators?: boolean;
  busy: boolean;
  connected: boolean;
  send: Send;
  onWatch?: (room: Room, password?: string) => Promise<boolean>;
  onCreate?: () => void;
  onPreferencesChange?: (patch: PlayerPreferences) => void;
  onNotify?: (message: string, error?: boolean) => void;
};
const LIVE_STATUS: Record<string, string> = { order_draw: 'กำลังจับลำดับ', playing: 'กำลังแข่งขัน', finished: 'จบเกมแล้ว' };

export default function RoomLobby({
  games,
  rooms,
  memberId,
  defaultAllowSpectators,
  busy,
  connected,
  send,
  onWatch,
  onPreferencesChange,
  onNotify,
}: LobbyProps) {
  const [query, setQuery] = useState('');
  const [gameId, setGameId] = useState('');
  const [code, setCode] = useState('');
  const [availableOnly, setAvailableOnly] = useState(true);
  const [joining, setJoining] = useState('');
  const [copiedKey, setCopiedKey] = useState('');
  const [passwordPrompt, setPasswordPrompt] = useState<Room | null>(null);
  const [promptMode, setPromptMode] = useState<'join' | 'watch'>('join');
  const [joinPassword, setJoinPassword] = useState('');
  const passwordInput = useRef<HTMLInputElement>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomPassword, setNewRoomPassword] = useState('');
  const [newAllowSpectators, setNewAllowSpectators] = useState(defaultAllowSpectators ?? true);
  const [newAllowFriendJoin, setNewAllowFriendJoin] = useState<boolean>();
  const roomNameInput = useRef<HTMLInputElement>(null);

  async function copyRoomShareLink(target: Room, action: 'join' | 'watch') {
    const ok = await copyText(buildRoomLink(target.id, action));
    if (ok) {
      const key = `${action}:${target.id}`;
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(curr => (curr === key ? '' : curr)), 2000);
      onNotify?.(action === 'watch' ? 'คัดลอกลิงก์ชมสดแล้ว ส่งให้เพื่อนเปิดดูได้เลย' : 'คัดลอกลิงก์เชิญเข้าห้องแล้ว ส่งให้เพื่อนได้เลย');
    } else {
      onNotify?.('คัดลอกลิงก์ไม่สำเร็จ กรุณาลองอีกครั้ง', true);
    }
  }

  // Waiting rooms visible in lobby:
  // - Blank hub rooms (not yet assigned a game)
  // - Multiplayer waiting rooms
  // - Singleplayer waiting rooms that allow spectators
  const waiting = rooms.filter(
    room =>
      room.status === 'waiting' &&
      (!room.gameId || room.mode === 'multiplayer' || room.allowSpectators !== false),
  );
  const live = rooms.filter(
    room =>
      room.status !== 'waiting' &&
      room.allowSpectators !== false &&
      !room.players.some(player => player.id === memberId) &&
      (!gameId || room.gameId === gameId),
  );

  // Public joinable rooms eligible for Random Join (no password, no coin wager, open player seat)
  const quickCandidates = waiting.filter(room => {
    if (room.coinWager || room.hasPassword || room.players.length >= room.maxPlayers) return false;
    if (room.players.some(p => p.id === memberId)) return false;
    if (!room.gameId) return !gameId;
    if (room.mode !== 'multiplayer') return false;
    return !gameId || room.gameId === gameId;
  });
  const canQuickJoin = quickCandidates.length > 0;
  const availableCount = waiting.filter(room => room.players.length < room.maxPlayers && room.mode !== 'singleplayer').length;

  const codedRoom = code.length === 6 ? rooms.find(room => room.code === code) : undefined;
  const codedCanJoin = Boolean(
    codedRoom &&
      codedRoom.status === 'waiting' &&
      (!codedRoom.gameId || codedRoom.mode === 'multiplayer') &&
      codedRoom.players.length < codedRoom.maxPlayers,
  );
  const codedCanWatch = Boolean(
    codedRoom &&
      onWatch &&
      codedRoom.allowSpectators !== false &&
      !codedRoom.players.some(player => player.id === memberId),
  );

  const filtered = waiting.filter(room => {
    if (gameId && room.gameId !== gameId) return false;
    if (availableOnly && room.mode !== 'singleplayer' && room.players.length >= room.maxPlayers && room.allowSpectators === false) {
      return false;
    }
    if (availableOnly && room.mode !== 'singleplayer' && room.players.length >= room.maxPlayers) {
      return false;
    }
    const haystack = `${room.name} ${room.gameName || 'รอเลือกเกม'} ${room.code} ${room.players.map(p => p.name).join(' ')}`.toLowerCase();
    return haystack.includes(query.trim().toLowerCase());
  });

  async function join(kind: string, event: string, payload: object) {
    setJoining(kind);
    try {
      return await send(event, payload);
    } finally {
      setJoining('');
    }
  }

  function requestWatch(target: Room) {
    if (!onWatch || target.allowSpectators === false) return;
    if (target.hasPassword) {
      setPromptMode('watch');
      setJoinPassword('');
      setPasswordPrompt(target);
      return;
    }
    setJoining(`watch:${target.id}`);
    void onWatch(target).finally(() => setJoining(''));
  }

  function requestJoinRoom(target: Room) {
    if (target.hasPassword) {
      setPromptMode('join');
      setJoinPassword('');
      setPasswordPrompt(target);
      return;
    }
    void join(target.id, 'room:join', { roomId: target.id, maxEntryFee: target.entryFee });
  }

  async function handleCreateBlankRoom(event: React.FormEvent) {
    event.preventDefault();
    if (busy || !connected) return;
    const ok = await send('room:create', {
      hubMode: true,
      name: newRoomName.trim() || undefined,
      password: newRoomPassword.trim() || undefined,
      allowSpectators: newAllowSpectators,
      allowFriendJoin: newAllowFriendJoin,
      maxEntryFee: 0,
    });
    if (ok) {
      onPreferencesChange?.({ spectators: { allowSpectators: newAllowSpectators } });
      setCreateOpen(false);
      setNewRoomName('');
      setNewRoomPassword('');
      setNewAllowSpectators(defaultAllowSpectators ?? newAllowSpectators);
      setNewAllowFriendJoin(undefined);
    }
  }

  return (
    <section className="room-lobby">
      <div className="lobby-welcome">
        <div>
          <h2>สร้างห้อง ชวนเพื่อน แล้วค่อยเลือกเกม</h2>
          <p>สร้างห้องรอ เลือกเกมและตั้งโหมดเกมได้ทันที หรือเลือกเข้า/สุ่มเข้าห้องที่เปิดอยู่</p>
        </div>
        <button
          type="button"
          className="button primary"
          aria-haspopup="dialog"
          disabled={busy || !connected}
          onClick={() => {
            setNewAllowSpectators(defaultAllowSpectators ?? true);
            setCreateOpen(true);
          }}
        >
          <Plus size={18} />
          สร้างห้อง
        </button>
      </div>

      <div className="lobby-join-options">
        <div className="quick-join">
          <span className="lobby-action-icon"><Shuffle size={26} /></span>
          <div>
            <h3>สุ่มเข้าห้อง</h3>
            <p>
              {canQuickJoin
                ? `มี ${quickCandidates.length} ห้องสาธารณะที่ไม่ได้ล็อกรหัสผ่านและยังว่างอยู่`
                : 'ยังไม่มีห้องสาธารณะที่ไม่ได้ใส่รหัสผ่านและว่างอยู่ขณะนี้'}
            </p>
          </div>
          <button
            type="button"
            className="button primary"
            disabled={busy || !connected || !canQuickJoin}
            onClick={() => void join('quick', 'room:quick-join', { gameId: gameId || undefined, maxEntryFee: 0 })}
          >
            {joining === 'quick' ? <Loader2 className="spin" size={17} /> : <Shuffle size={17} />}
            สุ่มเข้าห้อง
          </button>
        </div>

        <form
          className="join-by-code"
          onSubmit={event => {
            event.preventDefault();
            if (!codedRoom) return;
            if (codedCanJoin) {
              if (codedRoom.hasPassword) {
                setPromptMode('join');
                setJoinPassword('');
                setPasswordPrompt(codedRoom);
                return;
              }
              void join('code', 'room:join', { code, maxEntryFee: codedRoom.entryFee });
              return;
            }
            if (codedCanWatch) requestWatch(codedRoom);
          }}
        >
          <div><KeyRound size={19} /><label htmlFor="join-room-code">มีรหัสห้องจากเพื่อน?</label></div>
          <div className="join-code-controls">
            <input
              id="join-room-code"
              name="roomCode"
              autoComplete="off"
              placeholder="ABC123"
              aria-label="รหัสห้อง 6 ตัว"
              value={code}
              onChange={event => setCode(event.target.value.toUpperCase().replace(/[^A-F0-9]/g, ''))}
              minLength={6}
              maxLength={6}
              pattern="[A-F0-9]{6}"
              required
            />
            {codedCanWatch && !codedCanJoin ? (
              <button type="button" className="button secondary" disabled={busy || !connected} onClick={() => codedRoom && requestWatch(codedRoom)}>
                {joining === `watch:${codedRoom?.id}` ? <Loader2 className="spin" size={17} /> : <Eye size={17} />}
                เข้าชม
              </button>
            ) : (
              <button className="button secondary" disabled={busy || !connected || !codedCanJoin}>
                {joining === 'code' ? <Loader2 className="spin" size={17} /> : <DoorOpen size={17} />}
                เข้าห้อง
              </button>
            )}
            {codedCanJoin && codedCanWatch && (
              <button
                type="button"
                className="icon-button watch-room-button"
                title="เข้าชมห้องนี้ด้วยรหัส"
                aria-label="เข้าชมห้องนี้"
                disabled={busy || !connected}
                onClick={() => codedRoom && requestWatch(codedRoom)}
              >
                <Eye size={17} />
              </button>
            )}
          </div>
          {code.length === 6 && (
            <small role="status">
              {codedRoom
                ? `${codedRoom.gameName || 'รอเลือกเกม'}${codedRoom.hasPassword ? ' · ล็อกรหัสผ่าน' : ''}${codedRoom.allowSpectators === false ? ' · ปิดผู้ชม' : ''}${codedRoom.status !== 'waiting' ? ` · ${LIVE_STATUS[codedRoom.status] || codedRoom.status}` : ''}`
                : 'ไม่พบห้องที่ใช้รหัสนี้'}
            </small>
          )}
        </form>
      </div>

      <section className="panel lobby-room-list">
        <div className="lobby-list-heading">
          <div>
            <h2>ห้องที่รออยู่ <Badge>{availableCount} ห้องว่าง</Badge></h2>
            <p>รวมห้องที่รอเลือกเกม ห้องเกมหลายคน และห้องเล่นคนเดียวที่เปิดรับผู้ชม (อัปเดตสดอัตโนมัติ)</p>
          </div>
          <span className={`lobby-live ${connected ? 'online' : ''}`}><i />{connected ? 'อัปเดตสด' : 'กำลังเชื่อมต่อ'}</span>
        </div>

        <div className="room-search-controls">
          <label className="search-box">
            <Search size={18} />
            <input
              aria-label="ค้นหาห้อง"
              placeholder="ชื่อห้อง รหัส เกม หรือชื่อเพื่อน…"
              value={query}
              onChange={event => setQuery(event.target.value)}
            />
          </label>
          <GamePickerButton
            label="เกม"
            title="เลือกเกมกรองห้อง"
            description="เลือกเกมที่ต้องการดูห้องหรือใช้สำหรับสุ่มเข้าห้อง"
            games={games}
            value={gameId}
            onChange={setGameId}
            allOption={{ id: '', label: 'ทุกเกม', description: `ดูห้องทั้งหมด (${games.length} เกม)` }}
          />
          <label className="room-available-filter">
            <input type="checkbox" checked={availableOnly} onChange={event => setAvailableOnly(event.target.checked)} />
            เฉพาะห้องที่ยังว่าง
          </label>
        </div>

        {filtered.length ? (
          <div className="lobby-room-rows">
            {filtered.map(room => {
              const host = room.players.find(player => player.id === room.hostId);
              const isSolo = Boolean(room.gameId && room.mode === 'singleplayer');
              const full = isSolo || room.players.length >= room.maxPlayers;
              const roomGame = room.gameId ? games.find(g => g.id === room.gameId) : null;
              const allowWatch = room.allowSpectators !== false;
              const watcherCount = room.spectatorCount ?? room.spectators?.length ?? 0;
              const labelGame = room.gameName || 'รอหัวห้องเลือกเกม';
              return (
                <article className="lobby-room-row" key={room.id}>
                  <div className="room-game-cover">
                    {room.gameId ? (
                      <GameArt gameId={room.gameId} name={roomGame?.name || room.gameName} color={roomGame?.color} coverUrl={roomGame?.coverUrl} />
                    ) : (
                      <div className="room-blank-cover"><Gamepad2 size={24} /></div>
                    )}
                  </div>
                  <div className="room-row-description">
                    <h3>
                      {room.name || labelGame}
                      {!room.gameId && <span className="room-pending-badge">รอเลือกเกม</span>}
                      {isSolo && <span className="room-solo-badge">เล่นคนเดียว</span>}
                      {room.hasPassword && <span className="room-lock-badge"><Lock size={11} />ล็อกรหัส</span>}
                      {!allowWatch && <span className="room-nospec-badge"><EyeOff size={11} />ปิดผู้ชม</span>}
                    </h3>
                    <p>{labelGame} <span>·</span> เจ้าของ: {host?.name || 'ไม่ระบุ'}</p>
                    <small>
                      รหัส {room.code}
                      {watcherCount > 0 ? ` · ผู้ชม ${watcherCount} คน` : ''}
                      {room.coinWager ? ` · เดิมพันขั้นต่ำ ${room.coinWager.minimum.toLocaleString()} G&G Coin` : ''}
                    </small>
                  </div>
                  <div className="room-occupancy">
                    <Users size={17} />
                    <strong>{room.players.length}/{room.maxPlayers}</strong>
                    <small>{isSolo ? 'เปิดรับผู้ชม' : full ? 'ห้องเต็ม' : 'รอผู้เล่น'}</small>
                  </div>
                  <div className="room-row-actions">
                    {!isSolo && (
                      <button
                        type="button"
                        className="icon-button room-link-copy-btn"
                        title="คัดลอกลิงก์เชิญ"
                        aria-label={`คัดลอกลิงก์เชิญห้อง ${room.name || labelGame}`}
                        onClick={() => void copyRoomShareLink(room, 'join')}
                      >
                        {copiedKey === `join:${room.id}` ? <Check size={16} /> : <Link2 size={16} />}
                      </button>
                    )}
                    {allowWatch && isSolo && (
                      <button
                        type="button"
                        className="icon-button room-link-copy-btn"
                        title="คัดลอกลิงก์ชมสด"
                        aria-label={`คัดลอกลิงก์ชมสดห้อง ${room.name || labelGame}`}
                        onClick={() => void copyRoomShareLink(room, 'watch')}
                      >
                        {copiedKey === `watch:${room.id}` ? <Check size={16} /> : <Link2 size={16} />}
                      </button>
                    )}
                    {onWatch && allowWatch && !room.players.some(player => player.id === memberId) && (
                      <button
                        type="button"
                        className={isSolo ? 'button primary' : 'icon-button watch-room-button'}
                        title={room.hasPassword ? 'กรอกรหัสผ่านเพื่อเข้าชมห้องนี้' : 'เข้าชมห้องนี้'}
                        aria-label={`เข้าชมห้อง ${room.name || labelGame} ${room.code}`}
                        disabled={busy || !connected}
                        onClick={() => requestWatch(room)}
                      >
                        {joining === `watch:${room.id}` ? <Loader2 className="spin" size={16} /> : <Eye size={17} />}
                        {isSolo && 'เข้าชม'}
                      </button>
                    )}
                    {!isSolo && (
                      <button
                        type="button"
                        className="button secondary"
                        aria-label={`เข้าร่วมห้อง ${room.name || labelGame} ${room.code}`}
                        disabled={busy || !connected || full}
                        onClick={() => requestJoinRoom(room)}
                      >
                        {joining === room.id ? <Loader2 className="spin" size={16} /> : room.hasPassword ? <Lock size={15} /> : <DoorOpen size={16} />}
                        เข้าร่วม
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <Empty
            title={waiting.length ? 'ไม่พบห้องที่ตรงกับการค้นหา' : 'ยังไม่มีห้องที่เปิดรออยู่'}
            description={waiting.length ? 'ลองเปลี่ยนเกม คำค้น หรือปิดตัวกรองเฉพาะห้องว่าง' : 'กดปุ่ม "สร้างห้อง" ด้านบน แล้วส่งรหัสให้เพื่อนมาจอยกันเลย'}
          />
        )}
      </section>

      {onWatch && (
        <section className="panel lobby-room-list live-room-list">
          <div className="lobby-list-heading">
            <div>
              <h2><Eye size={20} />เข้าชมเกมที่กำลังเล่น <Badge>{live.length} ห้อง</Badge></h2>
              <p>รับชมเกมสดได้ทั้งเกมหลายคนและเกมเล่นคนเดียวที่เปิดรับผู้ชม ไม่เห็นไพ่ในมือผู้เล่นและไม่กระทบการแข่ง</p>
            </div>
          </div>
          {live.length ? (
            <div className="lobby-room-rows">
              {live.map(room => {
                const roomGame = games.find(g => g.id === room.gameId);
                const watchers = room.spectatorCount ?? room.spectators?.length ?? 0;
                return (
                  <article className="lobby-room-row" key={room.id}>
                    <div className="room-game-cover">
                      <GameArt gameId={room.gameId} name={roomGame?.name || room.gameName} color={roomGame?.color} coverUrl={roomGame?.coverUrl} />
                    </div>
                    <div className="room-row-description">
                      <h3>
                        {room.name || room.gameName}
                        {room.hasPassword && <span className="room-lock-badge"><Lock size={11} />ล็อกรหัส</span>}
                      </h3>
                      <p>{room.players.map(player => player.name).join(' vs ')}</p>
                      <small>
                        <span className={`live-dot ${room.status === 'playing' ? 'is-live' : ''}`} />
                        {LIVE_STATUS[room.status] || room.status} · {room.gameName}
                      </small>
                    </div>
                    <div className="room-occupancy">
                      <Eye size={17} />
                      <strong>{watchers}</strong>
                      <small>ผู้ชม</small>
                    </div>
                    <div className="room-row-actions">
                      {room.allowSpectators !== false && (
                        <button
                          type="button"
                          className="icon-button room-link-copy-btn"
                          title="คัดลอกลิงก์ชมสด"
                          aria-label={`คัดลอกลิงก์ชมสดห้อง ${room.name || room.gameName}`}
                          onClick={() => void copyRoomShareLink(room, 'watch')}
                        >
                          {copiedKey === `watch:${room.id}` ? <Check size={16} /> : <Link2 size={16} />}
                        </button>
                      )}
                      <button
                        type="button"
                        className="button primary"
                        aria-label={`เข้าชมห้อง ${room.name || room.gameName} ${room.code}`}
                        disabled={busy || !connected}
                        onClick={() => requestWatch(room)}
                      >
                        {joining === `watch:${room.id}` ? <Loader2 className="spin" size={16} /> : room.hasPassword ? <Lock size={15} /> : <Eye size={16} />}
                        เข้าชม
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <Empty title="ยังไม่มีเกมที่กำลังเล่น" description="เมื่อมีผู้เล่นเริ่มเกมในห้องที่เปิดรับผู้ชม ห้องจะขึ้นที่นี่ให้กดเข้าชมได้ทันที" />
          )}
        </section>
      )}

      {createOpen && (
        <Dialog
          centered
          title="สร้างห้องรอ"
          description="สร้างห้องก่อนแล้วค่อยเลือกเกมที่จะเล่นและตั้งค่าโหมดในหน้าห้องรอได้ทันที"
          initialFocus={roomNameInput}
          onClose={() => { if (!busy) setCreateOpen(false); }}
        >
          <form className="editor-form" autoComplete="off" onSubmit={e => void handleCreateBlankRoom(e)}>
            <label>
              ชื่อห้อง (ไม่บังคับ)
              <input
                ref={roomNameInput}
                name="room-title-no-autofill"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                data-lpignore="true"
                data-1p-ignore="true"
                data-bwignore="true"
                data-form-type="other"
                value={newRoomName}
                onChange={e => setNewRoomName(e.target.value)}
                maxLength={60}
                placeholder="เช่น ห้องรวมแก๊งคืนนี้ (เว้นว่างจะตั้งตามเกมที่เลือก)"
                disabled={busy}
              />
            </label>
            <PasswordInput
              label="รหัสผ่านห้อง (ไม่บังคับ)"
              name="room-passcode-no-autofill"
              preventAutofill
              value={newRoomPassword}
              onChange={e => setNewRoomPassword(e.target.value)}
              maxLength={24}
              placeholder="เว้นว่างหากต้องการเปิดสาธารณะ (สุ่มเข้าได้)"
              disabled={busy}
            />
            <div className="waiting-rule-card">
              <div className="waiting-rule-toggle">
                <div>
                  <strong>อนุญาตให้มีผู้เข้าชม (Spectators)</strong>
                  <small>เปิดให้เพื่อนเข้าชมเกมตั้งแต่เริ่ม และรองรับการตัดผู้เล่นส่วนเกินไปฝั่งผู้ชม</small>
                </div>
                <Switch
                  label="อนุญาตให้มีผู้เข้าชม"
                  checked={newAllowSpectators}
                  disabled={busy}
                  onChange={() => setNewAllowSpectators(v => !v)}
                />
              </div>
            </div>
            <div className="waiting-rule-card">
              <div className="waiting-rule-toggle">
                <div>
                  <strong>อนุญาตให้เพื่อนเข้าห้องตามได้</strong>
                  <small>เพื่อนสามารถกดตามเข้าห้องได้จากหน้าเพื่อน</small>
                </div>
                <Switch
                  label="อนุญาตให้เพื่อนเข้าห้องตามได้"
                  checked={newAllowFriendJoin ?? !newRoomPassword.trim()}
                  disabled={busy}
                  onChange={() => setNewAllowFriendJoin(!(newAllowFriendJoin ?? !newRoomPassword.trim()))}
                />
              </div>
            </div>
            <div className="form-actions">
              <button type="button" className="button secondary" disabled={busy} onClick={() => setCreateOpen(false)}>ยกเลิก</button>
              <button type="submit" className="button primary" disabled={busy || !connected}>
                {busy ? <Loader2 className="spin" size={17} /> : <Plus size={17} />}
                สร้างห้องและเข้าหน้าห้องรอ
              </button>
            </div>
          </form>
        </Dialog>
      )}

      {passwordPrompt && (
        <Dialog
          centered
          title={promptMode === 'watch' ? 'กรอกรหัสผ่านเพื่อเข้าชมห้อง' : 'กรอกรหัสผ่านห้อง'}
          description={`ห้อง ${passwordPrompt.name || passwordPrompt.gameName || 'รอเลือกเกม'} (${passwordPrompt.code})`}
          initialFocus={passwordInput}
          onClose={() => { if (!busy) setPasswordPrompt(null); }}
        >
          <form
            className="editor-form"
            autoComplete="off"
            onSubmit={async event => {
              event.preventDefault();
              if (!joinPassword.trim() || busy) return;
              const ok =
                promptMode === 'watch' && onWatch
                  ? await (setJoining(`watch:${passwordPrompt.id}`), onWatch(passwordPrompt, joinPassword.trim()).finally(() => setJoining('')))
                  : await join(passwordPrompt.id, 'room:join', { roomId: passwordPrompt.id, maxEntryFee: passwordPrompt.entryFee, password: joinPassword.trim() });
              if (ok) {
                setPasswordPrompt(null);
                setJoinPassword('');
              }
            }}
          >
            <PasswordInput
              label="รหัสผ่านห้อง"
              name="room-join-passcode-no-autofill"
              preventAutofill
              ref={passwordInput}
              value={joinPassword}
              onChange={e => setJoinPassword(e.target.value)}
              maxLength={24}
              placeholder="กรอกรหัสผ่านที่เจ้าของห้องตั้งไว้"
              required
            />
            <div className="form-actions">
              <button type="button" className="button secondary" disabled={busy} onClick={() => setPasswordPrompt(null)}>ยกเลิก</button>
              <button type="submit" className="button primary" disabled={busy || !joinPassword.trim()}>
                {promptMode === 'watch' ? <><Eye size={16} />ยืนยันเข้าชม</> : <><DoorOpen size={16} />ยืนยันเข้าห้อง</>}
              </button>
            </div>
          </form>
        </Dialog>
      )}
    </section>
  );
}
