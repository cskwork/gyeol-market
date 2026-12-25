import type { ReactNode } from 'react'
import Pouch from '@/components/Pouch/Pouch'
import styles from './PageHead.module.css'

/** Page title on a category-coloured pouch, with real product photos in label windows. */
export default function PageHead({ title, label, slug, photos = [] }: {
  title: string
  label?: ReactNode
  slug?: string
  photos?: string[]
}) {
  return (
    <Pouch slug={slug} className={styles.head}>
      <div>
        <h1 className={styles.title}>{title}</h1>
        <div role="status">{label && <span className={styles.label}>{label}</span>}</div>
      </div>
      {photos.length > 0 && (
        <div className={styles.photos} aria-hidden="true">
          {photos.map((url) => <img key={url} src={url} alt="" />)}
        </div>
      )}
    </Pouch>
  )
}
