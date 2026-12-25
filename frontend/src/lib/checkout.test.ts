import { describe, expect, it } from 'vitest'
import { amountOf, checkoutPath, countOf, lineProblem, maxQuantity, orderLines } from './checkout'
import type { CartItem } from './types'

const line = (productOptionId: number, change: Partial<CartItem> = {}): CartItem => ({
  cartItemId: productOptionId + 100, productOptionId, optionName: '기본', productName: `상품 ${productOptionId}`,
  salePrice: 1000, onSale: true, availableQuantity: null, quantity: 2, lineSubtotal: 2000, productStatus: 'ON_SALE', ...change,
} as CartItem)
const CART = [line(4), line(7), line(9)]
const ids = (items: CartItem[]) => items.map((item) => item.productOptionId)

describe('orderLines', () => {
  it('orders the whole cart when nothing was chosen', () => {
    expect(orderLines(CART, null)).toEqual(CART)
  })

  it('reads back exactly the lines checkoutPath wrote', () => {
    const param = new URL(checkoutPath([9, 4]), 'http://shop').searchParams.get('items')
    expect(ids(orderLines(CART, param))).toEqual([4, 9])
  })

  it('ignores ids that are gone or not numbers instead of ordering everything', () => {
    expect(ids(orderLines(CART, '7,99,abc,'))).toEqual([7])
    expect(orderLines(CART, '')).toEqual([])
    expect(orderLines(CART, 'abc')).toEqual([])
  })
})

describe('lineProblem', () => {
  it('accepts a line whose stock is unknown or sufficient', () => {
    expect(lineProblem(line(1))).toBeNull()
    expect(lineProblem(line(1, { availableQuantity: 2 }))).toBeNull()
  })

  it('explains a sold-out line and a line above the stock', () => {
    expect(lineProblem(line(1, { onSale: false }))).toContain('살 수 없는')
    expect(lineProblem(line(1, { availableQuantity: 0 }))).toContain('살 수 없는')
    expect(lineProblem(line(1, { availableQuantity: 1 }))).toContain('1개')
  })
})

it('sums amounts and counts, and limits the quantity to the stock', () => {
  expect(amountOf(CART)).toBe(6000)
  expect(countOf(CART)).toBe(6)
  expect(maxQuantity(line(1))).toBe(99)
  expect(maxQuantity(line(1, { availableQuantity: 3 }))).toBe(3)
})
