import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { apiPost } from '@/lib/api'
import type { SignupRequest, SignupResponse } from '@/lib/types'
import { usePageTitle } from '@/lib/usePageTitle'
import { errorMessage } from '@/lib/errors'
import AuthField from './AuthField'
import AuthLayout from './AuthLayout'
import styles from './auth.module.css'

interface FormErrors {
  email?: string
  password?: string
  name?: string
  phone?: string
}

function validate(fields: {
  email: string
  password: string
  name: string
  phone: string
}): FormErrors {
  const errs: FormErrors = {}
  if (!fields.email) errs.email = '이메일을 입력해주세요.'
  else if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(fields.email))
    errs.email = '이메일 형식이 올바르지 않습니다.'
  if (!fields.password) errs.password = '비밀번호를 입력해주세요.'
  else if (fields.password.length < 8) errs.password = '비밀번호는 8자 이상이어야 합니다.'
  if (!fields.name.trim()) errs.name = '이름을 입력해주세요.'
  if (fields.phone && !/^01[016789]-?\d{3,4}-?\d{4}$/.test(fields.phone))
    errs.phone = '휴대전화 형식이 올바르지 않습니다. (예: 010-1234-5678)'
  return errs
}

export default function Signup() {
  usePageTitle('회원가입')
  const navigate = useNavigate()
  // Where the visitor was heading before signing in; login sends them there.
  const from = (useLocation().state as { from?: string } | null)?.from
  const [form, setForm] = useState({ email: '', password: '', name: '', phone: '' })
  const [errors, setErrors] = useState<FormErrors>({})
  const [globalError, setGlobalError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const set = (field: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((prev) => ({ ...prev, [field]: e.target.value }))

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setGlobalError(null)

    const errs = validate(form)
    if (Object.keys(errs).length > 0) {
      setErrors(errs)
      return
    }
    setErrors({})

    setSubmitting(true)
    try {
      const body: SignupRequest = {
        email: form.email,
        password: form.password,
        name: form.name.trim(),
        ...(form.phone ? { phone: form.phone } : {}),
      }
      await apiPost<SignupResponse>('/auth/signup', body)
      navigate('/login', { state: { signedUp: true, email: form.email, from } })
    } catch (err) {
      setGlobalError(errorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout title="회원가입">
      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        <AuthField id="email" label="이메일" type="email" value={form.email} onChange={set('email')} placeholder="example@email.com" autoComplete="email" error={errors.email} />
        <AuthField
          id="password"
          label="비밀번호"
          type="password"
          value={form.password}
          onChange={set('password')}
          autoComplete="new-password"
          error={errors.password}
          hint="8자 이상으로 정해주세요. 다른 곳에서 쓰지 않는 비밀번호가 안전합니다."
        />
        <AuthField id="name" label="이름" value={form.name} onChange={set('name')} autoComplete="name" error={errors.name} hint="리뷰에는 첫 글자만 보입니다." />
        <AuthField id="phone" label="휴대전화 (선택)" type="tel" value={form.phone} onChange={set('phone')} placeholder="010-1234-5678" autoComplete="tel" error={errors.phone} />
        {globalError && <p className="form-error" role="alert">{globalError}</p>}
        <button type="submit" className="btn btn--primary btn--block" disabled={submitting} aria-busy={submitting}>
          {submitting ? '가입하는 중' : '회원가입'}
        </button>
      </form>

      <p className={styles.footer}>
        이미 회원이신가요? <Link to="/login" state={{ from }}>로그인</Link>
      </p>
    </AuthLayout>
  )
}
