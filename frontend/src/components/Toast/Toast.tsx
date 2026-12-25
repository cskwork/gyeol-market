import type { useToast } from '@/lib/useToast'
import styles from './Toast.module.css'

/** The live region stays mounted, so screen readers announce every message. */
export default function Toast({ toast }: { toast: ReturnType<typeof useToast>['toast'] }) {
  return (
    <div className={styles.region} role="status">
      {toast && <div className={styles.toast}><span>{toast.message}</span>{toast.action}</div>}
    </div>
  )
}
