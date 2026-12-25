import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { getMyCoupons } from '@/lib/mypage'
import { isCouponAvailable, type MemberCoupon } from '@/lib/pricing'
import CouponTicket from '@/components/CouponTicket/CouponTicket'
import EmptyState from '@/components/EmptyState/EmptyState'
import ErrorState from '@/components/ErrorState/ErrorState'
import AccountPage from './AccountPage'
import styles from './Coupons.module.css'

/** Why a coupon cannot be used any more. */
function endedReason({ status }: MemberCoupon): string {
  if (status === 'USED') return '사용한 쿠폰'
  if (status === 'REVOKED') return '회수된 쿠폰'
  return '기간이 지난 쿠폰'
}

export default function Coupons() {
  const { data, error, refetch } = useQuery({ queryKey: ['my-coupons'], queryFn: ({ signal }) => getMyCoupons(signal) })
  const usable = data?.filter((coupon) => isCouponAvailable(coupon)) ?? []
  const ended = data?.filter((coupon) => !isCouponAvailable(coupon)) ?? []

  return (
    <AccountPage title="쿠폰" count={data && `쓸 수 있는 쿠폰 ${usable.length}장`}>
      {!data && (error
        ? <ErrorState title="쿠폰을 불러오지 못했습니다" error={error} onRetry={() => void refetch()} />
        : <div className={`${styles.skeleton} skeleton-shimmer`} aria-busy="true" aria-label="쿠폰을 불러오는 중" />)}
      {data && usable.length === 0 && (
        <EmptyState icon="ticket" title="쓸 수 있는 쿠폰이 없습니다" actions={<Link to="/search" className="btn btn--primary">상품 둘러보기</Link>}>
          <p>주문을 취소하면 그 주문에 쓴 쿠폰이 다시 돌아옵니다.</p>
        </EmptyState>
      )}
      {usable.length > 0 && (
        <>
          <p className={styles.guide}>주문할 때 한 장을 골라 쓸 수 있습니다. 결제 화면에서 할인이 가장 큰 쿠폰을 알려드립니다.</p>
          <ul className={styles.list} aria-label="쓸 수 있는 쿠폰">
            {usable.map((coupon) => <li key={coupon.id}><CouponTicket coupon={coupon} /></li>)}
          </ul>
        </>
      )}
      {ended.length > 0 && (
        <section className={styles.ended} aria-labelledby="ended-title">
          <h2 id="ended-title">지난 쿠폰</h2>
          <ul className={styles.list}>
            {ended.map((coupon) => <li key={coupon.id}><CouponTicket coupon={coupon} muted><span>{endedReason(coupon)}</span></CouponTicket></li>)}
          </ul>
        </section>
      )}
    </AccountPage>
  )
}
