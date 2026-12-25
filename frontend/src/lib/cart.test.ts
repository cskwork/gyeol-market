import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearTokens, setAccessToken } from './api'
import { addToCart, addedMessage, fetchCart, fetchCartCount, removeCartItem, updateCartItemQty } from './cart'
import { addLine, readGuestLines, rejectedGuestLines } from './guestCart'
import { reorder } from './useReorder'
import { envelope, errorEnvelope } from '@/testing/render'

vi.mock('./demo', () => ({ IS_DEMO: false }))

const KEY = 'lunepick.guestCart.v1'
const SUN = { productId: 1, productName: '선크림' }
const CREAM = { productId: 3, productName: '크림' }
const detail = (id: number, options: object[]) => ({
  productId: id, productName: `상품 ${id}`, salePrice: 20_000, options,
  images: [{ url: '/second.png', sortOrder: 2 }, { url: '/first.png', sortOrder: 1 }],
})
const option = (optionId: number, over = {}) =>
  ({ optionId, optionName: '기본', optionPrice: 0, status: 'ON_SALE', availableQuantity: null, ...over })

type Handler = (method: string, url: string, body: any) => Response
let requests: string[]
function serve(handler: Handler) {
  requests = []
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    requests.push(`${method} ${url}${init?.body ? ' ' + init.body : ''}`)
    return handler(method, url, init?.body ? JSON.parse(String(init.body)) : undefined)
  }))
}

beforeEach(() => { localStorage.clear(); clearTokens() })
afterEach(() => vi.unstubAllGlobals())

describe('visitor cart', () => {
  it('adds, merges, changes and removes lines without any cart request', async () => {
    serve((_method, url) => envelope(url === '/api/products/1'
      ? detail(1, [option(1), option(2, { optionPrice: 5000 })]) : null))
    await addToCart({ productOptionId: 1, quantity: 2 }, SUN)
    await addToCart({ productOptionId: 2, quantity: 1 }, SUN)
    await addToCart({ productOptionId: 1, quantity: 1 }, SUN)
    expect(await fetchCartCount()).toBe(4)
    expect(requests).toEqual([])

    let cart = await fetchCart()
    expect(requests).toEqual(['GET /api/products/1'])
    expect(cart).toMatchObject({ totalItemCount: 4, totalAmount: 85_000 })
    expect(cart.items[0]).toMatchObject({ quantity: 3, thumbnailUrl: '/first.png', onSale: true })

    await updateCartItemQty(cart.items[0].cartItemId, 5)
    await removeCartItem(cart.items[1].cartItemId)
    cart = await fetchCart()
    expect(cart.items.map((item) => [item.productOptionId, item.quantity])).toEqual([[1, 5]])
  })

  it('keeps a removed product as an unavailable row instead of dropping it', async () => {
    await addToCart({ productOptionId: 4, quantity: 1 }, CREAM)
    serve(() => errorEnvelope(404, 'PRODUCT_NOT_FOUND', '없음'))
    expect((await fetchCart()).items[0]).toMatchObject({ productName: '크림', onSale: false, lineSubtotal: 0 })
  })

  it('caps quantities at 99 and ignores damaged storage', async () => {
    const line = { ...SUN, optionId: 1, quantity: 60 }
    expect(addLine(addLine([], line), line)[0].quantity).toBe(99)
    for (const damaged of ['{', 'null', '{}', '[null,1,{"productId":1}]', '[{"productId":1,"optionId":1,"productName":"a","quantity":1.5}]']) {
      localStorage.setItem(KEY, damaged)
      expect(readGuestLines()).toEqual([])
    }
  })
})

describe('signing in with a visitor cart', () => {
  const CART = { items: [], totalItemCount: 0, totalAmount: 0 }

  it('moves every line exactly once, even when the header and page load together', async () => {
    await addToCart({ productOptionId: 1, quantity: 2 }, SUN)
    await addToCart({ productOptionId: 4, quantity: 1 }, CREAM)
    setAccessToken('member')
    serve((method) => envelope(method === 'POST' ? { cartItemId: 1, quantity: 1 } : CART))
    await Promise.all([fetchCart(), fetchCartCount()])
    expect(requests.filter((r) => r.startsWith('POST'))).toEqual([
      'POST /api/cart/items {"productOptionId":1,"quantity":2}',
      'POST /api/cart/items {"productOptionId":4,"quantity":1}',
    ])
    expect(localStorage.getItem(KEY)).toBeNull()
  })

  it('keeps refused lines for an explanation and does not retry them', async () => {
    await addToCart({ productOptionId: 1, quantity: 2 }, SUN)
    await addToCart({ productOptionId: 4, quantity: 1 }, CREAM)
    setAccessToken('member')
    serve((method, _url, body) => {
      if (method === 'GET') return envelope(CART)
      return body.productOptionId === 1 ? errorEnvelope(404, 'PRODUCT_OPTION_NOT_FOUND', '없음') : envelope({})
    })
    await fetchCart()
    await fetchCart()
    expect(requests.filter((r) => r.startsWith('POST'))).toHaveLength(2)
    expect(rejectedGuestLines()).toEqual([{ ...SUN, optionId: 1, quantity: 2, rejected: true }])
  })

  it('keeps the remaining lines after a server failure and moves them on the next read', async () => {
    await addToCart({ productOptionId: 1, quantity: 2 }, SUN)
    await addToCart({ productOptionId: 4, quantity: 1 }, CREAM)
    setAccessToken('member')
    let down = true
    serve((method) => (method === 'GET' ? envelope(CART) : down ? errorEnvelope(503, 'DOWN', '점검') : envelope({})))
    await fetchCart()
    expect(readGuestLines().map((line) => [line.optionId, line.quantity]).sort()).toEqual([[1, 2], [4, 1]])
    down = false
    await fetchCart()
    expect(readGuestLines()).toEqual([])
  })

  it('returns to the visitor cart when the session has expired', async () => {
    await addToCart({ productOptionId: 1, quantity: 2 }, SUN)
    setAccessToken('expired')
    localStorage.setItem('olive.refreshToken', 'expired')
    serve((_method, url) => (url === '/api/products/1'
      ? envelope(detail(1, [option(1)])) : errorEnvelope(401, 'INVALID_TOKEN', '만료')))
    expect((await fetchCart()).items).toHaveLength(1)
  })
})

describe('the most one cart can hold', () => {
  it('adds only what still fits and says so', async () => {
    const first = await addToCart({ productOptionId: 1, quantity: 98 }, SUN)
    expect(addedMessage([first])).toBe('장바구니에 담았습니다.')
    const second = await addToCart({ productOptionId: 1, quantity: 98 }, SUN)
    expect(addedMessage([second])).toBe('1개만 담았습니다. 한 상품은 99개까지 담을 수 있습니다.')
    const third = await addToCart({ productOptionId: 1, quantity: 1 }, SUN)
    expect(addedMessage([third])).toBe('더 담지 못했습니다. 한 상품은 99개까지 담을 수 있습니다.')
    expect(readGuestLines()[0].quantity).toBe(99)
    expect(await addToCart({ productOptionId: 4, quantity: 5 }, CREAM, 3)).toEqual({ added: 3, asked: 5, limit: 3 })
  })

  it('reads a member cart first and sends nothing when it is full', async () => {
    setAccessToken('member')
    serve(() => envelope({ items: [{ productOptionId: 1, quantity: 99, availableQuantity: null }] }))
    expect((await addToCart({ productOptionId: 1, quantity: 2 }, SUN)).added).toBe(0)
    expect(requests).toEqual(['GET /api/cart'])
  })
})

describe('reorder', () => {
  it('skips products that are no longer sold and stops on other failures', async () => {
    setAccessToken('member')
    const item = { id: 1, optionName: '기본', unitPrice: 1, quantity: 2, totalAmount: 2, productId: 1 }
    serve((method, _url, body) => (method === 'GET' ? envelope({ items: [] }) : body.productOptionId === 2 ? errorEnvelope(404, 'X', '없음') : envelope({})))
    expect(await reorder([
      { ...item, productName: '가', productOptionId: 1 },
      { ...item, productName: '나', productOptionId: 2 },
      { ...item, productName: '다', productOptionId: null },
    ])).toEqual({ added: 1, unavailable: ['나', '다'], short: [] })
    serve(() => envelope({ items: [{ productOptionId: 1, quantity: 98, availableQuantity: null }] }))
    expect(await reorder([{ ...item, productName: '가', productOptionId: 1 }]))
      .toEqual({ added: 1, unavailable: [], short: [{ added: 1, asked: 2, limit: 99 }] })
    serve(() => errorEnvelope(500, 'X', '오류'))
    await expect(reorder([{ ...item, productName: '가', productOptionId: 1 }])).rejects.toThrow('오류')
  })
})
