import { Link, useSearchParams } from 'react-router-dom'
import { useInfiniteQuery } from '@tanstack/react-query'
import { listMyOrders } from '@/lib/orders'
import { isOrderStatus, ORDER_STATUSES, orderStatusInfo } from '@/lib/orderStatus'
import { useRequireAuth } from '@/lib/useRequireAuth'
import { usePageTitle } from '@/lib/usePageTitle'
import { formatDate, formatKrw } from '@/lib/format'
import type { MyOrderListItem } from '@/lib/types'
import StatusBadge from '@/components/StatusBadge/StatusBadge'
import styles from './OrderHistory.module.css'

const PAGE_SIZE = 10

function orderTitle(order: MyOrderListItem): string {
  if (!order.firstItemName) return `주문번호 ${order.orderNo}`
  const others = (order.itemCount ?? 1) - 1
  return others > 0 ? `${order.firstItemName} 외 ${others}개` : order.firstItemName
}

function OrderRow({ order }: { order: MyOrderListItem }) {
  return (
    <li>
      <Link to={`/orders/${encodeURIComponent(order.orderNo)}`} className={styles.orderRow}>
        <span className={styles.thumb} aria-hidden="true">
          {order.thumbnailUrl && <img src={order.thumbnailUrl} alt="" loading="lazy" />}
        </span>
        <span className={styles.orderInfo}>
          <span className={styles.orderTitle}>{orderTitle(order)}</span>
          <span className={styles.orderMeta}>
            <time dateTime={order.createdAt}>{formatDate(order.createdAt)}</time>
            {order.firstItemName && <span className={styles.orderNo}>{order.orderNo}</span>}
          </span>
        </span>
        <StatusBadge status={order.status} />
        <span className={styles.orderAmount}>{formatKrw(order.finalPaymentAmount)}</span>
      </Link>
    </li>
  )
}

export default function OrderHistory() {
  useRequireAuth()
  usePageTitle('주문 내역')

  // In the URL, so going back from an order keeps the filter.
  const [searchParams, setSearchParams] = useSearchParams()
  const statusParam = searchParams.get('status')
  const status = isOrderStatus(statusParam) ? statusParam : null

  const { data, isLoading, isError, error, refetch, fetchNextPage, hasNextPage, isFetchingNextPage, isFetchNextPageError } = useInfiniteQuery({
    queryKey: ['myOrders', status],
    queryFn: ({ pageParam, signal }) =>
      listMyOrders({ status: status ?? undefined, page: pageParam, size: PAGE_SIZE }, signal),
    initialPageParam: 0,
    getNextPageParam: ({ meta }) =>
      meta && (meta.page + 1) * meta.size < meta.total ? meta.page + 1 : undefined,
  })

  // An order placed meanwhile shifts later pages, so the same order can arrive twice.
  const orders = [...new Map(data?.pages.flatMap((page) => page.data).map((order) => [order.id, order])).values()]
  const total = data?.pages[0]?.meta?.total

  return (
    <div className={styles.page}>
      <div className="app-container">
        <header className={styles.pageHeader}>
          <h1 className={styles.heading}>주문 내역</h1>
          <span className={styles.totalCount} role="status">
            {total !== undefined && <>총 <strong>{total}</strong>건</>}
          </span>
        </header>

        <div className={styles.filters} role="group" aria-label="주문 상태로 거르기">
          {[null, ...ORDER_STATUSES].map((value) => (
            <button
              key={value ?? 'ALL'}
              type="button"
              aria-pressed={status === value}
              className={styles.filter}
              onClick={() => setSearchParams(value ? { status: value } : {}, { replace: true })}
            >
              {value ? orderStatusInfo(value).label : '전체'}
            </button>
          ))}
        </div>

        {isLoading && (
          <ul className={styles.orderList} aria-label="주문 내역을 불러오는 중" aria-busy="true">
            {[0, 1, 2].map((i) => <li key={i} className={`${styles.skeletonRow} skeleton-shimmer`} aria-hidden="true" />)}
          </ul>
        )}

        {isError && orders.length === 0 && (
          <div className="error-state" role="alert">
            <p>주문 내역을 불러오지 못했습니다.</p>
            <p>{(error as Error).message}</p>
            <button type="button" className={styles.outlineBtn} onClick={() => void refetch()}>다시 시도</button>
          </div>
        )}

        {!isLoading && !isError && orders.length === 0 && (
          <div className="empty-state">
            <p className="empty-state__title">
              {status ? `${orderStatusInfo(status).label} 상태인 주문이 없습니다` : '아직 주문한 상품이 없습니다'}
            </p>
            {status
              ? <button type="button" className={styles.outlineBtn} onClick={() => setSearchParams({}, { replace: true })}>전체 주문 보기</button>
              : <Link to="/search" className={styles.outlineBtn}>상품 둘러보기</Link>}
          </div>
        )}

        {orders.length > 0 && (
          <ul className={styles.orderList} aria-label="주문 목록">
            {orders.map((order) => <OrderRow key={order.id} order={order} />)}
          </ul>
        )}

        {isFetchNextPageError && (
          <p className={styles.moreError} role="alert">다음 주문을 불러오지 못했습니다. 다시 눌러주세요.</p>
        )}
        {hasNextPage && (
          <button
            type="button"
            className={`${styles.outlineBtn} ${styles.more}`}
            onClick={() => void fetchNextPage()}
            disabled={isFetchingNextPage}
            aria-busy={isFetchingNextPage}
          >
            {isFetchingNextPage ? '불러오는 중' : '주문 더 보기'}
          </button>
        )}
      </div>
    </div>
  )
}
