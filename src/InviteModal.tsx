import { useMemo, useState } from 'react';
import { Check, Eye, Gamepad2, Search, Send, Users } from 'lucide-react';
import { Avatar, Dialog, Empty } from './ui';
import type { FriendItem, Game, Room } from './types';

type Props = {
  /** When set, invite friends into this existing room. */
  room: Room | null;
  /** When set (and no room), pick a multiplayer game to create a room and invite this specific friend. */
  targetFriend?: FriendItem | null;
  friends: FriendItem[];
  games: Game[];
  busy: boolean;
  onOpenProfile: (id: string) => void;
  onClose: () => void;
  onInviteToRoom: (friendId: string, mode: 'play' | 'spectate') => Promise<boolean>;
  onCreateAndInvite: (game: Game, friend: FriendItem) => Promise<void>;
};

export default function InviteModal({
  room,
  targetFriend = null,
  friends,
  games,
  busy,
  onOpenProfile,
  onClose,
  onInviteToRoom,
  onCreateAndInvite,
}: Props) {
  const [query, setQuery] = useState('');
  const [sentIds, setSentIds] = useState<Set<string>>(() => new Set());
  const [sendingId, setSendingId] = useState<string | null>(null);

  const canPlaySeat = Boolean(room && room.status === 'waiting' && room.players.length < room.maxPlayers);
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

  const multiplayerGames = useMemo(
    () =>
      games.filter(
        g =>
          g.active &&
          g.mode === 'multiplayer' &&
          (!query.trim() || g.name.toLowerCase().includes(query.trim().toLowerCase())),
      ),
    [games, query],
  );

  const filteredFriends = useMemo(() => {
    const q = query.trim().toLowerCase();
    return friends.filter(f => !q || f.name.toLowerCase().includes(q));
  }, [friends, query]);

  if (!room && targetFriend) {
    return (
      <Dialog
        title={`เชิญ ${targetFriend.name} เล่นเกม`}
        description="เลือกเกมที่ต้องการสร้างห้อง ระบบจะสร้างห้องและส่งคำเชิญให้เพื่อนทันที"
        onClose={onClose}
        wide
      >
        <div className="gg-search-field" style={{ marginBottom: 8 }}>
          <Search size={16} className="gg-search-icon" />
          <input
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="ค้นหาชื่อเกม…"
            aria-label="ค้นหาชื่อเกมสำหรับเชิญเพื่อน"
          />
        </div>
        {multiplayerGames.length ? (
          <div className="invite-game-grid">
            {multiplayerGames.map(game => (
              <button
                key={game.id}
                type="button"
                className="invite-game-tile"
                disabled={busy}
                onClick={() => void onCreateAndInvite(game, targetFriend)}
              >
                {game.coverUrl ? (
                  <img src={game.coverUrl} alt={game.name} />
                ) : (
                  <div style={{ aspectRatio: '16/10', display: 'grid', placeItems: 'center', background: 'var(--surface-soft)', borderRadius: 8 }}>
                    <Gamepad2 size={24} />
                  </div>
                )}
                <strong>{game.name}</strong>
                <small>
                  <Users size={11} style={{ verticalAlign: -1, marginRight: 3 }} />
                  {game.minPlayers === game.maxPlayers ? `${game.maxPlayers} คน` : `${game.minPlayers}–${game.maxPlayers} คน`}
                </small>
              </button>
            ))}
          </div>
        ) : (
          <Empty title="ไม่พบเกมแข่งขันหลายคน" description="ลองเปลี่ยนคำค้นหา" />
        )}
      </Dialog>
    );
  }

  return (
    <Dialog
      title={inviteMode === 'play' ? 'เชิญเพื่อนเข้าห้องเกม' : 'เชิญเพื่อนเข้าชมเกม'}
      description={
        room
          ? `${room.name || room.gameName} · ห้อง ${room.code}${room.hasPassword ? ' (เพื่อนที่รับคำเชิญจะเข้าห้องได้โดยไม่ต้องใส่รหัสผ่าน)' : ''}`
          : ''
      }
      onClose={onClose}
    >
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

      {filteredFriends.length ? (
        <div className="invite-modal-list">
          {filteredFriends.map(friend => {
            const inRoom = roomMemberIds.has(friend.id);
            const sent = sentIds.has(friend.id);
            const isSending = sendingId === friend.id;
            const disabled = !friend.online || inRoom || sent || isSending || (!canPlaySeat && !canSpectate);
            return (
              <div className="invite-friend-row" key={friend.id}>
                <div className="invite-friend-row-info">
                  <div className="friend-avatar-wrap">
                    <Avatar onOpen={()=>onOpenProfile(friend.id)} name={friend.name} avatarUrl={friend.avatarUrl} />
                    <span className={`presence-dot ${friend.inGame ? 'is-ingame' : friend.online ? 'is-online' : ''}`} />
                  </div>
                  <div>
                    <button type="button" className="friend-name-link" onClick={()=>onOpenProfile(friend.id)}>{friend.name}</button>
                    <small>
                      {inRoom
                        ? 'อยู่ในห้องนี้แล้ว'
                        : !friend.online
                          ? 'ออฟไลน์'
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
          })}
        </div>
      ) : (
        <Empty
          title={friends.length ? 'ไม่พบเพื่อนที่ค้นหา' : 'ยังไม่มีเพื่อนในรายชื่อ'}
          description="เพิ่มเพื่อนจากเมนู เพื่อน หรือจากหน้าแชทและห้องเกมเพื่อเชิญมาเล่นด้วยกัน"
        />
      )}
    </Dialog>
  );
}
