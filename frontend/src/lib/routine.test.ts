import { describe, expect, it } from 'vitest'
import { DEMO_PRODUCTS } from '@/demo/fixtures'
import { buildRoutine, ROUTINE_STEPS } from './routine'
import type { ProductListItem } from './types'

const PRODUCTS = DEMO_PRODUCTS.map(({ id, name, salePrice }) => ({ productId: id, productName: name, salePrice }) as ProductListItem)

describe('buildRoutine', () => {
  it('finds one different seeded product for every step, in order', () => {
    const routine = buildRoutine(PRODUCTS)
    expect(routine.map((step) => step.name)).toEqual(ROUTINE_STEPS.map((step) => step.name))
    expect(routine.map((step) => step.product.productId)).toEqual([5, 2, 4, 3, 1])
  })

  it('leaves out a step whose product is no longer sold', () => {
    expect(buildRoutine(PRODUCTS.filter((product) => product.productId !== 4)).map((step) => step.name)).not.toContain('집중')
    expect(buildRoutine([])).toEqual([])
  })
})
