import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Socket } from 'socket.io-client';
import { Box, Check, ChevronDown, Eye, Gamepad2, LayoutGrid, Link2, MonitorSmartphone, RotateCcw, Search, ShieldCheck, Smartphone, Star, User, Users, X } from 'lucide-react';
import { buildRoomLink, copyText, num } from './lib';
import { getGameMobileBadge, isMobileReadyGame } from './mobileSupport';
import type { Game, Room } from './types';
import type { PlayerPreferences } from './game-client-protocol';
import { Avatar, Empty, GameArt } from './ui';
import { useTheme } from './ThemeToggle';
import RoomLobby from './RoomLobby';
import GameClientFrame from './GameClientFrame';
import UnifiedWaitingRoom from './UnifiedWaitingRoom';

const EMPTY_ROOMS: Room[] = [];
const GAME_DIMENSIONS = ['2D', '3D'] as const;

type DropdownOption = {
  value: string;
  label: string;
  count?: number;
  icon?: ReactNode;
};

function FilterDropdown({
  label,
  value,
  options,
  icon,
  onChange,
}: {
  label: string;
  value: string;
  options: DropdownOption[];
  icon: ReactNode;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const current = options.find(o => o.value === value) ?? options[0];
  const isFiltered = value !== 'all';

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className={`gg-dropdown ${open ? 'is-open' : ''} ${isFiltered ? 'is-filtered' : ''}`}>
      <button
        type="button"
        className="gg-dropdown-trigger"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen(prev => !prev)}
      >
        <span className="gg-dropdown-icon" aria-hidden="true">{icon}</span>
        <span className="gg-dropdown-text">
          <small>{label}</small>
          <strong>{current?.label}</strong>
        </span>
        {isFiltered && <i className="gg-dropdown-dot" aria-hidden="true" />}
        <ChevronDown size={16} className="gg-dropdown-chevron" aria-hidden="true" />
      </button>
      {open && (
        <div className="gg-dropdown-menu" role="listbox" aria-label={label}>
          {options.map(opt => {
            const active = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={active}
                className={`gg-dropdown-option ${active ? 'is-active' : ''}`}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
              >
                {opt.icon && <span className="gg-dropdown-opt-icon" aria-hidden="true">{opt.icon}</span>}
                <span className="gg-dropdown-opt-label">{opt.label}</span>
                {typeof opt.count === 'number' && <em className="gg-dropdown-opt-count">{opt.count}</em>}
                {active && <Check size={15} className="gg-dropdown-check" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

type Props = {
  view: 'games' | 'rooms';
  watching?: Room | null;
  onWatch: (room: Room, password?: string) => Promise<boolean>;
  onStopWatching: () => void;
  socket?: Socket | null;
  gameClientUrl: string;
  games: Game[];
  categories: Record<string, string>;
  genres: Record<string, string>;
  room: Room | null;
  rooms: Room[];
  memberId: string | null;
  memberName?: string;
  balance?: number;
  coinEnabled?: boolean;
  preferences?: PlayerPreferences;
  openGameId: string | null;
  onOpenGameIdChange: (gameId: string | null) => void;
  onPreferencesChange?: (patch: PlayerPreferences) => void;
  controlsRoom?: boolean;
  registerBackHandler?: (fn: (() => void) | null) => void;
  gameFullscreen?: boolean;
  onGameFullscreenChange?: (active: boolean) => void;
  send: (event: string, payload?: object, onError?: (message: string) => void) => Promise<boolean>;
  busy: boolean;
  connected: boolean;
  launch: string;
  favoriteGameIds: string[];
  savingFavorites: boolean;
  onFavoriteChange: (gameId: string, pinned: boolean) => void;
  onSelectGame?: (gameId: string) => void;
  onLeft: () => void;
  onResults: (gameId: string, variant?: string) => void;
  blockedIds?: string[];
  onOpenProfile?: (memberId: string) => void;
  onOpenInvite?: () => void;
  onNotify?: (message: string, error?: boolean) => void;
};

export default function PlayerGames({
  view,
  watching,
  onWatch,
  onStopWatching,
  socket,
  gameClientUrl,
  games,
  categories,
  room,
  controlsRoom = true,
  rooms,
  memberId,
  memberName = 'ผู้เล่น',
  balance,
  coinEnabled = true,
  preferences,
  openGameId,
  onOpenGameIdChange,
  onPreferencesChange,
  registerBackHandler,
  gameFullscreen,
  onGameFullscreenChange,
  send,
  busy,
  connected,
  launch,
  favoriteGameIds,
  savingFavorites,
  onFavoriteChange,
  onSelectGame,
  onLeft,
  onResults,
  blockedIds = [],
  onOpenProfile,
  onOpenInvite,
  onNotify,
}: Props) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [mode, setMode] = useState('all');
  const [dimension, setDimension] = useState('all');
  const favorites = new Set(favoriteGameIds);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [mobileOnly, setMobileOnly] = useState(false);
  const [roomCreation, setRoomCreation] = useState<{ gameId?: string } | null>(null);
  const theme = useTheme();

  const activeRoom = room || watching;
  const isHubWaiting = Boolean(activeRoom && activeRoom.hubMode && activeRoom.status === 'waiting');
  const activeRoomGame = activeRoom && activeRoom.gameId ? games.find(g => g.id === activeRoom.gameId) ?? null : null;
  const standaloneGame =
    (!isHubWaiting && activeRoomGame?.embedUrl ? activeRoomGame : null) ??
    (view === 'games' && openGameId ? games.find(g => g.id === openGameId && Boolean(g.embedUrl)) ?? null : null);

  const matchedRoom = standaloneGame && activeRoom && activeRoom.gameId === standaloneGame.id ? activeRoom : null;
  const isSpectatingThis = Boolean(standaloneGame && activeRoom && (!room || !controlsRoom) && activeRoom.gameId === standaloneGame.id);

  // Isolate each game completely: while inside a room/match, NEVER forward unrelated rooms:list updates into the iframe;
  // while on the game's menu, forward ONLY rooms belonging to that specific gameId.
  const standaloneRooms = useMemo(() => {
    if (!standaloneGame || matchedRoom) return EMPTY_ROOMS;
    return rooms.filter(r => r.gameId === standaloneGame.id);
  }, [standaloneGame, matchedRoom, rooms]);

  const standaloneState = useMemo(() => {
    if (!standaloneGame) return null;
    return {
      kind: 'standalone' as const,
      gameId: standaloneGame.id,
      game: standaloneGame,
      room: matchedRoom,
      spectating: isSpectatingThis,
      rooms: standaloneRooms,
      memberId,
      memberName,
      balance,
      preferences,
      theme,
      busy,
      connected,
      canInvite: Boolean(onOpenInvite),
    };
  }, [standaloneGame, matchedRoom, isSpectatingThis, standaloneRooms, memberId, memberName, balance, preferences, theme, busy, connected, onOpenInvite]);

  useEffect(() => {
    if (standaloneGame) return;
    if (activeRoom?.id) {
      document.getElementById('player-room')?.scrollIntoView({
        block: 'start',
        behavior: 'smooth',
      });
    }
  }, [activeRoom?.id, standaloneGame?.id]);

  useEffect(() => {
    if (activeRoom?.id) setRoomCreation(null);
  }, [activeRoom?.id]);

  // If the user switches to the "หาห้องเล่น" tab while idling on a standalone game menu (no active room), close the standalone menu.
  useEffect(() => {
    if (view === 'rooms' && !activeRoom) onOpenGameIdChange(null);
  }, [view, activeRoom, onOpenGameIdChange]);

  const search = query.toLowerCase();
  const mobileReadyCount = useMemo(
    () => games.filter(game => isMobileReadyGame(game.runtime)).length,
    [games],
  );
  const selected = games
    .filter(
      game =>
        (!favoritesOnly || favorites.has(game.id)) &&
        (!mobileOnly || isMobileReadyGame(game.runtime)) &&
        game.name.toLowerCase().includes(search) &&
        (category === 'all' || game.category === category) &&
        (dimension === 'all' || game.dimensions?.some(value => value === dimension)) &&
        (mode === 'all' || game.mode === mode || (mode === 'singleplayer' && game.minPlayers === 1)),
    )
    .sort((a, b) => Number(favorites.has(b.id)) - Number(favorites.has(a.id)));

  const blockedSet = useMemo(() => new Set(blockedIds), [blockedIds]);
  const renderRoomSocialStrip = (targetRoom: Room | null) => {
    if (!targetRoom || gameFullscreen || (targetRoom.mode === 'singleplayer' && !standaloneGame)) return null;
    if (targetRoom.status === 'waiting') return null;
    if (targetRoom.allowSpectators === false) return null;
    const otherPlayers = targetRoom.players.filter(p => p.id !== memberId);
    const canInvite = Boolean(onOpenInvite);
    if (!otherPlayers.length && !canInvite) return null;
    return (
      <div className="room-social-strip" aria-label="ผู้เล่นในห้องและเชิญเพื่อน">
        <div className="room-social-players">
          <span className="room-social-label">ผู้เล่นในห้อง ({targetRoom.players.length}/{targetRoom.maxPlayers}):</span>
          {otherPlayers.length ? (
            otherPlayers.map(p => (
              <button
                key={p.id}
                type="button"
                className={`room-social-chip ${blockedSet.has(p.id) ? 'is-blocked' : ''}`}
                title={`คลิกเพื่อดูโปรไฟล์ของ ${p.name}`}
                onClick={() => onOpenProfile?.(p.id)}
              >
                <Avatar name={p.name} avatarUrl={p.avatarUrl} />
                <span>{p.name}</span>
              </button>
            ))
          ) : (
            <span className="muted" style={{ fontSize: '.78rem' }}>รอเพื่อนเข้าร่วมห้อง…</span>
          )}
        </div>
        <div className="room-social-actions">
          <button
            type="button"
            className="button secondary small"
            onClick={() => {
              void copyText(buildRoomLink(targetRoom.id, 'watch')).then(ok => {
                onNotify?.(
                  ok ? 'คัดลอกลิงก์ชมสดแล้ว ส่งให้เพื่อนเปิดดูได้เลย' : 'คัดลอกลิงก์ไม่สำเร็จ กรุณาลองอีกครั้ง',
                  !ok,
                );
              });
            }}
          >
            <Link2 size={14} />
            คัดลอกลิงก์ชมสด
          </button>
          {canInvite && (
            <button
              type="button"
              className="button primary small"
              disabled={!connected}
              onClick={onOpenInvite}
            >
              <Eye size={14} />
              เชิญเพื่อนเข้าชม
            </button>
          )}
        </div>
      </div>
    );
  };

  // Unified Waiting Room for hub-created rooms while waiting to pick a game & start
  if (isHubWaiting && activeRoom && view === 'rooms') {
    return (
      <UnifiedWaitingRoom
        room={activeRoom}
        games={games}
        memberId={memberId}
        isSpectator={!room || Boolean(activeRoom.selfSpectating)}
        coinEnabled={coinEnabled}
        busy={busy}
        connected={connected}
        send={send}
        onLeave={() => {
          if (room) {
            void send('room:leave').then(ok => { if (ok) onLeft(); });
          } else {
            onStopWatching();
          }
        }}
        onOpenProfile={onOpenProfile}
        onOpenInvite={onOpenInvite}
        onPreferencesChange={onPreferencesChange}
        onNotify={onNotify}
      />
    );
  }

  // Standalone embedded game (e.g. Block Drop under /games/block-drop): entire menu, lobby, settings, skins & gameplay live inside the game!
  if (standaloneGame && standaloneGame.embedUrl && standaloneState) {
    return (
      <div id="player-room">
        <GameClientFrame
          social={renderRoomSocialStrip(matchedRoom)}
          key={`standalone:${standaloneGame.id}`}
          url={standaloneGame.embedUrl}
          state={standaloneState}
          onOpenProfile={onOpenProfile}
          socket={socket}
          send={send}
          blockedIds={blockedIds}
          onLeft={() => {
            onOpenGameIdChange(null);
            if (room) onLeft();
            else if (watching) onStopWatching();
          }}
          onResults={onResults}
          onInvite={onOpenInvite ? () => onOpenInvite() : undefined}
          onPreferencesChange={onPreferencesChange}
          registerBackHandler={registerBackHandler}
          gameFullscreen={gameFullscreen}
          onFullscreenChange={onGameFullscreenChange}
        />
      </div>
    );
  }

  // Legacy room hosted inside the shared /game-client frame
  if (activeRoom && !isHubWaiting) {
    return (
      <div id="player-room">
        {renderRoomSocialStrip(activeRoom)}
        <GameClientFrame
          key={activeRoom.id}
          onOpenProfile={onOpenProfile}
          url={gameClientUrl}
          state={{ kind: 'room', room: activeRoom, spectating: !room || !controlsRoom, games, memberId, busy, connected, launch, canInvite: Boolean(onOpenInvite) }}
          socket={socket}
          send={send}
          blockedIds={blockedIds}
          onLeft={room ? onLeft : onStopWatching}
          onResults={onResults}
          onInvite={onOpenInvite ? () => onOpenInvite() : undefined}
          onPreferencesChange={onPreferencesChange}
          gameFullscreen={gameFullscreen}
          onFullscreenChange={onGameFullscreenChange}
        />
      </div>
    );
  }

  function handleSelectCard(game: Game) {
    if (busy || !connected) return;
    onSelectGame?.(game.id);
    if (game.embedUrl) {
      onOpenGameIdChange(game.id);
      return;
    }
    if (game.mode === 'singleplayer') {
      void send('room:create', { gameId: game.id, maxEntryFee: 0 });
    } else {
      setRoomCreation({ gameId: game.id });
    }
  }

  return (
    <>
      {view === 'rooms' ? (
        <RoomLobby
          games={games}
          rooms={rooms}
          memberId={memberId}
          defaultAllowSpectators={preferences?.spectators?.allowSpectators}
          busy={busy}
          connected={connected}
          send={send}
          onWatch={onWatch}
          onCreate={() => setRoomCreation({})}
          onPreferencesChange={onPreferencesChange}
          onNotify={onNotify}
        />
      ) : (
        <>
          <div className="gg-filter-bar" role="search" aria-label="ค้นหาและกรองเกม">
            <div className={`gg-search-field ${query ? 'has-value' : ''}`}>
              <Search size={17} className="gg-search-icon" aria-hidden="true" />
              <input
                type="text"
                aria-label="ค้นหาเกมสำหรับเล่น"
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="ค้นหาชื่อเกมที่อยากเล่น…"
              />
              {query && (
                <button
                  type="button"
                  className="gg-search-clear"
                  aria-label="ล้างคำค้นหา"
                  onClick={() => setQuery('')}
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <FilterDropdown
              label="หมวดหมู่"
              value={category}
              icon={<LayoutGrid size={16} />}
              options={[
                { value: 'all', label: 'ทุกหมวดหมู่', count: games.length },
                ...Object.entries(categories).map(([v, l]) => ({
                  value: v,
                  label: l,
                  count: games.filter(g => g.category === v).length,
                })),
              ]}
              onChange={setCategory}
            />

            <FilterDropdown
              label="ประเภทการเล่น"
              value={mode}
              icon={mode === 'singleplayer' ? <User size={16} /> : <Users size={16} />}
              options={[
                { value: 'all', label: 'ทุกประเภท', count: games.length, icon: <LayoutGrid size={14} /> },
                { value: 'singleplayer', label: 'เล่นคนเดียว', count: games.filter(g => g.mode === 'singleplayer' || g.minPlayers === 1).length, icon: <User size={14} /> },
                { value: 'multiplayer', label: 'แข่งขันหลายคน', count: games.filter(g => g.mode === 'multiplayer').length, icon: <Users size={14} /> },
              ]}
              onChange={setMode}
            />

            <FilterDropdown
              label="มุมมองเกม"
              value={dimension}
              icon={<Box size={16} />}
              options={[
                { value: 'all', label: '2D & 3D', count: games.length },
                ...GAME_DIMENSIONS.map(value => ({
                  value,
                  label: value,
                  count: games.filter(game => game.dimensions?.includes(value)).length,
                })),
              ]}
              onChange={setDimension}
            />

            <button
              type="button"
              className={`gg-mobile-toggle ${mobileOnly ? 'is-active' : ''}`}
              aria-pressed={mobileOnly}
              title="แสดงเฉพาะเกมที่เหมาะกับการเล่นบนมือถือ"
              onClick={() => setMobileOnly(value => !value)}
            >
              <Smartphone size={16} aria-hidden="true" />
              <span>เหมาะกับมือถือ</span>
              {mobileReadyCount > 0 && <em>{mobileReadyCount}</em>}
            </button>

            <button
              type="button"
              className={`gg-fav-toggle ${favoritesOnly ? 'is-active' : ''}`}
              aria-pressed={favoritesOnly}
              onClick={() => setFavoritesOnly(value => !value)}
            >
              <Star size={16} aria-hidden="true" />
              <span>เกมที่ชอบ</span>
              {favoriteGameIds.length > 0 && <em>{favoriteGameIds.length}</em>}
            </button>

            {(query || category !== 'all' || mode !== 'all' || dimension !== 'all' || favoritesOnly || mobileOnly) && (
              <button
                type="button"
                className="gg-filter-reset"
                title="ล้างตัวกรองทั้งหมด"
                onClick={() => {
                  setQuery('');
                  setCategory('all');
                  setMode('all');
                  setDimension('all');
                  setFavoritesOnly(false);
                  setMobileOnly(false);
                }}
              >
                <RotateCcw size={14} aria-hidden="true" />
                <span>ล้าง</span>
              </button>
            )}
          </div>

          <div className="player-game-grid">
            {selected.map(game => {
              const favorite = favorites.has(game.id);
              const mobileBadge = getGameMobileBadge(game.runtime);
              const playersLabel =
                game.minPlayers === game.maxPlayers
                  ? `${game.maxPlayers} คน`
                  : `${game.minPlayers}–${game.maxPlayers} คน`;
              return (
                <article className="game-card is-poster-card" key={game.id}>
                  <span
                    className={`game-poster-mobile-badge is-${mobileBadge.tier}`}
                    title={mobileBadge.title}
                  >
                    {mobileBadge.tier === 'desktop'
                      ? <MonitorSmartphone size={12} aria-hidden="true" />
                      : <Smartphone size={12} aria-hidden="true" />}
                    <span className="is-full">{mobileBadge.label}</span>
                    <span className="is-short">{mobileBadge.compactLabel}</span>
                  </span>
                  <button
                    type="button"
                    className="game-favorite-button"
                    aria-label={`ปักหมุด ${game.name}`}
                    aria-pressed={favorite}
                    title={favorite ? 'เลิกปักหมุดเกม' : 'ปักหมุดเกมที่ชอบ'}
                    disabled={savingFavorites}
                    onClick={e => {
                      e.stopPropagation();
                      onFavoriteChange(game.id, !favorite);
                    }}
                  >
                    <Star size={20} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="game-poster-trigger"
                    aria-label={`เล่น ${game.name} (${playersLabel})`}
                    disabled={busy || !connected}
                    onClick={() => handleSelectCard(game)}
                  >
                    <GameArt gameId={game.id} name={game.name} color={game.color} coverUrl={game.coverUrl} large />
                    <div className="game-poster-overlay">
                      <h2 title={game.name}>{game.name}</h2>
                      <div className="game-poster-meta-row">
                        <span className="game-poster-players">
                          <Users size={13} aria-hidden="true" />
                          {playersLabel}
                        </span>
                        <span className="game-poster-plays" title="จำนวนครั้งที่ผู้เล่นเล่นจบเกมนี้ทั้งหมด">
                          <Gamepad2 size={13} aria-hidden="true" />
                          เล่นแล้ว {num(game.playCount ?? 0)} ครั้ง
                        </span>
                      </div>
                    </div>
                  </button>
                </article>
              );
            })}
          </div>

          {!selected.length &&
            (favoritesOnly ? (
              games.some(game => favorites.has(game.id)) ? (
                <Empty title="ไม่พบเกมที่ชอบตามตัวกรอง" />
              ) : (
                <Empty
                  title="ยังไม่มีเกมที่ชอบ"
                  description="กดดาวที่มุมการ์ดเกมเพื่อปักหมุดไว้ในรายการ"
                >
                  <button type="button" className="button secondary" onClick={() => setFavoritesOnly(false)}>
                    ดูเกมทั้งหมด
                  </button>
                </Empty>
              )
            ) : (
              <Empty title="ยังไม่มีเกมในหมวดนี้" description="ลองเลือกหมวดอื่น หรือรอเกมใหม่จากคลัง" />
            ))}
        </>
      )}

      {roomCreation && (
        <GameClientFrame
          url={gameClientUrl}
          state={{ kind: 'create', games, fixedGameId: roomCreation.gameId, busy }}
          send={(event, payload) => send(event, { ...payload, maxEntryFee: 0 })}
          onLeft={() => setRoomCreation(null)}
        />
      )}
      <p className="under-note">
        <ShieldCheck size={15} />
        ผลและคะแนนตรวจสอบบนเซิร์ฟเวอร์
      </p>
    </>
  );
}
