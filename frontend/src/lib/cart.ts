import { ApiError, apiDelete, apiGet, apiPatch, apiPost, getAccessToken } from './api'
import {
  addGuestLine, guestItemCount, isGuestItemId, markGuestLineRejected, readGuestLines,
  removeGuestLine, setGuestQuantity, toCartResponse,
} from './guestCart'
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

export async function addToCart(
  request: AddToCartRequest,
  product: { productId: number; productName: string },
): Promise<void> {
  if (getAccessToken()) {
    await apiPost<AddToCartResponse>('/cart/items', request)
  } else {
    addGuestLine({
      productId: product.productId,
      productName: product.productName,
      optionId: request.productOptionId,
      quantity: request.quantity,
    })
  }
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

async function fetchProduct(id: number, signal?: AbortSignal): Promise<ProductDetail | null> {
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
