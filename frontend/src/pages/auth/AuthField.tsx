import { useState, type InputHTMLAttributes } from 'react'
import Icon from '@/components/Icon/Icon'
import styles from './auth.module.css'

interface AuthFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  id: string
  label: string
  error?: string
  hint?: string
}

/** Labelled input with its message; password fields can be shown while typing. */
export default function AuthField({ id, label, error, hint, type = 'text', ...input }: AuthFieldProps) {
  const [visible, setVisible] = useState(false)
  const isPassword = type === 'password'
  return (
    <div className="field">
      <label htmlFor={id} className="field__label">{label}</label>
      <div className={styles.inputWrap}>
        <input
          id={id}
          type={isPassword && visible ? 'text' : type}
          className="field__input"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
          {...input}
        />
        {isPassword && (
          <button type="button" className={styles.reveal} onClick={() => setVisible(!visible)} aria-pressed={visible} aria-label="비밀번호 보기">
            <Icon name={visible ? 'eyeOff' : 'eye'} />
          </button>
        )}
      </div>
      {error
        ? <span id={`${id}-error`} className="form-error" role="alert">{error}</span>
        : hint && <span id={`${id}-hint`} className="field__hint">{hint}</span>}
    </div>
  )
}
