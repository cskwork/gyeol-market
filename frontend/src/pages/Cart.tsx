import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { getAccessToken } from '@/lib/api'
import { addToCart, fetchCart, removeCartItem, updateCartItemQty } from '@/lib/cart'
import { amountOf, checkoutPath, countOf, lineProblem, maxQuantity } from '@/lib/checkout'
import { useAction } from '@/lib/useAction'
import { errorMessage } from '@/lib/errors'
import { formatKrw } from '@/lib/format'
import { discardRejectedGuestLines, rejectedGuestLines } from '@/lib/guestCart'
import { FREE_SHIPPING_THRESHOLD, quoteOrder } from '@/lib/pricing'
import type { CartItem } from '@/lib/types'
import { usePageTitle } from '@/lib/usePageTitle'
import { useToast } from '@/lib/useToast'
import EmptyState from '@/components/EmptyState/EmptyState'
import ErrorState from '@/components/ErrorState/ErrorState'
import Icon from '@/components/Icon/Icon'
import QuantityStepper from '@/components/QuantityStepper/QuantityStepper'
import ShoppingSteps from '@/components/ShoppingSteps/ShoppingSteps'
import Toast from '@/components/Toast/Toast'
import styles from './Cart.module.css'

function FreeShippingProgress({ amount }: { amount: number }) {
  const remaining = Math.max(0, FREE_SHIPPING_THRESHOLD - amount)
  return (
    <div className={styles.progress}>
      <p>
        {remaining === 0
          ? '무료배송으로 받을 수 있습니다.'
          : <><strong>{formatKrw(remaining)}</strong> 더 담으면 무료배송입니다.</>}
      </p>
      <progress value={Math.min(amount, FREE_SHIPPING_THRESHOLD)} max={FREE_SHIPPING_THRESHOLD} aria-label="무료배송까지 담은 금액" />
    </div>
  )
}

function RejectedNotice() {
  const [names, setNames] = useState(() => rejectedGuestLines().map((line) => line.productName))
  if (names.length === 0) return null
  return (
    <div className={styles.rejected} role="status">
      <p>
        로그인하기 전에 담은 상품 중 지금은 살 수 없어 옮기지 못한 상품이 있습니다: {names.join(', ')}
      </p>
      <button type="button" className="text-link" onClick={() => { discardRejectedGuestLines(); setNames([]) }}>확인</button>
    </div>
  )
}

function CartRow({ item, selected, busy, onSelect, onQuantity, onRemove }: {
  item: CartItem
  selected: boolean
  busy: boolean
  onSelect: (selected: boolean) => void
  onQuantity: (quantity: number) => void
  onRemove: () => void
}) {
  const problem = lineProblem(item)
  return (
    <li className={styles.row}>
      <label className={styles.check}>
        <input type="checkbox" checked={selected} disabled={problem !== null} onChange={(event) => onSelect(event.target.checked)} />
        <span className="visually-hidden">{item.productName} 주문하기</span>
      </label>
      <span className={`thumb ${styles.photo}`} aria-hidden="true">
        {item.thumbnailUrl && <img src={item.thumbnailUrl} alt="" />}
      </span>
      <div className={styles.text}>
        {item.productId
          ? <Link to={`/products/${item.productId}`} className={styles.name}>{item.productName}</Link>
          : <p className={styles.name}>{item.productName}</p>}
        <p className={styles.option}>
          {item.optionName}{item.salePrice > 0 && ` · ${formatKrw(item.salePrice)}`}
        </p>
        {problem && <p className="form-error">{problem}</p>}
      </div>
      <div className={styles.controls}>
        <QuantityStepper name={item.productName} value={item.quantity} max={maxQuantity(item)} disabled={busy} onChange={onQuantity} />
        <strong className={styles.lineTotal}>{formatKrw(item.lineSubtotal)}</strong>
      </div>
      <button type="button" className={styles.remove} onClick={onRemove} disabled={busy} aria-label={`${item.productName} 삭제`}>
        <Icon name="close" size={18} />
      </button>
    </li>
  )
}

export default function Cart() {
  usePageTitle('장바구니')
  const isGuest = !getAccessToken()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { toast, show, hide } = useToast()
  // Lines the shopper left out; everything else is ordered.
  const [skipped, setSkipped] = useState<ReadonlySet<number>>(new Set())

  const { data: cart, isFetching, error, refetch } = useQuery({
    queryKey: ['cart'],
    queryFn: ({ signal }) => fetchCart(signal),
  })

  const reload = () => queryClient.invalidateQueries({ queryKey: ['cart'] })
  const onError = (failure: unknown) => show(errorMessage(failure))

  const quantity = useAction({
    mutationFn: ({ item, value }: { item: CartItem; value: number }) => updateCartItemQty(item.cartItemId, value),
    onError,
    onSettled: reload,
  })
  const restore = useAction({
    mutationFn: async (items: CartItem[]) => {
      for (const { productOptionId, quantity: amount, productId, productName } of items) {
        await addToCart({ productOptionId, quantity: amount }, { productId: productId!, productName })
      }
    },
    onMutate: hide,
    onError,
    onSettled: reload,
  })
  const remove = useAction({
    mutationFn: async (items: CartItem[]) => {
      for (const item of items) await removeCartItem(item.cartItemId)
    },
    onSuccess: (_result, items) => {
      // A line that can no longer be sold cannot be added again.
      const canUndo = items.every((item) => item.productId && lineProblem(item) === null)
      show(
        items.length === 1 ? '상품을 삭제했습니다.' : `상품 ${items.length}개를 삭제했습니다.`,
        canUndo && <button type="button" onClick={() => restore.mutate(items)}>되돌리기</button>,
      )
    },
    onError,
    onSettled: reload,
  })
  const busy = quantity.isPending || remove.isPending || restore.isPending

  if (!cart) {
    return (
      <div className={`app-container ${styles.page}`}>
        <h1 className={styles.heading}>장바구니</h1>
        {error
          ? <ErrorState title="장바구니를 불러오지 못했습니다" error={error} onRetry={() => void refetch()} />
          : <div className={`${styles.skeleton} skeleton-shimmer`} aria-busy="true" aria-label="장바구니를 불러오는 중" />}
      </div>
    )
  }

  const { items } = cart
  const orderable = items.filter((item) => lineProblem(item) === null)
  const chosen = orderable.filter((item) => !skipped.has(item.productOptionId))
  const amount = amountOf(chosen)
  const quote = quoteOrder({ productAmount: amount })
  const allChosen = orderable.length > 0 && chosen.length === orderable.length

  const select = (targets: CartItem[], selected: boolean) => setSkipped((current) => {
    const next = new Set(current)
    for (const { productOptionId } of targets) {
      if (selected) next.delete(productOptionId)
      else next.add(productOptionId)
    }
    return next
  })
  // A visitor signs in on the way; the checkout address keeps the choice.
  const order = () => navigate(chosen.length === items.length ? '/checkout' : checkoutPath(chosen.map((item) => item.productOptionId)))

  return (
    <div className={`app-container ${styles.page}`}>
      <header className={styles.header}>
        <h1 className={styles.heading}>장바구니</h1>
        {items.length > 0 && <ShoppingSteps current={1} />}
      </header>
      {!isGuest && <RejectedNotice />}

      {items.length === 0 ? (
        <EmptyState
          icon="bag"
          title="장바구니가 비어 있습니다"
          actions={
            <>
              <Link to="/search" className="btn btn--primary">상품 둘러보기</Link>
              {isGuest
                ? <Link to="/login" state={{ from: '/cart' }} className="btn btn--outline">로그인</Link>
                : <Link to="/wishlist" className="btn btn--outline">찜한 상품 보기</Link>}
            </>
          }
        >
          <p>{isGuest ? '로그인하면 전에 담아둔 상품을 볼 수 있습니다.' : '찜해둔 상품에서 골라 담을 수도 있습니다.'}</p>
        </EmptyState>
      ) : (
        <div className={styles.layout}>
          <section className="sheet" aria-label="담은 상품">
            <div className={styles.toolbar}>
              <label className="checkbox-row">
                <input type="checkbox" checked={allChosen} disabled={orderable.length === 0} onChange={(event) => select(orderable, event.target.checked)} />
                전체 선택 ({chosen.length}/{items.length})
              </label>
              <button type="button" className="text-link" onClick={() => remove.mutate(chosen)} disabled={busy || chosen.length === 0}>
                선택 삭제
              </button>
            </div>
            <ul>
              {items.map((item) => (
                <CartRow
                  key={item.cartItemId}
                  item={item}
                  selected={chosen.includes(item)}
                  busy={busy}
                  onSelect={(selected) => select([item], selected)}
                  onQuantity={(value) => quantity.mutate({ item, value })}
                  onRemove={() => remove.mutate([item])}
                />
              ))}
            </ul>
          </section>

          <aside className={`sheet receipt ${styles.summary}`} aria-label="주문 요약">
            <h2 className="sheet__title">결제 예정 금액</h2>
            <dl className="amounts">
              <div><dt>상품 금액</dt><dd>{formatKrw(amount)}</dd></div>
              <div><dt>배송비</dt><dd>{chosen.length === 0 ? '-' : quote.shipping === 0 ? '무료' : formatKrw(quote.shipping)}</dd></div>
              <div className="amounts__total"><dt>합계</dt><dd>{formatKrw(quote.total)}</dd></div>
            </dl>
            <FreeShippingProgress amount={amount} />
            <button type="button" className="btn btn--primary btn--block" disabled={busy || isFetching || chosen.length === 0} onClick={order}>
              {isGuest ? '로그인하고 주문하기' : `주문하기 (${countOf(chosen)}개)`}
            </button>
            <p className={styles.note}>
              {chosen.length === 0
                ? '주문할 상품을 선택해주세요.'
                : isGuest ? '담은 상품은 로그인한 뒤에도 그대로 남아 있습니다.' : '쿠폰과 포인트는 다음 단계에서 쓸 수 있습니다.'}
            </p>
            <Link to="/search" className="text-link">상품 더 담기</Link>
          </aside>
        </div>
      )}
      <Toast toast={toast} />
    </div>
  )
}
