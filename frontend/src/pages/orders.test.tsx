import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import OrderDetail from './OrderDetail'
import OrderHistory from './OrderHistory'
import { setAccessToken } from '@/lib/api'
import { byText, click, envelope, errorEnvelope, renderRoute, settle, type Rendered } from '@/testing/render'

const ORDER = {
  id: 1, orderNo: 'O-1', status: 'PAID', totalProductAmount: 50_400, discountAmount: 5040, pointUsedAmount: 1000,
  deliveryFee: 0, finalPaymentAmount: 44_360, createdAt: '2026-12-01T00:00:00Z',
  items: [{ id: 2, productName: '크림', optionName: '기본', unitPrice: 25_200, quantity: 2, totalAmount: 50_400, productId: 3, productOptionId: 4, thumbnailUrl: null }],
  delivery: { recipientName: '샘플', phone: '010-0000-0000', zipcode: '04500', addressMain: '샘플 주소', addressDetail: null },
}
let order: typeof ORDER
let cancelResponse: () => Response
let calls: string[]
let cart: { cartItemId: number; productOptionId: number; quantity: number }[]
let productResponse: () => Response
let couponsFail: boolean
let cartFails: boolean
let view: Rendered | undefined

beforeEach(() => {
  setAccessToken('token')
  order = { ...ORDER }
  calls = []
  cart = []
  couponsFail = false
  cartFails = false
  productResponse = () => envelope({ options: [{ optionId: 4, status: 'ON_SALE' }] })
  sessionStorage.clear()
  cancelResponse = () => { order.status = 'CANCELLED'; return envelope({ status: 'CANCELLED' }) }
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    calls.push(`${init?.method ?? 'GET'} ${url}`)
    if (url === '/api/products/3') return productResponse()
    if (url.startsWith('/api/cart/items/')) { cart[0].quantity = JSON.parse(String(init?.body)).quantity; return envelope(null) }
    if (url === '/api/orders/O-1') return envelope(order)
    if (url === '/api/payments/cancel') return cancelResponse()
    if (url === '/api/me/addresses') return envelope([{ id: 5, isDefault: true, ...ORDER.delivery }])
    if (url === '/api/me/coupons' && order.status !== 'PAID' && couponsFail) return errorEnvelope(503, 'DOWN', '점검')
    if (url === '/api/me/coupons') return envelope([{ id: 10, status: 'ISSUED' }, { id: 11, status: order.status === 'PAID' ? 'USED' : 'ISSUED' }])
    if (url === '/api/cart') return envelope({ items: cart, totalItemCount: 0, totalAmount: 0 })
    if (url === '/api/cart/items' && cartFails) return errorEnvelope(503, 'DOWN', '점검')
    if (url === '/api/cart/items') return envelope({ cartItemId: 1, quantity: 2 })
    if (url.startsWith('/api/orders?')) {
      const query = new URL(url, 'http://x').searchParams
      const page = Number(query.get('page'))
      const total = query.get('status') === 'CANCELLED' ? 0 : 12
      const ids = Array.from({ length: total }, (_, i) => i).slice(page * 10, page * 10 + 10)
      return new Response(JSON.stringify({
        success: true, meta: { page, size: 10, total },
        data: ids.map((i) => ({ id: i, orderNo: `N-${i}`, status: 'PAID', totalProductAmount: 1, finalPaymentAmount: 1000, createdAt: ORDER.createdAt, firstItemName: `상품 ${i}`, itemCount: i + 1, thumbnailUrl: null })),
      }))
    }
    return errorEnvelope(404, 'NOT_FOUND', url)
  }))
})
afterEach(() => { view?.unmount(); vi.unstubAllGlobals(); setAccessToken(null) })

async function open() {
  view = renderRoute(<OrderDetail />, { path: '/orders/:orderNo', route: '/orders/O-1' })
  await settle()
  return view.container
}

describe('OrderDetail', () => {
  it('does not announce an older or unpaid order as completed', async () => {
    order.status = 'PAYMENT_PENDING'
    const page = await open()
    expect(page.textContent).toContain('결제 대기')
    expect(page.textContent).toContain('결제가 끝나지 않은 주문입니다')
    expect(page.textContent).not.toContain('완료되었습니다')
  })

  it('cancels only after confirmation and then shows the cancelled state', async () => {
    const page = await open()
    click(byText(page, 'button', '주문 취소'))
    expect(calls).not.toContain('POST /api/payments/cancel')
    click(byText(page, 'button', '주문 유지'))
    expect(byText(page, 'button', '주문 취소하기')).toBeNull()

    click(byText(page, 'button', '주문 취소'))
    click(byText(page, 'button', '주문 취소하기'))
    await settle()
    expect(page.textContent).toContain('취소된 주문입니다')
    expect(byText(page, 'button', '주문 취소')).toBeNull()
    expect(byText(page, 'button', '다시 담기')).not.toBeNull()
  })

  it('reopens the order form with the same address, coupon and points', async () => {
    const page = await open()
    click(byText(page, 'button', '배송지 고치기'))
    expect(calls).not.toContain('POST /api/payments/cancel')
    click(byText(page, 'button', '취소하고 고치기'))
    await settle(8)
    expect(calls.indexOf('POST /api/payments/cancel')).toBeLessThan(calls.indexOf('POST /api/cart/items'))
    expect(page.textContent).toContain('other route /checkout?items=4')
    expect(JSON.parse(sessionStorage.getItem('lunepick.checkoutDraft.v1')!)).toEqual({
      addressId: 5, couponId: 11, points: '1000', form: { id: 5, values: { ...ORDER.delivery, addressDetail: '', isDefault: true } },
    })
  })

  it('orders the original quantity when the same product is already in the cart', async () => {
    cart = [{ cartItemId: 9, productOptionId: 4, quantity: 1 }]
    const page = await open()
    click(byText(page, 'button', '배송지 고치기'))
    expect(page.textContent).toContain('장바구니에 있는 같은 상품은 이 주문의 수량으로 바뀝니다')
    click(byText(page, 'button', '취소하고 고치기'))
    await settle(8)
    expect(page.textContent).toContain('other route /checkout?items=4')
    expect(cart).toEqual([{ cartItemId: 9, productOptionId: 4, quantity: 2 }])
    expect(calls).not.toContain('POST /api/cart/items')
  })

  it('keeps the paid order when a product could not be ordered again', async () => {
    productResponse = () => errorEnvelope(404, 'PRODUCT_NOT_FOUND', '없음')
    const page = await open()
    click(byText(page, 'button', '배송지 고치기'))
    click(byText(page, 'button', '취소하고 고치기'))
    await settle(8)
    expect(page.querySelector('[role="alert"]')?.textContent).toContain('더 이상 팔지 않는 상품이 있어 다시 주문할 수 없습니다: 크림')
    expect(calls).not.toContain('POST /api/payments/cancel')
  })

  it('still opens the order form when the coupons cannot be read after cancelling', async () => {
    couponsFail = true
    const page = await open()
    click(byText(page, 'button', '배송지 고치기'))
    click(byText(page, 'button', '취소하고 고치기'))
    await settle(8)
    expect(page.textContent).toContain('other route /checkout?items=4')
    expect(JSON.parse(sessionStorage.getItem('lunepick.checkoutDraft.v1')!)).toMatchObject({ addressId: 5, couponId: null, points: '1000' })
  })

  it('explains how to go on when the cart fails after cancelling', async () => {
    cartFails = true
    const page = await open()
    click(byText(page, 'button', '배송지 고치기'))
    click(byText(page, 'button', '취소하고 고치기'))
    await settle(8)
    expect(page.querySelector('[role="alert"]')?.textContent).toContain('상품을 장바구니에 모두 담지 못해')
    expect(JSON.parse(sessionStorage.getItem('lunepick.checkoutDraft.v1')!)).toMatchObject({ addressId: 5, couponId: 11 })
    cartFails = false
    click(byText(page, 'button', '같은 상품 다시 담기'))
    await settle()
    expect(page.textContent).toContain('other route /cart')
  })

  it('keeps the order and shows the reason when the server refuses', async () => {
    cancelResponse = () => errorEnvelope(502, 'PAYMENT_CANCEL_REJECTED', '결제사가 취소를 거절했습니다. 주문은 그대로 유지됩니다.')
    const page = await open()
    click(byText(page, 'button', '주문 취소'))
    click(byText(page, 'button', '주문 취소하기'))
    await settle()
    expect(page.querySelector('[role="alert"]')?.textContent).toContain('결제사가 취소를 거절했습니다')
    expect(page.textContent).toContain('결제 완료')
  })
})

describe('OrderHistory', () => {
  it('keeps earlier orders when loading more', async () => {
    view = renderRoute(<OrderHistory />, { path: '/orders' })
    await settle()
    const rows = () => view!.container.querySelectorAll('ul[aria-label="주문 목록"] > li')
    expect(rows()).toHaveLength(10)
    expect(rows()[1].textContent).toContain('상품 1 외 1개')
    click(byText(view.container, 'button', '주문 더 보기'))
    await settle()
    expect(rows()).toHaveLength(12)
    expect(byText(view.container, 'button', '주문 더 보기')).toBeNull()
  })

  it('filters by a status the backend knows', async () => {
    view = renderRoute(<OrderHistory />, { path: '/orders' })
    await settle()
    click(byText(view.container, 'button', '취소 완료'))
    await settle()
    expect(calls.at(-1)).toBe('GET /api/orders?status=CANCELLED&page=0&size=10')
    expect(view.container.textContent).toContain('취소 완료 상태인 주문이 없습니다')
  })
})
