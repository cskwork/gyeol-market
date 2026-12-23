import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { cancelOrder, fetchOrderDetail, refreshAfterOrderChange } from '@/lib/orders'
import { useReorder } from '@/lib/useReorder'
import { canCancelOrder, orderStatusInfo } from '@/lib/orderStatus'
import { useRequireAuth } from '@/lib/useRequireAuth'
import { usePageTitle } from '@/lib/usePageTitle'
import { formatDate, formatKrw } from '@/lib/format'
import { IS_DEMO } from '@/lib/demo'
import type { OrderDetail as OrderDetailData, OrderItemResponse } from '@/lib/types'
import ShoppingSteps from '@/components/ShoppingSteps/ShoppingSteps'
import StatusBadge from '@/components/StatusBadge/StatusBadge'
import styles from './OrderDetail.module.css'

interface OrderLocationState {
  orderNo?: string
  /** Set by the checkout, so an old order is not announced as a new one. */
  justOrdered?: boolean
}

function OrderItemRow({ item }: { item: OrderItemResponse }) {
  return (
    <li className={styles.item}>
      <span className={styles.thumb} aria-hidden="true">
        {item.thumbnailUrl && <img src={item.thumbnailUrl} alt="" />}
      </span>
      <div className={styles.itemMeta}>
        {item.productId
          ? <Link to={`/products/${item.productId}`} className={styles.itemName}>{item.productName}</Link>
          : <span className={styles.itemName}>{item.productName}</span>}
        <span className={styles.itemOption}>{item.optionName} · {item.quantity}개</span>
      </div>
      <span className={styles.itemPrice}>{formatKrw(item.totalAmount)}</span>
    </li>
  )
}

function Receipt({ order }: { order: OrderDetailData }) {
  const paidLabel = order.status === 'PAID' ? '최종 결제' : '주문 금액'
  return (
    <section className={styles.receipt} aria-labelledby="receipt-title">
      <h2 id="receipt-title" className={styles.sectionTitle}>결제 금액</h2>
      <dl className={styles.priceList}>
        <div><dt>상품 금액</dt><dd>{formatKrw(order.totalProductAmount)}</dd></div>
        <div><dt>배송비</dt><dd>{order.deliveryFee > 0 ? formatKrw(order.deliveryFee) : '무료'}</dd></div>
        {order.discountAmount > 0 && (
          <div><dt>쿠폰 할인</dt><dd className={styles.discount}>-{formatKrw(order.discountAmount)}</dd></div>
        )}
        {order.pointUsedAmount > 0 && (
          <div><dt>포인트 사용</dt><dd className={styles.discount}>-{formatKrw(order.pointUsedAmount)}</dd></div>
        )}
        <div className={styles.total}><dt>{paidLabel}</dt><dd>{formatKrw(order.finalPaymentAmount)}</dd></div>
      </dl>
    </section>
  )
}

function CancelOrder({ order, onCancelled }: { order: OrderDetailData; onCancelled: () => void }) {
  const queryClient = useQueryClient()
  const [confirming, setConfirming] = useState(false)
  const openRef = useRef<HTMLButtonElement>(null)
  const keepRef = useRef<HTMLButtonElement>(null)

  const cancel = useMutation({
    mutationFn: () => cancelOrder(order.orderNo),
    onSuccess: onCancelled,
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
    return (
      <button ref={openRef} type="button" className={styles.cancelBtn} onClick={() => setConfirming(true)}>
        주문 취소
      </button>
    )
  }

  return (
    <div
      className={styles.confirm}
      role="group"
      aria-labelledby="cancel-title"
      onKeyDown={(event) => { if (event.key === 'Escape' && !cancel.isPending) close() }}
    >
      <p id="cancel-title" className={styles.confirmTitle}>이 주문을 취소할까요?</p>
      <p>
        {IS_DEMO
          ? '사용한 쿠폰과 포인트가 돌아옵니다. 데모 주문이라 실제 환불은 없습니다.'
          : '결제한 금액과 사용한 쿠폰, 포인트를 돌려드립니다. 취소한 주문은 되돌릴 수 없습니다.'}
      </p>
      {cancel.isError && <p className={styles.actionError} role="alert">{(cancel.error as Error).message}</p>}
      <div className={styles.confirmActions}>
        <button ref={keepRef} type="button" className={styles.secondaryBtn} onClick={close} disabled={cancel.isPending}>
          주문 유지
        </button>
        <button type="button" className={styles.dangerBtn} onClick={() => cancel.mutate()} disabled={cancel.isPending} aria-busy={cancel.isPending}>
          {cancel.isPending ? '취소하는 중' : '주문 취소하기'}
        </button>
      </div>
    </div>
  )
}

function Reorder({ items }: { items: OrderItemResponse[] }) {
  const navigate = useNavigate()
  const mutation = useReorder(items, ({ unavailable }) => {
    if (unavailable.length === 0) navigate('/cart')
  })
  const result = mutation.data

  return (
    <>
      <button
        type="button"
        className={styles.primaryBtn}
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
      </div>
      {mutation.isError && (
        <p className={styles.actionError} role="alert">
          상품을 모두 담지 못했습니다. 일부가 담겼을 수 있으니 <Link to="/cart">장바구니</Link>를 확인해주세요.
        </p>
      )}
    </>
  )
}

export default function OrderDetail() {
  useRequireAuth()

  const params = useParams<{ orderNo?: string }>()
  const state = useLocation().state as OrderLocationState | null
  const orderNo = params.orderNo ?? state?.orderNo
  const headingRef = useRef<HTMLHeadingElement>(null)

  const { data: order, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['order', orderNo],
    queryFn: ({ signal }) => fetchOrderDetail(orderNo!, signal),
    enabled: Boolean(orderNo),
  })
  const justOrdered = state?.justOrdered === true && order?.status === 'PAID'
  usePageTitle(justOrdered ? '주문 완료' : '주문 상세')

  if (isLoading) {
    return (
      <div className={styles.page}>
        <div className="app-container">
          <div className={`${styles.skeleton} skeleton-shimmer`} aria-busy="true" aria-label="주문 정보를 불러오는 중" />
        </div>
      </div>
    )
  }

  if (!order) {
    return (
      <div className={styles.page}>
        <div className="app-container error-state" role="alert">
          <h1 className={styles.heading}>주문 정보를 불러오지 못했습니다</h1>
          <p>{isError ? (error as Error).message : '주문 번호를 확인할 수 없습니다.'}</p>
          {isError && <button type="button" className={styles.secondaryBtn} onClick={() => void refetch()}>다시 시도</button>}
          <Link to="/orders" className={styles.textLink}>주문 내역으로 가기</Link>
        </div>
      </div>
    )
  }

  const status = orderStatusInfo(order.status)

  return (
    <div className={styles.page}>
      <div className="app-container">
        <header className={styles.header}>
          {justOrdered
            ? <ShoppingSteps current={3} />
            : <Link to="/orders" className={styles.textLink}>주문 내역으로 가기</Link>}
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
          {IS_DEMO && justOrdered && <p className={styles.notice}>데모이므로 실제 결제와 배송은 이루어지지 않습니다.</p>}
        </header>

        <div className={styles.layout}>
          <div className={styles.main}>
            <section className={styles.panel} aria-labelledby="items-title">
              <h2 id="items-title" className={styles.sectionTitle}>주문 상품 {order.items.length}개</h2>
              <ul className={styles.itemList}>
                {order.items.map((item) => <OrderItemRow key={item.id} item={item} />)}
              </ul>
            </section>

            {order.delivery && (
              <section className={styles.panel} aria-labelledby="delivery-title">
                <h2 id="delivery-title" className={styles.sectionTitle}>배송지</h2>
                <address className={styles.delivery}>
                  <strong>{order.delivery.recipientName}</strong>
                  <span>
                    ({order.delivery.zipcode}) {order.delivery.addressMain}
                    {order.delivery.addressDetail ? ` ${order.delivery.addressDetail}` : ''}
                  </span>
                  <span>{order.delivery.phone}</span>
                </address>
              </section>
            )}
          </div>

          <aside className={styles.side} aria-label="결제 금액과 주문 관리">
            <Receipt order={order} />
            <div className={styles.actions}>
              {justOrdered
                ? <Link to="/" className={styles.primaryBtn}>쇼핑 계속하기</Link>
                : <Reorder items={order.items} />}
              {justOrdered && <Link to="/orders" className={styles.secondaryBtn}>주문 내역 보기</Link>}
              {canCancelOrder(order.status) && (
                // The cancel controls disappear, so focus moves to the updated order title.
                <CancelOrder order={order} onCancelled={() => headingRef.current?.focus()} />
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  )
}
