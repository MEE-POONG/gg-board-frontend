import { useEffect, useState, type FormEvent } from 'react';
import { Eye, EyeOff, LockKeyhole, Mail, ShieldCheck } from 'lucide-react';
import { api } from './lib';
import { Logo } from './ui';
import CustomSelect from './CustomSelect';
import ThemeToggle from './ThemeToggle';
import type { Account } from './types';
import './profile.css';

type Mode = 'login' | 'register' | 'forgot' | 'verify-email' | 'verify-reset' | 'change-password' | 'pending';
type Challenge = { step: 'verify-email' | 'verify-reset' | 'change-password'; challengeId: string; email: string; reference?: string };
type Response = Challenge | { step:'pending'; email:string } | { account: Account };
const googleFeedback = new Map([
  ['invalid', 'คำขอเข้าสู่ระบบด้วย Google หมดอายุ กรุณาลองอีกครั้ง'],
  ['cancelled', 'ยกเลิกการเข้าสู่ระบบด้วย Google'],
  ['pending', 'บัญชีทีมงานอยู่ระหว่างรออนุมัติสิทธิ์'],
  ['account', 'กรุณาใช้บัญชี Google ที่ใช้อีเมลเดียวกับบัญชี G&G BOARD ของหน้านี้'],
  ['failed', 'ยืนยันบัญชี Google ไม่สำเร็จ กรุณาลองอีกครั้งหรือเข้าสู่ระบบด้วยอีเมล'],
]);

export default function AuthPanel({ player, onSuccess, failure = '', demoMembers = undefined }: {
  demoMembers?: {id:string;name:string}[]; player: boolean; onSuccess: (account: Account) => void; failure?: string;
}) {
  const titles: Record<Mode,string> = {
    login: player ? 'เข้าสู่ระบบผู้เล่น' : 'เข้าสู่ระบบทีมงาน',
    register: player ? 'สมัครสมาชิก' : 'ลงทะเบียนบัญชีทีมงาน',
    forgot: 'ลืมรหัสผ่าน',
    pending: 'รออนุมัติบัญชีทีมงาน',
    'verify-email': 'ยืนยันอีเมล',
    'verify-reset': 'ยืนยัน OTP',
    'change-password': 'ตั้งรหัสผ่านใหม่',
  };
  const referral = player ? new URLSearchParams(location.search).get('ref') || '' : '';
  const googleResult = new URLSearchParams(location.search).get('google');
  const [mode,setMode] = useState<Mode>(referral && !googleResult ? 'register' : 'login');
  const [email,setEmail] = useState('');
  const [rememberMe,setRememberMe] = useState(true);
  const [showPassword,setShowPassword] = useState(false);
  const [showConfirmPassword,setShowConfirmPassword] = useState(false);
  useEffect(()=>{
    setShowPassword(false);
    setShowConfirmPassword(false);
  },[mode]);
  const [challengeId,setChallengeId] = useState('');
  const [reference,setReference] = useState('');
  const [error,setError] = useState(() => googleFeedback.get(googleResult || '') || failure);
  const [notice,setNotice] = useState('');
  const [busy,setBusy] = useState(false);
  const [googleOrigin,setGoogleOrigin] = useState<string | null>();
  useEffect(() => {
    const url = new URL(location.href);
    if (url.searchParams.has('google')) {
      url.searchParams.delete('google');
      history.replaceState(history.state, '', url);
    }
  }, []);
  useEffect(() => {
    if (mode !== 'login') return;
    let live = true;
    api<{ origin: string | null }>(`/auth/google/config?player=${player}`)
      .then(({ origin }) => { if (live) setGoogleOrigin(origin); })
      .catch(() => { if (live) setGoogleOrigin(null); });
    return () => { live = false; };
  }, [mode]);
  const description = {
    login: player ? 'เข้าสู่คลับ G&G BOARD เพื่อเล่นเกมและจัดการ coin' : 'เข้าสู่ระบบหลังบ้าน G&G BOARD',
    register: player ? 'สร้างบัญชีผู้เล่นเพื่อเริ่มเล่น' : 'ลงทะเบียนบัญชีทีมงานเพื่อส่งให้ผู้ดูแลอนุมัติ',
    pending: `บัญชี ${email} อยู่ระหว่างรอผู้ดูแลอนุมัติสิทธิ์ เมื่ออนุมัติแล้วคุณจะเข้าสู่ระบบได้`,
    forgot: 'กรอกอีเมลที่ใช้สมัครเพื่อรับ OTP สำหรับตั้งรหัสผ่านใหม่',
    'verify-email': `กรอกรหัส 6 หลักที่ส่งไปยัง ${email}`,
    'verify-reset': `หากอีเมล ${email} ตรงกับบัญชี ระบบจะส่งรหัส OTP 6 หลักให้ทางอีเมล`,
    'change-password': 'ตั้งรหัสผ่านสำหรับใช้เข้าสู่ระบบครั้งต่อไป',
  };
  function go(next: Mode) {
    setMode(next); setError(''); setNotice(''); setChallengeId('');
  }
  function apply(response: Response) {
    if ('account' in response) { onSuccess(response.account); return; }
    setReference(response.step === 'verify-email' || response.step === 'verify-reset' ? response.reference || '' : '');
    setEmail(response.email); setChallengeId(response.step === 'pending' ? '' : response.challengeId); setMode(response.step);
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setError(''); setNotice('');
    if ((mode === 'register' || mode === 'change-password') && values.password !== values.confirm) {
      setError('รหัสผ่านทั้งสองช่องต้องตรงกัน'); return;
    }
    setBusy(true);
    try {
      if (mode === 'forgot') {
        apply(await api<Challenge>('/auth/forgot-password', { email, player }));
      } else if (mode === 'verify-email' || mode === 'verify-reset') {
        apply(await api<Response>(`/auth/${mode}`, { challengeId, code: values.code }));
      } else if (mode === 'change-password') {
        apply(await api<Response>('/auth/change-password', { challengeId, password: values.password }));
      } else {
        const credentials = { email: email.trim(), password: values.password, player, rememberMe };
        const registration = { ...credentials, name: values.name, referralCode: values.referralCode || undefined };
        apply(await api<Response>(mode === 'register' ? '/auth/register' : '/auth/login', mode === 'register' ? registration : credentials));
      }
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  }
  async function resend() {
    setBusy(true); setError(''); setNotice('');
    try {
      const response = await api<Challenge>('/auth/resend', { challengeId });
      apply(response);
      setNotice('ส่งรหัสยืนยันอีกครั้งแล้ว กรุณาใช้รหัสล่าสุดในอีเมล');
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  }
  return <main className={`login-page ${player ? 'is-player' : 'is-office'}`}>
    <section className="auth-shell login-form" aria-labelledby="auth-title">
      <div className="login-theme"><ThemeToggle/></div>
      <Logo href={player ? '/play' : '/admin'}/>
      {!player && <span className="office-login-badge"><ShieldCheck size={15}/> ระบบทีมงาน</span>}
      <h1 id="auth-title">{titles[mode]}</h1><p>{description[mode]}</p>
      {mode !== 'pending' && <form key={mode} onSubmit={submit}>
        {mode === 'register' && <label>{player ? 'ชื่อผู้เล่น' : 'ชื่อผู้ใช้งาน'}<input name="name" required maxLength={80} autoComplete="nickname"/></label>}
        {['login','register','forgot'].includes(mode) && <label>อีเมล<span className="auth-input"><Mail size={18} aria-hidden="true"/><input type="email" name="email" value={email} onChange={e=>setEmail(e.target.value)} required maxLength={180} autoComplete="email"/></span></label>}
        {['login','register','change-password'].includes(mode) && <div className="auth-password">
          <label htmlFor="auth-password">{mode === 'change-password' ? 'รหัสผ่านใหม่' : 'รหัสผ่าน'}</label>
          <div className="auth-input">
            <LockKeyhole size={18} aria-hidden="true"/>
            <input id="auth-password" type={showPassword?'text':'password'} name="password" minLength={mode === 'login' ? 1 : 8} required maxLength={200} autoComplete={mode === 'login' ? 'current-password' : 'new-password'}/>
            <button type="button" aria-controls="auth-password" aria-label={showPassword?'ซ่อนรหัสผ่าน':'แสดงรหัสผ่าน'} onClick={()=>setShowPassword(value=>!value)}>
              {showPassword?<EyeOff size={18} aria-hidden="true"/>:<Eye size={18} aria-hidden="true"/>}
            </button>
          </div>
          {mode !== 'login' && <small>อย่างน้อย 8 ตัวอักษร</small>}
        </div>}
        {mode === 'register' && <label>ยืนยันรหัสผ่าน<input type="password" name="confirm" minLength={8} maxLength={200} autoComplete="new-password" required/></label>}
        {mode === 'change-password' && <div className="auth-password">
          <label htmlFor="auth-confirm-password">ยืนยันรหัสผ่าน</label>
          <div className="auth-input">
            <LockKeyhole size={18} aria-hidden="true"/>
            <input id="auth-confirm-password" type={showConfirmPassword?'text':'password'} name="confirm" minLength={8} maxLength={200} autoComplete="new-password" required/>
            <button type="button" aria-controls="auth-confirm-password" aria-label={showConfirmPassword?'ซ่อนรหัสผ่านยืนยัน':'แสดงรหัสผ่านยืนยัน'} onClick={()=>setShowConfirmPassword(value=>!value)}>
              {showConfirmPassword?<EyeOff size={18} aria-hidden="true"/>:<Eye size={18} aria-hidden="true"/>}
            </button>
          </div>
        </div>}
        {mode === 'register' && player && <label>รหัสผู้แนะนำ (ถ้ามี)<input name="referralCode" defaultValue={referral} maxLength={80}/></label>}
        {(mode === 'verify-email' || mode === 'verify-reset') && <label>รหัสยืนยันจากอีเมล<input name="code" aria-label="รหัสยืนยัน 6 หลัก" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required autoFocus/>{reference&&<small>อ้างอิง {reference} · รหัสมีอายุ 10 นาที</small>}</label>}
        {mode === 'login' && (
          <label className="remember-me-check">
            <input type="checkbox" checked={rememberMe} onChange={e => setRememberMe(e.target.checked)} />
            <span>เข้าสู่ระบบค้างไว้จนกว่าจะกดออกจากระบบ</span>
          </label>
        )}
        {error && <p role="alert" className="form-error">{error}</p>}
        {notice && <p className="notice" role="status">{notice}</p>}
        <button className="button primary" disabled={busy}>{busy ? 'กำลังดำเนินการ…' : mode === 'forgot' ? 'ส่ง OTP ทางอีเมล' : mode === 'change-password' ? 'บันทึกรหัสผ่านใหม่' : titles[mode]}</button>
      </form>}
      {mode === 'login' && (googleOrigin && !busy
        ? <a className="button secondary auth-google" href={`${googleOrigin}/api/auth/google/start?player=${player}`}>เข้าสู่ระบบด้วย Google</a>
        : <button className="button secondary auth-google" disabled title={googleOrigin === null ? 'Google Login ยังไม่พร้อมใช้งาน' : undefined}>เข้าสู่ระบบด้วย Google</button>)}
      <div className="auth-links">
        {mode === 'verify-email' && <button type="button" className="text-button" disabled={busy} onClick={()=>void resend()}>ส่งรหัสยืนยันอีกครั้ง</button>}
        {mode === 'verify-reset' && <button type="button" className="text-button" disabled={busy} onClick={()=>{go('forgot');setNotice('รออย่างน้อย 1 นาทีก่อนขอ OTP ใหม่');}}>ขอ OTP ใหม่</button>}
        {mode === 'login' && <button type="button" className="text-button" disabled={busy} onClick={()=>go('forgot')}>ลืมรหัสผ่าน</button>}
        {mode === 'login' ? <button type="button" className="text-button" disabled={busy} onClick={()=>go('register')}>{player ? 'ยังไม่มีบัญชี · สมัครสมาชิก' : 'ลงทะเบียนบัญชีทีมงานใหม่'}</button> : <button type="button" className="text-button" disabled={busy} onClick={()=>go('login')}>กลับไปเข้าสู่ระบบ</button>}
      </div>
      {mode==='login' && demoMembers && (!player || demoMembers.length>0) && <details className="demo-entry" open><summary>เข้าใช้ด้วยบัญชีทดลองในเครื่องนี้</summary>
        <form onSubmit={async event=>{
          event.preventDefault();if(busy)return;
          const memberId=new FormData(event.currentTarget).get('memberId');
          setBusy(true);setError('');
          try{const result=await api<{account:Account}>(player?'/player/demo':'/auth/demo',player?{memberId}:{});onSuccess(result.account)}
          catch(err){setError((err as Error).message)}finally{setBusy(false)}
        }}>
          {player && <label>ผู้เล่นทดลอง<CustomSelect name="memberId" ariaLabel="ผู้เล่นทดลอง" defaultValue={demoMembers[0]?.id||''} options={demoMembers.map(m=>({value:m.id,label:m.name}))}/></label>}
          <button className="button secondary" disabled={busy}>เข้าสู่{player?'คลับผู้เล่น':'หลังบ้าน'}ทดลอง</button>
        </form></details>}
      {!player && <a href="/play" className="text-button auth-player-link">เข้าสู่ระบบผู้เล่น</a>}
    </section>
  </main>;
}
