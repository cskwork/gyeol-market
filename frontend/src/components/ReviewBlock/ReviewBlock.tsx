import { useState, type ReactNode } from 'react'
import RatingStars from '@/components/RatingStars/RatingStars'
import { formatDate } from '@/lib/format'
import styles from './ReviewBlock.module.css'

const LONG_BODY = 200

/** One review. `children` holds the author's own edit and delete buttons. */
export default function ReviewBlock({ author, rating, title, body, createdAt, photoUrls = [], children }: {
  author: string
  rating: number
  title?: string | null
  body: string
  createdAt: string
  photoUrls?: string[]
  children?: ReactNode
}) {
  const [expanded, setExpanded] = useState(false)
  const long = body.length > LONG_BODY
  return (
    <article className={styles.root} aria-label={`${author}님의 리뷰`}>
      <p className={styles.meta}>
        <RatingStars rating={rating} size="md" />
        <span className={styles.author}>{author}</span>
        <time dateTime={createdAt}>{formatDate(createdAt)}</time>
      </p>
      {title && <h3 className={styles.title}>{title}</h3>}
      <p className={`${styles.body} ${long && !expanded ? styles.clamped : ''}`}>{body}</p>
      {long && (
        <button type="button" className="text-link" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? '접기' : '이어서 읽기'}
        </button>
      )}
      {photoUrls.length > 0 && (
        <div className={styles.photos}>
          {photoUrls.map((url, i) => <img key={url} src={url} alt={`리뷰 사진 ${i + 1}`} loading="lazy" decoding="async" />)}
        </div>
      )}
      {children && <div className={styles.actions}>{children}</div>}
    </article>
  )
}
