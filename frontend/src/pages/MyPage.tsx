import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { getMySummary } from '@/lib/mypage'
import { fetchAddresses, listMyOrders } from '@/lib/orders'
import { fetchWritableProducts } from '@/lib/reviews'
import { useWishlistItems } from '@/lib/useWishlist'
import ErrorState from '@/components/ErrorState/ErrorState'
import { OrderRows } from '@/components/OrderRow/OrderRow'
import AccountPage from './account/AccountPage'
import styles from './MyPage.module.css'

function Block({ title, to, more, children }: { title: string; to: string; more: string; children: ReactNode }) {
  return (
    <section className={styles.block} aria-label={title}>
      <div className={styles.head}>
        <h2>{title}</h2>
        <Link to={to} className="text-link">{more}</Link>
      </div>
      {children}
    </section>
  )
}

/** Account home: what happened last and what can be done next. */
export default function MyPage() {
  const summary = useQuery({ queryKey: ['my-summary'], queryFn: ({ signal }) => getMySummary(signal) })
  const orders = useQuery({ queryKey: ['myOrders', 'recent'], queryFn: ({ signal }) => listMyOrders({ size: 3 }, signal) })
  const writable = useQuery({ queryKey: ['my-reviews', 'writable'], queryFn: ({ signal }) => fetchWritableProducts(signal) })
  const addresses = useQuery({ queryKey: ['addresses'], queryFn: ({ signal }) => fetchAddresses(signal) })
  const wishlist = useWishlistItems()

  const queries = [summary, orders, writable, addresses, wishlist]
  const failed = queries.find((query) => query.isError)
  if (failed) {
    return (
      <AccountPage title="마이페이지">
        <ErrorState
          title="마이페이지를 불러오지 못했습니다"
          error={failed.error}
          onRetry={() => queries.forEach((query) => { if (query.isError) void query.refetch() })}
        />
      </AccountPage>
    )
  }
  if (!summary.data || !orders.data || !writable.data || !addresses.data || !wishlist.data) {
    return (
      <AccountPage title="마이페이지">
        <div className={`${styles.skeleton} skeleton-shimmer`} aria-busy="true" aria-label="마이페이지를 불러오는 중" />
      </AccountPage>
    )
  }

  const address = addresses.data.find((candidate) => candidate.isDefault)
  const wished = wishlist.data.data

  return (
    <AccountPage title="마이페이지">
      <Block title="최근 주문" to={orders.data.data.length > 0 ? '/orders' : '/search'} more={orders.data.data.length > 0 ? '전체 보기' : '상품 둘러보기'}>
        {orders.data.data.length > 0
          ? <OrderRows orders={orders.data.data} label="최근 주문" />
          : <p className={styles.none}>아직 주문이 없습니다.{summary.data.usableCouponCount > 0 && ` 받은 쿠폰 ${summary.data.usableCouponCount}장을 첫 주문에 쓸 수 있습니다.`}</p>}
      </Block>

      {writable.data.length > 0 && (
        <Block title="리뷰를 기다리는 상품" to="/mypage/reviews" more="전체 보기">
          <ul className={styles.review}>
            {writable.data.slice(0, 2).map((product) => (
              <li key={product.productId}>
                <span className="thumb" aria-hidden="true">{product.thumbnailUrl && <img src={product.thumbnailUrl} alt="" />}</span>
                <span className={styles.productName}>{product.productName}</span>
                <Link to={`/mypage/reviews?write=${product.productId}`} className="btn btn--outline btn--small">리뷰 쓰기</Link>
              </li>
            ))}
          </ul>
        </Block>
      )}

      <div className={styles.pair}>
        <Block title="기본 배송지" to="/mypage/addresses" more={address ? '관리' : '추가'}>
          {address
            ? (
              <address className={styles.address}>
                <strong>{address.recipientName}</strong>
                <span>({address.zipcode}) {address.addressMain} {address.addressDetail}</span>
                <span>{address.phone}</span>
              </address>
              )
            : <p className={styles.none}>저장해두면 주문할 때 바로 고를 수 있습니다.</p>}
        </Block>
        <Block title="찜한 상품" to={wished.length > 0 ? '/wishlist' : '/search'} more={wished.length > 0 ? `${wished.length}개 모두 보기` : '상품 둘러보기'}>
          {wished.length > 0
            ? (
              <ul className={styles.wished}>
                {wished.slice(0, 4).map((item) => (
                  <li key={item.productId}>
                    <Link to={`/products/${item.productId}`} className="thumb" aria-label={item.productName}>
                      {item.thumbnailUrl && <img src={item.thumbnailUrl} alt="" />}
                    </Link>
                  </li>
                ))}
              </ul>
              )
            : <p className={styles.none}>상품의 하트를 누르면 여기에 모입니다.</p>}
        </Block>
      </div>
    </AccountPage>
  )
}
