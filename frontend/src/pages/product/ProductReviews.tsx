import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { getAccessToken } from '@/lib/api'
import { fetchMyReviews, fetchProductReviews, fetchWritableProducts } from '@/lib/reviews'
import type { ProductDetail } from '@/lib/types'
import ErrorState from '@/components/ErrorState/ErrorState'
import MyReviewActions from '@/components/MyReviewActions'
import RatingStars from '@/components/RatingStars/RatingStars'
import ReviewBlock from '@/components/ReviewBlock/ReviewBlock'
import ReviewEditor from '@/components/ReviewEditor/ReviewEditor'
import styles from './ProductReviews.module.css'

const PAGE_SIZE = 5

export default function ProductReviews({ product }: { product: ProductDetail }) {
  const { productId } = product
  const signedIn = Boolean(getAccessToken())
  const [editing, setEditing] = useState(false)

  const { data, isLoading, error, refetch, fetchNextPage, hasNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: ['product-reviews', productId],
    queryFn: ({ pageParam, signal }) => fetchProductReviews(productId, { page: pageParam, size: PAGE_SIZE }, signal),
    initialPageParam: 0,
    getNextPageParam: ({ meta }) => (meta && (meta.page + 1) * meta.size < meta.total ? meta.page + 1 : undefined),
  })
  const reviews = [...new Map(data?.pages.flatMap((page) => page.data).map((review) => [review.id, review])).values()]

  const mine = useQuery({ queryKey: ['my-reviews', 'written'], queryFn: ({ signal }) => fetchMyReviews(signal), enabled: signedIn })
    .data?.find((review) => review.productId === productId)
  const writable = useQuery({ queryKey: ['my-reviews', 'writable'], queryFn: ({ signal }) => fetchWritableProducts(signal), enabled: signedIn })
    .data?.some((candidate) => candidate.productId === productId) ?? false

  return (
    <section id="reviews" className={styles.section} aria-labelledby="reviews-title">
      <div className={styles.head}>
        <div>
          <h2 id="reviews-title" className={styles.title}>리뷰</h2>
          {product.reviewCount > 0 && (
            <p className={styles.score}>
              <strong>{product.rating.toFixed(1)}</strong>
              <RatingStars rating={product.rating} />
              <span>{product.reviewCount.toLocaleString('ko-KR')}개</span>
            </p>
          )}
        </div>
        {writable && !editing && <button type="button" className="btn btn--primary" onClick={() => setEditing(true)}>리뷰 쓰기</button>}
      </div>

      {editing && (mine || writable) && (
        <div className="sheet">
          <ReviewEditor productId={productId} review={mine} onDone={() => setEditing(false)} onCancel={() => setEditing(false)} />
        </div>
      )}

      {isLoading && <div className={`${styles.skeleton} skeleton-shimmer`} aria-busy="true" aria-label="리뷰를 불러오는 중" />}
      {error && reviews.length === 0 && <ErrorState title="리뷰를 불러오지 못했습니다" error={error} onRetry={() => void refetch()} />}

      {!isLoading && !error && reviews.length === 0 && !editing && (
        <div className={styles.empty}>
          <p className={styles.emptyTitle}>아직 리뷰가 없습니다.</p>
          <WhoCanWrite signedIn={signedIn} writable={writable} productId={productId} />
        </div>
      )}

      {reviews.map((review) => {
        const own = review.id === mine?.id
        if (own && editing) return null
        return (
          <ReviewBlock
            key={review.id}
            author={own ? '내 리뷰' : review.authorName ?? '구매 회원'}
            rating={review.rating}
            title={review.title}
            body={review.body}
            createdAt={review.createdAt}
            photoUrls={review.imageUrls ?? []}
          >
            {own && <MyReviewActions reviewId={review.id} onEdit={() => setEditing(true)} />}
          </ReviewBlock>
        )
      })}

      {hasNextPage && (
        <button type="button" className="btn btn--outline" onClick={() => void fetchNextPage()} disabled={isFetchingNextPage} aria-busy={isFetchingNextPage}>
          {isFetchingNextPage ? '불러오는 중' : '리뷰 더 보기'}
        </button>
      )}
      {reviews.length > 0 && !mine && !writable && <WhoCanWrite signedIn={signedIn} writable={false} productId={productId} />}
    </section>
  )
}

function WhoCanWrite({ signedIn, writable, productId }: { signedIn: boolean; writable: boolean; productId: number }) {
  if (writable) return <p>이 상품을 구매하셨네요. 첫 리뷰를 남겨주세요.</p>
  return (
    <p>
      리뷰는 상품을 구매한 회원이 한 번씩 쓸 수 있습니다.{' '}
      {!signedIn && <Link to="/login" state={{ from: `/products/${productId}` }}>이미 구매했다면 로그인하세요.</Link>}
    </p>
  )
}
