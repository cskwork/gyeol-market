import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { addedMessage, fetchCart } from '@/lib/cart'
import { cancelOrder, fetchOrderDetail, refreshAfterOrderChange } from '@/lib/orders'
import { linesToReset, reopenOrder } from '@/lib/reopenOrder'
import { useAction } from '@/lib/useAction'
import { useReorder } from '@/lib/useReorder'
import { canCancelOrder, orderStatusInfo } from '@/lib/orderStatus'
import { fetchWritableProducts } from '@/lib/reviews'
import { errorMessage, isNotFound } from '@/lib/errors'
import { usePageTitle } from '@/lib/usePageTitle'
import { formatDate, formatKrw } from '@/lib/format'
import { IS_DEMO } from '@/lib/demo'
import type { OrderDetail as OrderDetailData, OrderItemResponse } from '@/lib/types'
import EmptyState from '@/components/EmptyState/EmptyState'
import ErrorState from '@/components/ErrorState/ErrorState'
import Icon from '@/components/Icon/Icon'
import ShoppingSteps from '@/components/ShoppingSteps/ShoppingSteps'
import StatusBadge from '@/components/StatusBadge/StatusBadge'
import styles from './OrderDetail.module.css'

interface OrderLocationState {
  orderNo?: string
  /** Set by the checkout, so an old order is not announced as a new one. */
  justOrdered?: boolean
  /** The order was cancelled to correct its address, but its products did not reach the cart. */
  cartNotFilled?: boolean
}

function OrderItemRow({ item, canReview }: { item: OrderItemResponse; canReview: boolean }) {
  return (
    <li className={styles.item}>
      <span className="thumb" aria-hidden="true">
        {item.thumbnailUrl && <img src={item.thumbnailUrl} alt="" />}
      </span>
      <div className={styles.itemMeta}>
        {item.productId
          ? <Link to={`/products/${item.productId}`} className={styles.itemName}>{item.productName}</Link>
          : <span className={styles.itemName}>{item.productName}</span>}
        <span className={styles.itemOption}>{item.optionName} · {item.quantity}개</span>
        {canReview && <Link to={`/mypage/reviews?write=${item.productId}`} className="text-link">리뷰 쓰기</Link>}
      </div>
      <span className={styles.itemPrice}>{formatKrw(item.totalAmount)}</span>
    </li>
  )
}

function Receipt({ order }: { order: OrderDetailData }) {
  const paidLabel = order.status === 'PAID' ? '최종 결제' : '주문 금액'
  return (
    <section className="sheet receipt" aria-labelledby="receipt-title">
      <h2 id="receipt-title" className={`sheet__title ${styles.sectionTitle}`}>결제 금액</h2>
      <dl className="amounts">
        <div><dt>상품 금액</dt><dd>{formatKrw(order.totalProductAmount)}</dd></div>
        <div><dt>배송비</dt><dd>{order.deliveryFee > 0 ? formatKrw(order.deliveryFee) : '무료'}</dd></div>
        {order.discountAmount > 0 && (
          <div><dt>쿠폰 할인</dt><dd className="amounts__off">-{formatKrw(order.discountAmount)}</dd></div>
        )}
        {order.pointUsedAmount > 0 && (
          <div><dt>포인트 사용</dt><dd className="amounts__off">-{formatKrw(order.pointUsedAmount)}</dd></div>
        )}
        <div className="amounts__total"><dt>{paidLabel}</dt><dd>{formatKrw(order.finalPaymentAmount)}</dd></div>
      </dl>
    </section>
  )
}

/** A button that asks once before it cancels the order. */
function ConfirmCancel({ label, className, title, children, confirmLabel, busyLabel, run, onDone }: {
  label: string
  className: string
  title: string
  children: ReactNode
  confirmLabel: string
  busyLabel: string
  run: () => Promise<unknown>
  onDone: () => void
}) {
  const queryClient = useQueryClient()
  const [confirming, setConfirming] = useState(false)
  const openRef = useRef<HTMLButtonElement>(null)
  const keepRef = useRef<HTMLButtonElement>(null)

  const cancel = useAction({
    mutationFn: run,
    onSuccess: onDone,
    // On failure too: the order may have changed in another tab or on the server.
    onSettled: () => refreshAfterOrderChange(queryClient),
  })

  useEffect(() => {
    if (confirming) keepRef.current?.focus()
  }, [confirming])

  const close = () => {
    setConfirming(false)
    cancel.reset()
    requestAnimationFrame(() => openRef.current?.focus())
  }

  if (!confirming) {
    return <button ref={openRef} type="button" className={className} onClick={() => setConfirming(true)}>{label}</button>
  }

  return (
    <div
      className={styles.confirm}
      role="group"
      aria-label={title}
      onKeyDown={(event) => { if (event.key === 'Escape' && !cancel.isPending) close() }}
    >
      <p className={styles.confirmTitle}>{title}</p>
      <p>{children}</p>
      {cancel.isError && <p className="form-error" role="alert">{errorMessage(cancel.error)}</p>}
      <div className={styles.confirmActions}>
        <button ref={keepRef} type="button" className="btn btn--outline" onClick={close} disabled={cancel.isPending}>
          주문 유지
        </button>
        <button type="button" className="btn btn--dark" onClick={() => cancel.mutate()} disabled={cancel.isPending} aria-busy={cancel.isPending}>
          {cancel.isPending ? busyLabel : confirmLabel}
        </button>
      </div>
    </div>
  )
}

function CancelOrder({ order, onCancelled }: { order: OrderDetailData; onCancelled: () => void }) {
  return (
    <ConfirmCancel
      label="주문 취소"
      className="btn btn--outline"
      title="이 주문을 취소할까요?"
      confirmLabel="주문 취소하기"
      busyLabel="취소하는 중"
      run={() => cancelOrder(order.orderNo)}
      onDone={onCancelled}
    >
      {IS_DEMO
        ? '사용한 쿠폰과 포인트가 돌아옵니다. 데모 주문이라 실제 환불은 없습니다.'
        : '결제한 금액과 사용한 쿠폰, 포인트를 돌려드립니다. 취소한 주문은 되돌릴 수 없습니다.'}
    </ConfirmCancel>
  )
}

function CorrectAddress({ order }: { order: OrderDetailData }) {
  const navigate = useNavigate()
  const path = useRef<string | null>(null)
  const { data: cart } = useQuery({ queryKey: ['cart'], queryFn: ({ signal }) => fetchCart(signal) })
  const changesCart = linesToReset(order.items, cart?.items ?? []).length > 0
  return (
    <ConfirmCancel
      label="배송지 고치기"
      className="btn btn--outline btn--small"
      title="배송지를 고쳐서 다시 주문할까요?"
      confirmLabel="취소하고 고치기"
      busyLabel="주문서 여는 중"
      run={async () => { path.current = await reopenOrder(order) }}
      onDone={() => (path.current
        ? navigate(path.current)
        : navigate(`/orders/${encodeURIComponent(order.orderNo)}`, { replace: true, state: { cartNotFilled: true } }))}
    >
      이 주문을 취소하고 주문서를 다시 엽니다. 상품과 주소, 사용한 쿠폰과 포인트는 그대로 옮겨두니 주소만 고치면 됩니다.
      {changesCart && ' 장바구니에 있는 같은 상품은 이 주문의 수량으로 바뀝니다.'}
    </ConfirmCancel>
  )
}

function Reorder({ items }: { items: OrderItemResponse[] }) {
  const navigate = useNavigate()
  const mutation = useReorder(items, ({ unavailable, short }) => {
    if (unavailable.length === 0 && short.length === 0) navigate('/cart')
  })
  const result = mutation.data

  return (
    <>
      <button
        type="button"
        className="btn btn--primary"
        onClick={() => mutation.mutate()}
        disabled={mutation.isPending || mutation.isSuccess}
        aria-busy={mutation.isPending}
      >
        {mutation.isPending ? '담는 중' : '같은 상품 다시 담기'}
      </button>
      <div role="status">
        {result && result.unavailable.length > 0 && (
          <p className={styles.reorderResult}>
            더 이상 팔지 않는 상품은 담지 못했습니다: {result.unavailable.join(', ')}.{' '}
            {result.added > 0 && <Link to="/cart">담은 상품 {result.added}개 보기</Link>}
          </p>
        )}
        {result && result.short.length > 0 && (
          <p className={styles.reorderResult}>
            {addedMessage(result.short)} <Link to="/cart">장바구니 보기</Link>
          </p>
        )}
      </div>
      {mutation.isError && (
        <p className="form-error" role="alert">
          상품을 모두 담지 못했습니다. 일부가 담겼을 수 있으니 <Link to="/cart">장바구니</Link>를 확인해주세요.
        </p>
      )}
    </>
  )
}

export default function OrderDetail() {
  const params = useParams<{ orderNo?: string }>()
  const state = useLocation().state as OrderLocationState | null
  const orderNo = params.orderNo ?? state?.orderNo
  const headingRef = useRef<HTMLHeadingElement>(null)

  const { data: order, error, refetch } = useQuery({
    queryKey: ['order', orderNo],
    queryFn: ({ signal }) => fetchOrderDetail(orderNo!, signal),
    enabled: Boolean(orderNo),
  })
  const { data: writable } = useQuery({
    queryKey: ['my-reviews', 'writable'],
    queryFn: ({ signal }) => fetchWritableProducts(signal),
    enabled: order?.status === 'PAID',
  })
  const justOrdered = state?.justOrdered === true && order?.status === 'PAID'
  usePageTitle(justOrdered ? '주문 완료' : '주문 상세')

  if (!order) {
    const history = <Link to="/orders" className="btn btn--outline">주문 내역으로 가기</Link>
    return (
      <div className={`app-container ${styles.page}`}>
        {!orderNo || isNotFound(error)
          ? (
            <EmptyState icon="box" torn heading="h1" title="찾을 수 없는 주문입니다" actions={history}>
              <p>주문번호가 잘못되었거나 다른 계정으로 주문한 내역입니다.</p>
            </EmptyState>
            )
          : error
            ? <ErrorState title="주문 정보를 불러오지 못했습니다" heading="h1" error={error} onRetry={() => void refetch()} actions={history} />
            : <div className={`${styles.skeleton} skeleton-shimmer`} aria-busy="true" aria-label="주문 정보를 불러오는 중" />}
      </div>
    )
  }

  const status = orderStatusInfo(order.status)

  return (
    <div className={`app-container ${styles.page}`}>
      <header className={styles.header}>
        {justOrdered
          ? <ShoppingSteps current={3} />
          : <Link to="/orders" className={`text-link ${styles.back}`}><Icon name="left" size={16} />주문 내역</Link>}
        <div className={styles.titleRow}>
          <h1 ref={headingRef} tabIndex={-1} className={styles.heading}>
            {justOrdered ? (IS_DEMO ? '데모 주문이 완료되었습니다' : '주문이 완료되었습니다') : '주문 상세'}
          </h1>
          <span role="status"><StatusBadge status={order.status} /></span>
        </div>
        <p className={styles.meta}>
          {formatDate(order.createdAt)} · 주문번호 <span className={styles.orderNo}>{order.orderNo}</span>
        </p>
        {status.notice && <p className={styles.notice}>{status.notice}</p>}
        {state?.cartNotFilled && order.status === 'CANCELLED' && (
          <p className={styles.notice} role="alert">
            상품을 장바구니에 모두 담지 못해 주문서를 열지 못했습니다. ‘같은 상품 다시 담기’를 누른 뒤 장바구니에서 수량을 확인하고 주문해주세요. 배송지는 주문서에 적어두었습니다.
          </p>
        )}
        {IS_DEMO && justOrdered && <p className={styles.notice}>데모이므로 실제 결제와 배송은 이루어지지 않습니다.</p>}
      </header>

      <div className={styles.layout}>
        <div className={styles.main}>
          <section className="sheet" aria-labelledby="items-title">
            <h2 id="items-title" className={`sheet__title ${styles.sectionTitle}`}>주문 상품 {order.items.reduce((sum, item) => sum + item.quantity, 0)}개</h2>
            <ul className={styles.itemList}>
              {order.items.map((item) => (
                <OrderItemRow
                  key={item.id}
                  item={item}
                  canReview={writable?.some((product) => product.productId === item.productId) ?? false}
                />
              ))}
            </ul>
          </section>

          {order.delivery && (
            <section className="sheet" aria-labelledby="delivery-title">
              <h2 id="delivery-title" className={`sheet__title ${styles.sectionTitle}`}>배송지</h2>
              <address className={styles.delivery}>
                <strong>{order.delivery.recipientName}</strong>
                <span>
                  ({order.delivery.zipcode}) {order.delivery.addressMain}
                  {order.delivery.addressDetail ? ` ${order.delivery.addressDetail}` : ''}
                </span>
                <span>{order.delivery.phone}</span>
              </address>
              {canCancelOrder(order.status) && order.items.every((item) => item.productId && item.productOptionId) && (
                <div className={styles.correct}><CorrectAddress order={order} /></div>
              )}
            </section>
          )}
        </div>

        <aside className={styles.side} aria-label="결제 금액과 주문 관리">
          <Receipt order={order} />
          <div className={styles.actions}>
            {justOrdered
              ? <Link to="/" className="btn btn--primary">쇼핑 계속하기</Link>
              : <Reorder items={order.items} />}
            {justOrdered && <Link to="/orders" className="btn btn--outline">주문 내역 보기</Link>}
            {canCancelOrder(order.status) && (
              // The cancel controls disappear, so focus moves to the updated order title.
              <CancelOrder order={order} onCancelled={() => headingRef.current?.focus()} />
            )}
          </div>
        </aside>
      </div>
    </div>
  )
}
