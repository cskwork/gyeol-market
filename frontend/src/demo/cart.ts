// Demo member cart.
import { availableStock, findOption } from './catalog'
import { created, HttpError, ok, type MemberHandler } from './http'
import { nextId, type DemoState } from './state'

function cartView(s: DemoState, memberId: number) {
  const items = (s.carts[memberId] ?? []).flatMap((line) => {
    const found = findOption(line.optionId)
    if (!found) return []
    const unit = found.product.salePrice + found.option.price
    return [{
      cartItemId: line.cartItemId,
      productOptionId: line.optionId,
      optionName: found.option.name,
      productName: found.product.name,
      salePrice: unit,
      onSale: true,
      availableQuantity: availableStock(s, line.optionId),
      quantity: line.quantity,
      lineSubtotal: unit * line.quantity,
      productStatus: 'ON_SALE',
      productId: found.product.id,
      thumbnailUrl: found.product.images[0] ?? null,
    }]
  })
  return {
    items,
    totalItemCount: items.reduce((n, i) => n + i.quantity, 0),
    totalAmount: items.reduce((n, i) => n + i.lineSubtotal, 0),
  }
}

export const cart: MemberHandler = ({ state: s, method, path, body }, me) => {
  let m: RegExpMatchArray | null
  if (method === 'POST' && path === '/cart/merge') return ok({ mergedItemCount: 0 })
  if (method === 'GET' && path === '/cart') return ok(cartView(s, me.id))
  if (method === 'POST' && path === '/cart/items') {
    const optionId = Number(body.productOptionId)
    const qty = Number(body.quantity)
    if (!findOption(optionId)) throw new HttpError(404, 'PRODUCT_OPTION_NOT_FOUND', '상품 옵션을 찾을 수 없습니다.')
    if (!Number.isInteger(qty) || qty < 1 || qty > 99) throw new HttpError(400, 'VALIDATION_FAILED', '수량은 1~99개까지 담을 수 있습니다.')
    const cart = (s.carts[me.id] ??= [])
    const line = cart.find((l) => l.optionId === optionId)
    if (line) line.quantity = Math.min(99, line.quantity + qty)
    else cart.push({ cartItemId: nextId(s), optionId, quantity: qty })
    const saved = cart.find((l) => l.optionId === optionId)!
    return created({ cartItemId: saved.cartItemId, quantity: saved.quantity })
  }
  if ((m = path.match(/^\/cart\/items\/(\d+)$/))) {
    const cart = s.carts[me.id] ?? []
    const line = cart.find((l) => l.cartItemId === Number(m![1]))
    if (!line) throw new HttpError(404, 'CART_ITEM_NOT_FOUND', '장바구니 상품을 찾을 수 없습니다.')
    if (method === 'PATCH') {
      const qty = Number(body.quantity)
      if (!Number.isInteger(qty) || qty < 1 || qty > 99) throw new HttpError(400, 'VALIDATION_FAILED', '수량은 1~99개까지 가능합니다.')
      line.quantity = qty
      return ok(null)
    }
    if (method === 'DELETE') {
      s.carts[me.id] = cart.filter((l) => l !== line)
      return ok(null)
    }
  }
  return undefined
}
