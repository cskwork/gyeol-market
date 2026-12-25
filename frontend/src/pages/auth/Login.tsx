import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { apiPost, setAccessToken, setRefreshToken } from '@/lib/api'
import { claimCheckoutDraft } from '@/lib/checkoutDraft'
import { guestItemCount } from '@/lib/guestCart'
import { usePageTitle } from '@/lib/usePageTitle'
import type { LoginRequest, LoginResponse } from '@/lib/types'
import { IS_DEMO } from '@/lib/demo'
import { DEMO_ACCOUNT } from '@/demo/fixtures'
import { errorMessage } from '@/lib/errors'
import AuthField from './AuthField'
import AuthLayout from './AuthLayout'
import styles from './auth.module.css'

interface FormErrors {
  email?: string
  password?: string
}

function validate(email: string, password: string): FormErrors {
  const errs: FormErrors = {}
  if (!email) errs.email = '이메일을 입력해주세요.'
  else if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) errs.email = '이메일 형식이 올바르지 않습니다.'
  if (!password) errs.password = '비밀번호를 입력해주세요.'
  return errs
}

export default function Login() {
  usePageTitle('로그인')
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const location = useLocation()
  // Pages that bounce anonymous users here pass { from }; send them back after login.
  const navState = location.state as { from?: string; signedUp?: boolean; email?: string } | null
  const from = navState?.from ?? '/'
  // Signup redirects here with { signedUp, email } so the new member can log straight in.
  const signedUp = navState?.signedUp === true
  const signedUpEmail = signedUp && typeof navState?.email === 'string' ? navState.email : null
  const [email, setEmail] = useState(signedUpEmail ?? (IS_DEMO ? DEMO_ACCOUNT.email : ''))
  const [password, setPassword] = useState(IS_DEMO && !signedUpEmail ? DEMO_ACCOUNT.password : '')
  const [errors, setErrors] = useState<FormErrors>({})
  const [globalError, setGlobalError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [waitingItems] = useState(guestItemCount)

  const isDemoAccount = email === DEMO_ACCOUNT.email && password === DEMO_ACCOUNT.password
  const fillDemoAccount = () => {
    setEmail(DEMO_ACCOUNT.email)
    setPassword(DEMO_ACCOUNT.password)
    setErrors({})
    setGlobalError(null)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setGlobalError(null)

    const errs = validate(email, password)
    if (Object.keys(errs).length > 0) {
      setErrors(errs)
      return
    }
    setErrors({})

    setSubmitting(true)
    try {
      const res = await apiPost<LoginResponse>('/auth/login', {
        email,
        password,
      } satisfies LoginRequest)
      setAccessToken(res.accessToken)
      setRefreshToken(res.refreshToken)
      claimCheckoutDraft(email)

      // The next cart read moves the visitor's cart into the member cart.
      queryClient.removeQueries({ queryKey: ['cart'] })
      navigate(from, { replace: true })
    } catch (err) {
      setGlobalError(errorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout title="로그인">
      {waitingItems > 0 && (
        <p className={styles.note}>
          담아둔 상품 <strong>{waitingItems}개</strong>는 로그인하면 내 장바구니로 옮겨집니다.
        </p>
      )}
      {signedUp && !globalError && <p className={styles.note} role="status">회원가입이 완료되었습니다. 로그인해주세요.</p>}
      {IS_DEMO && !signedUpEmail && (
        <p className={styles.note}>
          {isDemoAccount
            ? '데모 계정이 입력되어 있습니다. 그대로 로그인하거나 아무 이메일로 새로 시작할 수 있습니다.'
            : <>아무 이메일로 새로 시작하거나 데모 계정을 쓸 수 있습니다. <button type="button" className="text-link" onClick={fillDemoAccount}>데모 계정으로 채우기</button></>}
        </p>
      )}

      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        <AuthField
          id="email"
          label="이메일"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="example@email.com"
          autoComplete="email"
          error={errors.email}
        />
        <AuthField
          id="password"
          label="비밀번호"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          error={errors.password}
        />
        {globalError && <p className="form-error" role="alert">{globalError}</p>}
        <button type="submit" className="btn btn--primary btn--block" disabled={submitting} aria-busy={submitting}>
          {submitting ? '로그인하는 중' : '로그인'}
        </button>
      </form>

      <p className={styles.footer}>
        아직 회원이 아니신가요? <Link to="/signup" state={{ from }}>회원가입</Link>
      </p>
    </AuthLayout>
  )
}
