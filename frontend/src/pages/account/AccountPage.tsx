import type { ReactNode } from 'react'
import { usePageTitle } from '@/lib/usePageTitle'
import styles from './AccountPage.module.css'

/** Title row and spacing every member page starts with. */
export default function AccountPage({ title, count, action, children }: {
  title: string
  /** For example "3건"; announced when it changes. */
  count?: string
  action?: ReactNode
  children: ReactNode
}) {
  usePageTitle(title)
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1>{title}</h1>
        <span role="status" className={styles.count}>{count}</span>
        {action && <div className={styles.action}>{action}</div>}
      </header>
      {children}
    </div>
  )
}
