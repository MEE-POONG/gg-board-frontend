import { useCallback, useEffect, useState } from 'react';
import { Check, MessageSquareText, Pencil, Plus, Send, Trash2 } from 'lucide-react';
import { api, date } from './lib';
import type { FeedbackStatus, PlayerFeedbackItem } from './types';
import { Dialog, Empty } from './ui';

const STATUS_LABELS: Record<FeedbackStatus, string> = {
  open: 'รอตรวจสอบ',
  in_progress: 'กำลังดำเนินการ',
  resolved: 'ดำเนินการแล้ว',
  closed: 'ปิดรายการ',
};

const STATUS_CLASS: Record<FeedbackStatus, string> = {
  open: 'amber',
  in_progress: 'blue',
  resolved: 'green',
  closed: 'gray',
};

type Props = {
  onNotify: (message: string, error?: boolean) => void;
};

export default function FeedbackPage({ onNotify }: Props) {
  const [items, setItems] = useState<PlayerFeedbackItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');

  const [editing, setEditing] = useState<PlayerFeedbackItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editMessage, setEditMessage] = useState('');

  const [deleting, setDeleting] = useState<PlayerFeedbackItem | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api<{ feedbacks: PlayerFeedbackItem[] }>('/player/feedback');
      setItems(res.feedbacks || []);
    } catch (err) {
      onNotify((err as Error).message, true);
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleCreate(event: React.FormEvent) {
    event.preventDefault();
    if (!title.trim() || !message.trim() || submitting) return;
    setSubmitting(true);
    try {
      await api('/player/feedback', { title: title.trim(), message: message.trim() });
      setTitle('');
      setMessage('');
      onNotify('ส่งข้อเสนอแนะถึงทีมงานเรียบร้อยแล้ว');
      await load();
    } catch (err) {
      onNotify((err as Error).message, true);
    } finally {
      setSubmitting(false);
    }
  }

  function openEdit(item: PlayerFeedbackItem) {
    setEditing(item);
    setEditTitle(item.title);
    setEditMessage(item.message);
  }

  async function handleUpdate(event: React.FormEvent) {
    event.preventDefault();
    if (!editing || !editTitle.trim() || !editMessage.trim() || submitting) return;
    setSubmitting(true);
    try {
      await api(
        `/player/feedback/${encodeURIComponent(editing.id)}`,
        { title: editTitle.trim(), message: editMessage.trim() },
        'PUT',
      );
      setEditing(null);
      onNotify('แก้ไขข้อเสนอแนะเรียบร้อยแล้ว');
      await load();
    } catch (err) {
      onNotify((err as Error).message, true);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete() {
    if (!deleting || submitting) return;
    setSubmitting(true);
    try {
      await api(`/player/feedback/${encodeURIComponent(deleting.id)}`, undefined, 'DELETE');
      setDeleting(null);
      onNotify('ลบข้อเสนอแนะเรียบร้อยแล้ว');
      await load();
    } catch (err) {
      onNotify((err as Error).message, true);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="feedback-page" aria-label="ส่งข้อเสนอแนะ (Feedback)">
      <div className="panel feedback-compose-panel">
        <div className="panel-heading">
          <div>
            <h2><Plus size={18} />ส่งความคิดเห็นและข้อเสนอแนะ</h2>
            <p>แจ้งปัญหา แนะนำเกมใหม่ หรือเสนอแนวทางปรับปรุงเว็บฯ ทีมงานจะอ่านและตอบกลับผ่านหน้านี้และเมนูแจ้งเตือน</p>
          </div>
        </div>
        <form className="editor-form feedback-form" onSubmit={e => void handleCreate(e)}>
          <label>
            หัวข้อ
            <input
              value={title}
              onChange={e => setTitle(e.target.value)}
              maxLength={120}
              placeholder="เช่น เสนอเพิ่มเกมใหม่ หรือ แจ้งปัญหาการแสดงผล"
              required
              disabled={submitting}
            />
          </label>
          <label>
            รายละเอียด
            <textarea
              rows={4}
              value={message}
              onChange={e => setMessage(e.target.value)}
              maxLength={2000}
              placeholder="เล่าข้อเสนอแนะหรือรายละเอียดที่อยากให้ทีมงานปรับปรุง…"
              required
              disabled={submitting}
            />
          </label>
          <div className="form-actions">
            <button type="submit" className="button primary" disabled={submitting || !title.trim() || !message.trim()}>
              <Send size={15} />
              {submitting ? 'กำลังส่ง…' : 'ส่งข้อเสนอแนะ'}
            </button>
          </div>
        </form>
      </div>

      <div className="panel feedback-list-panel">
        <div className="panel-heading">
          <div>
            <h2><MessageSquareText size={18} />ข้อเสนอแนะของคุณ ({items.length})</h2>
            <p>ดูสถานะ อ่านคำตอบจากทีมงาน หรือแก้ไขและลบรายการที่คุณส่งไว้</p>
          </div>
        </div>

        {loading && !items.length ? (
          <p className="muted" style={{ padding: '20px 24px' }}>กำลังโหลดรายการ…</p>
        ) : items.length > 0 ? (
          <div className="feedback-cards">
            {items.map(item => (
              <article className="feedback-card" key={item.id}>
                <div className="feedback-card-head">
                  <div>
                    <h3>{item.title}</h3>
                    <small className="muted">
                      ส่งเมื่อ {date(item.created)}
                      {item.updated && item.updated !== item.created ? ` · แก้ไขล่าสุด ${date(item.updated)}` : ''}
                    </small>
                  </div>
                  <div className="feedback-card-controls">
                    <span className={`badge ${STATUS_CLASS[item.status] || 'gray'}`}>
                      {STATUS_LABELS[item.status] || item.status}
                    </span>
                    <button
                      type="button"
                      className="button secondary small"
                      disabled={submitting}
                      onClick={() => openEdit(item)}
                    >
                      <Pencil size={13} />
                      แก้ไข
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      title="ลบข้อเสนอแนะนี้"
                      aria-label={`ลบข้อเสนอแนะ ${item.title}`}
                      disabled={submitting}
                      onClick={() => setDeleting(item)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>

                <p className="feedback-card-message">{item.message}</p>

                {item.adminReply && (
                  <div className="feedback-admin-reply">
                    <strong>คำตอบจากทีมงาน</strong>
                    <p>{item.adminReply}</p>
                    {item.repliedAt && <small className="muted">{date(item.repliedAt)}</small>}
                  </div>
                )}
              </article>
            ))}
          </div>
        ) : (
          <Empty
            title="ยังไม่มีข้อเสนอแนะที่ส่งไว้"
            description="ส่งความคิดเห็นแรกของคุณจากฟอร์มด้านบนได้เลย ทีมงานยินดีรับฟังทุกข้อเสนอแนะ"
          />
        )}
      </div>

      {editing && (
        <Dialog
          centered
          title="แก้ไขข้อเสนอแนะ"
          onClose={() => { if (!submitting) setEditing(null); }}
        >
          <form className="editor-form" onSubmit={e => void handleUpdate(e)}>
            <label>
              หัวข้อ
              <input
                value={editTitle}
                onChange={e => setEditTitle(e.target.value)}
                maxLength={120}
                required
                disabled={submitting}
              />
            </label>
            <label>
              รายละเอียด
              <textarea
                rows={5}
                value={editMessage}
                onChange={e => setEditMessage(e.target.value)}
                maxLength={2000}
                required
                disabled={submitting}
              />
            </label>
            <div className="form-actions">
              <button type="button" className="button secondary" disabled={submitting} onClick={() => setEditing(null)}>
                ยกเลิก
              </button>
              <button type="submit" className="button primary" disabled={submitting || !editTitle.trim() || !editMessage.trim()}>
                <Check size={15} />
                บันทึกการแก้ไข
              </button>
            </div>
          </form>
        </Dialog>
      )}

      {deleting && (
        <Dialog
          centered
          title="ยืนยันลบข้อเสนอแนะ?"
          description={`ต้องการลบ "${deleting.title}" หรือไม่?`}
          onClose={() => { if (!submitting) setDeleting(null); }}
        >
          <div className="form-actions">
            <button type="button" className="button secondary" disabled={submitting} onClick={() => setDeleting(null)}>
              ยกเลิก
            </button>
            <button type="button" className="button danger" disabled={submitting} onClick={() => void handleDelete()}>
              <Trash2 size={14} />
              ยืนยันลบ
            </button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
