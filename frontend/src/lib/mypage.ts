import { apiGet } from './api'
import type { MemberCoupon } from './pricing'
import type { MySummary } from './types'

/**
 * GET /api/me/summary — returns point balance, coupon count, order count, and grade name.
 */
export function getMySummary(signal?: AbortSignal): Promise<MySummary> {
  return apiGet<MySummary>('/me/summary', signal)
}

/** GET /api/me/coupons — every coupon of the member, used and expired ones too. */
export function getMyCoupons(signal?: AbortSignal): Promise<MemberCoupon[]> {
  return apiGet<MemberCoupon[]>('/me/coupons', signal)
}
