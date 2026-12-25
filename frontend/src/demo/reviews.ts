// Demo reviews with the backend's rules: paid products only, one review each.
// The demo starts without any review; it never invents customer opinions.
import { reviewError, normalizeReview } from '../lib/reviews'
import { productOrThrow } from './catalog'
import { created, HttpError, ok, page, type MemberHandler, type PublicHandler } from './http'
import { purchases } from './orders'
import { nextId, type DemoReview, type DemoState } from './state'

export const publicReviews: PublicHandler = ({ state: s, method, path, query: q }) => {
  const id = path.match(/^\/products\/(\d+)\/reviews$/)?.[1]
  if (method !== 'GET' || !id) return undefined
  const product = productOrThrow(Number(id))
  const reviews = newestFirst(s.reviews.filter((review) => review.productId === product.id))
  return page(reviews.map((review) => ({
    id: review.id,
    productId: review.productId,
    rating: review.rating,
    title: review.title,
    body: review.body,
    imageUrls: null,
    createdAt: review.createdAt,
    authorName: maskedName(s, review.memberId),
  })), q, 10)
}

export const memberReviews: MemberHandler = ({ state: s, method, path, body }, me) => {
  const mine = s.reviews.filter((review) => review.memberId === me.id)

  const productId = path.match(/^\/products\/(\d+)\/reviews$/)?.[1]
  if (method === 'POST' && productId) {
    const text = reviewInput(body)
    const product = productOrThrow(Number(productId))
    if (!purchases(s, me.id).some((purchase) => purchase.productId === product.id)) {
      throw new HttpError(403, 'REVIEW_NOT_ALLOWED', '결제를 마친 상품에만 리뷰를 쓸 수 있습니다.')
    }
    if (mine.some((review) => review.productId === product.id)) {
      throw new HttpError(409, 'REVIEW_ALREADY_WRITTEN', '이미 리뷰를 쓴 상품입니다. 내 리뷰에서 고칠 수 있습니다.')
    }
    const review: DemoReview = { id: nextId(s), memberId: me.id, productId: product.id, ...text, createdAt: new Date().toISOString() }
    s.reviews.push(review)
    return created(myReview(review))
  }

  if (method === 'GET' && path === '/me/reviews') return ok(newestFirst(mine).map(myReview))
  if (method === 'GET' && path === '/me/reviews/writable') {
    return ok(purchases(s, me.id)
      .filter((purchase) => !mine.some((review) => review.productId === purchase.productId))
      .map(({ productId: id, purchasedAt }) => ({ ...productLabel(id), purchasedAt })))
  }

  const reviewId = path.match(/^\/me\/reviews\/(\d+)$/)?.[1]
  if (!reviewId) return undefined
  const review = mine.find((candidate) => candidate.id === Number(reviewId))
  if (!review) throw new HttpError(404, 'REVIEW_NOT_FOUND', '리뷰를 찾을 수 없습니다.')
  if (method === 'PATCH') {
    Object.assign(review, reviewInput(body))
    return ok(myReview(review))
  }
  if (method === 'DELETE') {
    s.reviews = s.reviews.filter((other) => other !== review)
    return ok(null)
  }
  return undefined
}

const newestFirst = (reviews: DemoReview[]) =>
  [...reviews].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id)

function productLabel(id: number) {
  const product = productOrThrow(id)
  return { productId: id, productName: product.name, thumbnailUrl: product.images[0] ?? null }
}

const myReview = (review: DemoReview) => ({
  id: review.id,
  ...productLabel(review.productId),
  rating: review.rating,
  title: review.title,
  body: review.body,
  createdAt: review.createdAt,
})

function maskedName(s: DemoState, memberId: number): string {
  const name = s.members.find((member) => member.id === memberId)?.name.trim()
  return name ? `${[...name][0]}**` : '회원'
}

function reviewInput(body: Record<string, unknown>) {
  const input = normalizeReview({
    rating: typeof body.rating === 'number' ? body.rating : 0,
    title: String(body.title ?? ''),
    body: String(body.body ?? ''),
  })
  const invalid = reviewError(input)
  if (invalid) throw new HttpError(400, 'VALIDATION_FAILED', invalid.message)
  return { ...input, title: input.title || null }
}
