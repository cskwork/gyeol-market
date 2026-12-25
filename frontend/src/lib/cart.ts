import { ApiError, apiDelete, apiGet, apiPatch, apiPost, getAccessToken } from './api'
import {
  addGuestLine, guestItemCount, isGuestItemId, markGuestLineRejected, readGuestLines,
  removeGuestLine, setGuestQuantity, toCartResponse,
} from './guestCart'
import { MAX_QUANTITY } from './checkout'
import type { AddToCartRequest, AddToCartResponse, CartResponse, ProductDetail } from './types'

// One cart API for pages: members use /api/cart, visitors use the browser cart.

/** GET /api/cart for members (after moving any visitor lines), the browser cart otherwise. */
export async function fetchCart(signal?: AbortSignal): Promise<CartResponse> {
  if (getAccessToken()) await moveGuestCartToMember()
  // Moving can end the session (expired token), so look again.
  return getAccessToken() ? apiGet<CartResponse>('/cart', signal) : fetchGuestCart(signal)
}

/** Item count for the header; visitors need no product requests for it. */
export async function fetchCartCount(signal?: AbortSignal): Promise<number> {
  return getAccessToken() ? (await fetchCart(signal)).totalItemCount : guestItemCount()
}

export interface AddResult {
  /** What the cart gained; less than asked for when the limit is reached. */
  added: number
  asked: number
  /** Most of this option one cart can hold. */
  limit: number
}

/**
 * Adds up to what the cart can still hold: 99 of one option, or its stock. `available` is the
 * stock shown on the product page; a line already in the cart knows its own.
 */
export async function addToCart(
  request: AddToCartRequest,
  product: { productId: number; productName: string },
  available: number | null = null,
): Promise<AddResult> {
  const line = getAccessToken()
    ? (await fetchCart()).items.find((item) => item.productOptionId === request.productOptionId)
    : undefined
  const inCart = line?.quantity ?? readGuestLines().find((guest) => guest.optionId === request.productOptionId)?.quantity ?? 0
  const limit = Math.min(MAX_QUANTITY, line?.availableQuantity ?? available ?? MAX_QUANTITY)
  const added = Math.max(0, Math.min(request.quantity, limit - inCart))
  const result = { added, asked: request.quantity, limit }
  if (added === 0) return result
  if (getAccessToken()) {
    await apiPost<AddToCartResponse>('/cart/items', { ...request, quantity: added })
  } else {
    addGuestLine({
      productId: product.productId,
      productName: product.productName,
      optionId: request.productOptionId,
      quantity: added,
    })
  }
  return result
}

/** What really happened, for the message after pressing the button. */
export function addedMessage(results: AddResult[]): string {
  const short = results.find(({ added, asked }) => added < asked)
  if (!short) return '장바구니에 담았습니다.'
  const reason = short.limit < MAX_QUANTITY ? `남은 수량이 ${short.limit}개입니다.` : `한 상품은 ${MAX_QUANTITY}개까지 담을 수 있습니다.`
  const added = results.reduce((sum, result) => sum + result.added, 0)
  return added === 0 ? `더 담지 못했습니다. ${reason}` : `${added}개만 담았습니다. ${reason}`
}

export async function updateCartItemQty(cartItemId: number, quantity: number): Promise<void> {
  if (isGuestItemId(cartItemId)) setGuestQuantity(-cartItemId, quantity)
  else await apiPatch<null>(`/cart/items/${cartItemId}`, { quantity })
}

export async function removeCartItem(cartItemId: number): Promise<void> {
  if (isGuestItemId(cartItemId)) removeGuestLine(-cartItemId)
  else await apiDelete<null>(`/cart/items/${cartItemId}`)
}

async function fetchGuestCart(signal?: AbortSignal): Promise<CartResponse> {
  const lines = readGuestLines()
  const ids = [...new Set(lines.map((line) => line.productId))]
  const products = await Promise.all(ids.map((id) => fetchProduct(id, signal)))
  return toCartResponse(lines, new Map(ids.map((id, index) => [id, products[index]])))
}

/** The product, or null when it is no longer sold. */
export async function fetchProduct(id: number, signal?: AbortSignal): Promise<ProductDetail | null> {
  try {
    return await apiGet<ProductDetail>(`/products/${id}`, signal)
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null
    throw error
  }
}

// The header and the page ask for the cart at the same time; both must wait for one move.
let moving: Promise<void> | null = null

function moveGuestCartToMember(): Promise<void> {
  moving ??= moveLines().finally(() => { moving = null })
  return moving
}

async function moveLines(): Promise<void> {
  for (const line of readGuestLines()) {
    if (line.rejected) continue
    // POST /cart/items adds to the quantity, so take the line out first: a reload
    // during the request must not add it a second time.
    removeGuestLine(line.optionId)
    try {
      await apiPost<AddToCartResponse>('/cart/items', { productOptionId: line.optionId, quantity: line.quantity })
    } catch (error) {
      if (isRefusal(error)) {
        markGuestLineRejected(line)
        continue
      }
      // Offline, server error or expired session: keep the rest for the next cart read.
      addGuestLine(line)
      return
    }
  }
}

function isRefusal(error: unknown): boolean {
  return error instanceof ApiError && [400, 404, 409, 422].includes(error.status)
}
