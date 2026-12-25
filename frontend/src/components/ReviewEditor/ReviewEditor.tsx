import { useId, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  createReview, normalizeReview, RATING_LABELS, refreshAfterReviewChange, REVIEW_BODY_MAX, REVIEW_BODY_MIN,
  REVIEW_TITLE_MAX, reviewError, updateReview,
} from '@/lib/reviews'
import { useAction } from '@/lib/useAction'
import { errorMessage } from '@/lib/errors'
import type { MyReview, ReviewInput } from '@/lib/types'
import styles from './ReviewEditor.module.css'

function Star() {
  return (
    <svg width="36" height="36" viewBox="0 0 16 16" aria-hidden="true">
      <path fill="currentColor" d="M8 1l2.163 4.381L15 6.116l-3.5 3.41.826 4.815L8 12l-4.326 2.341.826-4.815L1 6.116l4.837-.735L8 1z" />
    </svg>
  )
}

/** Writes a new review, or edits `review` when one is given. */
export default function ReviewEditor({ productId, review, onDone, onCancel }: {
  productId: number
  review?: MyReview
  onDone: () => void
  onCancel: () => void
}) {
  const id = useId()
  const queryClient = useQueryClient()
  const [input, setInput] = useState<ReviewInput>({ rating: review?.rating ?? 0, title: review?.title ?? '', body: review?.body ?? '' })
  const [invalid, setInvalid] = useState<ReturnType<typeof reviewError>>(null)

  const save = useAction({
    mutationFn: (next: ReviewInput) => (review ? updateReview(review.id, next) : createReview(productId, next)),
    onSuccess: () => {
      refreshAfterReviewChange(queryClient)
      onDone()
    },
  })

  const set = (change: Partial<ReviewInput>) => {
    setInput((current) => ({ ...current, ...change }))
    setInvalid(null)
  }

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    if (save.isPending) return
    const next = normalizeReview(input)
    const problem = reviewError(next)
    setInvalid(problem)
    if (problem) {
      document.getElementById(problem.field === 'rating' ? `${id}-rating-1` : `${id}-${problem.field}`)?.focus()
      return
    }
    save.mutate(next)
  }

  const errorId = `${id}-error`
  const describe = (field: keyof ReviewInput) => (invalid?.field === field ? { 'aria-invalid': true, 'aria-describedby': errorId } : {})

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate aria-label={review ? '리뷰 수정' : '리뷰 쓰기'}>
      <fieldset className={styles.rating}>
        <legend className="field__label">별점</legend>
        <div className={styles.stars}>
          {[1, 2, 3, 4, 5].map((value) => (
            <label key={value} className={value <= input.rating ? styles.on : ''}>
              <input
                id={`${id}-rating-${value}`}
                type="radio"
                name={`${id}-rating`}
                value={value}
                checked={input.rating === value}
                onChange={() => set({ rating: value })}
                {...describe('rating')}
              />
              <span className="visually-hidden">{value}점, {RATING_LABELS[value]}</span>
              <Star />
            </label>
          ))}
          <span className={styles.ratingLabel} aria-hidden="true">{RATING_LABELS[input.rating]}</span>
        </div>
      </fieldset>

      <div className="field">
        <label className="field__label" htmlFor={`${id}-title`}>제목 (선택)</label>
        <input
          id={`${id}-title`}
          className="field__input"
          value={input.title}
          maxLength={REVIEW_TITLE_MAX}
          placeholder="한 줄로 요약하면"
          onChange={(event) => set({ title: event.target.value })}
          {...describe('title')}
        />
      </div>

      <div className="field">
        <label className="field__label" htmlFor={`${id}-body`}>내용</label>
        <textarea
          id={`${id}-body`}
          className="field__input"
          value={input.body}
          maxLength={REVIEW_BODY_MAX}
          placeholder="피부 타입, 쓴 기간, 좋았던 점과 아쉬운 점을 적으면 다른 사람에게 도움이 됩니다."
          onChange={(event) => set({ body: event.target.value })}
          {...describe('body')}
        />
        <p className="field__hint">{REVIEW_BODY_MIN}자 이상 · {input.body.trim().length.toLocaleString('ko-KR')} / {REVIEW_BODY_MAX.toLocaleString('ko-KR')}자</p>
      </div>

      {(invalid || save.isError) && (
        <p id={errorId} className="form-error" role="alert">{invalid?.message ?? errorMessage(save.error)}</p>
      )}

      <div className={styles.actions}>
        <button type="submit" className="btn btn--primary" disabled={save.isPending} aria-busy={save.isPending}>
          {save.isPending ? '저장하는 중' : review ? '수정 저장' : '리뷰 올리기'}
        </button>
        <button type="button" className="btn btn--outline" onClick={onCancel} disabled={save.isPending}>취소</button>
      </div>
    </form>
  )
}
