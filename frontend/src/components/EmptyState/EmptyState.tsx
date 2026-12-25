import type { ReactNode } from 'react'
import { PouchArt } from '@/components/Pouch/Pouch'
import type { IconName } from '@/components/Icon/Icon'
import styles from './EmptyState.module.css'

interface EmptyStateProps {
  icon: IconName
  title: string
  children?: ReactNode
  /** Links or buttons that lead out of the empty state. */
  actions?: ReactNode
  slug?: string
  torn?: boolean
  /** The page has no other h1 when this state fills it. */
  heading?: 'h1' | 'h2'
}

export default function EmptyState({ icon, title, children, actions, slug, torn, heading: Heading = 'h2' }: EmptyStateProps) {
  return (
    <div className={styles.root}>
      <PouchArt icon={icon} slug={slug} torn={torn} />
      <Heading className={styles.title}>{title}</Heading>
      {children && <div className={styles.body}>{children}</div>}
      {actions && <div className={styles.actions}>{actions}</div>}
    </div>
  )
}
