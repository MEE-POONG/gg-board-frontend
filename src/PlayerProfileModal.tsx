import { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  Check,
  Clock,
  Flag,
  Gamepad2,
  History,
  MessageCircle,
  RotateCcw,
  Send,
  Star,
  Trophy,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import { api, date, num } from './lib';
import { Avatar, Badge, Dialog, Empty } from './ui';
import { RESULT_LABEL, STATUS, resultOf } from './matchResults';
import type { PublicPlayerProfile, ReportDraft } from './types';

type Props = {
  memberId: string;
  viewerId: string;
  hasActiveRoom: boolean;
  sameRoom: boolean;
  onClose: () => void;
  onOpenProfile: (memberId: string) => void;
  onSocialChanged: () => void;
  onWhisper: (member: { id: string; name: string }) => void;
  onInviteFriend: (friend: { id: string; name: string; avatarUrl?: string | null; online: boolean; inGame: boolean }) => void;
  onReport: (draft: ReportDraft) => void;
  onNotify: (message: string, error?: boolean) => void;
};

export default function PlayerProfileModal({
  memberId,
  viewerId,
  hasActiveRoom,
  sameRoom,
  onClose,
  onOpenProfile,
  onSocialChanged,
  onWhisper,
  onInviteFriend,
  onReport,
  onNotify,
}: Props) {
  const [profile, setProfile] = useState<PublicPlayerProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api<PublicPlayerProfile>(`/player/profile/${encodeURIComponent(memberId)}`);
      setProfile(data);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [memberId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function runAction(task: () => Promise<unknown>, successMessage: string) {
    if (busy) return;
    setBusy(true);
    try {
      await task();
      onNotify(successMessage);
      onSocialChanged();
      await load();
    } catch (err) {
      onNotify((err as Error).message, true);
    } finally {
      setBusy(false);
    }
  }

  const presenceText = !profile
    ? ''
    : profile.blockedMe
      ? 'ออฟไลน์'
      : profile.presence.inGame && profile.presence.gameName
        ? `กำลังเล่น ${profile.presence.gameName}${profile.presence.roomCode ? ` (ห้อง ${profile.presence.roomCode})` : ''}`
        : profile.presence.online
          ? 'ออนไลน์'
          : 'ออฟไลน์';

  return (
    <Dialog
      title={profile ? `โปรไฟล์ของ ${profile.member.name}` : 'โปรไฟล์ผู้เล่น'}
      description={profile ? `เป็นสมาชิกตั้งแต่ ${date(profile.member.created)}` : undefined}
      onClose={onClose}
      wide
    >
      {loading ? (
        <p className="muted" role="status" style={{ padding: '24px 0', textAlign: 'center' }}>
          กำลังโหลดข้อมูลโปรไฟล์…
        </p>
      ) : error || !profile ? (
        <Empty title="ไม่สามารถโหลดโปรไฟล์ได้" description={error || 'ไม่พบข้อมูลผู้เล่นนี้'} />
      ) : (
        <div className="public-profile-modal">
          {profile.blockedByMe && (
            <div className="public-profile-block-banner" role="status">
              <span>คุณกำลังบล็อกผู้เล่นนี้อยู่ (ข้อความในแชทจะถูกพับไว้แบบ Discord และปิดการติดต่อทั้งหมด)</span>
              <button
                type="button"
                className="button secondary small"
                disabled={busy}
                onClick={() =>
                  void runAction(
                    () => api(`/player/blocks/${encodeURIComponent(profile.member.id)}`, undefined, 'DELETE'),
                    `ปลดบล็อก ${profile.member.name} แล้ว`,
                  )
                }
              >
                <RotateCcw size={14} />
                ปลดบล็อก
              </button>
            </div>
          )}

          <div className="public-profile-hero">
            <div className="public-profile-main">
              <div className="friend-avatar-wrap">
                <Avatar name={profile.member.name} avatarUrl={profile.member.avatarUrl} size="lg" />
                <span
                  className={`presence-dot ${
                    !profile.blockedMe && profile.presence.inGame
                      ? 'is-ingame'
                      : !profile.blockedMe && profile.presence.online
                        ? 'is-online'
                        : ''
                  }`}
                />
              </div>
              <div className="public-profile-meta">
                <h3>{profile.member.name}</h3>
                <div className="public-profile-badges">
                  <span
                    className={`friend-status-line ${
                      !profile.blockedMe && profile.presence.inGame
                        ? 'is-ingame'
                        : !profile.blockedMe && profile.presence.online
                          ? 'is-online'
                          : ''
                    }`}
                  >
                    {presenceText}
                  </span>
                  {profile.relationship === 'friend' && <Badge active>เพื่อนกันแล้ว</Badge>}
                  {profile.relationship === 'pending_out' && <Badge>ส่งคำขอแล้ว</Badge>}
                  {profile.relationship === 'pending_in' && <Badge>ส่งคำขอหาคุณ</Badge>}
                </div>
              </div>
            </div>

            {profile.member.id !== viewerId && (
              <div className="public-profile-actions">
                {!profile.blockedByMe && !profile.blockedMe && profile.relationship === 'none' && (
                  <button
                    type="button"
                    className="button primary small"
                    disabled={busy}
                    onClick={() =>
                      void runAction(
                        () => api('/player/friends/request', { targetMemberId: profile.member.id }),
                        `ส่งคำขอเป็นเพื่อนถึง ${profile.member.name} แล้ว`,
                      )
                    }
                  >
                    <UserPlus size={15} />
                    เพิ่มเพื่อน
                  </button>
                )}

                {profile.relationship === 'pending_out' && profile.requestId && (
                  <button
                    type="button"
                    className="button secondary small"
                    disabled={busy}
                    onClick={() =>
                      void runAction(
                        () => api(`/player/friends/requests/${encodeURIComponent(profile.requestId!)}/respond`, { action: 'cancel' }),
                        'ยกเลิกคำขอเป็นเพื่อนแล้ว',
                      )
                    }
                  >
                    <Clock size={15} />
                    ยกเลิกคำขอ
                  </button>
                )}

                {profile.relationship === 'pending_in' && profile.requestId && (
                  <>
                    <button
                      type="button"
                      className="button primary small"
                      disabled={busy}
                      onClick={() =>
                        void runAction(
                          () => api(`/player/friends/requests/${encodeURIComponent(profile.requestId!)}/respond`, { action: 'accept' }),
                          `เป็นเพื่อนกับ ${profile.member.name} แล้ว`,
                        )
                      }
                    >
                      <Check size={15} />
                      รับเป็นเพื่อน
                    </button>
                    <button
                      type="button"
                      className="button secondary small"
                      disabled={busy}
                      onClick={() =>
                        void runAction(
                          () => api(`/player/friends/requests/${encodeURIComponent(profile.requestId!)}/respond`, { action: 'decline' }),
                          'ปฏิเสธคำขอเป็นเพื่อนแล้ว',
                        )
                      }
                    >
                      <X size={15} />
                      ปฏิเสธ
                    </button>
                  </>
                )}

                {profile.relationship === 'friend' && (
                  <>
                    <button
                      type="button"
                      className="button primary small"
                      disabled={busy || sameRoom || !profile.presence.online}
                      title={
                        !profile.presence.online
                          ? 'เชิญได้เมื่อเพื่อนออนไลน์'
                          : hasActiveRoom
                            ? 'เชิญเพื่อนเข้าห้องเกมปัจจุบัน'
                            : 'เลือกเกมเพื่อสร้างห้องและเชิญเพื่อน'
                      }
                      onClick={() => {
                        onClose();
                        onInviteFriend({
                          id: profile.member.id,
                          name: profile.member.name,
                          avatarUrl: profile.member.avatarUrl,
                          online: profile.presence.online,
                          inGame: profile.presence.inGame,
                        });
                      }}
                    >
                      <Send size={14} />
                      {sameRoom ? "อยู่ในห้องแล้ว" : "เชิญเข้าเกม"}
                    </button>
                    <button
                      type="button"
                      className="button secondary small"
                      disabled={busy}
                      onClick={() =>
                        void runAction(
                          () => api(`/player/friends/${encodeURIComponent(profile.member.id)}`, undefined, 'DELETE'),
                          `ลบ ${profile.member.name} ออกจากเพื่อนแล้ว`,
                        )
                      }
                    >
                      <UserMinus size={14} />
                      ลบเพื่อน
                    </button>
                  </>
                )}

                {!profile.blockedByMe && !profile.blockedMe && (
                  <button
                    type="button"
                    className="button secondary small"
                    disabled={busy}
                    onClick={() => {
                      onClose();
                      onWhisper({ id: profile.member.id, name: profile.member.name });
                    }}
                  >
                    <MessageCircle size={14} />
                    กระซิบ
                  </button>
                )}

                {!profile.blockedByMe && (
                  <button
                    type="button"
                    className="button secondary small"
                    disabled={busy}
                    onClick={() =>
                      void runAction(
                        () => api('/player/blocks', { targetMemberId: profile.member.id }),
                        `บล็อก ${profile.member.name} เรียบร้อยแล้ว`,
                      )
                    }
                  >
                    <Ban size={14} />
                    บล็อก
                  </button>
                )}

                <button
                  type="button"
                  className="button secondary small"
                  disabled={busy}
                  onClick={() =>
                    onReport({
                      targetMemberId: profile.member.id,
                      targetName: profile.member.name,
                      targetType: 'player',
                    })
                  }
                >
                  <Flag size={14} />
                  รายงาน
                </button>
              </div>
            )}
          </div>

          <div className="public-profile-stats">
            <div className="public-profile-stat">
              <small>เล่นจบทั้งหมด</small>
              <strong>{num(profile.member.played)}</strong>
            </div>
            <div className="public-profile-stat">
              <small>ชนะทั้งหมด</small>
              <strong>{num(profile.member.wins)}</strong>
            </div>
            <div className="public-profile-stat">
              <small>อัตราชนะ</small>
              <strong>{profile.member.winRate}%</strong>
            </div>
            <div className="public-profile-stat">
              <small>ความสำเร็จ</small>
              <strong>{num(profile.achievements.length)}</strong>
            </div>
          </div>

          {profile.favoriteGames.length > 0 && (
            <div className="public-profile-section">
              <h4>
                <Star size={16} />
                เกมที่ชอบ ({profile.favoriteGames.length})
              </h4>
              <div className="public-profile-favs">
                {profile.favoriteGames.map(game => (
                  <span className="public-profile-fav-chip" key={game.id}>
                    {game.coverUrl && <img src={game.coverUrl} alt="" />}
                    <span>{game.name}</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {profile.gameStats.length > 0 && (
            <div className="public-profile-section">
              <h4>
                <Gamepad2 size={16} />
                สถิติรายเกม
              </h4>
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>เกม</th>
                      <th>เล่นจบ</th>
                      <th>ชนะ / เสมอ / แพ้</th>
                      <th>อันดับ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {profile.gameStats.slice(0, 8).map(stat => (
                      <tr key={stat.gameId}>
                        <td><strong>{stat.gameName}</strong></td>
                        <td>{num(stat.played)}</td>
                        <td>
                          {stat.mode === 'singleplayer'
                            ? `${num(stat.bestScore)} คะแนนสูงสุด`
                            : `${stat.wins} / ${stat.draws} / ${stat.losses}`}
                        </td>
                        <td>{stat.rank ? `#${stat.rank}` : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {profile.achievements.length > 0 && (
            <div className="public-profile-section">
              <h4>
                <Trophy size={16} />
                ความสำเร็จที่ปลดล็อก ({profile.achievements.length})
              </h4>
              <div className="public-profile-achievements">
                {profile.achievements.map(ach => (
                  <span className="public-profile-ach" key={ach.id} title={ach.description}>
                    <Trophy size={13} />
                    {ach.name}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="public-profile-section">
            <h4>
              <History size={16} />
              ประวัติการเล่นล่าสุด
            </h4>
            {profile.recentMatches.length > 0 ? (
              <div className="public-profile-matches">
                {profile.recentMatches.map(match => {
                  const kind = resultOf(match, profile.member.id);
                  return (
                    <div className="public-profile-match-row" key={match.id}>
                      <div>
                        <strong>{match.game_name}</strong>{' '}
                        <small className="muted">· {date(match.started)}</small>
                        <div className="muted" style={{ fontSize: '.76rem', marginTop: 2 }}>
                          {match.participants.map((p, idx) => (
                            <span key={p.id}>
                              {idx > 0 ? ' vs ' : ''}
                              {p.id === profile.member.id ? (
                                <span>{p.name}</span>
                              ) : (
                                <button
                                  type="button"
                                  className="player-inline-link"
                                  onClick={() => onOpenProfile(p.id)}
                                >
                                  {p.name}
                                </button>
                              )}
                            </span>
                          ))}
                        </div>
                      </div>
                      <span className={`result-pill result-${kind}`}>
                        {kind === 'unfinished' ? STATUS[match.status] || 'ไม่จบ' : RESULT_LABEL[kind]}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="muted" style={{ fontSize: '.84rem' }}>
                ยังไม่มีประวัติการเล่น
              </p>
            )}
          </div>
        </div>
      )}
    </Dialog>
  );
}
