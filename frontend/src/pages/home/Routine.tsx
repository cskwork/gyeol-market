import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { addToCart, addedMessage, type AddResult } from '@/lib/cart'
import { pouchStyle } from '@/lib/categories'
import { useAction } from '@/lib/useAction'
import { errorMessage } from '@/lib/errors'
import { formatKrw } from '@/lib/format'
import { FREE_SHIPPING_THRESHOLD } from '@/lib/pricing'
import { fetchProductDetail, listProducts } from '@/lib/products'
import { buildRoutine, type RoutineStep } from '@/lib/routine'
import { useToast } from '@/lib/useToast'
import Toast from '@/components/Toast/Toast'
import styles from './Routine.module.css'

/** Puts one of each product into the cart, in its first option on sale. */
async function addRoutine(steps: RoutineStep[]): Promise<AddResult[]> {
  const results: AddResult[] = []
  const products = await Promise.all(steps.map((step) => fetchProductDetail(step.product.productId)))
  for (const product of products) {
    const option = product.options.find((candidate) => candidate.status === 'ON_SALE' && candidate.availableQuantity !== 0)
    if (!option) throw new Error(`${product.productName}은 지금 살 수 없습니다. 빼고 담아주세요.`)
    results.push(await addToCart({ productOptionId: option.optionId, quantity: 1 }, product, option.availableQuantity))
  }
  return results
}

/** The five daytime skincare steps, in order; the shopper drops steps and adds the rest at once. */
export default function Routine() {
  const queryClient = useQueryClient()
  const { toast, show } = useToast()
  const [skipped, setSkipped] = useState<ReadonlySet<number>>(new Set())
  const { data } = useQuery({
    queryKey: ['products', 'routine'],
    queryFn: ({ signal }) => listProducts({ sort: 'LATEST', size: 100 }, signal),
  })
  const steps = buildRoutine(data?.data ?? [])
  const chosen = steps.filter((step) => !skipped.has(step.product.productId))
  const total = chosen.reduce((sum, step) => sum + step.product.salePrice, 0)

  const add = useAction({
    mutationFn: () => addRoutine(chosen),
    onSuccess: (results) => show(results.every(({ added }) => added > 0) ? `${results.length}단계를 장바구니에 담았습니다.` : addedMessage(results), <Link to="/cart">장바구니 보기</Link>),
    onError: (error) => show(errorMessage(error)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['cart'] }),
  })
  const toggle = (id: number) => setSkipped((current) => {
    const next = new Set(current)
    if (!next.delete(id)) next.add(id)
    return next
  })

  // The rest of the page still works when this list cannot be loaded.
  if (steps.length === 0) return null
  return (
    <section className={styles.routine} style={pouchStyle('skincare')} aria-labelledby="routine-title">
      <div className={styles.head}>
        <h2 id="routine-title">아침 스킨케어, 바르는 순서대로</h2>
        <p>묽은 것부터 진한 것 순서로 바르고 선크림으로 끝냅니다. 필요 없는 단계는 빼고 한 번에 담으세요.</p>
      </div>
      <ol className={styles.steps}>
        {steps.map(({ name, why, product }, index) => (
          <li key={name} data-skipped={skipped.has(product.productId) || undefined}>
            <span className={styles.number} aria-hidden="true">{index + 1}</span>
            <Link to={`/products/${product.productId}`} className={styles.photo} aria-label={`${product.productName} 상세 보기`}>
              {product.thumbnailUrl && <img src={product.thumbnailUrl} alt="" loading="lazy" />}
            </Link>
            <div className={styles.text}>
              <h3>{name}</h3>
              <p>{why}</p>
              <label className="checkbox-row">
                <input type="checkbox" checked={!skipped.has(product.productId)} onChange={() => toggle(product.productId)} />
                <span>{product.productName}<strong> {formatKrw(product.salePrice)}</strong></span>
              </label>
            </div>
          </li>
        ))}
      </ol>
      <div className={styles.foot}>
        <p role="status">
          <strong>{chosen.length}단계 {formatKrw(total)}</strong>
          <span>{total >= FREE_SHIPPING_THRESHOLD ? '무료배송' : chosen.length > 0 ? `${formatKrw(FREE_SHIPPING_THRESHOLD - total)} 더 담으면 무료배송` : '담을 단계를 골라주세요'}</span>
        </p>
        <button type="button" className="btn btn--primary" disabled={chosen.length === 0 || add.isPending} onClick={() => add.mutate()}>
          {add.isPending ? '담는 중' : '고른 단계 모두 담기'}
        </button>
      </div>
      <Toast toast={toast} />
    </section>
  )
}
