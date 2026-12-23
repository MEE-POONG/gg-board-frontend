import { useId, useState, type ComponentPropsWithRef } from 'react';
import { Eye, EyeOff, LockKeyhole } from 'lucide-react';
import './password-input.css';

type Props = Omit<ComponentPropsWithRef<'input'>, 'type'> & {
  label: string;
  hint?: string;
  showLock?: boolean;
};

export default function PasswordInput({ label, hint, showLock, id, disabled, 'aria-describedby': describedBy, ...inputProps }: Props) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const description = [describedBy, hintId].filter(Boolean).join(' ') || undefined;
  const [visible, setVisible] = useState(false);

  return <div className="password-field">
    <label htmlFor={inputId}>{label}</label>
    <span className={`password-control${showLock ? ' password-control-with-lock' : ''}`}>
      {showLock && <LockKeyhole className="password-lock" size={18} aria-hidden="true" />}
      <input {...inputProps} id={inputId} type={visible ? 'text' : 'password'} disabled={disabled}
        aria-describedby={description} autoCapitalize="none" spellCheck={false} />
      <button type="button" className="password-visibility" aria-controls={inputId} disabled={disabled}
        aria-label={`${visible ? 'ซ่อน' : 'แสดง'}ช่อง${label}`} onClick={() => setVisible(value => !value)}>
        {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
      </button>
    </span>
    {hint && <small id={hintId}>{hint}</small>}
  </div>;
}
