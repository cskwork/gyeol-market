import type { QueryClient } from '@tanstack/react-query'
import { apiDelete, apiGet, apiGetPage, apiPatch, apiPost } from './api'
import type { MyReview, ProductReview, PageMeta, ReviewInput, WritableProduct } from './types'

// ---- rules (the same as the backend's WriteReview) -----------------------------

export const REVIEW_TITLE_MAX = 60
export const REVIEW_BODY_MIN = 10
export const REVIEW_BODY_MAX = 1000

export const RATING_LABELS = ['별점을 선택해주세요', '별로예요', '아쉬워요', '보통이에요', '좋아요', '아주 좋아요']

export function normalizeReview(input: ReviewInput): ReviewInput {
  return { ...input, title: input.title.trim(), body: input.body.trim() }
}

export function reviewError(input: ReviewInput): { field: keyof ReviewInput; message: string } | null {
  if (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5) {
    return { field: 'rating', message: '별점을 선택해주세요.' }
  }
  if (input.title.length > REVIEW_TITLE_MAX) {
    return { field: 'title', message: `제목은 ${REVIEW_TITLE_MAX}자 이내로 입력해주세요.` }
  }
  if (input.body.length < REVIEW_BODY_MIN || input.body.length > REVIEW_BODY_MAX) {
    return { field: 'body', message: `리뷰 내용은 ${REVIEW_BODY_MIN}자 이상 1,000자 이내로 입력해주세요.` }
  }
  return null
}

// ---- API -----------------------------------------------------------------------

export function fetchProductReviews(
  productId: number,
  params: { page: number; size: number },
  signal?: AbortSignal,
): Promise<{ data: ProductReview[]; meta: PageMeta | undefined }> {
  return apiGetPage<ProductReview[]>(`/products/${productId}/reviews?page=${params.page}&size=${params.size}`, signal)
}

export const fetchMyReviews = (signal?: AbortSignal) => apiGet<MyReview[]>('/me/reviews', signal)

export const fetchWritableProducts = (signal?: AbortSignal) => apiGet<WritableProduct[]>('/me/reviews/writable', signal)

export const createReview = (productId: number, input: ReviewInput) =>
  apiPost<MyReview>(`/products/${productId}/reviews`, input)

export const updateReview = (reviewId: number, input: ReviewInput) =>
  apiPatch<MyReview>(`/me/reviews/${reviewId}`, input)

export const deleteReview = (reviewId: number) => apiDelete<null>(`/me/reviews/${reviewId}`)

/** Reloads everything that shows a rating or a review. */
export function refreshAfterReviewChange(queryClient: QueryClient): void {
  for (const key of ['my-reviews', 'product-reviews', 'product', 'products']) {
    void queryClient.invalidateQueries({ queryKey: [key] })
  }
}
