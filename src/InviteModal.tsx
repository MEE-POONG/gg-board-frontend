import { useMemo, useState } from 'react';
import { Check, Eye, Link2, Search, Send } from 'lucide-react';
import { Avatar, Dialog, Empty, Switch } from './ui';
import { GamePickerModal } from './RoomLobby';
import { buildRoomLink, copyText } from './lib';
import type { FriendItem, Game, Room } from './types';

type Props = {
  /** When set, invite friends into this existing room. */
  room: Room | null;
  /** When set (and no room), pick a multiplayer game to create a room and invite this specific friend. */
  targetFriend?: FriendItem | null;
  friends: FriendItem[];
  games: Game[];
  busy: boolean;
  invitedIds?: Set<string>;
  onOpenProfile: (id: string) => void;
  onClose: () => void;
  onInviteToRoom: (friendId: string, mode: 'play' | 'spectate') => Promise<boolean>;
  onCreateAndInvite: (game: Game, friend: FriendItem, allowFriendJoin?: boolean, coinWagerMin?: number) => Promise<void>;
  onNotify?: (message: string, error?: boolean) => void;
};

export default function InviteModal({
  room,
  targetFriend = null,
  friends,
  games,
  busy,
  invitedIds,
  onOpenProfile,
  onClose,
  onInviteToRoom,
  onCreateAndInvite,
  onNotify,
}: Props) {
  const [selectedGame, setSelectedGame] = useState<Game | null>(null);
  const [wagerMinimum, setWagerMinimum] = useState('');
  const [allowFriendJoin, setAllowFriendJoin] = useState<boolean>();
  const [query, setQuery] = useState('');
  const [sentIds, setSentIds] = useState<Set<string>>(() => new Set());
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [copiedAction, setCopiedAction] = useState<'join' | 'watch' | null>(null);

  async function copyShareLink(action: 'join' | 'watch') {
    if (!room) return;
    const ok = await copyText(buildRoomLink(room.id, action));
    if (ok) {
      setCopiedAction(action);
      window.setTimeout(() => setCopiedAction(curr => (curr === action ? null : curr)), 2000);
      onNotify?.(action === 'watch' ? 'คัดลอกลิงก์ชมสดแล้ว ส่งให้เพื่อนเปิดดูได้เลย' : 'คัดลอกลิงก์เชิญเข้าห้องแล้ว ส่งให้เพื่อนได้เลย');
    } else {
      onNotify?.('คัดลอกลิงก์ไม่สำเร็จ กรุณาลองอีกครั้ง', true);
    }
  }

  const canPlaySeat = Boolean(room && room.mode !== 'singleplayer' && room.status === 'waiting' && room.players.length < room.maxPlayers);
  const canSpectate = Boolean(room && room.allowSpectators !== false);
  const inviteMode: 'play' | 'spectate' = canPlaySeat ? 'play' : 'spectate';

  const roomMemberIds = useMemo(() => {
    const ids = new Set<string>();
    if (room) {
      for (const p of room.players) ids.add(p.id);
      for (const s of room.spectators || []) ids.add(s.id);
    }
    return ids;
  }, [room]);

  const filteredFriends = useMemo(() => {
    const q = query.trim().toLowerCase();
    return friends.filter(f => !q || f.name.toLowerCase().includes(q));
  }, [friends, query]);

  if (!room && targetFriend) {
    const multiplayerGames = games.filter(game => game.active && game.mode === 'multiplayer');
    if (selectedGame) return <Dialog centered title="สร้างห้องและส่งคำเชิญ" description={selectedGame.name} onClose={() => setSelectedGame(null)}>
      <form className="editor-form" onSubmit={e => {
        e.preventDefault();
        if (!busy) void onCreateAndInvite(selectedGame, targetFriend, allowFriendJoin, wagerMinimum ? Number(wagerMinimum) : undefined);
      }}>
        <label>เดิมพันขั้นต่ำต่อผู้เล่น (G&amp;G Coin)
          <input type="number" min={1} max={100000} step={1} inputMode="numeric" placeholder="เว้นว่างเพื่อเล่นฟรี"
            value={wagerMinimum} onChange={e => setWagerMinimum(e.target.value)} disabled={busy} />
        </label>
        <div className="form-actions">
          <button type="button" className="button secondary" onClick={() => setSelectedGame(null)} disabled={busy}>เลือกเกมใหม่</button>
          <button className="button primary" disabled={busy}><Send size={16} /> สร้างห้องและเชิญ</button>
        </div>
      </form>
    </Dialog>;
    return (
      <GamePickerModal
        title={`เชิญ ${targetFriend.name} เล่นเกม`}
        description="เลือกเกมที่ต้องการสร้างห้องและส่งคำเชิญให้เพื่อน"
        games={multiplayerGames}
        busy={busy}
        onClose={onClose}
        controls={
          <div className="invite-follow-setting">
            <span>อนุญาตให้เพื่อนเข้าห้องตามได้</span>
            <Switch label="อนุญาตให้เพื่อนเข้าห้องตามได้" checked={allowFriendJoin ?? true} disabled={busy}
              onChange={() => setAllowFriendJoin(!(allowFriendJoin ?? true))} />
          </div>
        }
        onSelect={id => {
          const game = multiplayerGames.find(item => item.id === id);
          if (game?.coinWagerAvailable) setSelectedGame(game);
          else if (game) void onCreateAndInvite(game, targetFriend, allowFriendJoin);
        }}
      />
    );
  }

  return (
    <Dialog
      title={inviteMode === 'play' ? 'เชิญเพื่อนเข้าห้องเกม' : 'เชิญเพื่อนเข้าชมเกม'}
      description={
        room
          ? `${room.name || room.gameName || 'ห้องรอเล่นเกม'} · ห้อง ${room.code}${room.hasPassword ? ' (เพื่อนที่รับคำเชิญจะเข้าห้องได้โดยไม่ต้องใส่รหัสผ่าน)' : ''}`
          : ''
      }
      onClose={onClose}
    >
      {room && (canPlaySeat || canSpectate) && (
        <div className="invite-share-strip">
          {canPlaySeat && (
            <button
              type="button"
              className="button secondary small"
              onClick={() => void copyShareLink('join')}
            >
              {copiedAction === 'join' ? <Check size={14} /> : <Link2 size={14} />}
              {copiedAction === 'join' ? 'คัดลอกลิงก์เชิญแล้ว' : 'คัดลอกลิงก์เชิญ'}
            </button>
          )}
          {canSpectate && (
            <button
              type="button"
              className="button secondary small"
              onClick={() => void copyShareLink('watch')}
            >
              {copiedAction === 'watch' ? <Check size={14} /> : <Eye size={14} />}
              {copiedAction === 'watch' ? 'คัดลอกลิงก์ชมสดแล้ว' : 'คัดลอกลิงก์ชมสด'}
            </button>
          )}
        </div>
      )}

      <div className="gg-search-field">
        <Search size={16} className="gg-search-icon" />
        <input
          type="text"
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="ค้นหาชื่อเพื่อน…"
          aria-label="ค้นหาชื่อเพื่อนเพื่อเชิญเข้าห้อง"
        />
      </div>

      <div className="invite-modal-list">
        {filteredFriends.length ? (
          filteredFriends.map(friend => {
            const inRoom = roomMemberIds.has(friend.id) || room?.id === friend.roomId;
            const isDnd = friend.presenceStatus === 'dnd';
            const sent = sentIds.has(friend.id) || Boolean(invitedIds?.has(friend.id));
            const isSending = sendingId === friend.id;
            const disabled = !friend.online || isDnd || inRoom || sent || isSending || (!canPlaySeat && !canSpectate);
            return (
              <div className="invite-friend-row" key={friend.id}>
                <div className="invite-friend-row-info">
                  <div className="friend-avatar-wrap">
                    <Avatar onOpen={()=>onOpenProfile(friend.id)} name={friend.name} avatarUrl={friend.avatarUrl} />
                    <span className={`presence-dot ${isDnd ? 'is-dnd' : friend.inGame ? 'is-ingame' : friend.online ? 'is-online' : ''}`} />
                  </div>
                  <div>
                    <button type="button" className="friend-name-link" onClick={()=>onOpenProfile(friend.id)}>{friend.name}</button>
                    <small>
                      {inRoom
                        ? 'อยู่ในห้องนี้แล้ว'
                        : !friend.online
                          ? 'ออฟไลน์'
                          : isDnd
                            ? 'ห้ามรบกวน'
                            : friend.inGame && friend.gameName
                              ? `กำลังเล่น ${friend.gameName}`
                              : 'ออนไลน์'}
                    </small>
                  </div>
                </div>

                <button
                  type="button"
                  className={`button small ${sent ? 'secondary' : 'primary'}`}
                  disabled={disabled}
                  onClick={async () => {
                    setSendingId(friend.id);
                    const ok = await onInviteToRoom(friend.id, inviteMode);
                    setSendingId(null);
                    if (ok) {
                      setSentIds(prev => new Set([...prev, friend.id]));
                    }
                  }}
                >
                  {sent ? (
                    <>
                      <Check size={14} />
                      ส่งคำเชิญแล้ว
                    </>
                  ) : inviteMode === 'spectate' ? (
                    <>
                      <Eye size={14} />
                      {isSending ? 'กำลังส่ง…' : 'เชิญเข้าชม'}
                    </>
                  ) : (
                    <>
                      <Send size={14} />
                      {isSending ? 'กำลังส่ง…' : 'เชิญเล่น'}
                    </>
                  )}
                </button>
              </div>
            );
          })
        ) : (
          <Empty
            title={friends.length ? 'ไม่พบเพื่อนที่ค้นหา' : 'ยังไม่มีเพื่อนในรายชื่อ'}
            description="เพิ่มเพื่อนจากเมนู เพื่อน หรือจากหน้าแชทและห้องเกมเพื่อเชิญมาเล่นด้วยกัน"
          />
        )}
      </div>
    </Dialog>
  );
}
