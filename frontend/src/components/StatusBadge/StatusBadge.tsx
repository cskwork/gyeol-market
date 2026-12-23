import { orderStatusInfo } from '@/lib/orderStatus'
import styles from './StatusBadge.module.css'

export default function StatusBadge({ status }: { status: string }) {
  const { label, tone } = orderStatusInfo(status)
  return <span className={`${styles.badge} ${styles[tone]}`}>{label}</span>
}
