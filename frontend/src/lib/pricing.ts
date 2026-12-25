// Order price preview shared by the cart and checkout. It mirrors the backend's
// order/internal/domain/OrderPricing so the shown total is the charged total;
// the server stays the source of truth.

export const FREE_SHIPPING_THRESHOLD = 30_000
export const SHIPPING_FEE = 3_000

// GET /api/me/coupons item
export interface MemberCoupon {
  id: number
  couponId: number
  couponName: string
  discountType: 'FIXED_AMOUNT' | 'PERCENTAGE' | 'FREE_SHIPPING'
  discountValue: number
  minOrderAmount: number | null
  expiresAt: string | null
  status: 'ISSUED' | 'USED' | 'EXPIRED' | 'REVOKED'
  issuedAt: string | null
}

/** "3,000원", "10%" or "무료배송": the short form on a coupon. */
export function couponBenefit(coupon: MemberCoupon): string {
  switch (coupon.discountType) {
    case 'FIXED_AMOUNT': return `${coupon.discountValue.toLocaleString('ko-KR')}원`
    case 'PERCENTAGE': return `${coupon.discountValue}%`
    case 'FREE_SHIPPING': return '무료배송'
  }
}

export function couponCondition(coupon: MemberCoupon): string {
  return coupon.minOrderAmount ? `${coupon.minOrderAmount.toLocaleString('ko-KR')}원 이상 주문할 때` : '주문 금액 제한 없음'
}

export function shippingFee(productAmount: number): number {
  return productAmount > 0 && productAmount < FREE_SHIPPING_THRESHOLD ? SHIPPING_FEE : 0
}

/** Issued and not expired; the order may still be below the coupon's minimum. */
export function isCouponAvailable(coupon: MemberCoupon, now = Date.now()): boolean {
  return coupon.status === 'ISSUED' && (!coupon.expiresAt || new Date(coupon.expiresAt).getTime() > now)
}

export function meetsCouponMinimum(coupon: MemberCoupon, productAmount: number): boolean {
  return coupon.minOrderAmount === null || productAmount >= coupon.minOrderAmount
}

/**
 * Amount the coupon takes off, before rounding to the won; a free-shipping
 * coupon waives the delivery fee.
 */
export function couponDiscount(coupon: MemberCoupon, productAmount: number): number {
  switch (coupon.discountType) {
    case 'FIXED_AMOUNT': return Math.min(coupon.discountValue, productAmount)
    case 'PERCENTAGE': return (productAmount * coupon.discountValue) / 100
    case 'FREE_SHIPPING': return shippingFee(productAmount)
  }
}

/** The usable coupon that saves the most on this order, or null when none saves anything. */
export function bestCoupon(coupons: MemberCoupon[], productAmount: number, now = Date.now()): MemberCoupon | null {
  const savings = (coupon: MemberCoupon) =>
    isCouponAvailable(coupon, now) && meetsCouponMinimum(coupon, productAmount) ? couponDiscount(coupon, productAmount) : 0
  return coupons.reduce<MemberCoupon | null>((best, coupon) => (savings(coupon) > (best ? savings(best) : 0) ? coupon : best), null)
}

export interface OrderQuote {
  productAmount: number
  shipping: number
  discount: number
  /** Amount due before points. */
  payable: number
  /** Most points this member can spend on this order. */
  maxPoints: number
  pointsUsed: number
  total: number
}

export function quoteOrder(input: {
  productAmount: number
  coupon?: MemberCoupon | null
  points?: number
  pointBalance?: number
}): OrderQuote {
  const { productAmount, coupon = null, points = 0, pointBalance = 0 } = input
  const shipping = shippingFee(productAmount)
  const rawDiscount = coupon ? couponDiscount(coupon, productAmount) : 0
  // Like OrderPricing, round the total itself (half up) instead of subtracting a rounded discount.
  const payable = Math.max(0, Math.round(productAmount + shipping - rawDiscount))
  const maxPoints = Math.min(pointBalance, payable)
  const pointsUsed = Math.max(0, Math.min(maxPoints, Math.trunc(points) || 0))
  return { productAmount, shipping, discount: Math.round(rawDiscount), payable, maxPoints, pointsUsed, total: payable - pointsUsed }
}
