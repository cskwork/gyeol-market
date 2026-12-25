import { addToCart, fetchCart, fetchProduct, updateCartItemQty } from './cart'
import { checkoutPath } from './checkout'
import { writeCheckoutDraft, type CheckoutDraft } from './checkoutDraft'
import { getMyCoupons } from './mypage'
import { cancelOrder, fetchAddresses } from './orders'
import type { CartItem, OrderDetail, OrderItemResponse } from './types'

/** Cart lines of the ordered products whose quantity becomes the ordered one. */
export const linesToReset = (items: OrderItemResponse[], cart: CartItem[]) =>
  cart.filter((line) => items.some((item) => item.productOptionId === line.productOptionId && item.quantity !== line.quantity))

/** A paid order must not be given up when it could not be ordered again. */
async function requireStillSold(items: OrderItemResponse[]): Promise<void> {
  await Promise.all(items.map(async ({ productId, productOptionId, productName }) => {
    const product = productId ? await fetchProduct(productId) : null
    const status = product?.options.find((option) => option.optionId === productOptionId)?.status
    // Sold out is fine: this order holds the stock it gives back.
    if (status !== 'ON_SALE' && status !== 'SOLD_OUT') {
      throw new Error(`더 이상 팔지 않는 상품이 있어 다시 주문할 수 없습니다: ${productName}. 주문은 그대로 유지됩니다.`)
    }
  }))
}

/**
 * A placed order keeps its address, so correcting one means ordering again: cancels the order and
 * fills the order form with the same products, address, coupon and points. Returns where to go, or null when the
 * order is cancelled but the cart could not be filled.
 */
export async function reopenOrder(order: OrderDetail): Promise<string | null> {
  const [coupons, addresses, cart] = await Promise.all([getMyCoupons(), fetchAddresses(), fetchCart(), requireStillSold(order.items)])
  await cancelOrder(order.orderNo)

  const { delivery } = order
  const saved = addresses.find((address) =>
    address.recipientName === delivery.recipientName && address.phone === delivery.phone && address.zipcode === delivery.zipcode
    && address.addressMain === delivery.addressMain && (address.addressDetail ?? null) === (delivery.addressDetail ?? null))
  const draft: CheckoutDraft = {
    addressId: saved?.id ?? null,
    couponId: null,
    points: order.pointUsedAmount > 0 ? String(order.pointUsedAmount) : '',
    form: {
      id: saved?.id ?? null,
      values: { ...delivery, addressDetail: delivery.addressDetail ?? '', isDefault: saved?.isDefault ?? false },
    },
  }
  // The order is gone now, so the form is kept before anything else can fail.
  writeCheckoutDraft(draft)

  // Exactly the ordered quantity, also when the same product is already in the cart.
  let filled = true
  try {
    for (const { productId, productOptionId, productName, quantity } of order.items) {
      if (!productId || !productOptionId) continue
      const line = cart.items.find((item) => item.productOptionId === productOptionId)
      if (!line) await addToCart({ productOptionId, quantity }, { productId, productName })
      else if (line.quantity !== quantity) await updateCartItemQty(line.cartItemId, quantity)
    }
  } catch {
    filled = false
  }

  // The order does not name its coupon; it is the one the cancellation gave back.
  const returned = (await getMyCoupons().catch(() => [])).find((coupon) =>
    coupon.status === 'ISSUED' && coupons.some((before) => before.id === coupon.id && before.status !== 'ISSUED'))
  if (returned) writeCheckoutDraft({ ...draft, couponId: returned.id })
  return filled ? checkoutPath(order.items.flatMap((item) => item.productOptionId ?? [])) : null
}
