import type { ReactNode } from 'react'
import { couponBenefit, couponCondition, type MemberCoupon } from '@/lib/pricing'
import { formatDate } from '@/lib/format'
import styles from './CouponTicket.module.css'

/** A coupon torn from the pouch strip: the benefit on colour, the conditions on paper. */
export default function CouponTicket({ coupon, muted = false, children }: { coupon: MemberCoupon; muted?: boolean; children?: ReactNode }) {
  return (
    <div className={`${styles.ticket} ${muted ? styles.muted : ''}`}>
      <span className={styles.benefit}>{couponBenefit(coupon)}</span>
      <span className={styles.text}>
        <strong>{coupon.couponName}</strong>
        <span>{couponCondition(coupon)}</span>
        {coupon.expiresAt && <span>{formatDate(coupon.expiresAt)}까지</span>}
        {children}
      </span>
    </div>
  )
}
