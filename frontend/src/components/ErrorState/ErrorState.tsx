import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import EmptyState from '@/components/EmptyState/EmptyState'
import { errorMessage, isSignedOut } from '@/lib/errors'

/** A failed load: says what failed and why, and offers the step that can fix it. */
export default function ErrorState({ title, error, onRetry, actions, heading }: {
  title: string
  error: unknown
  onRetry: () => void
  actions?: ReactNode
  heading?: 'h1' | 'h2'
}) {
  const { pathname, search } = useLocation()
  return (
    <div role="alert">
      <EmptyState
        icon="alert"
        torn
        title={title}
        heading={heading}
        actions={
          <>
            {isSignedOut(error)
              ? <Link to="/login" state={{ from: pathname + search }} className="btn btn--primary">다시 로그인</Link>
              : <button type="button" className="btn btn--primary" onClick={onRetry}>다시 시도</button>}
            {actions}
          </>
        }
      >
        <p>{errorMessage(error)}</p>
      </EmptyState>
    </div>
  )
}
