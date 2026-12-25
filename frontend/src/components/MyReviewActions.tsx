import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { deleteReview, refreshAfterReviewChange } from '@/lib/reviews'
import { useAction } from '@/lib/useAction'
import { errorMessage } from '@/lib/errors'

/** Edit and delete for the member's own review; deleting asks first. */
export default function MyReviewActions({ reviewId, onEdit }: { reviewId: number; onEdit: () => void }) {
  const queryClient = useQueryClient()
  const [asking, setAsking] = useState(false)
  const remove = useAction({
    mutationFn: () => deleteReview(reviewId),
    onSettled: () => refreshAfterReviewChange(queryClient),
  })

  if (!asking) {
    return (
      <>
        <button type="button" className="btn btn--outline btn--small" onClick={onEdit}>수정</button>
        <button type="button" className="btn btn--outline btn--small" onClick={() => setAsking(true)}>삭제</button>
      </>
    )
  }
  return (
    <div role="group" aria-label="리뷰 삭제 확인" className="chips">
      <p className="checkbox-row">이 리뷰를 삭제할까요? 되돌릴 수 없습니다.</p>
      <button type="button" className="btn btn--outline btn--small" autoFocus onClick={() => setAsking(false)} disabled={remove.isPending}>그대로 두기</button>
      <button type="button" className="btn btn--dark btn--small" onClick={() => remove.mutate()} disabled={remove.isPending}>
        {remove.isPending ? '삭제하는 중' : '삭제하기'}
      </button>
      {remove.isError && <p className="form-error" role="alert">{errorMessage(remove.error)}</p>}
    </div>
  )
}
