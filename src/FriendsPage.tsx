import { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  Bell,
  Check,
  Clock,
  Eye,
  Flag,
  Gamepad2,
  Lock,
  MessageCircle,
  RotateCcw,
  Search,
  Send,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { api, date, num } from './lib';
import { Avatar, Badge, Empty } from './ui';
import type { FriendItem, GameInvite, PlayerSearchResult, ReportDraft, SocialState } from './types';

type SubTab = 'friends' | 'requests' | 'invites' | 'search' | 'blocked';

type Props = {
  social: SocialState;
  invites: GameInvite[];
  hasActiveRoom: boolean;
  invitedIds?: Set<string>;
  isInRoom: (id: string) => boolean;
  onFollow: (friend: FriendItem) => void;
  joining: boolean;
  onRefreshSocial: () => Promise<void>;
  onOpenProfile: (memberId: string) => void;
  onWhisper: (member: { id: string; name: string }) => void;
  onInviteFriend: (friend: FriendItem) => void;
  onRespondInvite: (inviteId: string, accept: boolean) => Promise<void>;
  onReport: (draft: ReportDraft) => void;
  onNotify: (message: string, error?: boolean) => void;
};

export default function FriendsPage({
  social,
  invites,
  hasActiveRoom,
  invitedIds,
  isInRoom, onFollow, joining,
  onRefreshSocial,
  onOpenProfile,
  onWhisper,
  onInviteFriend,
  onRespondInvite,
  onReport,
  onNotify,
}: Props) {
  const [subTab, setSubTab] = useState<SubTab>('friends');
  const [friendFilter, setFriendFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<PlayerSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const runSearch = useCallback(async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) {
      setSearchResults([]);
      return;
    }
    setSearching(true);
    try {
      const res = await api<{ players: PlayerSearchResult[] }>(`/player/players/search?q=${encodeURIComponent(trimmed)}`);
      setSearchResults(res.players || []);
    } catch (err) {
      onNotify((err as Error).message, true);
    } finally {
      setSearching(false);
    }
  }, [onNotify]);

  useEffect(() => {
    if (subTab !== 'search') return;
    const t = window.setTimeout(() => void runSearch(searchQuery), 220);
    return () => window.clearTimeout(t);
  }, [subTab, searchQuery, runSearch]);

  async function act(key: string, task: () => Promise<unknown>, successMessage: string) {
    if (busyId) return;
    setBusyId(key);
    try {
      await task();
      onNotify(successMessage);
      await onRefreshSocial();
      if (subTab === 'search' && searchQuery.trim()) {
        await runSearch(searchQuery);
      }
    } catch (err) {
      onNotify((err as Error).message, true);
    } finally {
      setBusyId(null);
    }
  }

  const filteredFriends = social.friends.filter(f =>
    !friendFilter.trim() || f.name.toLowerCase().includes(friendFilter.trim().toLowerCase()),
  );
  const onlineCount = social.friends.filter(f => f.online).length;
  const pendingInCount = social.incomingRequests.length;

  return (
    <section className="friends-page" aria-label="ระบบเพื่อน">
      <div className="friends-toolbar">
        <nav className="friends-subtabs" role="tablist" aria-label="หมวดหมู่ระบบเพื่อน">
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'friends'}
            className={`friends-subtab ${subTab === 'friends' ? 'is-active' : ''}`}
            onClick={() => setSubTab('friends')}
          >
            <Users size={15} />
            <span>เพื่อนทั้งหมด</span>
            <span className="friends-subtab-badge">{social.friends.length}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'requests'}
            className={`friends-subtab ${subTab === 'requests' ? 'is-active' : ''}`}
            onClick={() => setSubTab('requests')}
          >
            <UserPlus size={15} />
            <span>คำขอเป็นเพื่อน</span>
            {pendingInCount > 0 && <span className="friends-subtab-badge is-alert">{pendingInCount}</span>}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'invites'}
            className={`friends-subtab ${subTab === 'invites' ? 'is-active' : ''}`}
            onClick={() => setSubTab('invites')}
          >
            <Bell size={15} />
            <span>คำเชิญเข้าเกม</span>
            {invites.length > 0 && <span className="friends-subtab-badge is-alert">{invites.length}</span>}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'search'}
            className={`friends-subtab ${subTab === 'search' ? 'is-active' : ''}`}
            onClick={() => setSubTab('search')}
          >
            <Search size={15} />
            <span>ค้นหา &amp; เพิ่มเพื่อน</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'blocked'}
            className={`friends-subtab ${subTab === 'blocked' ? 'is-active' : ''}`}
            onClick={() => setSubTab('blocked')}
          >
            <Ban size={15} />
            <span>ผู้ใช้ที่บล็อก</span>
            {social.blocked.length > 0 && <span className="friends-subtab-badge">{social.blocked.length}</span>}
          </button>
        </nav>

        <span className="muted" style={{ fontSize: '.82rem' }}>
          ออนไลน์ {onlineCount} / {social.friends.length} คน
        </span>
      </div>

      {subTab === 'friends' && (
        <>
          {social.friends.length > 0 && (
            <div className="gg-search-field friends-list-search">
              <Search size={16} className="gg-search-icon" />
              <input
                type="text"
                value={friendFilter}
                onChange={e => setFriendFilter(e.target.value)}
                placeholder="ค้นหาชื่อเพื่อนในรายชื่อ…"
                aria-label="ค้นหาชื่อเพื่อนในรายชื่อ"
              />
              {friendFilter && (
                <button type="button" className="gg-search-clear" aria-label="ล้างคำค้นหา" onClick={() => setFriendFilter('')}>
                  <X size={13} />
                </button>
              )}
            </div>
          )}

          {filteredFriends.length > 0 ? (
            <div className="friends-grid">
              {filteredFriends.map(friend => {
                const sameRoom = isInRoom(friend.id);
                const isDnd = friend.presenceStatus === 'dnd';
                const alreadyInvited = Boolean(invitedIds?.has(friend.id));
                const statusLabel = sameRoom
                  ? 'อยู่ในห้องเดียวกัน'
                  : isDnd
                    ? 'ห้ามรบกวน'
                    : friend.inGame && friend.gameName
                      ? `กำลังเล่น ${friend.gameName}`
                      : friend.online
                        ? 'ออนไลน์'
                        : 'ออฟไลน์';
                return (
                  <article className="friend-card friend-contact" key={friend.id}>
                    <div className="friend-card-head">
                      <div className="friend-avatar-wrap">
                        <Avatar onOpen={()=>onOpenProfile(friend.id)} name={friend.name} avatarUrl={friend.avatarUrl} />
                        <span className={`presence-dot ${isDnd ? 'is-dnd' : friend.inGame ? 'is-ingame' : friend.online ? 'is-online' : ''}`} />
                      </div>
                      <div className="friend-identity">
                        <button type="button" className="friend-name-link" onClick={() => onOpenProfile(friend.id)}>
                          {friend.name}
                        </button>
                        <span className={`friend-status-line ${isDnd ? 'is-dnd' : friend.inGame ? 'is-ingame' : friend.online ? 'is-online' : ''}`}>
                          {statusLabel}
                        </span>
                        <span className="friend-stats-mini">
                          เล่นจบ {num(friend.played)} ครั้ง · ชนะ {num(friend.wins)} ครั้ง
                        </span>
                      </div>
                    </div>

                    {friend.online && friend.inGame && friend.followMode && !sameRoom && (
                      <button type="button" className="button primary small friend-follow"
                        onClick={()=>onFollow(friend)} disabled={joining || Boolean(busyId)}>
                        {friend.followMode==='play'?<><Gamepad2 size={16}/> เข้าห้องตามเพื่อน</>:<><Eye size={16}/> เข้าชมเกม</>}
                        {friend.hasPassword && <Lock size={14} aria-label="ต้องใช้รหัสผ่าน"/>}
                      </button>
                    )}
                    <div className="friend-card-actions">
                      <button
                        type="button"
                        className={friend.followMode ? 'button secondary small' : 'button primary small'}
                        disabled={joining || !friend.online || isDnd || sameRoom || alreadyInvited || Boolean(busyId)}
                        title={
                          sameRoom
                            ? 'อยู่ในห้องเดียวกันแล้ว'
                            : isDnd
                              ? 'เพื่อนอยู่ในโหมดห้ามรบกวน'
                              : alreadyInvited
                                ? 'ส่งคำเชิญไปแล้ว'
                                : !friend.online
                                  ? 'เชิญได้เมื่อเพื่อนออนไลน์อยู่'
                                  : hasActiveRoom
                                    ? 'เชิญเพื่อนเข้าห้องปัจจุบัน'
                                    : 'เลือกเกมสร้างห้องและเชิญเพื่อน'
                        }
                        onClick={() => onInviteFriend(friend)}
                      >
                        <Send size={13} />
                        {sameRoom ? 'อยู่ในห้องแล้ว' : alreadyInvited ? 'ส่งคำเชิญแล้ว' : 'เชิญเข้าเกม'}
                      </button>

                      <button
                        type="button"
                        className="button secondary small"
                        onClick={() => onOpenProfile(friend.id)}
                      >
                        ดูโปรไฟล์
                      </button>

                      <button
                        type="button"
                        className="icon-button"
                        title={`กระซิบหา ${friend.name}`}
                        aria-label={`กระซิบหา ${friend.name}`}
                        onClick={() => onWhisper({ id: friend.id, name: friend.name })}
                      >
                        <MessageCircle size={15} />
                      </button>

                      <button
                        type="button"
                        className="icon-button"
                        title={`ลบ ${friend.name} ออกจากเพื่อน`}
                        aria-label={`ลบ ${friend.name} ออกจากเพื่อน`}
                        disabled={Boolean(busyId)}
                        onClick={() =>
                          void act(
                            `rm-${friend.id}`,
                            () => api(`/player/friends/${encodeURIComponent(friend.id)}`, undefined, 'DELETE'),
                            `ลบ ${friend.name} ออกจากเพื่อนแล้ว`,
                          )
                        }
                      >
                        <UserMinus size={15} />
                      </button>

                      <button
                        type="button"
                        className="icon-button"
                        title={`บล็อก ${friend.name}`}
                        aria-label={`บล็อก ${friend.name}`}
                        disabled={Boolean(busyId)}
                        onClick={() =>
                          void act(
                            `blk-${friend.id}`,
                            () => api('/player/blocks', { targetMemberId: friend.id }),
                            `บล็อก ${friend.name} เรียบร้อยแล้ว`,
                          )
                        }
                      >
                        <Ban size={15} />
                      </button>

                      <button
                        type="button"
                        className="icon-button"
                        title={`รายงาน ${friend.name}`}
                        aria-label={`รายงาน ${friend.name}`}
                        onClick={() =>
                          onReport({ targetMemberId: friend.id, targetName: friend.name, targetType: 'player' })
                        }
                      >
                        <Flag size={15} />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <Empty
              title={social.friends.length ? 'ไม่พบเพื่อนที่ค้นหา' : 'ยังไม่มีเพื่อนในรายชื่อ'}
              description="ค้นหาชื่อผู้เล่นเพื่อเพิ่มเพื่อน หรือคลิกชื่อผู้เล่นในแชทและอันดับเพื่อส่งคำขอได้เลย"
            >
              {!social.friends.length && (
                <button type="button" className="button primary" onClick={() => setSubTab('search')}>
                  <UserPlus size={16} />
                  ค้นหาและเพิ่มเพื่อน
                </button>
              )}
            </Empty>
          )}
        </>
      )}

      {subTab === 'requests' && (
        <div className="friends-page">
          <div>
            <h3 className="friends-section-title">
              <UserPlus size={15} />
              คำขอที่ได้รับ ({social.incomingRequests.length})
            </h3>
            {social.incomingRequests.length > 0 ? (
              <div className="friends-grid">
                {social.incomingRequests.map(req => (
                  <article className="friend-card" key={req.requestId}>
                    <div className="friend-card-head">
                      <div className="friend-avatar-wrap">
                        <Avatar onOpen={()=>onOpenProfile(req.id)} name={req.name} avatarUrl={req.avatarUrl} />
                        <span className={`presence-dot ${req.online ? 'is-online' : ''}`} />
                      </div>
                      <div className="friend-identity">
                        <button type="button" className="friend-name-link" onClick={() => onOpenProfile(req.id)}>
                          {req.name}
                        </button>
                        <span className="friend-stats-mini">ส่งคำขอเมื่อ {date(req.createdAt)}</span>
                      </div>
                    </div>
                    <div className="friend-card-actions">
                      <button
                        type="button"
                        className="button primary small"
                        disabled={Boolean(busyId)}
                        onClick={() =>
                          void act(
                            `acc-${req.requestId}`,
                            () => api(`/player/friends/requests/${encodeURIComponent(req.requestId)}/respond`, { action: 'accept' }),
                            `รับ ${req.name} เป็นเพื่อนแล้ว`,
                          )
                        }
                      >
                        <Check size={14} />
                        ยอมรับ
                      </button>
                      <button
                        type="button"
                        className="button secondary small"
                        disabled={Boolean(busyId)}
                        onClick={() =>
                          void act(
                            `dec-${req.requestId}`,
                            () => api(`/player/friends/requests/${encodeURIComponent(req.requestId)}/respond`, { action: 'decline' }),
                            'ปฏิเสธคำขอเป็นเพื่อนแล้ว',
                          )
                        }
                      >
                        <X size={14} />
                        ปฏิเสธ
                      </button>
                      <button type="button" className="button secondary small" onClick={() => onOpenProfile(req.id)}>
                        ดูโปรไฟล์
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <Empty title="ไม่มีคำขอเป็นเพื่อนที่รอตอบรับ" description="เมื่อมีผู้เล่นส่งคำขอมา จะแสดงที่นี่" />
            )}
          </div>

          <div>
            <h3 className="friends-section-title">
              <Clock size={15} />
              คำขอที่คุณส่งไป ({social.outgoingRequests.length})
            </h3>
            {social.outgoingRequests.length > 0 ? (
              <div className="friends-grid">
                {social.outgoingRequests.map(req => (
                  <article className="friend-card" key={req.requestId}>
                    <div className="friend-card-head">
                      <Avatar onOpen={()=>onOpenProfile(req.id)} name={req.name} avatarUrl={req.avatarUrl} />
                      <div className="friend-identity">
                        <button type="button" className="friend-name-link" onClick={() => onOpenProfile(req.id)}>
                          {req.name}
                        </button>
                        <span className="friend-stats-mini">รอการตอบรับ · ส่งเมื่อ {date(req.createdAt)}</span>
                      </div>
                    </div>
                    <div className="friend-card-actions">
                      <button
                        type="button"
                        className="button secondary small"
                        disabled={Boolean(busyId)}
                        onClick={() =>
                          void act(
                            `can-${req.requestId}`,
                            () => api(`/player/friends/requests/${encodeURIComponent(req.requestId)}/respond`, { action: 'cancel' }),
                            'ยกเลิกคำขอเป็นเพื่อนแล้ว',
                          )
                        }
                      >
                        <X size={14} />
                        ยกเลิกคำขอ
                      </button>
                      <button type="button" className="button secondary small" onClick={() => onOpenProfile(req.id)}>
                        ดูโปรไฟล์
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <p className="muted" style={{ fontSize: '.84rem' }}>ยังไม่มีคำขอที่ส่งค้างอยู่</p>
            )}
          </div>
        </div>
      )}

      {subTab === 'invites' && (
        <div>
          {invites.length > 0 ? (
            <div className="friends-grid">
              {invites.map(inv => (
                <article className="friend-card" key={inv.id}>
                  <div className="friend-card-head">
                    <Avatar onOpen={()=>onOpenProfile(inv.fromMemberId)} name={inv.fromName} avatarUrl={inv.fromAvatarUrl} />
                    <div className="friend-identity">
                      <button type="button" className="friend-name-link" onClick={()=>onOpenProfile(inv.fromMemberId)}>{inv.fromName}</button>
                      <span className="friend-status-line is-ingame">
                        <Gamepad2 size={13} />
                        {inv.mode === 'spectate' ? `ชวนเข้าชม ${inv.gameName}` : `ชวนเล่น ${inv.gameName}`}
                      </span>
                      <span className="friend-stats-mini">ห้อง {inv.roomCode} · {inv.roomName}</span>
                    </div>
                  </div>
                  <div className="friend-card-actions">
                    <button
                      type="button"
                      className="button primary small"
                      disabled={joining}
                      onClick={() => void onRespondInvite(inv.id, true)}
                    >
                      {inv.mode === 'spectate' ? <Eye size={14} /> : <Gamepad2 size={14} />}
                      {inv.mode === 'spectate' ? 'เข้าชมห้อง' : 'เข้าร่วมเล่น'}
                    </button>
                    <button
                      type="button"
                      className="button secondary small"
                      disabled={joining}
                      onClick={() => void onRespondInvite(inv.id, false)}
                    >
                      <X size={14} />
                      ปฏิเสธ
                    </button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <Empty
              title="ยังไม่มีคำเชิญเข้าเกม"
              description="เมื่อเพื่อนชวนคุณเข้าห้องเกมหรือเข้าชม คำเชิญจะเด้งแจ้งเตือนและแสดงที่นี่"
            />
          )}
        </div>
      )}

      {subTab === 'search' && (
        <section className="panel friends-search-panel">
          <div className="friends-search-row">
            <div className="gg-search-field">
              <Search size={16} className="gg-search-icon" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="พิมพ์ชื่อผู้เล่นเพื่อค้นหาและเพิ่มเพื่อน…"
                aria-label="ค้นหาชื่อผู้เล่น"
              />
              {searchQuery && (
                <button type="button" className="gg-search-clear" aria-label="ล้างคำค้นหา" onClick={() => setSearchQuery('')}>
                  <X size={13} />
                </button>
              )}
            </div>
          </div>

          {searching ? (
            <p className="muted" role="status">กำลังค้นหาผู้เล่น…</p>
          ) : !searchQuery.trim() ? (
            <Empty title="ค้นหาเพื่อนใหม่" description="พิมพ์ชื่อที่แสดงของผู้เล่นที่ต้องการเพิ่มเพื่อน" />
          ) : searchResults.length > 0 ? (
            <div className="friends-grid">
              {searchResults.map(user => (
                <article className="friend-card" key={user.id}>
                  <div className="friend-card-head">
                    <div className="friend-avatar-wrap">
                      <Avatar onOpen={()=>onOpenProfile(user.id)} name={user.name} avatarUrl={user.avatarUrl} />
                      <span className={`presence-dot ${user.inGame ? 'is-ingame' : user.online ? 'is-online' : ''}`} />
                    </div>
                    <div className="friend-identity">
                      <button type="button" className="friend-name-link" onClick={() => onOpenProfile(user.id)}>
                        {user.name}
                      </button>
                      <span className="friend-stats-mini">
                        เล่นจบ {num(user.played)} ครั้ง · ชนะ {num(user.wins)} ครั้ง
                      </span>
                    </div>
                  </div>
                  <div className="friend-card-actions">
                    {user.blockedByMe ? (
                      <Badge>ถูกบล็อกอยู่</Badge>
                    ) : user.relationship === 'friend' ? (
                      <Badge active>เป็นเพื่อนกันแล้ว</Badge>
                    ) : user.relationship === 'pending_out' ? (
                      <Badge>ส่งคำขอแล้ว</Badge>
                    ) : user.relationship === 'pending_in' && user.requestId ? (
                      <button
                        type="button"
                        className="button primary small"
                        disabled={Boolean(busyId)}
                        onClick={() =>
                          void act(
                            `sacc-${user.requestId}`,
                            () => api(`/player/friends/requests/${encodeURIComponent(user.requestId!)}/respond`, { action: 'accept' }),
                            `รับ ${user.name} เป็นเพื่อนแล้ว`,
                          )
                        }
                      >
                        <Check size={14} />
                        รับเป็นเพื่อน
                      </button>
                    ) : !user.blockedMe ? (
                      <button
                        type="button"
                        className="button primary small"
                        disabled={Boolean(busyId)}
                        onClick={() =>
                          void act(
                            `add-${user.id}`,
                            () => api('/player/friends/request', { targetMemberId: user.id }),
                            `ส่งคำขอเป็นเพื่อนถึง ${user.name} แล้ว`,
                          )
                        }
                      >
                        <UserPlus size={14} />
                        เพิ่มเพื่อน
                      </button>
                    ) : null}

                    <button type="button" className="button secondary small" onClick={() => onOpenProfile(user.id)}>
                      ดูโปรไฟล์
                    </button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <Empty title="ไม่พบผู้เล่นที่ตรงกับคำค้นหา" description="ลองตรวจสอบตัวสะกดหรือพิมพ์คำสั้นลง" />
          )}
        </section>
      )}

      {subTab === 'blocked' && (
        <div className="friends-page">
          <div className="notice">
            <Ban size={18} />
            <span>
              ผู้เล่นที่คุณบล็อกจะไม่สามารถกระซิบ ส่งคำขอเพื่อน เชิญเข้าเกม หรือเข้าห้องที่คุณเป็นเจ้าของได้ และข้อความในแชทโลก/แชทห้องจะถูกพับซ่อนแบบ Discord
            </span>
          </div>

          {social.blocked.length > 0 ? (
            <div className="friends-grid">
              {social.blocked.map(user => (
                <article className="friend-card" key={user.id}>
                  <div className="friend-card-head">
                    <Avatar onOpen={()=>onOpenProfile(user.id)} name={user.name} avatarUrl={user.avatarUrl} />
                    <div className="friend-identity">
                      <button type="button" className="friend-name-link" onClick={() => onOpenProfile(user.id)}>
                        {user.name}
                      </button>
                      <span className="friend-stats-mini">บล็อกเมื่อ {date(user.blockedAt)}</span>
                    </div>
                  </div>
                  <div className="friend-card-actions">
                    <button
                      type="button"
                      className="button secondary small"
                      disabled={Boolean(busyId)}
                      onClick={() =>
                        void act(
                          `unblk-${user.id}`,
                          () => api(`/player/blocks/${encodeURIComponent(user.id)}`, undefined, 'DELETE'),
                          `ปลดบล็อก ${user.name} แล้ว`,
                        )
                      }
                    >
                      <RotateCcw size={14} />
                      ปลดบล็อก
                    </button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <Empty title="ยังไม่มีผู้ใช้ที่ถูกบล็อก" description="หากพบพฤติกรรมไม่เหมาะสม คุณสามารถบล็อกได้จากแชทหรือหน้าโปรไฟล์ของผู้เล่น" />
          )}
        </div>
      )}
    </section>
  );
}
