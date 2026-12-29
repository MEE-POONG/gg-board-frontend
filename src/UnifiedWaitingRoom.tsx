import { useId, useState } from 'react';
import {
  ArrowLeftRight, Bot, XCircle,
  Check,
  Coins,
  Copy,
  Crown,
  DoorOpen,
  Eye,
  EyeOff,
  Gamepad2,
  Link2,
  Loader2,
  Lock,
  LockOpen,
  Play,
  Shuffle,
  SlidersHorizontal,
  UserPlus,
  UserRound,
  Users,
  UserX,
} from 'lucide-react';
import type { Game, Room, RoomRuleField } from './types';
import type { PlayerPreferences } from './game-client-protocol';
import { Avatar, Badge, Dialog, GameArt, Switch } from './ui';
import PasswordInput from './PasswordInput';
import { GamePickerModal } from './RoomLobby';
import { buildRoomLink, copyText, num } from './lib';

type Send = (event: string, payload?: object) => Promise<boolean>;

type Props = {
  room: Room;
  games: Game[];
  memberId: string | null;
  isSpectator: boolean;
  coinEnabled: boolean;
  busy: boolean;
  connected: boolean;
  send: Send;
  onLeave: () => void;
  onOpenProfile?: (memberId: string) => void;
  onOpenInvite?: () => void;
  onPreferencesChange?: (patch: PlayerPreferences) => void;
  onNotify?: (message: string, error?: boolean) => void;
};

const DRAGON_NAMES = ['มังกรไฟ', 'มังกรน้ำ', 'มังกรสายฟ้า', 'มังกรลม'];

function RuleCard({
  field,
  disabled,
  onChange,
}: {
  field: RoomRuleField;
  disabled: boolean;
  onChange: (value: string | number | boolean) => void;
}) {
  const labelId = useId();
  const noteId = useId();
  const notes = [
    ...new Set([field.reason, field.note, ...field.options.map(o => o.unavailable)].filter(Boolean)),
  ] as string[];
  return (
    <div
      className="waiting-rule-card"
      data-rule-unavailable={field.reason ? true : undefined}
      role="group"
      aria-labelledby={labelId}
      aria-describedby={notes.length ? noteId : undefined}
    >
      {field.type === 'boolean' ? (
        <div className="waiting-rule-toggle">
          <div>
            <strong id={labelId}>{field.label}</strong>
            {field.description && <small>{field.description}</small>}
          </div>
          <Switch
            label={field.label}
            checked={Boolean(field.value)}
            disabled={disabled || Boolean(field.reason)}
            onChange={() => onChange(!field.value)}
          />
        </div>
      ) : (
        <>
          <strong className="waiting-rule-label" id={labelId}>{field.label}</strong>
          {field.description && <small className="waiting-rule-desc">{field.description}</small>}
          <div className="waiting-rule-options">
            {field.options.map(option => {
              const pressed = option.value === field.value;
              return (
                <button
                  key={String(option.value)}
                  type="button"
                  className={`button ${pressed ? 'primary' : 'secondary'} small`}
                  disabled={disabled || Boolean(option.unavailable)}
                  aria-pressed={pressed}
                  title={option.unavailable || undefined}
                  onClick={() => onChange(option.value)}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </>
      )}
      {notes.length > 0 && (
        <small className="waiting-rule-note" id={noteId}>{notes.join(' · ')}</small>
      )}
    </div>
  );
}

export default function UnifiedWaitingRoom({
  room,
  games,
  memberId,
  isSpectator,
  coinEnabled,
  busy,
  connected,
  send,
  onLeave,
  onOpenProfile,
  onOpenInvite,
  onPreferencesChange,
  onNotify,
}: Props) {
  const [copied, setCopied] = useState('');
  const [copyError, setCopyError] = useState(false);
  const [passwordDraft, setPasswordDraft] = useState('');
  const [gamePickerOpen, setGamePickerOpen] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [wagerMinDraft, setWagerMinDraft] = useState(() => String(room.coinWager?.minimum ?? 10));
  const [myWagerDraft, setMyWagerDraft] = useState(() =>
    memberId && room.coinWager?.amounts?.[memberId] ? String(room.coinWager.amounts[memberId]) : '',
  );

  const isHost = room.hostId === memberId;
  const hasGame = Boolean(room.gameId);
  const solo = hasGame && room.mode === 'singleplayer';
  const currentGame = hasGame ? games.find(g => g.id === room.gameId) ?? null : null;
  const allowSpectators = room.allowSpectators !== false;
  const spectatorCount = room.spectatorCount ?? 0;
  const hostInSpectators = Boolean(room.hostInSpectators);
  const onlinePlayers = room.players.filter(p => p.online).length;
  const onlineHumans = room.players.filter(p => p.online && !p.botLevel).length;
  const missing = hasGame ? Math.max(0, room.minPlayers - onlinePlayers) : 0;
  const readyIds = room.ready || [];
  const requireReady = Boolean(hasGame && !solo && room.requireReady);
  const otherPlayers = room.players.filter(p => p.id !== room.hostId);
  const readyOthers = otherPlayers.filter(p => p.online && readyIds.includes(p.id)).length;
  const allOthersReady = !requireReady || otherPlayers.every(p => p.online && readyIds.includes(p.id));
  const meReady = Boolean(memberId && readyIds.includes(memberId));
  const ruleMeta = room.ruleMeta ?? null;
  const startRuleReason = ruleMeta?.startReason || null;

  // Coin wager checks
  const wagerQuote = room.coinWager ? { roomId: room.id, wagerVersion: room.coinWager.version } : {};
  let wagerIssue: string | null = null;
  if (room.coinWager) {
    if (room.players.length < 2) {
      wagerIssue = 'ห้องเดิมพันต้องมีผู้เล่นอย่างน้อย 2 คน';
    } else if (room.players.some(p => !room.coinWager?.amounts?.[p.id] || room.coinWager.amounts[p.id] < room.coinWager.minimum)) {
      wagerIssue = `ผู้เล่นทุกคนต้องลงเดิมพันขั้นต่ำ ${num(room.coinWager.minimum)} G&G Coin ก่อนเริ่มเกม`;
    } else if (room.coinWager.error) {
      wagerIssue = room.coinWager.error;
    }
  }
  const wagerPot = room.coinWager
    ? room.players.reduce((sum, p) => sum + (room.coinWager?.amounts?.[p.id] || 0), 0)
    : 0;

  const canStart = Boolean(
    hasGame &&
    connected &&
    !missing &&
    !startRuleReason &&
    !wagerIssue &&
    !(room.coinWager && isSpectator) &&
    room.players.length >= room.minPlayers &&
    room.players.every(p => p.online) &&
    allOthersReady,
  );

  const switchableGames = games.filter(g => g.active && (g.releaseStatus === 'available' || !g.releaseStatus));
  const boardConfig = room.boardConfig as { name?: string; themeLabel?: string; theme?: string } | null;

  async function copyCode() {
    const ok = await copyText(room.code);
    if (ok) {
      setCopied(room.code);
      setCopyError(false);
      onNotify?.(`คัดลอกรหัสห้อง ${room.code} แล้ว`);
    } else {
      setCopyError(true);
    }
  }

  async function copyRoomLink(action: 'join' | 'watch') {
    const ok = await copyText(buildRoomLink(room.id, action));
    if (ok) {
      const key = `${action}:${room.id}`;
      setCopied(key);
      setCopyError(false);
      window.setTimeout(() => setCopied(curr => (curr === key ? '' : curr)), 2200);
      onNotify?.(action === 'watch' ? 'คัดลอกลิงก์ชมสดแล้ว ส่งให้เพื่อนเปิดดูได้เลย' : 'คัดลอกลิงก์เชิญเข้าห้องแล้ว ส่งให้เพื่อนได้เลย');
    } else {
      setCopyError(true);
      onNotify?.('คัดลอกลิงก์ไม่สำเร็จ กรุณาลองอีกครั้ง', true);
    }
  }

  async function handleSelectGame(gameId: string, forceSolo = false) {
    setGamePickerOpen(false);
    if (!gameId) return;
    await send('room:set-game', {
      gameId,
      moveOverflowToSpectators: true,
      ...(forceSolo ? { solo: true } : {}),
    });
  }

  const needsPlayer = 'ห้องต้องมีผู้เล่นอย่างน้อย 1 คน';
  const roleSwitchButton = !isSpectator
    ? (allowSpectators ? (
        <button
          type="button"
          className="button secondary small"
          title={onlineHumans <= 1 ? needsPlayer : undefined}
          disabled={busy || !connected || onlineHumans <= 1}
          onClick={() => void send('room:set-role', { role: 'spectator' })}
        >
          <Eye size={14} />
          ย้ายไปฝั่งผู้ชม
        </button>
      ) : null)
    : (room.players.length < room.maxPlayers ? (
        <button
          type="button"
          className="button primary small"
          disabled={busy || !connected}
          onClick={() => void send('room:set-role', { role: 'player' })}
        >
          <Gamepad2 size={14} />
          ย้ายมาเล่น
        </button>
      ) : null);

  const canInvitePlay = Boolean(onOpenInvite && !solo && room.players.length < room.maxPlayers);
  const canInviteAny = Boolean(onOpenInvite && (canInvitePlay || allowSpectators));

  return (
    <section className="panel play-room unified-waiting-panel" id="player-room">
      <div className="panel-heading">
        <div>
          <h2>
            {room.name || room.gameName || 'ห้องรอเล่นเกม'}
            <span className="room-code">ห้อง {room.code}</span>
          </h2>
          <p>
            {hasGame
              ? `${room.gameName} · ${solo ? 'โหมดเล่นคนเดียว (เปิดรับผู้ชมได้)' : `รองรับ ${room.minPlayers === room.maxPlayers ? `${room.maxPlayers} คน` : `${room.minPlayers}–${room.maxPlayers} คน`}`}`
              : 'ยังไม่ได้เลือกเกม · หัวห้องสามารถเลือกเกมใดก็ได้ด้านล่าง'}
          </p>
        </div>
        <div className="row-actions">
          {isHost && (
            <button
              type="button"
              className="button secondary small"
              disabled={busy || !connected}
              onClick={() => setConfirmClose(true)}
            >
              ปิดห้อง
            </button>
          )}
          <button
            type="button"
            className="button secondary small leave-room-button"
            disabled={busy}
            onClick={onLeave}
          >
            <DoorOpen size={15} />
            {isSpectator ? 'ออกจากการรับชม' : 'ออกจากห้อง'}
          </button>
        </div>
      </div>

      <div className="multiplayer-waiting">
        {/* Left Column: Invite Code, Game Picker, Password & Room Settings */}
        <div className="waiting-invite">
          <span className="waiting-room-icon"><Gamepad2 size={36} /></span>
          <h2>
            {!hasGame
              ? (isHost ? 'เลือกเกมที่จะเล่นกันเลย' : 'รอหัวห้องเลือกเกม')
              : missing || startRuleReason
                ? 'รอผู้เล่นให้ครบตามกติกา'
                : requireReady && !allOthersReady
                  ? 'รอผู้เล่นในห้องกดพร้อม'
                  : 'พร้อมเริ่มเกมแล้ว!'}
          </h2>
          <p>
            {!hasGame
              ? 'ส่งรหัสห้องหรือเชิญเพื่อนเข้ามารอก่อนได้ เมื่อเลือกเกมแล้วถ้าคนเกิน ระบบจะย้ายคนที่เข้ามาทีหลังไปฝั่งผู้ชมอัตโนมัติ'
              : startRuleReason ?? (
                  missing
                    ? `ต้องการผู้เล่นอีก ${missing} คนเพื่อเริ่มเกม`
                    : requireReady && !allOthersReady
                      ? `รอผู้เล่นคนอื่นกดพร้อม (${readyOthers}/${otherPlayers.length}) จากนั้นหัวห้องกดเริ่มเกมได้ทันที`
                      : 'เจ้าของห้องกดเริ่มเกมได้เลย'
                )}
          </p>

          <div className="invite-code">
            <span>รหัสห้อง</span>
            <strong>{room.code}</strong>
            <button type="button" className="icon-button" aria-label="คัดลอกรหัสห้อง" onClick={() => void copyCode()}>
              {copied === room.code ? <Check size={19} /> : <Copy size={19} />}
            </button>
          </div>
          <div className="waiting-share-links">
            {!solo && (
              <button
                type="button"
                className="button secondary small"
                onClick={() => void copyRoomLink('join')}
              >
                {copied === `join:${room.id}` ? <Check size={14} /> : <Link2 size={14} />}
                {copied === `join:${room.id}` ? 'คัดลอกลิงก์เชิญแล้ว' : 'คัดลอกลิงก์เชิญ'}
              </button>
            )}
            {allowSpectators && (
              <button
                type="button"
                className="button secondary small"
                onClick={() => void copyRoomLink('watch')}
              >
                {copied === `watch:${room.id}` ? <Check size={14} /> : <Eye size={14} />}
                {copied === `watch:${room.id}` ? 'คัดลอกลิงก์ชมสดแล้ว' : 'คัดลอกลิงก์ชมสด'}
              </button>
            )}
          </div>
          <small role="status">
            {copyError
              ? 'คัดลอกไม่ได้ เลือกรหัสด้านบนแล้วส่งให้เพื่อนได้เลย'
              : copied === room.code
                ? 'คัดลอกรหัสแล้ว ส่งให้เพื่อนได้เลย'
                : copied === `join:${room.id}`
                  ? 'คัดลอกลิงก์เชิญแล้ว ส่งให้เพื่อนกดเข้าห้องได้ทันที'
                  : copied === `watch:${room.id}`
                    ? 'คัดลอกลิงก์ชมสดแล้ว ส่งให้เพื่อนกดเข้าชมได้ทันที'
                    : 'เพื่อนเข้าห้องได้จากลิงก์เชิญ หรือกรอกรหัส 6 หลักนี้'}
          </small>

          {/* Game Selector Box */}
          <div className="waiting-game-switcher">
            <div className="waiting-game-switcher-head">
              <span><Gamepad2 size={14} />เกมของห้องนี้</span>
              {hasGame ? (
                <Badge active>{solo ? 'เล่นคนเดียว' : room.minPlayers === room.maxPlayers ? `${room.maxPlayers} คน` : `${room.minPlayers}–${room.maxPlayers} คน`}</Badge>
              ) : (
                <Badge>ยังไม่เลือกเกม</Badge>
              )}
            </div>
            <div className="waiting-game-current">
              {hasGame ? (
                <>
                  <div className="waiting-game-cover">
                    <GameArt
                      gameId={room.gameId}
                      name={currentGame?.name || room.gameName}
                      color={currentGame?.color}
                      coverUrl={currentGame?.coverUrl}
                    />
                  </div>
                  <div className="waiting-game-meta">
                    <strong>{room.gameName}</strong>
                    <small>
                      {isHost
                        ? 'เปลี่ยนเกมได้ตลอด (ทั้งเกมเล่นคนเดียวและหลายคน) หากผู้เล่นเกินระบบย้ายเป็นผู้ชมให้อัตโนมัติ'
                        : 'หัวห้องสามารถเปลี่ยนเกมได้ก่อนเริ่มเล่น'}
                    </small>
                  </div>
                </>
              ) : (
                <div className="waiting-game-meta">
                  <strong>ยังไม่ได้เลือกเกม</strong>
                  <small>
                    {isHost
                      ? 'กดปุ่มด้านขวาเพื่อเลือกเกมที่จะเล่นในห้องนี้'
                      : 'รอเจ้าของห้องเลือกเกมสักครู่…'}
                  </small>
                </div>
              )}
              {isHost && switchableGames.length > 0 && (
                <button
                  type="button"
                  className={`button ${hasGame ? 'secondary' : 'primary'} small waiting-change-game-btn`}
                  aria-haspopup="dialog"
                  disabled={busy || !connected}
                  onClick={() => setGamePickerOpen(true)}
                >
                  <ArrowLeftRight size={14} />
                  {hasGame ? 'เปลี่ยนเกม' : 'เลือกเกม'}
                </button>
              )}
            </div>
            {/* For hybrid games that support both 1-player solo and multiplayer, let host toggle solo mode */}
            {isHost && currentGame && currentGame.mode === 'multiplayer' && currentGame.minPlayers === 1 && currentGame.maxPlayers > 1 && (
              <div className="waiting-rule-toggle" style={{ paddingTop: 8, borderTop: '1px solid var(--line)' }}>
                <div>
                  <strong style={{ fontSize: '.82rem' }}>โหมดเล่นคนเดียว (ให้เพื่อนชม)</strong>
                  <small style={{ display: 'block', fontSize: '.72rem', color: 'var(--muted)' }}>
                    จำกัดผู้เล่น 1 คน คนอื่นในห้องจะเป็นผู้ชมตั้งแต่เริ่มเกม
                  </small>
                </div>
                <Switch
                  label="โหมดเล่นคนเดียว"
                  checked={solo}
                  disabled={busy || !connected}
                  onChange={() => void handleSelectGame(currentGame.id, !solo)}
                />
              </div>
            )}
          </div>

          {/* Allow friend join */}
          {isHost && (
            <div className="waiting-spectator-setting" style={{ marginTop: 12 }}>
              <div className="waiting-spectator-setting-info">
                <span><Users size={14} />อนุญาตให้เพื่อนเข้าห้องตามได้</span>
                <small>เพื่อนสามารถกดปุ่มเข้าห้องตามจากหน้าเพื่อนได้โดยตรง</small>
              </div>
              <Switch
                label="อนุญาตให้เพื่อนเข้าห้องตามได้"
                checked={Boolean(room.allowFriendJoin)}
                disabled={busy || !connected}
                onChange={() => void send('room:set-friend-join', { allowFriendJoin: !room.allowFriendJoin })}
              />
            </div>
          )}

          {/* Room password */}
          {isHost && (
            <div className="waiting-password-box">
              <div className="waiting-password-head">
                <span>{room.hasPassword ? <Lock size={14} /> : <LockOpen size={14} />}รหัสผ่านเข้าห้อง</span>
                <Badge active={room.hasPassword}>{room.hasPassword ? 'ล็อกรหัสผ่าน' : 'เปิดสาธารณะ'}</Badge>
              </div>
              <form
                className="waiting-password-form"
                autoComplete="off"
                onSubmit={async e => {
                  e.preventDefault();
                  if (!passwordDraft.trim()) return;
                  if (await send('room:set-password', { password: passwordDraft.trim() })) setPasswordDraft('');
                }}
              >
                <PasswordInput
                  key={room.id}
                  className="waiting-password-field"
                  label="รหัสผ่านห้อง"
                  name="room-waiting-passcode-no-autofill"
                  preventAutofill
                  maxLength={24}
                  value={passwordDraft}
                  onChange={e => setPasswordDraft(e.target.value)}
                  placeholder={room.hasPassword ? 'ใส่รหัสผ่านใหม่…' : 'ตั้งรหัสผ่านห้อง (ไม่บังคับ)'}
                  disabled={busy || !connected}
                />
                <button type="submit" className="button secondary small" disabled={busy || !connected || !passwordDraft.trim()}>
                  {room.hasPassword ? 'เปลี่ยนรหัส' : 'ตั้งรหัส'}
                </button>
                {room.hasPassword && (
                  <button
                    type="button"
                    className="text-button"
                    disabled={busy || !connected}
                    onClick={() => void send('room:set-password', { password: '' })}
                  >
                    ปลดล็อก
                  </button>
                )}
              </form>
              <small className="waiting-password-note">ห้องที่ตั้งรหัสผ่านจะไม่ถูกสุ่มเข้าจากปุ่มสุ่มเข้าห้อง</small>
            </div>
          )}

          {/* Spectators Toggle */}
          <div className="waiting-spectator-setting">
            <div className="waiting-spectator-setting-info">
              <span>{allowSpectators ? <Eye size={14} /> : <EyeOff size={14} />}การอนุญาตผู้เข้าชม (Spectators)</span>
              <small>
                {isHost
                  ? hostInSpectators && allowSpectators
                    ? 'คุณอยู่ฝั่งผู้ชม · ย้ายกลับฝั่งผู้เล่นก่อนจึงจะปิดผู้เข้าชมได้'
                    : 'เปิดให้เพื่อนเข้ามาชมเกมตั้งแต่เริ่ม และรองรับการตัดผู้เล่นส่วนเกินเป็นผู้ชม'
                  : allowSpectators
                    ? 'ห้องนี้เปิดรับผู้เข้าชม (สลับฝั่งผู้เล่น–ผู้ชมได้ในหน้าห้อง)'
                    : 'เจ้าของห้องปิดรับผู้เข้าชมสำหรับห้องนี้'}
              </small>
            </div>
            {isHost ? (
              <Switch
                label="อนุญาตให้มีผู้เข้าชม"
                checked={allowSpectators}
                disabled={busy || !connected || (hostInSpectators && allowSpectators)}
                onChange={() => {
                  const next = !allowSpectators;
                  onPreferencesChange?.({ spectators: { allowSpectators: next } });
                  void send('room:set-spectators', { allowSpectators: next });
                }}
              />
            ) : (
              <Badge active={allowSpectators}>{allowSpectators ? 'เปิดรับผู้ชม' : 'ปิดผู้ชม'}</Badge>
            )}
          </div>
        </div>

        {/* Right Column: Players, Spectators, Wager, Start/Ready */}
        <div className="waiting-player-panel">
          <div className="waiting-player-heading">
            <h3><Users size={16} />ฝั่งผู้เล่น</h3>
            <div className="waiting-heading-actions">
              <Badge active={!hasGame || room.players.length >= room.minPlayers}>
                {room.players.length}/{room.maxPlayers} คน
              </Badge>
              {canInviteAny && (
                <button
                  type="button"
                  className="button primary small waiting-invite-btn"
                  disabled={busy || !connected}
                  onClick={onOpenInvite}
                >
                  <UserPlus size={14} />
                  {canInvitePlay ? 'เชิญเพื่อน' : 'เชิญผู้ชม'}
                </button>
              )}
              {roleSwitchButton}
            </div>
          </div>

          {isHost && room.botAvailable && !solo && room.players.length<room.maxPlayers && (
            <button type="button" className="button secondary waiting-add-bot" disabled={busy||!connected||!!room.coinWager}
              onClick={()=>void send('room:bot',{level:'normal'})}>
              <Bot size={17}/> {room.coinWager?'ปิดเดิมพันก่อนเพิ่มบอท':'เพิ่มบอท'}
            </button>
          )}
          {room.players.some(p=>p.botLevel)&&<small className="waiting-bot-note">{room.players.filter(p=>!p.botLevel).length===1?'ฝึกกับบอท · ไม่นับอันดับและรางวัล':'นับผลการแข่งขันตามปกติ · ปิดเดิมพัน'}</small>}
          <div className="waiting-player-slots">
            {room.players.map((player, index) => {
              if(player.botLevel)return (
                <div key={player.id} className="waiting-player-slot occupied waiting-bot-slot">
                  <span>
                    <Bot size={21}/><strong>{isHost?player.name.split(' · ')[0]:player.name}</strong>
                  </span>
                  <div className="waiting-bot-actions">
                    {isHost&&room.runtime!=='snakes'&&<select aria-label={'ระดับ '+player.name}
                      disabled={busy||!connected} value={player.botLevel}
                      onChange={e=>void send('room:bot',{id:player.id,level:e.target.value})}>
                      <option value="easy">มือใหม่</option><option value="normal">ปกติ</option><option value="hard">เซียน</option>
                    </select>}
                    {isHost&&<button type="button" className="icon-button kick-button" aria-label={'นำ '+player.name+' ออก'}
                      disabled={busy||!connected} onClick={()=>void send('room:bot',{id:player.id,remove:true})}><XCircle size={16}/></button>}
                  </div>
                </div>
              );
              const isPlayerHost = player.id === room.hostId;
              const isReady = readyIds.includes(player.id);
              const mySlot = player.id === memberId;
              const wagerVal = room.coinWager?.amounts?.[player.id];
              return (
                <div className="waiting-player-slot occupied" key={player.id}>
                  <button
                    type="button"
                    className="room-profile-link"
                    onClick={() => onOpenProfile?.(player.id)}
                    style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1, textAlign: 'left', background: 'none', border: 0, padding: 0, color: 'inherit', cursor: 'pointer' }}
                  >
                    <span className="waiting-player-avatar">
                      <Avatar name={player.name} index={index} avatarUrl={player.avatarUrl} />
                      <span className="waiting-player-seat-badge">{index + 1}</span>
                    </span>
                    <span style={{ minWidth: 0 }}>
                      <strong>
                        {player.name}
                        {mySlot && <small> (คุณ)</small>}
                      </strong>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '.74rem', color: 'var(--muted)' }}>
                        {isPlayerHost ? <><Crown size={13} />เจ้าของห้อง</> : 'ผู้เล่น'}
                        {room.runtime === 'dragonvolley' && ` · ${DRAGON_NAMES[player.volleyDragon ?? index] || DRAGON_NAMES[0]}`}
                        {wagerVal ? ` · เดิมพัน ${num(wagerVal)} Coin` : ''}
                      </span>
                    </span>
                  </button>
                  <div className="waiting-slot-actions">
                    {requireReady && !isPlayerHost ? (
                      <Badge active={player.online && isReady}>
                        {!player.online ? 'ออฟไลน์' : isReady ? 'พร้อมแล้ว' : 'ยังไม่พร้อม'}
                      </Badge>
                    ) : (
                      <Badge active={player.online}>
                        {!player.online ? 'ออฟไลน์' : isPlayerHost && requireReady ? 'หัวห้อง' : 'ออนไลน์'}
                      </Badge>
                    )}
                    {isHost && !isPlayerHost && player.online && (
                      <button
                        type="button"
                        className="icon-button promote-button"
                        aria-label={`โอนสิทธิ์หัวห้องให้ ${player.name}`}
                        title={`ตั้ง ${player.name} เป็นหัวห้อง`}
                        disabled={busy || !connected}
                        onClick={() => void send('room:promote', { memberId: player.id })}
                      >
                        <Crown size={15} />
                      </button>
                    )}
                    {isHost && !isPlayerHost && (
                      <button
                        type="button"
                        className="icon-button kick-button"
                        aria-label={`เตะ ${player.name} ออกจากห้อง`}
                        title={player.online && onlineHumans <= 1 ? needsPlayer : `เชิญ ${player.name} ออกจากห้อง`}
                        disabled={busy || !connected || (player.online && onlineHumans <= 1)}
                        onClick={() => void send('room:kick', { memberId: player.id })}
                      >
                        <UserX size={16} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            {!solo && Array.from({ length: Math.max(0, Math.min(8, room.maxPlayers) - room.players.length) }, (_, index) =>
              canInvitePlay ? (
                <button
                  type="button"
                  className="waiting-player-slot vacant is-invitable"
                  key={`empty-${index}`}
                  disabled={busy || !connected}
                  onClick={onOpenInvite}
                >
                  <UserRound size={22} />
                  <span className="waiting-slot-vacant-label">รอผู้เล่นเข้าร่วม…</span>
                  <span className="waiting-slot-invite-cue"><UserPlus size={13} />เชิญเพื่อน</span>
                </button>
              ) : (
                <div className="waiting-player-slot vacant" key={`empty-${index}`}>
                  <UserRound size={22} />
                  <span>รอผู้เล่นเข้าร่วม…</span>
                </div>
              ),
            )}
          </div>

          {/* Dragon Volley dragon picker */}
          {hasGame && room.runtime === 'dragonvolley' && !isSpectator && (
            <div className="waiting-rule-card" style={{ marginTop: 12 }}>
              <strong className="waiting-rule-label">เลือกมังกรของคุณ</strong>
              <div className="waiting-rule-options">
                {DRAGON_NAMES.map((label, idx) => {
                  const me = room.players.find(p => p.id === memberId);
                  const currentDragon = me?.volleyDragon ?? Math.max(0, room.players.findIndex(p => p.id === memberId));
                  return (
                    <button
                      key={label}
                      type="button"
                      className={`button ${currentDragon === idx ? 'primary' : 'secondary'} small`}
                      disabled={busy || !connected}
                      onClick={() => void send('room:set-rules', { dragon: idx })}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Optional Coin Wager Controls */}
          {hasGame && coinEnabled && ruleMeta?.coinWagerAvailable && (
            <div className="waiting-rule-card" style={{ marginTop: 12 }}>
              <div className="waiting-rule-toggle">
                <div>
                  <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <Coins size={15} />โหมดเดิมพัน G&amp;G Coin
                  </strong>
                  <small>
                    {room.coinWager
                      ? `ขั้นต่ำ ${num(room.coinWager.minimum)} Coin · กองกลางรวม ${num(wagerPot)} Coin`
                      : 'เปิดเพื่อวางเดิมพัน G&G Coin ผู้ชนะรับกองกลางทั้งหมด'}
                  </small>
                </div>
                {isHost ? (
                  <Switch
                    label="เปิดโหมดเดิมพัน G&G Coin"
                    checked={Boolean(room.coinWager)}
                    disabled={busy || !connected || Boolean(!room.coinWager && ruleMeta.coinWagerError)}
                    onChange={() => {
                      if (room.coinWager) {
                        void send('room:set-wager-config', { enabled: false });
                      } else {
                        const min = Math.max(1, Math.floor(Number(wagerMinDraft) || 10));
                        void send('room:set-wager-config', { enabled: true, minimum: min });
                      }
                    }}
                  />
                ) : (
                  <Badge active={Boolean(room.coinWager)}>{room.coinWager ? 'เปิดเดิมพัน' : 'เล่นฟรี'}</Badge>
                )}
              </div>
              {isHost && !room.coinWager && !ruleMeta.coinWagerError && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
                  <span style={{ fontSize: '.76rem', color: 'var(--muted)' }}>ขั้นต่ำก่อนเปิด:</span>
                  <input
                    type="number"
                    min={1}
                    max={100000}
                    value={wagerMinDraft}
                    onChange={e => setWagerMinDraft(e.target.value)}
                    style={{ width: 100 }}
                    disabled={busy}
                  />
                  <span style={{ fontSize: '.76rem', color: 'var(--muted)' }}>Coin</span>
                </div>
              )}
              {room.coinWager && !isSpectator && (
                <form
                  style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, flexWrap: 'wrap' }}
                  onSubmit={e => {
                    e.preventDefault();
                    const amount = Math.floor(Number(myWagerDraft) || 0);
                    if (amount >= room.coinWager!.minimum) {
                      void send('room:set-wager', { roomId: room.id, amount });
                    }
                  }}
                >
                  <input
                    type="number"
                    min={room.coinWager.minimum}
                    max={100000}
                    placeholder={`ขั้นต่ำ ${room.coinWager.minimum}`}
                    value={myWagerDraft}
                    onChange={e => setMyWagerDraft(e.target.value)}
                    disabled={busy || !connected}
                    style={{ width: 130 }}
                  />
                  <button type="submit" className="button secondary small" disabled={busy || !connected}>
                    ยืนยันยอดเดิมพัน
                  </button>
                </form>
              )}
              {wagerIssue && <small className="waiting-rule-note" role="status">{wagerIssue}</small>}
            </div>
          )}

          {/* Start / Ready Button */}
          <div className="waiting-start">
            {!hasGame ? (
              isHost ? (
                <button
                  type="button"
                  className="button primary full-width"
                  disabled={busy || !connected}
                  onClick={() => setGamePickerOpen(true)}
                >
                  <Gamepad2 size={18} />
                  เลือกเกมที่จะเล่น
                </button>
              ) : (
                <p><Loader2 size={17} className="spin" />รอเจ้าของห้องเลือกเกมที่จะเล่น…</p>
              )
            ) : isHost ? (
              <button
                type="button"
                className="button primary start-green full-width"
                disabled={busy || !canStart}
                onClick={() => void send('room:start', wagerQuote)}
              >
                <Play size={18} />
                {busy
                  ? 'กำลังเริ่มเกม…'
                  : missing
                    ? `รอผู้เล่นอีก ${missing} คน`
                    : !allOthersReady
                      ? `รอผู้เล่นคนอื่นกดพร้อม (${readyOthers}/${otherPlayers.length})`
                      : 'เริ่มเกม'}
              </button>
            ) : isSpectator ? (
              <div className="waiting-ready-actions">
                {room.players.length < room.maxPlayers && (
                  <button
                    type="button"
                    className="button primary full-width"
                    disabled={busy || !connected}
                    onClick={() => void send('room:set-role', { role: 'player' })}
                  >
                    <Gamepad2 size={17} />
                    ย้ายไปฝั่งผู้เล่น
                  </button>
                )}
                <p><Eye size={16} />คุณอยู่ในฝั่งผู้ชม · เกมจะเริ่มแสดงสดทันทีเมื่อหัวห้องกดเริ่ม</p>
              </div>
            ) : requireReady ? (
              <div className="waiting-ready-actions">
                <button
                  type="button"
                  className={`button ${meReady ? 'secondary' : 'primary ready-green'} full-width`}
                  aria-pressed={meReady}
                  disabled={busy || !connected || Boolean(!meReady && wagerIssue)}
                  onClick={() => void send('room:ready', { ready: !meReady, ...wagerQuote })}
                >
                  {meReady ? 'ยกเลิกความพร้อม' : <><Check size={17} />พร้อมเล่น</>}
                </button>
                <p>
                  <Loader2 size={17} />
                  {allOthersReady ? 'ทุกคนพร้อมแล้ว รอหัวห้องกดเริ่มเกม' : 'กดพร้อมเพื่อให้หัวห้องเริ่มเกม'}
                </p>
              </div>
            ) : (
              <p><Loader2 size={17} />รอเจ้าของห้องเริ่มเกม</p>
            )}
          </div>
        </div>

        {/* Game Rules Panel */}
        {hasGame && ruleMeta && ruleMeta.fields.length > 0 && (
          <div className="waiting-rules-panel">
            <div className="waiting-rules-head">
              <strong><SlidersHorizontal size={16} />ตั้งค่าโหมดและกติกาของ {room.gameName}</strong>
              <small>
                {isHost
                  ? 'หัวห้องปรับโหมดและกติกาได้ก่อนเริ่มเกม (การเปลี่ยนกติกาจะรีเซ็ตสถานะพร้อมเพื่อให้ทุกคนยืนยัน)'
                  : 'ตรวจสอบกติกาที่หัวห้องตั้งไว้ก่อนกดพร้อมเล่น'}
              </small>
            </div>
            {isHost ? (
              <div className="waiting-rules-grid">
                {ruleMeta.fields.map(field => (
                  <RuleCard
                    key={field.key}
                    field={field}
                    disabled={busy || !connected || !isHost}
                    onChange={value => void send('room:set-rules', { rules: { [field.key]: value } })}
                  />
                ))}
              </div>
            ) : (
              <div className="waiting-rule-readonly">
                {ruleMeta.activeTags.length ? (
                  ruleMeta.activeTags.map(tag => <Badge key={tag} active>{tag}</Badge>)
                ) : (
                  <Badge>กติกามาตรฐาน</Badge>
                )}
              </div>
            )}
          </div>
        )}

        {/* Snakes & Ladders Board Shuffle */}
        {hasGame && room.runtime === 'snakes' && boardConfig && (
          <div className="waiting-rules-panel">
            <div className="waiting-rules-head">
              <strong>รูปแบบกระดาน: {boardConfig.name || 'กระดานสุ่ม'}</strong>
              <small>ธีม {boardConfig.themeLabel || boardConfig.theme || 'มาตรฐาน'}</small>
            </div>
            {isHost && (
              <button
                type="button"
                className="button secondary small"
                disabled={busy || !connected}
                onClick={() => void send('room:shuffle-board')}
              >
                <Shuffle size={15} />
                สุ่มเปลี่ยนกระดาน
              </button>
            )}
          </div>
        )}

        {/* Spectators Summary Bar */}
        <div className="waiting-spectator-panel is-compact">
          <div className="waiting-player-heading" style={{ marginBottom: 0 }}>
            <div className="waiting-spectator-summary">
              <h3>{allowSpectators ? <Eye size={16} /> : <EyeOff size={16} />}ฝั่งผู้เข้าชม</h3>
              <Badge active={allowSpectators && spectatorCount > 0}>
                {allowSpectators ? `${spectatorCount} คน` : 'ปิดรับผู้ชม'}
              </Badge>
              {isSpectator && <Badge active>คุณกำลังรับชม</Badge>}
            </div>
            <div className="waiting-heading-actions">{roleSwitchButton}</div>
          </div>
        </div>
      </div>

      {gamePickerOpen && (
        <GamePickerModal
          title="เลือกเกมที่จะเล่นในห้องนี้"
          description="เลือกได้ทั้งเกมเล่นหลายคนและเกมเล่นคนเดียว (หากผู้เล่นเกินจำนวนของเกมที่เลือก คนที่เข้ามาทีหลังจะถูกย้ายไปฝั่งผู้ชมอัตโนมัติ)"
          games={switchableGames}
          selectedId={room.gameId}
          currentPlayers={room.players.length}
          allowOverflow
          showModeFilter
          busy={busy}
          onSelect={id => void handleSelectGame(id)}
          onClose={() => setGamePickerOpen(false)}
        />
      )}

      {isHost && confirmClose && (
        <Dialog
          centered
          title="ปิดห้องนี้?"
          description="ผู้เล่นและผู้ชมทุกคนจะออกจากห้อง และรหัสห้องนี้จะใช้เข้าห้องไม่ได้อีก"
          onClose={() => { if (!busy) setConfirmClose(false); }}
        >
          <div className="form-actions">
            <button type="button" className="button secondary" autoFocus disabled={busy} onClick={() => setConfirmClose(false)}>
              อยู่ในห้องต่อ
            </button>
            <button
              type="button"
              className="button danger"
              disabled={busy || !connected}
              onClick={async () => {
                if (await send('room:close', { roomId: room.id })) setConfirmClose(false);
              }}
            >
              ยืนยันปิดห้อง
            </button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
