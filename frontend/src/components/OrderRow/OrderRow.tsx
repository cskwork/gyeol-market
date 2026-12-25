import { Link } from 'react-router-dom'
import { formatDate, formatKrw } from '@/lib/format'
import type { MyOrderListItem } from '@/lib/types'
import StatusBadge from '@/components/StatusBadge/StatusBadge'
import styles from './OrderRow.module.css'

function orderTitle(order: MyOrderListItem): string {
  if (!order.firstItemName) return `주문번호 ${order.orderNo}`
  const others = (order.itemCount ?? 1) - 1
  return others > 0 ? `${order.firstItemName} 외 ${others}개` : order.firstItemName
}

export function OrderRows({ orders, label }: { orders: MyOrderListItem[]; label: string }) {
  return (
    <ul className={styles.list} aria-label={label}>
      {orders.map((order) => (
        <li key={order.id}>
          <Link to={`/orders/${encodeURIComponent(order.orderNo)}`} className={styles.row}>
            <span className="thumb" aria-hidden="true">
              {order.thumbnailUrl && <img src={order.thumbnailUrl} alt="" loading="lazy" />}
            </span>
            <span className={styles.info}>
              <strong>{orderTitle(order)}</strong>
              <span className={styles.meta}>
                <time dateTime={order.createdAt}>{formatDate(order.createdAt)}</time>
                {order.firstItemName && <span>{order.orderNo}</span>}
              </span>
            </span>
            <StatusBadge status={order.status} />
            <span className={styles.amount}>{formatKrw(order.finalPaymentAmount)}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
