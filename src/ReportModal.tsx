import { useState, type FormEvent } from 'react';
import { Flag, ShieldAlert } from 'lucide-react';
import { api } from './lib';
import { Dialog } from './ui';
import type { ReportCategory, ReportDraft } from './types';

const CATEGORIES: { id: ReportCategory; label: string }[] = [
  { id: 'harassment', label: 'คุกคาม / ด่าทอ' },
  { id: 'hate_speech', label: 'คำหยาบคาย / เกลียดชัง' },
  { id: 'spam', label: 'สแปม / ส่งข้อความรบกวน' },
  { id: 'cheating', label: 'โกง / เอาเปรียบในเกม' },
  { id: 'inappropriate_name', label: 'ชื่อหรือรูปไม่เหมาะสม' },
  { id: 'other', label: 'อื่น ๆ' },
];

type Props = {
  draft: ReportDraft;
  alreadyBlocked: boolean;
  onClose: () => void;
  onSubmitted: (result: { blocked: boolean; targetMemberId: string }) => void;
  onError: (message: string) => void;
};

export default function ReportModal({ draft, alreadyBlocked, onClose, onSubmitted, onError }: Props) {
  const [category, setCategory] = useState<ReportCategory>(draft.targetType === 'message' ? 'harassment' : 'harassment');
  const [reason, setReason] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await api<{ id: string; blocked: boolean }>('/player/reports', {
        targetMemberId: draft.targetMemberId,
        targetType: draft.targetType,
        category,
        reason: reason.trim(),
        ...(draft.messageId ? { messageId: draft.messageId } : {}),
        ...(draft.channel ? { channel: draft.channel } : {}),
        ...(draft.roomId ? { roomId: draft.roomId } : {}),
        ...(draft.messageText ? { fallbackText: draft.messageText } : {}),
        ...(draft.messageCreatedAt ? { fallbackCreatedAt: draft.messageCreatedAt } : {}),
        alsoBlock: !alreadyBlocked && alsoBlock,
      });
      onSubmitted({ blocked: Boolean(res.blocked), targetMemberId: draft.targetMemberId });
      onClose();
    } catch (err) {
      const msg = (err as Error).message;
      setError(msg);
      onError(msg);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      title={draft.targetType === 'message' ? 'รายงานข้อความ' : 'รายงานผู้เล่น'}
      description={`ผู้ถูกรายงาน: ${draft.targetName}`}
      onClose={onClose}
    >
      <form className="report-form" onSubmit={e => void submit(e)}>
        {draft.targetType === 'message' && draft.messageText && (
          <div className="report-msg-preview">
            <small>
              ข้อความที่รายงาน ({draft.channel === 'room' ? 'แชทห้อง' : draft.channel === 'whisper' ? 'กระซิบ' : 'แชทโลก'})
            </small>
            <p>“{draft.messageText}”</p>
          </div>
        )}

        <div>
          <label className="friends-section-title" style={{ marginTop: 0 }}>
            <Flag size={15} />
            เลือกเหตุผลการรายงาน
          </label>
          <div className="report-categories" role="radiogroup" aria-label="หมวดหมู่การรายงาน">
            {CATEGORIES.map(item => (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={category === item.id}
                className={`report-cat-btn ${category === item.id ? 'is-selected' : ''}`}
                onClick={() => setCategory(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <label>
          <span>รายละเอียดเพิ่มเติม (ไม่บังคับ)</span>
          <textarea
            rows={3}
            maxLength={600}
            value={reason}
            onChange={e => setReason(e.target.value)}
            placeholder="อธิบายเหตุการณ์เพิ่มเติมเพื่อช่วยให้ทีมงานตรวจสอบได้เร็วขึ้น…"
          />
        </label>

        {!alreadyBlocked && (
          <label className="report-checkbox">
            <input type="checkbox" checked={alsoBlock} onChange={e => setAlsoBlock(e.target.checked)} />
            <span>บล็อก {draft.targetName} พร้อมกันด้วย (ซ่อนข้อความแบบ Discord และปิดการติดต่อ)</span>
          </label>
        )}

        {error && (
          <p className="form-error" role="alert">
            <ShieldAlert size={14} style={{ verticalAlign: -2, marginRight: 5 }} />
            {error}
          </p>
        )}

        <div className="form-actions">
          <button type="button" className="button secondary" onClick={onClose} disabled={submitting}>
            ยกเลิก
          </button>
          <button type="submit" className="button danger" disabled={submitting}>
            <Flag size={15} />
            {submitting ? 'กำลังส่งรายงาน…' : 'ส่งรายงาน'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
