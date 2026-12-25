// Demo checkout, mock payment, cancellation and order history.
import { availableStock, findOption } from './catalog'
import { DEFAULT_SHIPPING_FEE, DEMO_COUPONS, DEMO_PRODUCTS, FREE_SHIPPING_THRESHOLD } from './fixtures'
import { HttpError, ok, page, type MemberHandler, type Result } from './http'
import { nextId, type DemoMember, type DemoOrder, type DemoOrderItem, type DemoState } from './state'

function couponDiscount(couponId: number, subtotal: number): number {
  const c = DEMO_COUPONS.find((x) => x.couponId === couponId)
  if (!c) return 0
  if (c.discountType === 'FIXED_AMOUNT') return c.discountValue
  if (c.discountType === 'PERCENTAGE') return (subtotal * c.discountValue) / 100
  return 0 // Shipping coupons waive the delivery fee below, rather than product price.
}

/** Orders saved before optionId existed are matched by their product and option names. */
function orderedOption(item: DemoOrderItem) {
  if (item.optionId !== undefined) return findOption(item.optionId)
  const product = DEMO_PRODUCTS.find((p) => p.name === item.productName)
  const option = product?.options.find((o) => o.name === item.optionName)
  return product && option ? { product, option } : null
}

function orderItemView(stored: DemoOrderItem) {
  const { optionId: _stored, ...item } = stored
  const found = orderedOption(stored)
  return {
    ...item,
    productId: found?.product.id ?? null,
    productOptionId: found?.option.id ?? null,
    thumbnailUrl: found?.product.images[0] ?? null,
  }
}

function orderListView(o: DemoOrder) {
  const first = orderItemView(o.items[0])
  return {
    id: o.id,
    orderNo: o.orderNo,
    status: o.status,
    totalProductAmount: o.totalProductAmount,
    finalPaymentAmount: o.finalPaymentAmount,
    createdAt: o.createdAt,
    firstItemName: first.productName,
    itemCount: o.items.length,
    thumbnailUrl: first.thumbnailUrl,
  }
}

function orderDetailView(o: DemoOrder) {
  return {
    id: o.id,
    orderNo: o.orderNo,
    status: o.status,
    totalProductAmount: o.totalProductAmount,
    discountAmount: o.discountAmount,
    pointUsedAmount: o.pointUsedAmount,
    deliveryFee: o.deliveryFee,
    finalPaymentAmount: o.finalPaymentAmount,
    items: o.items.map(orderItemView),
    delivery: o.delivery,
    createdAt: o.createdAt,
  }
}

function createOrder(s: DemoState, m: DemoMember, body: Record<string, unknown>, idemKey: string | null): Result {
  if (!idemKey) throw new HttpError(400, 'IDEMPOTENCY_KEY_REQUIRED', 'Idempotency-Key 헤더가 필요합니다.')
  const replay = s.orders.find((o) => o.memberId === m.id && o.idempotencyKey === idemKey)
  if (replay) {
    return ok({ orderNo: replay.orderNo, paymentKey: replay.paymentKey, amount: replay.finalPaymentAmount, pgCheckoutPayload: null })
  }

  const reqItems = (body.items as { productOptionId: number; quantity: number }[] | undefined) ?? []
  if (reqItems.length === 0) throw new HttpError(400, 'VALIDATION_FAILED', '주문 상품이 없습니다.')
  const address = (s.addresses[m.id] ?? []).find((a) => a.id === body.deliveryAddressId)
  if (!address) throw new HttpError(404, 'ADDRESS_NOT_FOUND', '배송지를 찾을 수 없습니다.')

  const items: DemoOrderItem[] = reqItems.map((ri) => {
    if (!Number.isInteger(ri.quantity) || ri.quantity < 1 || ri.quantity > 99) {
      throw new HttpError(400, 'VALIDATION_FAILED', '수량은 1~99개까지 가능합니다.')
    }
    const found = findOption(ri.productOptionId)
    if (!found) throw new HttpError(404, 'PRODUCT_NOT_FOUND', '상품을 찾을 수 없습니다.')
    if (ri.quantity > (availableStock(s, ri.productOptionId) ?? Infinity)) throw new HttpError(409, 'INSUFFICIENT_STOCK', '상품 재고가 부족합니다.')
    const unit = found.product.salePrice + found.option.price
    return { id: nextId(s), productName: found.product.name, optionName: found.option.name, unitPrice: unit, quantity: ri.quantity, totalAmount: unit * ri.quantity, optionId: found.option.id }
  })
  const subtotal = items.reduce((n, i) => n + i.totalAmount, 0)

  let discount = 0
  let memberCouponId: number | null = null
  let freeShipping = false
  if (body.couponId != null) {
    const mc = (s.coupons[m.id] ?? []).find((c) => c.id === body.couponId)
    if (!mc || mc.status !== 'ISSUED' || new Date(mc.expiresAt).getTime() <= Date.now()) throw new HttpError(400, 'COUPON_INVALID', '사용할 수 없는 쿠폰입니다.')
    const coupon = DEMO_COUPONS.find((c) => c.couponId === mc.couponId)!
    if (subtotal < coupon.minOrderAmount) throw new HttpError(400, 'COUPON_INVALID', '쿠폰 최소 주문 금액을 충족하지 않습니다.')
    discount = couponDiscount(coupon.couponId, subtotal)
    memberCouponId = mc.id
    freeShipping = coupon.discountType === 'FREE_SHIPPING'
  }

  const points = Number(body.usePointAmount ?? 0)
  if (!Number.isInteger(points) || points < 0 || points > m.points) throw new HttpError(400, 'INSUFFICIENT_POINTS', '보유 포인트 범위 안에서 정수로 입력해주세요.')

  // Same rule as OrderPricingCalculator: fee below threshold, total floored at 0, HALF_UP to won.
  const shipping = !freeShipping && subtotal < FREE_SHIPPING_THRESHOLD ? DEFAULT_SHIPPING_FEE : 0
  if (points > subtotal - discount + shipping) throw new HttpError(400, 'INSUFFICIENT_POINTS', '포인트는 주문금액을 초과할 수 없습니다.')
  const total = Math.round(Math.max(0, subtotal - discount - points + shipping))

  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}` // local date, like the UI
  const order: DemoOrder = {
    id: nextId(s),
    orderNo: `${stamp}-DEMO-${String(s.seq).padStart(5, '0')}`,
    memberId: m.id,
    status: 'PAYMENT_PENDING',
    totalProductAmount: subtotal,
    discountAmount: Math.round(discount),
    pointUsedAmount: points,
    deliveryFee: shipping,
    finalPaymentAmount: total,
    items,
    delivery: {
      recipientName: address.recipientName,
      phone: address.phone,
      zipcode: address.zipcode,
      addressMain: address.addressMain,
      addressDetail: address.addressDetail,
    },
    createdAt: now.toISOString(),
    paymentKey: nextId(s),
    idempotencyKey: idemKey,
    memberCouponId,
    cartItemIds: (s.carts[m.id] ?? [])
      .filter((l) => reqItems.some((ri) => ri.productOptionId === l.optionId))
      .map((l) => l.cartItemId),
  }
  s.orders.push(order)
  return ok({ orderNo: order.orderNo, paymentKey: order.paymentKey, amount: total, pgCheckoutPayload: null })
}

function confirmPayment(s: DemoState, m: DemoMember, body: Record<string, unknown>): Result {
  const o = s.orders.find((x) => x.memberId === m.id && x.orderNo === body.orderNo)
  if (!o) throw new HttpError(404, 'ORDER_NOT_FOUND', '주문을 찾을 수 없습니다.')
  if (String(o.paymentKey) !== String(body.paymentKey) || Number(body.amount) !== o.finalPaymentAmount) {
    throw new HttpError(422, 'PAYMENT_AMOUNT_MISMATCH', '결제 금액이 주문 금액과 일치하지 않습니다.')
  }
  if (o.status === 'CANCELLED') throw new HttpError(409, 'INVALID_ORDER_STATE', '주문 상태를 확인해주세요.')
  if (o.status !== 'PAID') {
    o.status = 'PAID'
    m.points -= o.pointUsedAmount
    const mc = (s.coupons[m.id] ?? []).find((c) => c.id === o.memberCouponId)
    if (mc) mc.status = 'USED'
    s.carts[m.id] = (s.carts[m.id] ?? []).filter((l) => !o.cartItemIds.includes(l.cartItemId))
  }
  return ok({ orderId: o.id, orderNo: o.orderNo, status: o.status, paymentKey: String(o.paymentKey) })
}

function cancelOrder(s: DemoState, m: DemoMember, body: Record<string, unknown>): Result {
  const o = s.orders.find((x) => x.memberId === m.id && x.orderNo === body.orderNo)
  if (!o) throw new HttpError(404, 'ORDER_NOT_FOUND', '주문을 찾을 수 없습니다.')
  if (o.status === 'PAID') {
    m.points += o.pointUsedAmount
    const coupon = (s.coupons[m.id] ?? []).find((c) => c.id === o.memberCouponId)
    if (coupon) coupon.status = 'ISSUED'
  }
  o.status = 'CANCELLED'
  return ok({ orderId: o.id, orderNo: o.orderNo, status: o.status, paymentKey: String(o.paymentKey) })
}

/** Paid products with their latest order time, the latest first (PurchaseApi). */
export function purchases(s: DemoState, memberId: number): { productId: number; purchasedAt: string }[] {
  const latest = new Map<number, string>()
  for (const order of s.orders) {
    if (order.memberId !== memberId || order.status !== 'PAID') continue
    for (const item of order.items) {
      const id = orderedOption(item)?.product.id
      if (id !== undefined && order.createdAt > (latest.get(id) ?? '')) latest.set(id, order.createdAt)
    }
  }
  return [...latest]
    .map(([productId, purchasedAt]) => ({ productId, purchasedAt }))
    .sort((a, b) => b.purchasedAt.localeCompare(a.purchasedAt) || a.productId - b.productId)
}

export const orders: MemberHandler = ({ state: s, method, path, query: q, body, headers }, me) => {
  if (method === 'POST' && path === '/orders') return createOrder(s, me, body, headers.get('Idempotency-Key'))
  if (method === 'POST' && path === '/payments/confirm') return confirmPayment(s, me, body)
  if (method === 'POST' && path === '/payments/cancel') return cancelOrder(s, me, body)
  if (method === 'GET' && path === '/orders') {
    const status = q.get('status')
    const list = s.orders
      .filter((o) => o.memberId === me.id && (!status || o.status === status))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(orderListView)
    return page(list, q, 10)
  }
  const seg = path.split('/').filter(Boolean)
  if (method === 'GET' && seg[0] === 'orders' && seg.length === 2) {
    const o = s.orders.find((x) => x.memberId === me.id && x.orderNo === decodeURIComponent(seg[1]))
    if (!o) throw new HttpError(404, 'ORDER_NOT_FOUND', '주문을 찾을 수 없습니다.')
    return ok(orderDetailView(o))
  }
  return undefined
}
