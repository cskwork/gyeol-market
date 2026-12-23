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
let view: Rendered | undefined

beforeEach(() => {
  setAccessToken('token')
  order = { ...ORDER }
  calls = []
  cancelResponse = () => { order.status = 'CANCELLED'; return envelope({ status: 'CANCELLED' }) }
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    calls.push(`${init?.method ?? 'GET'} ${url}`)
    if (url === '/api/orders/O-1') return envelope(order)
    if (url === '/api/payments/cancel') return cancelResponse()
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
    click(byText(view.container, 'button', '주문 취소'))
    await settle()
    expect(calls.at(-1)).toBe('GET /api/orders?status=CANCELLED&page=0&size=10')
    expect(view.container.textContent).toContain('주문 취소 상태인 주문이 없습니다')
  })
})
