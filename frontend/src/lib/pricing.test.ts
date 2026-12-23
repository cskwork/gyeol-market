import { describe, expect, it } from 'vitest'
import { isCouponAvailable, meetsCouponMinimum, quoteOrder, type MemberCoupon } from './pricing'

const coupon = (over: Partial<MemberCoupon>): MemberCoupon => ({
  id: 1, couponId: 1, couponName: '쿠폰', discountType: 'FIXED_AMOUNT', discountValue: 3000,
  minOrderAmount: 10_000, expiresAt: null, status: 'ISSUED', issuedAt: null, ...over,
})

describe('quoteOrder', () => {
  it('charges delivery only below 30,000 won and never for an empty cart', () => {
    expect(quoteOrder({ productAmount: 0 }).total).toBe(0)
    expect(quoteOrder({ productAmount: 29_999 })).toMatchObject({ shipping: 3000, total: 32_999 })
    expect(quoteOrder({ productAmount: 30_000 })).toMatchObject({ shipping: 0, total: 30_000 })
  })

  it('applies each coupon type', () => {
    expect(quoteOrder({ productAmount: 20_000, coupon: coupon({}) }).total).toBe(20_000)
    expect(quoteOrder({ productAmount: 50_400, coupon: coupon({ discountType: 'PERCENTAGE', discountValue: 10 }) }).total).toBe(45_360)
    const free = coupon({ discountType: 'FREE_SHIPPING', discountValue: 0 })
    expect(quoteOrder({ productAmount: 20_000, coupon: free })).toMatchObject({ shipping: 3000, discount: 3000, total: 20_000 })
    expect(quoteOrder({ productAmount: 40_000, coupon: free })).toMatchObject({ discount: 0, total: 40_000 })
  })

  it('rounds the total half up like OrderPricing', () => {
    // 30,005 - 3,000.5 = 27,004.5 -> 27,005, although the shown discount rounds to 3,001.
    expect(quoteOrder({ productAmount: 30_005, coupon: coupon({ discountType: 'PERCENTAGE', discountValue: 10 }) }))
      .toMatchObject({ discount: 3001, total: 27_005 })
  })

  it('limits points to the balance and the amount due', () => {
    expect(quoteOrder({ productAmount: 8900, points: 99_999, pointBalance: 5000 })).toMatchObject({ maxPoints: 5000, total: 6900 })
    expect(quoteOrder({ productAmount: 8900, points: 99_999, pointBalance: 50_000 })).toMatchObject({ pointsUsed: 11_900, total: 0 })
    for (const points of [-5, Number.NaN]) {
      expect(quoteOrder({ productAmount: 8900, points, pointBalance: 5000 }).pointsUsed).toBe(0)
    }
  })
})

describe('coupon rules', () => {
  it('rejects used and expired coupons and honours the minimum', () => {
    const now = Date.parse('2026-12-23T00:00:00Z')
    expect(isCouponAvailable(coupon({ expiresAt: '2026-12-24T00:00:00Z' }), now)).toBe(true)
    expect(isCouponAvailable(coupon({ expiresAt: '2026-12-23T00:00:00Z' }), now)).toBe(false)
    expect(isCouponAvailable(coupon({ status: 'USED' }), now)).toBe(false)
    expect(meetsCouponMinimum(coupon({}), 9999)).toBe(false)
    expect(meetsCouponMinimum(coupon({ minOrderAmount: null }), 1)).toBe(true)
  })
})
