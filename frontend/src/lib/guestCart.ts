// The cart of a visitor who has not signed in. The backend stores carts per
// member only, so these lines live in this browser until lib/cart.ts moves them
// into the member cart. Prices are never stored: the view is built from the
// current product data.
import type { CartItem, CartResponse, ProductDetail } from './types'

const STORAGE_KEY = 'lunepick.guestCart.v1'
const MAX_QUANTITY = 99

export interface GuestLine {
  productId: number
  optionId: number
  /** Last known name, shown when the product can no longer be loaded. */
  productName: string
  quantity: number
  /** The server refused this line at sign-in; the cart page explains it. */
  rejected?: boolean
}

// ---- rules -------------------------------------------------------------------

const clampQuantity = (quantity: number) => Math.max(1, Math.min(MAX_QUANTITY, Math.trunc(quantity) || 1))

export function addLine(lines: GuestLine[], added: Omit<GuestLine, 'rejected'>): GuestLine[] {
  const existing = lines.find((line) => line.optionId === added.optionId)
  const quantity = clampQuantity((existing?.quantity ?? 0) + added.quantity)
  const next: GuestLine = { ...added, quantity }
  return existing ? lines.map((line) => (line === existing ? next : line)) : [...lines, next]
}

export function setLineQuantity(lines: GuestLine[], optionId: number, quantity: number): GuestLine[] {
  return lines.map((line) => (line.optionId === optionId ? { ...line, quantity: clampQuantity(quantity) } : line))
}

/** Guest rows use negative ids, so they can never be mistaken for a member's cart row. */
export const guestItemId = (optionId: number) => -optionId
export const isGuestItemId = (cartItemId: number) => cartItemId < 0

/** Cart in the API's shape; a missing product or option becomes an unavailable row. */
export function toCartResponse(lines: GuestLine[], products: Map<number, ProductDetail | null>): CartResponse {
  const items = lines.map((line): CartItem => {
    const product = products.get(line.productId)
    const option = product?.options.find((candidate) => candidate.optionId === line.optionId)
    const unit = product && option ? product.salePrice + option.optionPrice : 0
    const status = option?.status ?? 'STOPPED'
    return {
      cartItemId: guestItemId(line.optionId),
      productOptionId: line.optionId,
      optionName: option?.optionName ?? '',
      productName: product?.productName ?? line.productName,
      salePrice: unit,
      onSale: status === 'ON_SALE',
      availableQuantity: option?.availableQuantity ?? null,
      quantity: line.quantity,
      lineSubtotal: unit * line.quantity,
      productStatus: status,
      productId: line.productId,
      thumbnailUrl: product?.images.toSorted((a, b) => a.sortOrder - b.sortOrder)[0]?.url ?? null,
    }
  })
  return {
    items,
    totalItemCount: items.reduce((sum, item) => sum + item.quantity, 0),
    totalAmount: items.reduce((sum, item) => sum + item.lineSubtotal, 0),
  }
}

// ---- storage -----------------------------------------------------------------

const isId = (value: unknown) => Number.isSafeInteger(value) && Number(value) > 0

function isGuestLine(value: unknown): value is GuestLine {
  const line = value as GuestLine | null
  return typeof line === 'object' && line !== null && isId(line.productId) && isId(line.optionId)
    && typeof line.productName === 'string' && isId(line.quantity) && line.quantity <= MAX_QUANTITY
}

export function readGuestLines(): GuestLine[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    return Array.isArray(stored) ? stored.filter(isGuestLine) : []
  } catch {
    return []
  }
}

function write(lines: GuestLine[]): void {
  try {
    if (lines.length > 0) localStorage.setItem(STORAGE_KEY, JSON.stringify(lines))
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    throw new Error('이 브라우저에 장바구니를 저장하지 못했습니다. 로그인한 뒤 담아주세요.')
  }
}

export const addGuestLine = (line: Omit<GuestLine, 'rejected'>) => write(addLine(readGuestLines(), line))

export const setGuestQuantity = (optionId: number, quantity: number) =>
  write(setLineQuantity(readGuestLines(), optionId, quantity))

export const removeGuestLine = (optionId: number) =>
  write(readGuestLines().filter((line) => line.optionId !== optionId))

export const guestItemCount = () => readGuestLines().reduce((sum, line) => sum + line.quantity, 0)

/** Keeps a line the server refused, so the shopper can be told about it. */
export const markGuestLineRejected = (line: GuestLine) =>
  write([...readGuestLines().filter((other) => other.optionId !== line.optionId), { ...line, rejected: true }])

export const rejectedGuestLines = () => readGuestLines().filter((line) => line.rejected)

export const discardRejectedGuestLines = () => write(readGuestLines().filter((line) => !line.rejected))

export const clearGuestCart = () => write([])
