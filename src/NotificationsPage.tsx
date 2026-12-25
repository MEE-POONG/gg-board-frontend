import { useState } from 'react';
import {
  Bell,
  Check,
  CheckCheck,
  Coins,
  Eye,
  Gamepad2,
  Gift,
  Info,
  MessageSquareText,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { date } from './lib';
import type { GameInvite, PlayerNotification } from './types';
import { Avatar, Badge, Empty } from './ui';

type Props = {
  invites: GameInvite[];
  notifications: PlayerNotification[];
  loading: boolean;
  busy: boolean;
  onRefresh: () => Promise<void>;
  onRespondInvite: (inviteId: string, accept: boolean) => Promise<void>;
  onMarkRead: (id: string) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onClear: (readOnly: boolean) => Promise<void>;
  onOpenProfile: (memberId: string) => void;
  onNavigateTab: (tab: string) => void;
};

type FilterTab = 'all' | 'invites' | 'system';

function iconForKind(kind: string) {
  switch (kind) {
    case 'feedback':
      return <MessageSquareText size={18} />;
    case 'topup':
      return <Coins size={18} />;
    case 'referral':
      return <Gift size={18} />;
    default:
      return <Info size={18} />;
  }
}

function labelForKind(kind: string) {
  switch (kind) {
    case 'feedback':
      return 'Feedback';
    case 'topup':
      return 'G&G Coin';
    case 'referral':
      return 'รางวัลชวนเพื่อน';
    default:
      return 'ระบบ';
  }
}

export default function NotificationsPage({
  invites,
  notifications,
  loading,
  busy,
  onRefresh,
  onRespondInvite,
  onMarkRead,
  onMarkAllRead,
  onDelete,
  onClear,
  onOpenProfile,
  onNavigateTab,
}: Props) {
  const [filter, setFilter] = useState<FilterTab>('all');
  const [actingInviteIds, setActingInviteIds] = useState<Set<string>>(() => new Set());
  const [actingNotifId, setActingNotifId] = useState<string | null>(null);

  const unreadCount = notifications.filter(n => !n.readAt).length;
  const readCount = notifications.length - unreadCount;
  const showInvites = filter === 'all' || filter === 'invites';
  const showSystem = filter === 'all' || filter === 'system';

  async function handleInviteAction(inviteId: string, accept: boolean) {
    if (actingInviteIds.has(inviteId) || busy) return;
    setActingInviteIds(prev => new Set([...prev, inviteId]));
    try {
      await onRespondInvite(inviteId, accept);
    } finally {
      setActingInviteIds(prev => {
        const next = new Set(prev);
        next.delete(inviteId);
        return next;
      });
    }
  }

  return (
    <section className="notifications-page" aria-label="ศูนย์การแจ้งเตือน">
      <div className="notifications-toolbar">
        <nav className="friends-subtabs" role="tablist" aria-label="หมวดการแจ้งเตือน">
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'all'}
            className={`friends-subtab ${filter === 'all' ? 'is-active' : ''}`}
            onClick={() => setFilter('all')}
          >
            <Bell size={15} />
            <span>ทั้งหมด</span>
            {(invites.length + unreadCount) > 0 && (
              <span className="friends-subtab-badge is-alert">{invites.length + unreadCount}</span>
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'invites'}
            className={`friends-subtab ${filter === 'invites' ? 'is-active' : ''}`}
            onClick={() => setFilter('invites')}
          >
            <Gamepad2 size={15} />
            <span>คำเชิญเข้าห้อง</span>
            {invites.length > 0 && <span className="friends-subtab-badge is-alert">{invites.length}</span>}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'system'}
            className={`friends-subtab ${filter === 'system' ? 'is-active' : ''}`}
            onClick={() => setFilter('system')}
          >
            <Info size={15} />
            <span>แจ้งเตือนระบบ</span>
            {unreadCount > 0 && <span className="friends-subtab-badge is-alert">{unreadCount}</span>}
          </button>
        </nav>

        <div className="notifications-toolbar-actions">
          {unreadCount > 0 && (
            <button
              type="button"
              className="button secondary small"
              disabled={busy || loading}
              onClick={() => void onMarkAllRead()}
            >
              <CheckCheck size={15} />
              อ่านทั้งหมด
            </button>
          )}
          {readCount > 0 && (
            <button
              type="button"
              className="button secondary small"
              disabled={busy || loading}
              onClick={() => void onClear(true)}
            >
              <Trash2 size={14} />
              ลบที่อ่านแล้ว
            </button>
          )}
          <button
            type="button"
            className="icon-button"
            title="รีเฟรชการแจ้งเตือน"
            aria-label="รีเฟรชการแจ้งเตือน"
            disabled={loading}
            onClick={() => void onRefresh()}
          >
            <RefreshCw size={16} className={loading ? 'spin' : ''} />
          </button>
        </div>
      </div>

      {/* Live Room Invites Section */}
      {showInvites && (
        <section className="panel notifications-section">
          <div className="panel-heading">
            <div>
              <h2>คำเชิญเข้าห้องเกม <Badge active={invites.length > 0}>{invites.length} รายการ</Badge></h2>
              <p>หากเผลอปิดหน้าต่าง Pop-up คำเชิญ สามารถกลับมากดเข้าร่วมหรือปฏิเสธได้ที่นี่ก่อนหมดเวลา</p>
            </div>
          </div>
          {invites.length > 0 ? (
            <div className="notifications-list">
              {invites.map(inv => {
                const locked = actingInviteIds.has(inv.id) || busy;
                return (
                  <article className="notification-card is-invite is-unread" key={inv.id}>
                    <Avatar name={inv.fromName} avatarUrl={inv.fromAvatarUrl} onOpen={() => onOpenProfile(inv.fromMemberId)} />
                    <div className="notification-card-body">
                      <div className="notification-card-head">
                        <strong>
                          <button type="button" className="player-inline-link" onClick={() => onOpenProfile(inv.fromMemberId)}>
                            {inv.fromName}
                          </button>{' '}
                          ชวนคุณ{inv.mode === 'spectate' ? 'เข้าชม' : 'เข้าเล่น'} {inv.gameName || 'ห้องรอเล่นเกม'}
                        </strong>
                        <Badge active>{inv.mode === 'spectate' ? 'เข้าชม' : 'เข้าเล่น'}</Badge>
                      </div>
                      <p>ห้อง {inv.roomCode} · {inv.roomName}</p>
                      <small>{inv.fromChat ? 'คำเชิญจากแชทโลก' : 'คำเชิญจากเพื่อน'} · {date(new Date(inv.createdAt).toISOString())}</small>
                    </div>
                    <div className="notification-card-actions">
                      <button
                        type="button"
                        className="button primary small"
                        disabled={locked}
                        onClick={() => void handleInviteAction(inv.id, true)}
                      >
                        {inv.mode === 'spectate' ? <Eye size={14} /> : <Gamepad2 size={14} />}
                        {inv.mode === 'spectate' ? 'เข้าชมห้อง' : 'เข้าร่วมเล่น'}
                      </button>
                      <button
                        type="button"
                        className="button secondary small"
                        disabled={locked}
                        onClick={() => void handleInviteAction(inv.id, false)}
                      >
                        <X size={14} />
                        ปฏิเสธ
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : filter === 'invites' ? (
            <Empty title="ยังไม่มีคำเชิญเข้าห้องในขณะนี้" description="เมื่อมีผู้เล่นเชิญคุณเข้าห้องเกม รายการจะปรากฏที่นี่และแจ้งเตือนเป็น Pop-up" />
          ) : (
            <p className="muted notifications-empty-inline">ยังไม่มีคำเชิญเข้าห้องที่รอตอบรับ</p>
          )}
        </section>
      )}

      {/* Persisted System & Feedback Notifications Section */}
      {showSystem && (
        <section className="panel notifications-section">
          <div className="panel-heading">
            <div>
              <h2>การแจ้งเตือนจากระบบ <Badge active={unreadCount > 0}>{unreadCount} ยังไม่อ่าน</Badge></h2>
              <p>ติดตามคำตอบจากทีมงานในหน้า Feedback ผลคำขอเติม G&amp;G Coin รางวัลชวนเพื่อน และประกาศสำคัญของบัญชี</p>
            </div>
            {notifications.length > 0 && (
              <button
                type="button"
                className="text-button"
                disabled={busy || loading}
                onClick={() => void onClear(false)}
              >
                ล้างทั้งหมด
              </button>
            )}
          </div>
          {loading && !notifications.length ? (
            <p className="muted notifications-empty-inline">กำลังโหลดการแจ้งเตือน…</p>
          ) : notifications.length > 0 ? (
            <div className="notifications-list">
              {notifications.map(item => {
                const unread = !item.readAt;
                const itemBusy = actingNotifId === item.id;
                return (
                  <article className={`notification-card ${unread ? 'is-unread' : ''}`} key={item.id}>
                    <span className={`notification-kind-icon kind-${item.kind}`} aria-hidden="true">
                      {iconForKind(item.kind)}
                    </span>
                    <div className="notification-card-body">
                      <div className="notification-card-head">
                        <strong>{item.title}</strong>
                        <span className="notification-kind-tag">{labelForKind(item.kind)}</span>
                        {unread && <span className="notification-unread-dot" aria-label="ยังไม่อ่าน" />}
                      </div>
                      {item.body && <p>{item.body}</p>}
                      <small>{date(item.createdAt)}</small>
                    </div>
                    <div className="notification-card-actions">
                      {item.kind === 'feedback' && (
                        <button
                          type="button"
                          className="button secondary small"
                          disabled={itemBusy}
                          onClick={async () => {
                            if (unread) {
                              setActingNotifId(item.id);
                              try { await onMarkRead(item.id); } finally { setActingNotifId(null); }
                            }
                            onNavigateTab('feedback');
                          }}
                        >
                          เปิด Feedback
                        </button>
                      )}
                      {item.kind === 'topup' && (
                        <button
                          type="button"
                          className="button secondary small"
                          disabled={itemBusy}
                          onClick={async () => {
                            if (unread) {
                              setActingNotifId(item.id);
                              try { await onMarkRead(item.id); } finally { setActingNotifId(null); }
                            }
                            onNavigateTab('wallet');
                          }}
                        >
                          ดูกระเป๋าเหรียญ
                        </button>
                      )}
                      {unread && (
                        <button
                          type="button"
                          className="icon-button"
                          title="ทำเครื่องหมายว่าอ่านแล้ว"
                          aria-label="ทำเครื่องหมายว่าอ่านแล้ว"
                          disabled={itemBusy}
                          onClick={async () => {
                            setActingNotifId(item.id);
                            try { await onMarkRead(item.id); } finally { setActingNotifId(null); }
                          }}
                        >
                          <Check size={15} />
                        </button>
                      )}
                      <button
                        type="button"
                        className="icon-button"
                        title="ลบการแจ้งเตือนนี้"
                        aria-label="ลบการแจ้งเตือนนี้"
                        disabled={itemBusy}
                        onClick={async () => {
                          setActingNotifId(item.id);
                          try { await onDelete(item.id); } finally { setActingNotifId(null); }
                        }}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <Empty
              title="ยังไม่มีการแจ้งเตือนจากระบบ"
              description="เมื่อมีอัปเดตเกี่ยวกับ Feedback เหรียญ หรือระบบบัญชี รายการจะแสดงที่นี่"
            />
          )}
        </section>
      )}
    </section>
  );
}
