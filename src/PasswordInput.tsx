import { useId, useState, type ComponentPropsWithRef } from 'react';
import { Eye, EyeOff, LockKeyhole } from 'lucide-react';
import './password-input.css';

type Props = Omit<ComponentPropsWithRef<'input'>, 'type'> & {
  label: string;
  hint?: string;
  showLock?: boolean;
  preventAutofill?: boolean;
};

export default function PasswordInput({ label, hint, showLock, preventAutofill = false, id, disabled, className, 'aria-describedby': describedBy, ...inputProps }: Props) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const description = [describedBy, hintId].filter(Boolean).join(' ') || undefined;
  const [visible, setVisible] = useState(false);
  const maskClass = preventAutofill && !visible ? 'is-masked' : '';
  const mergedClassName = [className, maskClass].filter(Boolean).join(' ') || undefined;

  return <div className="password-field">
    <label htmlFor={inputId}>{label}</label>
    <span className={`password-control${showLock ? ' password-control-with-lock' : ''}`}>
      {showLock && <LockKeyhole className="password-lock" size={18} aria-hidden="true" />}
      <input
        {...inputProps}
        id={inputId}
        className={mergedClassName}
        type={preventAutofill || visible ? 'text' : 'password'}
        autoComplete={preventAutofill ? 'off' : inputProps.autoComplete}
        autoCorrect={preventAutofill ? 'off' : inputProps.autoCorrect}
        data-lpignore={preventAutofill ? 'true' : undefined}
        data-1p-ignore={preventAutofill ? 'true' : undefined}
        data-bwignore={preventAutofill ? 'true' : undefined}
        data-form-type={preventAutofill ? 'other' : undefined}
        disabled={disabled}
        aria-describedby={description}
        autoCapitalize="none"
        spellCheck={false}
      />
      <button type="button" className="password-visibility" aria-controls={inputId} disabled={disabled}
        aria-label={`${visible ? 'ซ่อน' : 'แสดง'}ช่อง${label}`} onClick={() => setVisible(value => !value)}>
        {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
      </button>
    </span>
    {hint && <small id={hintId}>{hint}</small>}
  </div>;
}
