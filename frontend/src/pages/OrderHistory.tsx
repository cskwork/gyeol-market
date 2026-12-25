import { Link, useSearchParams } from 'react-router-dom'
import { useInfiniteQuery } from '@tanstack/react-query'
import { listMyOrders } from '@/lib/orders'
import { isOrderStatus, ORDER_STATUSES, orderStatusInfo } from '@/lib/orderStatus'
import EmptyState from '@/components/EmptyState/EmptyState'
import ErrorState from '@/components/ErrorState/ErrorState'
import { OrderRows } from '@/components/OrderRow/OrderRow'
import AccountPage from './account/AccountPage'
import styles from './OrderHistory.module.css'

const PAGE_SIZE = 10

export default function OrderHistory() {
  // In the URL, so going back from an order keeps the filter.
  const [searchParams, setSearchParams] = useSearchParams()
  const statusParam = searchParams.get('status')
  const status = isOrderStatus(statusParam) ? statusParam : null

  const { data, isLoading, error, refetch, fetchNextPage, hasNextPage, isFetchingNextPage, isFetchNextPageError } = useInfiniteQuery({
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
  const showAll = () => setSearchParams({}, { replace: true })

  return (
    <AccountPage title="주문 내역" count={total === undefined ? undefined : `${total}건`}>
      <div className="chips" role="group" aria-label="주문 상태로 거르기">
        {[null, ...ORDER_STATUSES].map((value) => (
          <button
            key={value ?? 'ALL'}
            type="button"
            aria-pressed={status === value}
            className="chip"
            onClick={() => (value ? setSearchParams({ status: value }, { replace: true }) : showAll())}
          >
            {value ? orderStatusInfo(value).label : '전체'}
          </button>
        ))}
      </div>

      {isLoading && <div className={`${styles.skeleton} skeleton-shimmer`} aria-busy="true" aria-label="주문 내역을 불러오는 중" />}
      {error && orders.length === 0 && <ErrorState title="주문 내역을 불러오지 못했습니다" error={error} onRetry={() => void refetch()} />}

      {!isLoading && !error && orders.length === 0 && (status
        ? (
          <EmptyState
            icon="box"
            title={`${orderStatusInfo(status).label} 상태인 주문이 없습니다`}
            actions={<button type="button" className="btn btn--outline" onClick={showAll}>전체 주문 보기</button>}
          />
          )
        : (
          <EmptyState icon="box" title="아직 주문한 상품이 없습니다" actions={<Link to="/search" className="btn btn--primary">상품 둘러보기</Link>}>
            <p>주문하면 여기에서 결제 금액과 배송지를 확인하고 취소할 수 있습니다.</p>
          </EmptyState>
          ))}

      {orders.length > 0 && <OrderRows orders={orders} label="주문 목록" />}

      {isFetchNextPageError && <p className="form-error" role="alert">다음 주문을 불러오지 못했습니다. 다시 눌러주세요.</p>}
      {hasNextPage && (
        <button type="button" className={`btn btn--outline ${styles.more}`} onClick={() => void fetchNextPage()} disabled={isFetchingNextPage} aria-busy={isFetchingNextPage}>
          {isFetchingNextPage ? '불러오는 중' : '주문 더 보기'}
        </button>
      )}
    </AccountPage>
  )
}
