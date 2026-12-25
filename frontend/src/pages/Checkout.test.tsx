import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Checkout from './Checkout'
import { setAccessToken } from '@/lib/api'
import { claimCheckoutDraft, EMPTY_DRAFT, readCheckoutDraft } from '@/lib/checkoutDraft'
import { insufficientPointsMessage } from '@/lib/orders'
import { byText, changeValue, click, envelope, errorEnvelope, renderRoute, settle, type Rendered } from '@/testing/render'

// Live mode (IS_DEMO is false under Vitest): the page talks to a stubbed backend.
const CART = {
  items: [{
    cartItemId: 1, productOptionId: 7, optionName: '기본', productName: '티트리 카밍 트러블 세럼 30ml',
    salePrice: 16800, onSale: true, availableQuantity: null, quantity: 1, lineSubtotal: 16800, productStatus: 'ON_SALE',
  }],
  totalItemCount: 1,
  totalAmount: 16800,
}
const COUPONS = [
  { id: 11, couponId: 1, couponName: '신규 회원 무료배송', discountType: 'FREE_SHIPPING', discountValue: 0, minOrderAmount: null, expiresAt: null, status: 'ISSUED', issuedAt: null },
  { id: 12, couponId: 2, couponName: '신규 회원 3000원 쿠폰', discountType: 'FIXED_AMOUNT', discountValue: 3000, minOrderAmount: 10000, expiresAt: null, status: 'ISSUED', issuedAt: null },
]
const ADDRESS = { id: 5, recipientName: '홍길동', phone: '010-0000-0000', zipcode: '06236', addressMain: '서울특별시 강남구 테헤란로 1', addressDetail: null, isDefault: true }

let orderResponse: () => Response
let orderBodies: unknown[]
let addresses: typeof ADDRESS[]
let savedAddresses: { request: string; body: any }[]

beforeEach(() => {
  setAccessToken('token')
  orderBodies = []
  addresses = [ADDRESS]
  savedAddresses = []
  sessionStorage.clear()
  orderResponse = () => errorEnvelope(500, 'INTERNAL', 'unexpected')
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    if (method === 'GET' && url === '/api/cart') return envelope(CART)
    if (method === 'GET' && url === '/api/me/addresses') return envelope(addresses)
    if (url.startsWith('/api/me/addresses')) {
      const body = JSON.parse(String(init?.body))
      savedAddresses.push({ request: `${method} ${url}`, body })
      if (method === 'PATCH' && !addresses.some((other) => url.endsWith(`/${other.id}`))) return errorEnvelope(404, 'ADDRESS_NOT_FOUND', '배송지를 찾을 수 없습니다.')
      const saved = { ...ADDRESS, ...body, id: Number(/\d+$/.exec(url)?.[0] ?? 6) }
      addresses = [...addresses.filter((other) => other.id !== saved.id), saved]
      return envelope(saved)
    }
    if (method === 'GET' && url === '/api/me/summary') return envelope({ pointBalance: 5000, usableCouponCount: 2, totalOrderCount: 0, gradeName: 'BRONZE' })
    if (method === 'GET' && url === '/api/me/coupons') return envelope(COUPONS)
    if (method === 'POST' && url === '/api/orders') {
      orderBodies.push(JSON.parse(String(init?.body)))
      return orderResponse()
    }
    return errorEnvelope(404, 'NOT_FOUND', url)
  }))
})

let view: Rendered | undefined
afterEach(() => {
  view?.unmount()
  vi.unstubAllGlobals()
  setAccessToken(null)
})

const summaryText = (v: Rendered) =>
  (v.container.querySelector('aside[aria-label="결제 정보"]')?.textContent ?? '').replace(/\s+/g, ' ')

async function openCheckout(): Promise<Rendered> {
  const v = renderRoute(<Checkout />, { path: '/checkout' })
  await settle()
  expect(v.container.querySelector('aside[aria-label="결제 정보"]')).not.toBeNull()
  return v
}

describe('Checkout coupons', () => {
  it('lets a FREE_SHIPPING coupon be used and shows the waived fee as a coupon discount', async () => {
    view = await openCheckout()
    expect(summaryText(view)).toContain('배송비3,000원')
    expect(summaryText(view)).toContain('총 결제 금액19,800원')

    click(byText(view.container, 'button', '쿠폰 선택'))
    const freeShipping = byText<HTMLButtonElement>(view.container, 'ul[aria-label="쿠폰 선택"] button', '신규 회원 무료배송')
    expect(freeShipping?.disabled).toBe(false)
    expect(freeShipping?.textContent).not.toContain('사용할 수 없습니다')
    click(freeShipping)

    const text = summaryText(view)
    expect(text).toContain('배송비3,000원')
    expect(text).toContain('쿠폰 할인-3,000원')
    expect(text).toContain('총 결제 금액16,800원')
    expect(text).not.toContain('할인없음')

    // The order request carries the coupon so the server waives shipping too.
    orderResponse = () => errorEnvelope(400, 'COUPON_INVALID', '사용할 수 없는 쿠폰입니다.')
    click(byText(view.container, 'aside button', '결제하기'))
    await settle()
    expect(orderBodies).toEqual([expect.objectContaining({ couponId: 11 })])
  })

  it('keeps amount coupons working as before', async () => {
    view = await openCheckout()
    click(byText(view.container, 'button', '쿠폰 선택'))
    click(byText(view.container, 'ul[aria-label="쿠폰 선택"] button', '신규 회원 3000원 쿠폰'))
    expect(summaryText(view)).toContain('쿠폰 할인-3,000원')
    expect(summaryText(view)).toContain('총 결제 금액16,800원')
  })
})

const field = (v: Rendered, label: string) => {
  const target = byText<HTMLLabelElement>(v.container, 'label', label)
  return v.container.querySelector<HTMLInputElement>(`#${CSS.escape(target?.htmlFor ?? '')}`)
}

describe('Checkout address', () => {
  it('keeps the typed address, the coupon and the points when the shopper leaves and returns', async () => {
    addresses = []
    view = await openCheckout()
    changeValue(field(view, '받는 사람'), '박샘플')
    changeValue(field(view, '우편번호'), '04524')
    click(byText(view.container, 'button', '쿠폰 선택'))
    click(byText(view.container, 'ul[aria-label="쿠폰 선택"] button', '신규 회원 3000원 쿠폰'))
    changeValue(view.container.querySelector<HTMLInputElement>('input[aria-label="사용할 포인트 금액"]'), '1000')
    view.unmount()

    view = await openCheckout()
    expect(field(view, '받는 사람')?.value).toBe('박샘플')
    expect(field(view, '우편번호')?.value).toBe('04524')
    expect(summaryText(view)).toContain('총 결제 금액15,800원')
  })

  it('saves the first address with the order, once, even when the order fails', async () => {
    addresses = []
    view = await openCheckout()
    const order = () => byText(view!.container, 'aside button', '결제하기')
    click(order())
    expect(view.container.querySelector('[role="alert"]')?.textContent).toBe('받는 사람 이름을 입력해주세요.')
    changeValue(field(view, '받는 사람'), '박샘플')
    changeValue(field(view, '휴대전화'), '01000000000')
    changeValue(field(view, '우편번호'), 'abc')
    changeValue(field(view, '주소'), '샘플시 예시로 1')
    click(order())
    expect(view.container.querySelector('[role="alert"]')?.textContent).toBe('우편번호는 숫자 5자리로 입력해주세요.')
    expect(savedAddresses).toEqual([])

    changeValue(field(view, '우편번호'), '04524')
    const button = order()
    click(button)
    click(button)
    await settle()
    expect(savedAddresses).toHaveLength(1)
    expect(orderBodies).toEqual([expect.objectContaining({ deliveryAddressId: 6 })])
    click(order())
    await settle()
    expect(savedAddresses).toHaveLength(1)
    expect(orderBodies).toHaveLength(2)
  })

  it('opens an older address with a bad postcode for correction instead of ordering to it', async () => {
    addresses = [{ ...ADDRESS, zipcode: 'abc' }]
    view = await openCheckout()
    click(byText(view.container, 'aside button', '결제하기'))
    await settle()
    expect(orderBodies).toEqual([])
    expect(view.container.querySelector('[role="alert"]')?.textContent).toContain('숫자 5자리')
    changeValue(field(view, '우편번호'), '06236')
    click(byText(view.container, 'aside button', '결제하기'))
    await settle()
    expect(savedAddresses[0]).toMatchObject({ request: 'PATCH /api/me/addresses/5', body: { zipcode: '06236' } })
    expect(orderBodies).toEqual([expect.objectContaining({ deliveryAddressId: 5 })])
  })

  const correcting = (id: number) => sessionStorage.setItem('lunepick.checkoutDraft.v1', JSON.stringify({
    addressId: id, couponId: null, points: '',
    form: { id, values: { recipientName: '박샘플', phone: '010-0000-0000', zipcode: '04524', addressMain: '샘플시 예시로 1', addressDetail: '', isDefault: false } },
  }))

  it.each([['no address', []], ['another address', [ADDRESS]]])('orders to an address deleted while it was being corrected, with %s left', async (_, left) => {
    addresses = left
    correcting(77)
    view = await openCheckout()
    expect(field(view, '받는 사람')?.value).toBe('박샘플')
    click(byText(view.container, 'aside button', '결제하기'))
    await settle()
    expect(savedAddresses).toEqual([{ request: 'POST /api/me/addresses', body: expect.objectContaining({ zipcode: '04524' }) }])
    expect(orderBodies).toEqual([expect.objectContaining({ deliveryAddressId: 6 })])
  })

  it('can order again after the address was deleted in another tab', async () => {
    correcting(5)
    view = await openCheckout()
    addresses = []
    click(byText(view.container, 'aside button', '결제하기'))
    await settle()
    expect(view.container.textContent).toContain('배송지를 찾을 수 없습니다')
    expect(field(view, '받는 사람')?.value).toBe('박샘플')
    click(byText(view.container, 'aside button', '결제하기'))
    await settle()
    expect(orderBodies).toEqual([expect.objectContaining({ deliveryAddressId: 6 })])
  })

  it('keeps the draft for the member who signs in again, not for someone else', () => {
    claimCheckoutDraft('a@example.com')
    correcting(5)
    claimCheckoutDraft('A@example.com ')
    expect(readCheckoutDraft().form?.values.recipientName).toBe('박샘플')
    claimCheckoutDraft('b@example.com')
    expect(readCheckoutDraft()).toEqual(EMPTY_DRAFT)
  })

  it('tells when the chosen coupon no longer fits, and ignores damaged drafts', async () => {
    sessionStorage.setItem('lunepick.checkoutDraft.v1', JSON.stringify({ couponId: 99, points: '5x', form: { values: 3 } }))
    view = await openCheckout()
    expect(view.container.textContent).toContain('골랐던 쿠폰은 이 주문에 쓸 수 없어 뺐습니다')
    view.unmount()
    sessionStorage.setItem('lunepick.checkoutDraft.v1', '{')
    view = await openCheckout()
    expect(summaryText(view)).toContain('총 결제 금액19,800원')
  })
})

describe('Checkout points errors', () => {
  it('explains a server-side INSUFFICIENT_POINTS for an in-range integer as a balance shortfall', async () => {
    view = await openCheckout()
    changeValue(view.container.querySelector<HTMLInputElement>('input[aria-label="사용할 포인트 금액"]'), '5000')
    expect(view.container.querySelector('#point-error')).toBeNull()

    // Another tab spent the points meanwhile; the server rejects with its generic message.
    orderResponse = () => errorEnvelope(400, 'INSUFFICIENT_POINTS', '보유 포인트 범위 안에서 정수로 입력해주세요.')
    click(byText(view.container, 'aside button', '결제하기'))
    await settle()

    const alert = byText(view.container, '[role="alert"]', '포인트')
    expect(alert?.textContent).toBe('보유 포인트가 부족합니다. 보유 포인트를 확인한 뒤 다시 입력해주세요.')
    expect(view.container.textContent).not.toContain('정수로 입력')
  })

  it('shows the balance limit inline before ordering', async () => {
    view = await openCheckout()
    changeValue(view.container.querySelector<HTMLInputElement>('input[aria-label="사용할 포인트 금액"]'), '6000')
    expect(view.container.querySelector('#point-error')?.textContent).toBe('보유 포인트(5,000원)를 초과할 수 없습니다.')
  })
})

describe('insufficientPointsMessage', () => {
  it('names the actual cause', () => {
    expect(insufficientPointsMessage(5000, 19800)).toBe('보유 포인트가 부족합니다. 보유 포인트를 확인한 뒤 다시 입력해주세요.')
    expect(insufficientPointsMessage(20000, 19800)).toBe('포인트는 주문금액을 초과할 수 없습니다.')
    expect(insufficientPointsMessage(10.5, 19800)).toBe('포인트는 0 이상의 정수로 입력해주세요.')
    expect(insufficientPointsMessage(-1, 19800)).toBe('포인트는 0 이상의 정수로 입력해주세요.')
  })
})
