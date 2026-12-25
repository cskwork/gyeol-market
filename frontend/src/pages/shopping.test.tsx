import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import RequireMember from '@/components/RequireMember'
import { setAccessToken } from '@/lib/api'
import { byText, changeValue, click, envelope, errorEnvelope, renderRoute, settle, type Rendered } from '@/testing/render'
import Addresses from './account/Addresses'
import Reviews from './account/Reviews'
import Cart from './Cart'
import Checkout from './Checkout'
import ProductDetail from './ProductDetail'

// Live mode against a small stateful backend stub: what each page sends and shows.
const line = (productOptionId: number, quantity = 1) => ({
  cartItemId: productOptionId + 100, productOptionId, productId: productOptionId, optionName: '기본', productName: `상품 ${productOptionId}`,
  thumbnailUrl: null, salePrice: 10_000, onSale: true, availableQuantity: 5, quantity, lineSubtotal: 10_000 * quantity, productStatus: 'ON_SALE',
})
const address = (id: number, isDefault: boolean) => ({
  id, recipientName: `받는 이 ${id}`, phone: '010-0000-0000', zipcode: '04524', addressMain: '샘플시 예시로 1', addressDetail: null, isDefault,
})
const PRODUCT = {
  productId: 3, productName: '진정 크림', brandName: '더마하랑', description: '설명입니다.', salePrice: 10_000, originalPrice: 12_000,
  discountRate: 16, rating: 0, reviewCount: 0, categories: [], images: [], notes: { specs: [], usage: [], cautions: [] },
  options: [{ optionId: 30, optionName: '기본', optionPrice: 0, status: 'ON_SALE', availableQuantity: 5 }],
}

let cart: ReturnType<typeof line>[]
let addresses: ReturnType<typeof address>[]
let writable: { productId: number; productName: string; thumbnailUrl: null; purchasedAt: string }[]
let reviewResponse: () => Response
let calls: { request: string; body: unknown }[]
let view: Rendered | undefined

beforeEach(() => {
  setAccessToken('token')
  cart = [line(1), line(2), line(3)]
  addresses = [address(1, true), address(2, false)]
  writable = [{ productId: 3, productName: '진정 크림', thumbnailUrl: null, purchasedAt: '2026-12-01T00:00:00Z' }]
  reviewResponse = () => { writable = []; return envelope({ id: 1 }, 201) }
  calls = []
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const request = `${init?.method ?? 'GET'} ${url.replace(/^\/api/, '')}`
    const body = init?.body ? JSON.parse(String(init.body)) : undefined
    if (!request.startsWith('GET')) calls.push({ request, body })
    const id = Number(/\/(\d+)$/.exec(url)?.[1])
    if (request === 'GET /cart') {
      return envelope({ items: cart, totalItemCount: cart.length, totalAmount: cart.reduce((sum, item) => sum + item.lineSubtotal, 0) })
    }
    if (request === 'POST /cart/items') { cart = [...cart, line(body.productOptionId, body.quantity)]; return envelope({ cartItemId: 1 }) }
    if (request.startsWith('DELETE /cart/items/')) { cart = cart.filter((item) => item.cartItemId !== id); return envelope(null) }
    if (request === 'GET /me/addresses') return envelope(addresses)
    if (request.startsWith('PATCH /me/addresses/')) {
      addresses = addresses.map((entry) => ({ ...entry, isDefault: entry.id === id }))
      return envelope(addresses.find((entry) => entry.id === id))
    }
    if (request.startsWith('DELETE /me/addresses/')) { addresses = addresses.filter((entry) => entry.id !== id); return envelope(null) }
    if (request === 'GET /me/summary') return envelope({ pointBalance: 0, usableCouponCount: 0, totalOrderCount: 0, gradeName: 'BRONZE' })
    if (request === 'GET /me/coupons' || request === 'GET /me/reviews') return envelope([])
    if (request === 'GET /me/wishlist') return envelope([])
    if (request === 'GET /me/reviews/writable') return envelope(writable)
    if (request === 'POST /products/3/reviews') return reviewResponse()
    if (request === 'GET /products/3') return envelope(PRODUCT)
    if (request.startsWith('GET /products/3/reviews')) return envelope([])
    return errorEnvelope(404, 'NOT_FOUND', request)
  }))
})

afterEach(() => {
  view?.unmount()
  view = undefined
  vi.unstubAllGlobals()
  setAccessToken(null)
})

async function open(element: React.ReactNode, path: string, route = path): Promise<HTMLElement> {
  view = renderRoute(element, { path, route })
  await settle()
  return view.container
}
const labelled = <T extends Element = HTMLElement>(page: HTMLElement, label: string) => page.querySelector<T>(`[aria-label="${label}"]`)
const boxes = (page: HTMLElement) => [...page.querySelectorAll<HTMLInputElement>('li input[type="checkbox"]')]

describe('Cart', () => {
  it('orders only the chosen lines and prices them', async () => {
    const page = await open(<Cart />, '/cart')
    click(boxes(page)[1])
    const summary = labelled(page, '주문 요약')?.textContent
    expect(summary).toContain('상품 금액20,000원')
    expect(summary).toContain('합계23,000원')
    click(byText(page, 'button', '주문하기 (2개)'))
    await settle()
    expect(page.textContent).toContain('other route /checkout?items=1,3')
  })

  it('cannot order when nothing is chosen', async () => {
    const page = await open(<Cart />, '/cart')
    click(byText(page, 'label', '전체 선택')?.querySelector('input') ?? null)
    expect(boxes(page).every((box) => !box.checked)).toBe(true)
    expect(byText<HTMLButtonElement>(page, 'button', '주문하기')?.disabled).toBe(true)
    expect(byText<HTMLButtonElement>(page, 'button', '선택 삭제')?.disabled).toBe(true)
  })

  it('brings a deleted line back with its quantity', async () => {
    cart = [line(1), line(2, 3)]
    const page = await open(<Cart />, '/cart')
    click(labelled(page, '상품 2 삭제'))
    await settle()
    expect(boxes(page)).toHaveLength(1)
    click(byText(page, 'button', '되돌리기'))
    await settle()
    expect(boxes(page)).toHaveLength(2)
    expect(calls.at(-1)).toEqual({ request: 'POST /cart/items', body: { productOptionId: 2, quantity: 3 } })
    expect(byText(page, 'button', '되돌리기')).toBeNull()
  })

  it('leaves a line that is no longer sold out of the order', async () => {
    cart = [line(1), { ...line(2), onSale: false }]
    const page = await open(<Cart />, '/cart')
    expect(boxes(page).map((box) => box.disabled)).toEqual([false, true])
    click(byText(page, 'button', '주문하기 (1개)'))
    await settle()
    expect(page.textContent).toContain('/checkout?items=1')
  })
})

describe('Checkout selection', () => {
  it('shows only the lines named in the address', async () => {
    const page = await open(<Checkout />, '/checkout', '/checkout?items=2')
    expect(labelled(page, '결제 정보')?.textContent).toContain('총 결제 금액13,000원')
    const lines = page.querySelector('[aria-labelledby="lines-title"] ul')
    expect(lines?.children).toHaveLength(1)
    expect(lines?.textContent).toContain('상품 2')
  })

  it('does not order the rest of the cart when the chosen lines are gone', async () => {
    const page = await open(<Checkout />, '/checkout', '/checkout?items=99')
    expect(page.textContent).toContain('주문할 상품이 없습니다')
  })
})

describe('Buying from the product page', () => {
  const buy = async () => {
    const page = await open(<ProductDetail />, '/products/:id', '/products/3')
    // A single option is chosen already; otherwise choose it.
    if (!page.textContent?.includes('총 상품 금액')) click(byText(page, 'button', '기본'))
    click(byText(page, 'button', '바로 구매'))
    await settle()
    return page
  }

  it('goes straight to paying for this product alone', async () => {
    expect((await buy()).textContent).toContain('other route /checkout?items=30')
  })

  it('shows the cart first when the option was already in it', async () => {
    cart = [line(30, 2)]
    expect((await buy()).textContent).toContain('other route /cart')
  })

  it('does not order twice as many after going back and pressing again', async () => {
    cart = [line(30)]
    expect((await buy()).textContent).toContain('other route /checkout?items=30')
    expect(calls.filter((call) => call.request === 'POST /cart/items')).toEqual([])
  })
})

describe('Address book', () => {
  it('asks before deleting', async () => {
    const page = await open(<Addresses />, '/mypage/addresses')
    click(byText(page, 'li:last-child button', '삭제'))
    expect(calls).toEqual([])
    click(byText(page, 'button', '삭제하기'))
    await settle()
    expect(calls.map((call) => call.request)).toEqual(['DELETE /me/addresses/2'])
    expect(page.textContent).not.toContain('받는 이 2')
  })

  it('moves the default without losing the rest of the address', async () => {
    const page = await open(<Addresses />, '/mypage/addresses')
    click(byText(page, 'button', '기본으로 정하기'))
    await settle()
    expect(calls[0]).toMatchObject({ request: 'PATCH /me/addresses/2', body: { recipientName: '받는 이 2', zipcode: '04524', isDefault: true } })
    expect(page.querySelector('li:last-child')?.textContent).toContain('기본')
  })
})

describe('Reviews', () => {
  const write = async () => {
    const page = await open(<Reviews />, '/mypage/reviews', '/mypage/reviews?write=3')
    click(page.querySelector('input[type="radio"][value="4"]'))
    changeValue(page.querySelector('textarea'), '촉촉하고 향이 약해서 좋았습니다.')
    click(byText(page, 'button', '리뷰 올리기'))
    await settle()
    return page
  }

  it('sends the review and takes the product off the waiting list', async () => {
    const page = await write()
    expect(calls).toEqual([{ request: 'POST /products/3/reviews', body: { rating: 4, title: '', body: '촉촉하고 향이 약해서 좋았습니다.' } }])
    expect(page.querySelector('form')).toBeNull()
  })

  it('keeps the written text when the server refuses', async () => {
    reviewResponse = () => errorEnvelope(409, 'REVIEW_ALREADY_WRITTEN', '이 상품에는 이미 리뷰를 썼습니다.')
    const page = await write()
    expect(page.querySelector('[role="alert"]')?.textContent).toBe('이 상품에는 이미 리뷰를 썼습니다.')
    expect(page.querySelector('textarea')?.value).toContain('촉촉하고')
  })
})

it('sends visitors to sign in instead of showing a member page', async () => {
  setAccessToken(null)
  const page = await open(<RequireMember />, '/orders')
  expect(page.textContent).toContain('other route /login')
})

it('puts the product into the cart once when 바로 구매 is clicked twice in a row', async () => {
  const page = await open(<ProductDetail />, '/products/:id', '/products/3')
  if (!page.textContent?.includes('총 상품 금액')) click(byText(page, 'button', '기본'))
  const buy = byText(page, 'button', '바로 구매')
  click(buy)
  click(buy)
  await settle()
  expect(calls.filter((call) => call.request === 'POST /cart/items')).toHaveLength(1)
})
