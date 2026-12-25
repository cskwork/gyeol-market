import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { formatDate } from '@/lib/format'
import { fetchMyReviews, fetchWritableProducts } from '@/lib/reviews'
import type { MyReview } from '@/lib/types'
import EmptyState from '@/components/EmptyState/EmptyState'
import ErrorState from '@/components/ErrorState/ErrorState'
import MyReviewActions from '@/components/MyReviewActions'
import ReviewBlock from '@/components/ReviewBlock/ReviewBlock'
import ReviewEditor from '@/components/ReviewEditor/ReviewEditor'
import AccountPage from './AccountPage'
import styles from './Reviews.module.css'

function Product({ id, name, image, note }: { id: number; name: string | null; image: string | null; note?: string }) {
  return (
    <div className={styles.product}>
      <span className="thumb" aria-hidden="true">{image && <img src={image} alt="" />}</span>
      <span>
        {name ? <Link to={`/products/${id}`}>{name}</Link> : '더 이상 팔지 않는 상품'}
        {note && <span className={styles.note}>{note}</span>}
      </span>
    </div>
  )
}

function WrittenReview({ review }: { review: MyReview }) {
  const [editing, setEditing] = useState(false)
  const close = () => setEditing(false)
  return (
    <li className="sheet">
      <Product id={review.productId} name={review.productName} image={review.thumbnailUrl} />
      {editing
        ? <ReviewEditor productId={review.productId} review={review} onDone={close} onCancel={close} />
        : (
          <ReviewBlock author="내 리뷰" rating={review.rating} title={review.title} body={review.body} createdAt={review.createdAt}>
            <MyReviewActions reviewId={review.id} onEdit={() => setEditing(true)} />
          </ReviewBlock>
          )}
    </li>
  )
}

export default function Reviews() {
  // ?write=3 opens the form of one product; order pages link here with it.
  const [params, setParams] = useSearchParams()
  const writing = Number(params.get('write'))
  const open = (productId: number | null) => setParams(productId ? { write: String(productId) } : {}, { replace: true })

  const writable = useQuery({ queryKey: ['my-reviews', 'writable'], queryFn: ({ signal }) => fetchWritableProducts(signal) })
  const written = useQuery({ queryKey: ['my-reviews', 'written'], queryFn: ({ signal }) => fetchMyReviews(signal) })
  const failed = [writable, written].find((query) => query.isError)

  if (failed || !writable.data || !written.data) {
    return (
      <AccountPage title="내 리뷰">
        {failed
          ? <ErrorState title="리뷰를 불러오지 못했습니다" error={failed.error} onRetry={() => { void writable.refetch(); void written.refetch() }} />
          : <div className={`${styles.skeleton} skeleton-shimmer`} aria-busy="true" aria-label="리뷰를 불러오는 중" />}
      </AccountPage>
    )
  }

  return (
    <AccountPage title="내 리뷰" count={`${written.data.length}개`}>
      {writable.data.length === 0 && written.data.length === 0 && (
        <EmptyState icon="pen" title="아직 쓸 수 있는 리뷰가 없습니다" actions={<Link to="/search" className="btn btn--primary">상품 둘러보기</Link>}>
          <p>결제를 마친 상품이 여기에 나타나고, 상품마다 리뷰를 한 번씩 쓸 수 있습니다.</p>
        </EmptyState>
      )}

      {writable.data.length > 0 && (
        <section className={styles.group} aria-labelledby="writable-title">
          <h2 id="writable-title">리뷰를 쓸 수 있는 상품 {writable.data.length}개</h2>
          <ul>
            {writable.data.map((product) => (
              <li key={product.productId} className="sheet">
                <div className={styles.row}>
                  <Product id={product.productId} name={product.productName} image={product.thumbnailUrl} note={`${formatDate(product.purchasedAt)} 구매`} />
                  {writing !== product.productId && (
                    <button type="button" className="btn btn--outline btn--small" onClick={() => open(product.productId)}>리뷰 쓰기</button>
                  )}
                </div>
                {writing === product.productId && (
                  <ReviewEditor productId={product.productId} onDone={() => open(null)} onCancel={() => open(null)} />
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {written.data.length > 0 && (
        <section className={styles.group} aria-labelledby="written-title">
          <h2 id="written-title">내가 쓴 리뷰</h2>
          <ul>{written.data.map((review) => <WrittenReview key={review.id} review={review} />)}</ul>
        </section>
      )}
    </AccountPage>
  )
}
