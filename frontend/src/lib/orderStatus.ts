// Order states the backend can return (orders.status check constraint, V6__orders.sql).
export type OrderStatus = 'PAYMENT_PENDING' | 'PAID' | 'FAILED' | 'CANCELLED'
export type StatusTone = 'pending' | 'active' | 'ended'

interface StatusInfo {
  label: string
  tone: StatusTone
  /** Shown on the order page when the shopper needs to know more than the label. */
  notice?: string
}

const STATUS: Record<OrderStatus, StatusInfo> = {
  PAYMENT_PENDING: {
    label: '결제 대기',
    tone: 'pending',
    notice: '결제가 끝나지 않은 주문입니다. 주문을 취소하고 상품을 다시 담아 주문해주세요.',
  },
  PAID: { label: '결제 완료', tone: 'active' },
  FAILED: { label: '결제 실패', tone: 'ended', notice: '결제가 승인되지 않아 주문이 끝났습니다. 상품을 다시 담아 주문할 수 있습니다.' },
  CANCELLED: { label: '주문 취소', tone: 'ended', notice: '취소된 주문입니다. 이 주문에 사용한 쿠폰과 포인트는 모두 돌려드렸습니다.' },
}

export const ORDER_STATUSES = Object.keys(STATUS) as OrderStatus[]

export function isOrderStatus(value: string | null): value is OrderStatus {
  return value !== null && value in STATUS
}

export function orderStatusInfo(status: string): StatusInfo {
  return isOrderStatus(status) ? STATUS[status] : { label: status, tone: 'ended' }
}

export function canCancelOrder(status: string): boolean {
  return status === 'PAYMENT_PENDING' || status === 'PAID'
}
