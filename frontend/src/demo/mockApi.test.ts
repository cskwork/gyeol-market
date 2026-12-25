import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { demoFetch, resetDemoState } from './mockApi'
import { PRODUCT_TEXTS } from './productNotes'
import { FILLER, SAME_MEANING } from './searchWords'
import { DEMO_ACCOUNT, DEMO_BRANDS, DEMO_CATEGORIES, DEMO_PRODUCTS } from './fixtures'

type Envelope<T = any> = { success: boolean; data?: T; meta?: { page: number; size: number; total: number }; error?: { code: string } }

async function call<T = any>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  const res = await demoFetch(`/api${path}`, {
    method,
    headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  return { status: res.status, env: (await res.json()) as Envelope<T> }
}

async function login(): Promise<Record<string, string>> {
  const { env } = await call('POST', '/auth/login', { email: DEMO_ACCOUNT.email, password: DEMO_ACCOUNT.password })
  return { Authorization: `Bearer ${env.data.accessToken}` }
}

beforeEach(() => resetDemoState())

describe('demo fixtures stay in sync with the Flyway seed', () => {
  const migration = (name: string) =>
    readFileSync(resolve(process.cwd(), '../src/main/resources/db/migration', name), 'utf8')

  const seed = migration('V2__catalog_seed.sql')
  const notes = migration('V21__product_notes.sql') + migration('V22__skin_notes.sql')
  const values = (table: string) => {
    const match = seed.match(new RegExp(`INSERT INTO ${table} \\([^;]+?VALUES([\\s\\S]+?);`))
    expect(match, `seed table ${table}`).not.toBeNull()
    return match![1]
  }

  it('has every seeded product with the same prices and catalog fields', () => {
    const rows = [...values('product').matchAll(/\((\d+), (\d+), '([^']+)', '([^']+)', (\d+), (\d+), (\d+)\)/g)]
    expect(rows).toHaveLength(13)
    // V21 replaced the seeded one-line descriptions.
    const descriptions = new Map([...notes.matchAll(/^    \((\d+), '([^']+)'\)/gm)].map(([, id, text]) => [Number(id), text]))
    expect(descriptions.size).toBe(13)
    for (const [, id, brandId, name, , base, sale, createdOrder] of rows) {
      const p = DEMO_PRODUCTS.find((x) => x.id === Number(id))
      expect(p, name).toBeDefined()
      expect(p).toMatchObject({ brandId: Number(brandId), name, description: descriptions.get(Number(id)), basePrice: Number(base), salePrice: Number(sale), createdOrder: Number(createdOrder) })
      const categories = [...values('product_category').matchAll(/\((\d+), (\d+)\)/g)]
        .filter(([, productId]) => Number(productId) === p!.id).map(([, , categoryId]) => Number(categoryId))
      expect(p!.categoryIds).toEqual(categories)
      const options = [...values('product_option').matchAll(/\((\d+), (\d+), '([^']+)', (\d+), 'ON_SALE', NULL, (\d+)\)/g)]
        .filter(([, , productId]) => Number(productId) === p!.id)
        .map(([, optionId, , optionName, price]) => ({ id: Number(optionId), name: optionName, price: Number(price) }))
      expect(p!.options).toEqual(options)
    }
  })

  it('has the same buying information as the product_note rows', () => {
    const rows = [...notes.matchAll(/\((\d+), '(SPEC|USAGE|CAUTION)', (\d+), (?:NULL|'([^']+)'), '([^']+)'\)/g)]
      .toSorted((a, b) => Number(a[3]) - Number(b[3]))
    expect(rows.length).toBeGreaterThan(60)
    const bodies = (id: number, kind: string) => rows.filter((row) => Number(row[1]) === id && row[2] === kind).map((row) => row[5])
    for (const { id } of DEMO_PRODUCTS) {
      const specs = rows.filter((row) => Number(row[1]) === id && row[2] === 'SPEC').map((row) => ({ label: row[4], body: row[5] }))
      expect(PRODUCT_TEXTS[id].notes).toEqual({ specs, usage: bodies(id, 'USAGE'), cautions: bodies(id, 'CAUTION') })
    }
  })

  it('uses the same seeded image paths, order and thumbnails', () => {
    const rows = [...values('product_image').matchAll(/\((\d+), (\d+), '(\/images\/products\/[^']+)', (\d+), (true|false)\)/g)]
    expect(rows).toHaveLength(15)
    for (const p of DEMO_PRODUCTS) {
      const images = rows.filter(([, , productId]) => Number(productId) === p.id)
        .sort((a, b) => Number(a[4]) - Number(b[4]))
      expect(p.images, p.name).toEqual(images.map((row) => row[3]))
      expect(images.map((row) => row[5])).toEqual(p.images.map((_, i) => String(i === 0)))
    }
  })

  it('uses the seeded fictional brand names, slugs and root categories', () => {
    const brands = [...values('brand').matchAll(/\((\d+), '([^']+)', '([^']+)', NULL\)/g)]
    expect(brands).toHaveLength(Object.keys(DEMO_BRANDS).length)
    for (const [, id, name, slug] of brands) expect(DEMO_BRANDS[Number(id)]).toEqual({ name, slug })
    const categories = [...values('category').matchAll(/\((\d+), NULL, '([^']+)', '([^']+)', \d+\)/g)]
      .map(([, id, name, slug]) => ({ id: Number(id), name, slug }))
    expect(DEMO_CATEGORIES).toEqual(categories)
  })

  it('ships an image file for every product image path', () => {
    for (const url of DEMO_PRODUCTS.flatMap((p) => p.images)) {
      expect(existsSync(resolve(process.cwd(), '../src/main/resources/static', url.slice(1))), url).toBe(true)
    }
  })
})

describe('demo mock API', () => {
  it('serves the category tree and category listings with page meta', async () => {
    const tree = await call('GET', '/categories')
    expect(tree.env.data.categories.map((c: { name: string }) => c.name)).toEqual(['스킨케어', '메이크업', '헤어/바디'])

    const list = await call('GET', '/categories/2/products?sort=PRICE_ASC&page=0&size=20')
    expect(list.env.meta?.total).toBe(4) // 3 makeup items + the sunscreen mapped to every category
    const prices = list.env.data.map((p: { salePrice: number }) => p.salePrice)
    expect(prices).toEqual([...prices].sort((a, b) => a - b))

    expect((await call('GET', '/categories/99/products')).status).toBe(404)
  })

  it('searches by keyword', async () => {
    const { env } = await call('GET', '/search/products?keyword=' + encodeURIComponent('선크림'))
    expect(env.data.map((p: { productName: string }) => p.productName)).toEqual(['키즈 매일 선크림 SPF50+ PA++++'])
  })

  it.each([
    ['핸드크림 세트', [12]], ['세트 핸드크림', [12]], ['핸드크림세트', [12]], ['딸 선물', [12]], ['딸 핸드크림', [12]], ['선물', [12]],
    ['세안제', [5]], ['순한 세안제', [5]], ['민감성', [3, 5]], ['민감성 피부', [3, 5]], ['밍 시카', [3]], ['팩', [6]], ['constructor', []], ['없는상품', []],
  ])('finds products for the everyday words %s', async (keyword, ids) => {
    const { env } = await call('GET', `/search/products?sort=RELEVANCE&keyword=${encodeURIComponent(keyword)}`)
    expect(env.data.map((p: { productId: number }) => p.productId)).toEqual(ids)
  })

  it('knows the same everyday words as the backend', () => {
    const java = readFileSync(resolve(process.cwd(), '../src/main/java/io/github/cskwork/lunepick/search/internal/domain/SearchWords.java'), 'utf8')
    const strings = (text: string) => [...text.matchAll(/"([^"]+)"/g)].map((match) => match[1])
    const entries = [...java.matchAll(/Map\.entry\("([^"]+)", List\.of\(([^)]*)\)\)/g)].map((match) => [match[1], strings(match[2])])
    expect(Object.fromEntries(entries)).toEqual(SAME_MEANING)
    expect(strings(java.match(/FILLER =\s*Set\.of\(([^)]*)\)/)![1])).toEqual(FILLER)
  })

  it('sells an option only as long as it is in stock and gives it back when cancelled', async () => {
    const auth = await login()
    const stock = async () => (await call('GET', '/products/8')).env.data
    const listed = async (id: number) => (await call('GET', '/products')).env.data.find((p: { productId: number }) => p.productId === id).inStock
    expect((await stock()).options[0].availableQuantity).toBe(3)
    expect([await listed(8), await listed(11), await listed(3)]).toEqual([true, false, true])

    const addr = await call('POST', '/me/addresses', { recipientName: '샘플', phone: '010-0000-0000', zipcode: '04524', addressMain: '샘플 주소', isDefault: true }, auth)
    const order = (quantity: number, key: string) =>
      call('POST', '/orders', { items: [{ productOptionId: 9, quantity }], deliveryAddressId: addr.env.data.id }, { ...auth, 'Idempotency-Key': key })
    expect((await order(4, 'too-many')).env.error?.code).toBe('INSUFFICIENT_STOCK')
    const { orderNo, paymentKey, amount } = (await order(3, 'all')).env.data
    await call('POST', '/payments/confirm', { orderNo, paymentKey: String(paymentKey), amount }, auth)
    expect((await stock()).inStock).toBe(false)
    expect((await order(1, 'late')).status).toBe(409)
    await call('POST', '/payments/cancel', { orderNo }, auth)
    expect((await stock()).options[0].availableQuantity).toBe(3)
  })

  it('rejects member endpoints without a token', async () => {
    const { status, env } = await call('GET', '/cart')
    expect(status).toBe(401)
    expect(env.error?.code).toBe('UNAUTHORIZED')
  })

  it('persists local mutations before a navigation can end the delayed response', async () => {
    const auth = await login()
    const pending = call('POST', '/me/wishlist', { productId: 3 }, auth)
    // A reload can terminate the old JavaScript context before its response
    // timer finishes. The next document must already have the committed data.
    const stored = JSON.parse(localStorage.getItem('demo.state.v1')!)
    expect(stored.wishlist[1]).toEqual([{ wishlistId: expect.any(Number), productId: 3 }])
    const afterReload = await call('GET', '/me/wishlist', undefined, auth)
    expect(afterReload.env.data.map((item: { productId: number }) => item.productId)).toEqual([3])
    expect((await pending).status).toBe(200)
  })

  it('runs cart -> order -> payment with coupon, points, and idempotent replay', async () => {
    const auth = await login()
    await call('POST', '/cart/items', { productOptionId: 4, quantity: 2 }, auth) // 카밍 시카 진정 크림 25,200 x2
    const cart = await call('GET', '/cart', undefined, auth)
    expect(cart.env.data.totalAmount).toBe(50400)

    const addr = await call('POST', '/me/addresses', { recipientName: '홍길동', phone: '010-0000-0000', zipcode: '04524', addressMain: '서울시 중구', isDefault: true }, auth)
    const coupons = await call('GET', '/me/coupons', undefined, auth)
    const pct = coupons.env.data.find((c: { discountType: string }) => c.discountType === 'PERCENTAGE')

    const orderBody = { items: [{ productOptionId: 4, quantity: 2 }], deliveryAddressId: addr.env.data.id, couponId: pct.id, usePointAmount: 1000 }
    const created = await call('POST', '/orders', orderBody, { ...auth, 'Idempotency-Key': 'k-1' })
    // 50,400 - 10% (5,040) - 1,000 points, free shipping over 30,000
    expect(created.env.data.amount).toBe(44360)

    const replay = await call('POST', '/orders', orderBody, { ...auth, 'Idempotency-Key': 'k-1' })
    expect(replay.env.data.orderNo).toBe(created.env.data.orderNo)

    const mismatch = await call('POST', '/payments/confirm', { orderNo: created.env.data.orderNo, paymentKey: String(created.env.data.paymentKey), amount: 1 }, auth)
    expect(mismatch.status).toBe(422)

    const paid = await call('POST', '/payments/confirm', { orderNo: created.env.data.orderNo, paymentKey: String(created.env.data.paymentKey), amount: 44360 }, auth)
    expect(paid.env.data.status).toBe('PAID')

    expect((await call('GET', '/cart', undefined, auth)).env.data.items).toHaveLength(0)
    const summary = await call('GET', '/me/summary', undefined, auth)
    expect(summary.env.data).toMatchObject({ pointBalance: 4000, usableCouponCount: 2, totalOrderCount: 1 })
    const detail = await call('GET', `/orders/${created.env.data.orderNo}`, undefined, auth)
    expect(detail.env.data).toMatchObject({ status: 'PAID', discountAmount: 5040, deliveryFee: 0, finalPaymentAmount: 44360 })
  })

  it('charges shipping below the free-shipping threshold and enforces coupon minimums', async () => {
    const auth = await login()
    const addr = await call('POST', '/me/addresses', { recipientName: '홍길동', phone: '010-0000-0000', zipcode: '04524', addressMain: 'x', isDefault: true }, auth)
    const coupons = await call('GET', '/me/coupons', undefined, auth)
    const pct = coupons.env.data.find((c: { discountType: string }) => c.discountType === 'PERCENTAGE')
    const items = [{ productOptionId: 13, quantity: 1 }] // 핸드크림 8,900

    const below = await call('POST', '/orders', { items, deliveryAddressId: addr.env.data.id, couponId: pct.id }, { ...auth, 'Idempotency-Key': 'a' })
    expect(below.status).toBe(400)

    const plain = await call('POST', '/orders', { items, deliveryAddressId: addr.env.data.id }, { ...auth, 'Idempotency-Key': 'b' })
    expect(plain.env.data.amount).toBe(8900 + 3000)
  })

  it('rejects blank or malformed addresses, then saves normalized input', async () => {
    const auth = await login()
    const address = { recipientName: ' 샘플 회원 ', phone: '01012345678', zipcode: ' 04524 ', addressMain: ' 서울시 중구 ', isDefault: true }
    expect((await call('POST', '/me/addresses', { ...address, recipientName: '   ' }, auth)).status).toBe(400)
    expect((await call('POST', '/me/addresses', { ...address, phone: '123' }, auth)).status).toBe(400)
    expect((await call('POST', '/me/addresses', { ...address, zipcode: 'abc' }, auth)).status).toBe(400)
    expect((await call('POST', '/me/addresses', { ...address, addressMain: 'x'.repeat(256) }, auth)).status).toBe(400)
    expect((await call('GET', '/me/addresses', undefined, auth)).env.data).toHaveLength(0)
    const saved = await call('POST', '/me/addresses', address, auth)
    expect(saved.status).toBe(201)
    expect(saved.env.data).toMatchObject({ recipientName: '샘플 회원', phone: '010-1234-5678', zipcode: '04524', addressMain: '서울시 중구' })
  })

  it('waives demo shipping with a qualifying coupon and records points separately', async () => {
    const auth = await login()
    const addr = await call('POST', '/me/addresses', { recipientName: '샘플 회원', phone: '010-0000-0000', zipcode: '04524', addressMain: '샘플 주소', isDefault: true }, auth)
    const coupons = await call('GET', '/me/coupons', undefined, auth)
    const coupon = coupons.env.data.find((item: { discountType: string }) => item.discountType === 'FREE_SHIPPING')
    const body = { items: [{ productOptionId: 1, quantity: 1 }], deliveryAddressId: addr.env.data.id, couponId: coupon.id, usePointAmount: 500 }
    const created = await call('POST', '/orders', body, { ...auth, 'Idempotency-Key': 'free-shipping' })
    expect(created.env.data.amount).toBe(19500)
    const detail = await call('GET', `/orders/${created.env.data.orderNo}`, undefined, auth)
    expect(detail.env.data).toMatchObject({ totalProductAmount: 20000, deliveryFee: 0, discountAmount: 0, pointUsedAmount: 500, finalPaymentAmount: 19500 })
    await call('POST', '/payments/confirm', { orderNo: created.env.data.orderNo, paymentKey: String(created.env.data.paymentKey), amount: 19500 }, auth)
    expect((await call('GET', '/me/summary', undefined, auth)).env.data.pointBalance).toBe(4500)
    expect((await call('POST', '/orders', body, { ...auth, 'Idempotency-Key': 'used-shipping' })).status).toBe(400)
  })

  it('cancels a paid order once, returns its points and coupon, and refuses to pay it again', async () => {
    const auth = await login()
    const addr = await call('POST', '/me/addresses', { recipientName: '샘플 회원', phone: '010-0000-0000', zipcode: '04524', addressMain: '샘플 주소', isDefault: true }, auth)
    const coupons = await call('GET', '/me/coupons', undefined, auth)
    const body = { items: [{ productOptionId: 4, quantity: 2 }], deliveryAddressId: addr.env.data.id, couponId: coupons.env.data[0].id, usePointAmount: 700 }
    const { orderNo, paymentKey, amount } = (await call('POST', '/orders', body, { ...auth, 'Idempotency-Key': 'cancel' })).env.data
    const payment = { orderNo, paymentKey: String(paymentKey), amount }
    await call('POST', '/payments/confirm', payment, auth)
    expect((await call('GET', '/me/summary', undefined, auth)).env.data).toMatchObject({ pointBalance: 4300, usableCouponCount: 2 })

    for (let i = 0; i < 2; i++) {
      expect((await call('POST', '/payments/cancel', { orderNo }, auth)).env.data.status).toBe('CANCELLED')
    }
    expect((await call('GET', '/me/summary', undefined, auth)).env.data).toMatchObject({ pointBalance: 5000, usableCouponCount: 3 })
    expect((await call('POST', '/payments/confirm', payment, auth)).env.error?.code).toBe('INVALID_ORDER_STATE')
    expect((await call('GET', '/orders?status=CANCELLED', undefined, auth)).env.data).toHaveLength(1)

    const stranger = await call('POST', '/auth/login', { email: 'other@example.com', password: 'other1234' })
    const denied = await call('POST', '/payments/cancel', { orderNo }, { Authorization: `Bearer ${stranger.env.data.accessToken}` })
    expect(denied.status).toBe(404)
  })

  it('shows product links and images for orders saved before option ids were stored', async () => {
    const auth = await login()
    const state = JSON.parse(localStorage.getItem('demo.state.v1')!)
    const item = { id: 9, productName: '키즈 매일 선크림 SPF50+ PA++++', optionName: '100ml', unitPrice: 25000, quantity: 1, totalAmount: 25000 }
    state.orders = [{
      id: 8, orderNo: 'OLD-1', memberId: 1, status: 'PAID', totalProductAmount: 25000, discountAmount: 0, pointUsedAmount: 0,
      deliveryFee: 3000, finalPaymentAmount: 28000, items: [item, { ...item, id: 10, productName: '사라진 상품' }],
      delivery: { recipientName: '샘플', phone: '010-0000-0000', zipcode: '1', addressMain: 'x', addressDetail: null },
      createdAt: '2026-11-01T00:00:00.000Z', paymentKey: 7, idempotencyKey: 'old', memberCouponId: null, cartItemIds: [],
    }]
    localStorage.setItem('demo.state.v1', JSON.stringify(state))
    const detail = await call('GET', '/orders/OLD-1', undefined, auth)
    expect(detail.env.data.items[0]).toMatchObject({ productId: 1, productOptionId: 2, thumbnailUrl: expect.stringMatching(/^\/images/) })
    expect(detail.env.data.items[1]).toMatchObject({ productId: null, productOptionId: null, thumbnailUrl: null })
    expect((await call('GET', '/orders', undefined, auth)).env.data[0]).toMatchObject({ firstItemName: item.productName, itemCount: 2 })
  })

  it('rejects invalid quantities and points without creating an order', async () => {
    const auth = await login()
    const addr = await call('POST', '/me/addresses', { recipientName: '샘플 회원', phone: '010-0000-0000', zipcode: '04524', addressMain: '샘플 주소', isDefault: true }, auth)
    for (const quantity of [0, -1, 1.5, 100]) {
      expect((await call('POST', '/orders', { items: [{ productOptionId: 1, quantity }], deliveryAddressId: addr.env.data.id }, { ...auth, 'Idempotency-Key': `quantity-${quantity}` })).status).toBe(400)
    }
    for (const usePointAmount of [-1, 0.5, 5001]) {
      expect((await call('POST', '/orders', { items: [{ productOptionId: 1, quantity: 1 }], deliveryAddressId: addr.env.data.id, usePointAmount }, { ...auth, 'Idempotency-Key': `points-${usePointAmount}` })).status).toBe(400)
    }
    expect((await call('GET', '/orders', undefined, auth)).env.data).toHaveLength(0)
  })

  async function buy(auth: Record<string, string>, optionId: number, key: string) {
    const addr = await call('POST', '/me/addresses', { recipientName: '샘플', phone: '010-0000-0000', zipcode: '04524', addressMain: '샘플 주소', isDefault: false }, auth)
    const { orderNo, paymentKey, amount } = (await call('POST', '/orders', { items: [{ productOptionId: optionId, quantity: 1 }], deliveryAddressId: addr.env.data.id }, { ...auth, 'Idempotency-Key': key })).env.data
    await call('POST', '/payments/confirm', { orderNo, paymentKey: String(paymentKey), amount }, auth)
    return orderNo as string
  }

  it('takes one review per paid product and updates ratings and the rating sort', async () => {
    const auth = await login()
    const review = { rating: 4, title: ' ', body: '  산뜻하고 흡수가 빨라요.  ' }
    expect((await call('POST', '/products/3/reviews', review, auth)).env.error?.code).toBe('REVIEW_NOT_ALLOWED')
    const orderNo = await buy(auth, 4, 'review')
    expect((await call('GET', '/me/reviews/writable', undefined, auth)).env.data).toMatchObject([{ productId: 3 }])
    expect((await call('POST', '/products/3/reviews', { ...review, body: '짧아요' }, auth)).status).toBe(400)

    const saved = await call('POST', '/products/3/reviews', review, auth)
    expect(saved.env.data).toMatchObject({ productId: 3, rating: 4, title: null, body: '산뜻하고 흡수가 빨라요.' })
    expect((await call('POST', '/products/3/reviews', review, auth)).env.error?.code).toBe('REVIEW_ALREADY_WRITTEN')
    expect((await call('GET', '/me/reviews/writable', undefined, auth)).env.data).toHaveLength(0)
    expect((await call('GET', '/products/3')).env.data).toMatchObject({ rating: 4, reviewCount: 1 })
    expect((await call('GET', '/products?sort=RATING')).env.data[0].productId).toBe(3)
    expect((await call('GET', '/products/3/reviews')).env.data[0]).toMatchObject({ rating: 4, authorName: '데**' })

    // Cancelling keeps the review, like the backend; a stranger cannot touch it.
    await call('POST', '/payments/cancel', { orderNo }, auth)
    const id = saved.env.data.id
    const other = await call('POST', '/auth/login', { email: 'other@example.com', password: 'other1234' })
    expect((await call('DELETE', `/me/reviews/${id}`, undefined, { Authorization: `Bearer ${other.env.data.accessToken}` })).status).toBe(404)
    expect((await call('PATCH', `/me/reviews/${id}`, { ...review, rating: 2 }, auth)).env.data.rating).toBe(2)
    expect((await call('DELETE', `/me/reviews/${id}`, undefined, auth)).status).toBe(200)
    expect((await call('GET', '/products/3')).env.data).toMatchObject({ rating: 0, reviewCount: 0 })
  })

  it('edits and removes addresses while one stays the default', async () => {
    const auth = await login()
    const address = { recipientName: '샘플', phone: '010-0000-0000', zipcode: '04524', addressMain: '샘플 주소', isDefault: false }
    const [a, b] = [await call('POST', '/me/addresses', address, auth), await call('POST', '/me/addresses', address, auth)].map((r) => r.env.data.id)
    const defaults = async () => (await call('GET', '/me/addresses', undefined, auth)).env.data.filter((x: any) => x.isDefault).map((x: any) => x.id)
    expect((await call('PATCH', `/me/addresses/${a}`, address, auth)).env.data.isDefault).toBe(true)
    expect((await call('PATCH', `/me/addresses/${b}`, { ...address, phone: '1' }, auth)).status).toBe(400)
    await call('PATCH', `/me/addresses/${b}`, { ...address, addressDetail: '101호', isDefault: true }, auth)
    expect(await defaults()).toEqual([b])
    await call('DELETE', `/me/addresses/${b}`, undefined, auth)
    expect(await defaults()).toEqual([a])
    expect((await call('DELETE', `/me/addresses/${b}`, undefined, auth)).status).toBe(404)
  })

  it.each(['{}', 'null', '[]', '"x"', '{"members":5,"orders":null,"carts":[]}', 'broken'])(
    'survives damaged or older saved data: %s', async (raw) => {
      localStorage.setItem('demo.state.v1', raw)
      const auth = await login()
      expect((await call('GET', '/me/reviews', undefined, auth)).env.data).toEqual([])
      expect((await call('GET', '/cart', undefined, auth)).env.data.items).toEqual([])
      expect((await call('GET', '/orders', undefined, auth)).env.data).toEqual([])
    },
  )

  it('keeps the member, orders and cart of data saved before reviews existed', async () => {
    const auth = await login()
    await call('POST', '/cart/items', { productOptionId: 4, quantity: 2 }, auth)
    const orderNo = await buy(auth, 5, 'old')
    const state = JSON.parse(localStorage.getItem('demo.state.v1')!)
    delete state.reviews
    localStorage.setItem('demo.state.v1', JSON.stringify(state))
    expect((await call('GET', '/cart', undefined, auth)).env.data.totalItemCount).toBe(2)
    expect((await call('GET', '/orders', undefined, auth)).env.data[0].orderNo).toBe(orderNo)
    expect((await call('GET', '/me/reviews/writable', undefined, auth)).env.data).toHaveLength(1)
  })
})
