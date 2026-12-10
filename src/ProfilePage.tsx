import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Camera, Check, KeyRound, LogOut, Mail, ShieldCheck, Trash2, UserRound } from 'lucide-react';
import { api } from './lib';
import { Avatar } from './ui';
import type { Account } from './types';
import './profile.css';

type Props = {
  account: Account;
  player: boolean;
  onAccountUpdated: (next: Account) => void;
  onLogout: () => Promise<void> | void;
  onNotify?: (message: string, error?: boolean) => void;
};

export default function ProfilePage({ account, player, onAccountUpdated, onLogout, onNotify }: Props) {
  const initialName = (account.name || account.email.split('@')[0] || '').trim();
  const [name, setName] = useState(initialName);
  const [savingName, setSavingName] = useState(false);
  const [nameError, setNameError] = useState('');
  const [nameSaved, setNameSaved] = useState(false);

  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarError, setAvatarError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [passwordSaved, setPasswordSaved] = useState(false);

  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    setName((account.name || account.email.split('@')[0] || '').trim());
  }, [account.id, account.name, account.email]);

  const displayName = (account.name || account.email.split('@')[0] || 'ผู้ใช้งาน').trim();
  const isAdmin = Boolean(account.isAdmin || account.role === 'admin' || account.role === 'superadmin');
  const isDemo = Boolean(account.isDemo || account.id.startsWith('local-demo-'));

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingName) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError('กรุณากรอกชื่อที่แสดง');
      return;
    }
    setNameError('');
    setNameSaved(false);
    setSavingName(true);
    try {
      const res = await api<{ account: Account }>('/auth/profile', { name: trimmed, player }, 'PUT');
      onAccountUpdated(res.account);
      setNameSaved(true);
      onNotify?.('บันทึกชื่อที่แสดงเรียบร้อยแล้ว');
    } catch (err) {
      const msg = (err as Error).message;
      setNameError(msg);
      onNotify?.(msg, true);
    } finally {
      setSavingName(false);
    }
  }

  async function handleAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || uploadingAvatar) return;
    if (file.size > 5 * 1024 * 1024) {
      const msg = 'รูปโปรไฟล์ต้องมีขนาดไม่เกิน 5 MB';
      setAvatarError(msg);
      onNotify?.(msg, true);
      return;
    }
    setAvatarError('');
    setUploadingAvatar(true);
    try {
      const form = new FormData();
      form.append('avatar', file);
      const res = await api<{ account: Account }>(`/auth/profile/avatar?player=${player ? 'true' : 'false'}`, form, 'POST');
      onAccountUpdated(res.account);
      onNotify?.('อัปเดตรูปโปรไฟล์เรียบร้อยแล้ว');
    } catch (err) {
      const msg = (err as Error).message;
      setAvatarError(msg);
      onNotify?.(msg, true);
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleRemoveAvatar() {
    if (uploadingAvatar || !account.avatarUrl) return;
    setAvatarError('');
    setUploadingAvatar(true);
    try {
      const res = await api<{ account: Account }>(`/auth/profile/avatar?player=${player ? 'true' : 'false'}`, undefined, 'DELETE');
      onAccountUpdated(res.account);
      onNotify?.('ลบรูปโปรไฟล์เรียบร้อยแล้ว');
    } catch (err) {
      const msg = (err as Error).message;
      setAvatarError(msg);
      onNotify?.(msg, true);
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingPassword || isDemo) return;
    setPasswordError('');
    setPasswordSaved(false);
    if (newPassword.length < 8) {
      setPasswordError('รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('รหัสผ่านใหม่และยืนยันรหัสผ่านต้องตรงกัน');
      return;
    }
    setSavingPassword(true);
    try {
      const res = await api<{ account: Account }>('/auth/profile/password', {
        player,
        currentPassword,
        newPassword,
      }, 'PUT');
      onAccountUpdated(res.account);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordSaved(true);
      onNotify?.('เปลี่ยนรหัสผ่านเรียบร้อยแล้ว');
    } catch (err) {
      const msg = (err as Error).message;
      setPasswordError(msg);
      onNotify?.(msg, true);
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await onLogout();
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <section className="profile-page" aria-label="โปรไฟล์ของฉัน">
      <div className="panel profile-hero">
        <div className="profile-hero-main">
          <div className="profile-avatar-box">
            <Avatar name={displayName} avatarUrl={account.avatarUrl} size="lg" />
            <button
              type="button"
              className="profile-avatar-trigger"
              aria-label="เปลี่ยนรูปโปรไฟล์"
              title="เปลี่ยนรูปโปรไฟล์"
              disabled={uploadingAvatar}
              onClick={() => fileRef.current?.click()}
            >
              <Camera size={16} />
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              hidden
              onChange={e => void handleAvatarChange(e)}
            />
          </div>

          <div className="profile-identity">
            <div className="profile-name-row">
              <h2>{displayName}</h2>
              {isAdmin && (
                <span className="profile-admin-badge">
                  <ShieldCheck size={14} />
                  Admin
                </span>
              )}
            </div>
            <p className="profile-email">
              <Mail size={14} />
              <span>{account.email}</span>
            </p>
            <div className="profile-avatar-actions">
              <button
                type="button"
                className="button secondary small"
                disabled={uploadingAvatar}
                onClick={() => fileRef.current?.click()}
              >
                <Camera size={15} />
                {uploadingAvatar ? 'กำลังอัปโหลด…' : account.avatarUrl ? 'เปลี่ยนรูปโปรไฟล์' : 'อัปโหลดรูปโปรไฟล์'}
              </button>
              {account.avatarUrl && (
                <button
                  type="button"
                  className="button secondary small profile-remove-avatar"
                  disabled={uploadingAvatar}
                  onClick={() => void handleRemoveAvatar()}
                >
                  <Trash2 size={15} />
                  ลบรูป
                </button>
              )}
            </div>
            {avatarError && <p role="alert" className="profile-inline-error">{avatarError}</p>}
            <small className="profile-avatar-hint">รองรับไฟล์ JPG, PNG หรือ WebP ขนาดไม่เกิน 5 MB</small>
          </div>
        </div>

        <div className="profile-hero-actions">
          <button
            type="button"
            className="button secondary profile-logout-btn"
            disabled={loggingOut}
            onClick={() => void handleLogout()}
          >
            <LogOut size={16} />
            {loggingOut ? 'กำลังออกจากระบบ…' : 'ออกจากระบบ'}
          </button>
        </div>
      </div>

      <div className="profile-grid">
        <article className="panel profile-card">
          <div className="profile-card-head">
            <span className="profile-card-icon"><UserRound size={18} /></span>
            <div>
              <h3>ข้อมูลโปรไฟล์</h3>
              <p>แก้ไขชื่อที่แสดงในระบบ ห้องเกม และแชท</p>
            </div>
          </div>

          <form className="profile-form" onSubmit={e => void saveProfile(e)}>
            <label>
              <span>ชื่อที่แสดง</span>
              <input
                type="text"
                value={name}
                onChange={e => {
                  setName(e.target.value);
                  setNameSaved(false);
                  if (nameError) setNameError('');
                }}
                maxLength={80}
                required
                autoComplete="nickname"
                placeholder="กรอกชื่อที่ต้องการแสดง"
              />
            </label>

            <label>
              <span>อีเมลบัญชี</span>
              <input type="email" value={account.email} readOnly disabled />
            </label>

            {nameError && <p role="alert" className="form-error">{nameError}</p>}
            {nameSaved && <p role="status" className="profile-success"><Check size={15} />บันทึกชื่อที่แสดงแล้ว</p>}

            <div className="profile-form-actions">
              <button
                type="submit"
                className="button primary"
                disabled={savingName || !name.trim() || name.trim() === initialName}
              >
                {savingName ? 'กำลังบันทึก…' : 'บันทึกข้อมูล'}
              </button>
            </div>
          </form>
        </article>

        <article className="panel profile-card">
          <div className="profile-card-head">
            <span className="profile-card-icon"><KeyRound size={18} /></span>
            <div>
              <h3>เปลี่ยนรหัสผ่าน</h3>
              <p>ตั้งรหัสผ่านใหม่เพื่อความปลอดภัยของบัญชี</p>
            </div>
          </div>

          {isDemo ? (
            <div className="notice" role="status">
              บัญชีทดลองในโหมดพัฒนาไม่สามารถเปลี่ยนรหัสผ่านได้
            </div>
          ) : (
            <form className="profile-form" onSubmit={e => void savePassword(e)}>
              <label>
                <span>รหัสผ่านปัจจุบัน</span>
                <input
                  type="password"
                  value={currentPassword}
                  onChange={e => {
                    setCurrentPassword(e.target.value);
                    setPasswordSaved(false);
                    if (passwordError) setPasswordError('');
                  }}
                  required
                  maxLength={200}
                  autoComplete="current-password"
                />
              </label>

              <label>
                <span>รหัสผ่านใหม่</span>
                <input
                  type="password"
                  value={newPassword}
                  onChange={e => {
                    setNewPassword(e.target.value);
                    setPasswordSaved(false);
                    if (passwordError) setPasswordError('');
                  }}
                  required
                  minLength={8}
                  maxLength={200}
                  autoComplete="new-password"
                />
                <small>อย่างน้อย 8 ตัวอักษร และต้องไม่ซ้ำกับรหัสผ่านเดิม</small>
              </label>

              <label>
                <span>ยืนยันรหัสผ่านใหม่</span>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={e => {
                    setConfirmPassword(e.target.value);
                    setPasswordSaved(false);
                    if (passwordError) setPasswordError('');
                  }}
                  required
                  minLength={8}
                  maxLength={200}
                  autoComplete="new-password"
                />
              </label>

              {passwordError && <p role="alert" className="form-error">{passwordError}</p>}
              {passwordSaved && (
                <p role="status" className="profile-success">
                  <Check size={15} />เปลี่ยนรหัสผ่านเรียบร้อยแล้ว และออกจากระบบในอุปกรณ์อื่นทั้งหมดแล้ว
                </p>
              )}

              <div className="profile-form-actions">
                <button
                  type="submit"
                  className="button primary"
                  disabled={savingPassword || !currentPassword || !newPassword || !confirmPassword}
                >
                  {savingPassword ? 'กำลังบันทึก…' : 'บันทึกรหัสผ่านใหม่'}
                </button>
              </div>
            </form>
          )}
        </article>
      </div>
    </section>
  );
}
