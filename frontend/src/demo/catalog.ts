// Demo catalog and search: the same shapes and sort rules as the backend's
// catalog and search modules.
import { DEMO_BRANDS, DEMO_CATEGORIES, DEMO_POPULAR_KEYWORDS, DEMO_PRODUCTS, DEMO_STOCK, type DemoProduct } from './fixtures'
import { HttpError, ok, page, type PublicHandler } from './http'
import { PRODUCT_TEXTS } from './productNotes'
import { matchScore } from './searchWords'
import type { DemoState } from './state'

function discountRate(p: DemoProduct): number {
  if (p.basePrice === 0) return 0
  return Math.round(((p.basePrice - p.salePrice) / p.basePrice) * 1000) / 10
}

export function listItem(s: DemoState, p: DemoProduct) {
  return {
    productId: p.id,
    brandName: DEMO_BRANDS[p.brandId]?.name ?? null,
    productName: p.name,
    salePrice: p.salePrice,
    originalPrice: p.basePrice,
    discountRate: discountRate(p),
    thumbnailUrl: p.images[0] ?? null,
    ...ratingOf(s, p.id),
    inStock: p.options.some((o) => availableStock(s, o.id) !== 0),
  }
}

/** What is left of an option after the paid orders; null means unlimited. A cancelled order gives its stock back. */
export function availableStock(s: DemoState, optionId: number): number | null {
  if (!(optionId in DEMO_STOCK)) return null
  const sold = s.orders.filter((order) => order.status === 'PAID').flatMap((order) => order.items)
    .reduce((sum, item) => (item.optionId === optionId ? sum + item.quantity : sum), 0)
  return Math.max(0, DEMO_STOCK[optionId] - sold)
}

function detail(s: DemoState, p: DemoProduct) {
  return {
    ...listItem(s, p),
    brandLogoUrl: null,
    description: p.description,
    options: p.options.map((o) => ({
      optionId: o.id,
      optionName: o.name,
      optionPrice: o.price,
      status: 'ON_SALE',
      availableQuantity: availableStock(s, o.id),
    })),
    images: p.images.map((url, i) => ({ imageId: p.id * 10 + i, url, sortOrder: i + 1, isThumbnail: i === 0 })),
    notes: PRODUCT_TEXTS[p.id].notes,
    categories: DEMO_CATEGORIES.filter((c) => p.categoryIds.includes(c.id)).map((c) => ({
      categoryId: c.id,
      categoryName: c.name,
      categorySlug: c.slug,
    })),
  }
}

function ratingOf(s: DemoState, productId: number): { rating: number; reviewCount: number } {
  const ratings = s.reviews.filter((review) => review.productId === productId).map((review) => review.rating)
  if (ratings.length === 0) return { rating: 0, reviewCount: 0 }
  const average = ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length
  return { rating: Math.round(average * 10) / 10, reviewCount: ratings.length }
}

function sortProducts(s: DemoState, list: DemoProduct[], sort: string | null): DemoProduct[] {
  const copy = [...list]
  switch (sort) {
    case 'PRICE_ASC':
      return copy.sort((a, b) => a.salePrice - b.salePrice)
    case 'PRICE_DESC':
      return copy.sort((a, b) => b.salePrice - a.salePrice)
    case 'POPULAR':
      // Same rule as the backend: the deepest discount first.
      return copy.sort((a, b) => discountRate(b) - discountRate(a) || a.id - b.id)
    case 'RATING':
      return copy.sort((a, b) => {
        const [left, right] = [ratingOf(s, a.id), ratingOf(s, b.id)]
        return right.rating - left.rating || right.reviewCount - left.reviewCount || a.id - b.id
      })
    case 'LATEST':
    case null:
      return copy.sort((a, b) => b.createdOrder - a.createdOrder)
    default:
      return copy.sort((a, b) => a.id - b.id)
  }
}

export function findOption(optionId: number) {
  for (const p of DEMO_PRODUCTS) {
    const o = p.options.find((x) => x.id === optionId)
    if (o) return { product: p, option: o }
  }
  return null
}

export function productOrThrow(id: number): DemoProduct {
  const p = DEMO_PRODUCTS.find((x) => x.id === id)
  if (!p) throw new HttpError(404, 'PRODUCT_NOT_FOUND', '상품을 찾을 수 없습니다.')
  return p
}

export const catalog: PublicHandler = ({ state: s, method, path, query: q }) => {
  let m: RegExpMatchArray | null
  if (method === 'GET' && path === '/categories') {
    return ok({ categories: DEMO_CATEGORIES.map((c) => ({ id: c.id, name: c.name, slug: c.slug, children: [] })) })
  }
  if (method === 'GET' && (m = path.match(/^\/categories\/([^/]+)\/products$/))) {
    const id = Number(m[1])
    if (!Number.isInteger(id)) throw new HttpError(400, 'INVALID_PARAMETER', '잘못된 카테고리입니다.')
    if (!DEMO_CATEGORIES.some((c) => c.id === id)) throw new HttpError(404, 'CATEGORY_NOT_FOUND', '카테고리를 찾을 수 없습니다.')
    const list = DEMO_PRODUCTS.filter((p) => p.categoryIds.includes(id))
    return page(sortProducts(s, list, q.get('sort') ?? 'LATEST').map((p) => listItem(s, p)), q)
  }
  if (method === 'GET' && (path === '/products' || path === '/products/rankings' || path === '/products/best-sellers')) {
    let list = DEMO_PRODUCTS
    const cat = q.get('categoryId')
    const brand = q.get('brandId')
    if (cat) list = list.filter((p) => p.categoryIds.includes(Number(cat)))
    if (brand) list = list.filter((p) => p.brandId === Number(brand))
    const sort = path === '/products' ? q.get('sort') ?? 'LATEST' : 'POPULAR'
    return page(sortProducts(s, list, sort).map((p) => listItem(s, p)), q)
  }
  if (method === 'GET' && (m = path.match(/^\/products\/(\d+)$/))) {
    return ok(detail(s, productOrThrow(Number(m[1]))))
  }

  if (method === 'GET' && path === '/search/products') {
    const kw = q.get('keyword') ?? ''
    const score = (p: DemoProduct) => matchScore(kw, [p.name, p.description, DEMO_BRANDS[p.brandId]?.name ?? ''])
    const cat = q.get('categoryId')
    let list = kw.trim() ? DEMO_PRODUCTS.filter((p) => score(p) > 0) : DEMO_PRODUCTS
    if (cat) list = list.filter((p) => p.categoryIds.includes(Number(cat)))
    const sort = q.get('sort')
    const sorted = sort === 'RELEVANCE' ? [...list].sort((a, b) => score(b) - score(a) || a.id - b.id) : sortProducts(s, list, sort)
    return page(sorted.map((p) => listItem(s, p)), q)
  }
  if (method === 'GET' && path === '/search/autocomplete') {
    const prefix = (q.get('prefix') ?? '').trim()
    const size = Number(q.get('size') ?? 10) || 10
    const suggestions = prefix
      ? DEMO_PRODUCTS.map((p) => p.name).filter((n) => matchScore(prefix, [n]) > 0).slice(0, size)
      : []
    return ok({ suggestions })
  }
  if (method === 'GET' && path === '/search/popular') {
    return ok({ keywords: DEMO_POPULAR_KEYWORDS.map((keyword, i) => ({ keyword, rank: i + 1 })) })
  }
  return undefined
}
