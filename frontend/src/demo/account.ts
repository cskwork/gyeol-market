// Demo member pages: summary, coupons, wishlist and address book.
import { addressError, normalizeAddress } from '../lib/address'
import { listItem, productOrThrow } from './catalog'
import { DEMO_COUPONS } from './fixtures'
import { created, HttpError, ok, page, type MemberHandler } from './http'
import { nextId, type DemoAddress } from './state'

export const account: MemberHandler = ({ state: s, method, path, query: q, body }, me) => {
  let m: RegExpMatchArray | null
  if (method === 'GET' && path === '/me/coupons') {
    return ok((s.coupons[me.id] ?? []).map((mc) => {
      const c = DEMO_COUPONS.find((x) => x.couponId === mc.couponId)!
      return { ...mc, couponName: c.couponName, discountType: c.discountType, discountValue: c.discountValue, minOrderAmount: c.minOrderAmount }
    }))
  }
  if (method === 'GET' && path === '/me/summary') {
    return ok({
      pointBalance: me.points,
      usableCouponCount: (s.coupons[me.id] ?? []).filter((c) => c.status === 'ISSUED' && Date.parse(c.expiresAt) > Date.now()).length,
      totalOrderCount: s.orders.filter((o) => o.memberId === me.id && o.status === 'PAID').length,
      gradeName: 'BRONZE',
      name: me.name,
    })
  }
  if (path === '/me/wishlist') {
    const list = (s.wishlist[me.id] ??= [])
    if (method === 'GET') {
      return page(list.map((w) => {
        const p = productOrThrow(w.productId)
        const li = listItem(s, p)
        return { wishlistId: w.wishlistId, productId: p.id, productName: p.name, brandName: li.brandName, thumbnailUrl: li.thumbnailUrl, salePrice: li.salePrice, originalPrice: li.originalPrice, discountRate: li.discountRate }
      }), q)
    }
    if (method === 'POST') {
      const productId = Number(body.productId)
      productOrThrow(productId)
      if (!list.some((w) => w.productId === productId)) list.unshift({ wishlistId: nextId(s), productId })
      return ok(null)
    }
  }
  if (method === 'DELETE' && (m = path.match(/^\/me\/wishlist\/(\d+)$/))) {
    s.wishlist[me.id] = (s.wishlist[me.id] ?? []).filter((w) => w.productId !== Number(m![1]))
    return ok(null)
  }
  return undefined
}

export const addresses: MemberHandler = ({ state: s, method, path, body }, me) => {
  const list = (s.addresses[me.id] ??= [])
  if (path === '/me/addresses') {
    if (method === 'GET') return ok(list)
    if (method !== 'POST') return undefined
    const address: DemoAddress = { id: nextId(s), ...addressInput(body), isDefault: Boolean(body.isDefault) || list.length === 0 }
    if (address.isDefault) list.forEach((other) => { other.isDefault = false })
    list.push(address)
    return created(address)
  }

  const id = path.match(/^\/me\/addresses\/(\d+)$/)?.[1]
  if (!id) return undefined
  const address = list.find((candidate) => candidate.id === Number(id))
  if (!address) throw new HttpError(404, 'ADDRESS_NOT_FOUND', '배송지를 찾을 수 없습니다.')
  if (method === 'PATCH') {
    Object.assign(address, addressInput(body))
    // The default only moves to another address; clearing it here has no effect.
    if (body.isDefault) list.forEach((other) => { other.isDefault = other === address })
    return ok(address)
  }
  if (method === 'DELETE') {
    const rest = list.filter((other) => other !== address)
    if (address.isDefault && rest.length > 0) rest.reduce((a, b) => (a.id < b.id ? a : b)).isDefault = true
    s.addresses[me.id] = rest
    return ok(null)
  }
  return undefined
}

function addressInput(body: Record<string, unknown>): Omit<DemoAddress, 'id' | 'isDefault'> {
  const { isDefault: _ignored, addressDetail, ...input } = normalizeAddress({
    recipientName: String(body.recipientName ?? ''),
    phone: String(body.phone ?? ''),
    zipcode: String(body.zipcode ?? ''),
    addressMain: String(body.addressMain ?? ''),
    addressDetail: String(body.addressDetail ?? ''),
    isDefault: false,
  })
  const invalid = addressError({ ...input, addressDetail, isDefault: false })
  if (invalid) throw new HttpError(400, 'VALIDATION_FAILED', invalid.message)
  return { ...input, addressDetail: addressDetail ?? null }
}
