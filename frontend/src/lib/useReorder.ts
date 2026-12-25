import { useQueryClient } from '@tanstack/react-query'
import { ApiError } from './api'
import { addToCart, type AddResult } from './cart'
import { useAction } from './useAction'
import type { OrderItemResponse } from './types'

export interface ReorderResult {
  added: number
  /** Names of products that are no longer sold. */
  unavailable: string[]
  /** Products of which the cart could not hold the whole quantity. */
  short: AddResult[]
}

/** Puts an order's products back into the cart, skipping the ones no longer sold. */
export async function reorder(items: OrderItemResponse[]): Promise<ReorderResult> {
  const result: ReorderResult = { added: 0, unavailable: [], short: [] }
  for (const { productId, productOptionId, productName, quantity } of items) {
    if (!productId || !productOptionId) {
      result.unavailable.push(productName)
      continue
    }
    try {
      const added = await addToCart({ productOptionId, quantity }, { productId, productName })
      if (added.added > 0) result.added += 1
      if (added.added < added.asked) result.short.push(added)
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 404) throw error
      result.unavailable.push(productName)
    }
  }
  return result
}

export function useReorder(items: OrderItemResponse[], onSuccess: (result: ReorderResult) => void) {
  const queryClient = useQueryClient()
  return useAction({
    mutationFn: () => reorder(items),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['cart'] }),
    onSuccess,
  })
}
