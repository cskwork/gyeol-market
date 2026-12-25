import type { CartItem } from './types'

// Which cart lines an order covers. The choice travels in the address
// (/checkout?items=4,7), so it survives signing in and reloading.

export const MAX_QUANTITY = 99

/** Why a line cannot be ordered as it is, or null when it can. */
export function lineProblem(item: CartItem): string | null {
  if (!item.onSale) return '지금은 살 수 없는 상품입니다.'
  if (item.availableQuantity === 0) return '품절된 상품입니다.'
  if (item.availableQuantity !== null && item.quantity > item.availableQuantity) {
    return `남은 수량이 ${item.availableQuantity}개입니다. 수량을 줄여주세요.`
  }
  return null
}

export const maxQuantity = (item: CartItem) => Math.min(MAX_QUANTITY, item.availableQuantity ?? MAX_QUANTITY)

export const amountOf = (items: CartItem[]) => items.reduce((sum, item) => sum + item.lineSubtotal, 0)

export const countOf = (items: CartItem[]) => items.reduce((sum, item) => sum + item.quantity, 0)

export function checkoutPath(optionIds: number[]): string {
  return `/checkout?items=${optionIds.join(',')}`
}

/** The lines named in `param`; without it, the whole cart. */
export function orderLines(items: CartItem[], param: string | null): CartItem[] {
  if (param === null) return items
  const ids = new Set(param.split(',').filter(Boolean).map(Number))
  return items.filter((item) => ids.has(item.productOptionId))
}
