// Everything the demo remembers, kept in this browser's localStorage.
import { DEMO_ACCOUNT, DEMO_START_POINTS } from './fixtures'

export interface DemoMember {
  id: number
  email: string
  password: string
  name: string
  points: number
}
export interface DemoCartLine { cartItemId: number; optionId: number; quantity: number }
export interface DemoAddress {
  id: number
  recipientName: string
  phone: string
  zipcode: string
  addressMain: string
  addressDetail: string | null
  isDefault: boolean
}
export interface DemoMemberCoupon { id: number; couponId: number; status: 'ISSUED' | 'USED'; issuedAt: string; expiresAt: string }
export interface DemoOrderItem { id: number; productName: string; optionName: string; unitPrice: number; quantity: number; totalAmount: number; optionId?: number }
export interface DemoOrder {
  id: number
  orderNo: string
  memberId: number
  status: 'PAYMENT_PENDING' | 'PAID' | 'CANCELLED'
  totalProductAmount: number
  discountAmount: number
  pointUsedAmount: number
  deliveryFee: number
  finalPaymentAmount: number
  items: DemoOrderItem[]
  delivery: Omit<DemoAddress, 'id' | 'isDefault'>
  createdAt: string
  paymentKey: number
  idempotencyKey: string
  memberCouponId: number | null
  cartItemIds: number[]
}
export interface DemoReview {
  id: number
  memberId: number
  productId: number
  rating: number
  title: string | null
  body: string
  createdAt: string
}
export interface DemoState {
  seq: number
  members: DemoMember[]
  tokens: Record<string, number> // access/refresh token -> member id
  carts: Record<number, DemoCartLine[]>
  addresses: Record<number, DemoAddress[]>
  coupons: Record<number, DemoMemberCoupon[]>
  wishlist: Record<number, { wishlistId: number; productId: number }[]>
  orders: DemoOrder[]
  reviews: DemoReview[]
}

const STORAGE_KEY = 'demo.state.v1'

function freshState(): DemoState {
  return {
    seq: 1000,
    members: [{ id: 1, email: DEMO_ACCOUNT.email, password: DEMO_ACCOUNT.password, name: DEMO_ACCOUNT.name, points: DEMO_START_POINTS }],
    tokens: {},
    carts: {},
    addresses: {},
    coupons: {},
    wishlist: {},
    orders: [],
    reviews: [],
  }
}

/**
 * Keeps every part that still has the expected container type. Data saved by an
 * older version lacks newer parts (reviews), and a damaged part starts empty.
 */
function restore(stored: unknown): DemoState {
  const state = freshState()
  if (typeof stored !== 'object' || stored === null) return state
  for (const key of Object.keys(state) as (keyof DemoState)[]) {
    const value = (stored as Record<string, unknown>)[key]
    const sameKind = typeof value === typeof state[key] && value !== null && Array.isArray(value) === Array.isArray(state[key])
    if (sameKind) Object.assign(state, { [key]: value })
  }
  return state
}

export function loadState(): DemoState {
  try {
    return restore(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'))
  } catch {
    return freshState()
  }
}

export function saveState(s: DemoState): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(s))
}

/** Clears all demo data (cart, orders, members) from this browser. */
export function resetDemoState(): void {
  localStorage.removeItem(STORAGE_KEY)
}

export const nextId = (s: DemoState) => ++s.seq
