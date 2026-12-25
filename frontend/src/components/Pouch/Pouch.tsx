import type { ReactNode } from 'react'
import { pouchName, pouchStyle } from '@/lib/categories'
import Icon, { type IconName } from '@/components/Icon/Icon'
import styles from './Pouch.module.css'

/** Coloured pouch surface. `slug` picks the category colour; without it the site-wide violet is used. */
export default function Pouch({ slug, className = '', children }: { slug?: string; className?: string; children: ReactNode }) {
  return (
    <div className={`${styles.pouch} ${className}`} style={pouchStyle(slug)} data-pouch={pouchName(slug)}>
      {children}
    </div>
  )
}

/** Small decorative pouch with an icon in its label window. */
export function PouchArt({ icon, slug, torn = false }: { icon: IconName; slug?: string; torn?: boolean }) {
  const pouch = (
    <Pouch slug={slug} className={styles.art}>
      <span className={styles.window}><Icon name={icon} size={34} /></span>
    </Pouch>
  )
  if (!torn) return <div aria-hidden="true">{pouch}</div>
  return (
    <div className={styles.torn} style={pouchStyle(slug)} aria-hidden="true">
      <span className={styles.strip} />
      {pouch}
    </div>
  )
}
