import { IS_DEMO } from '@/lib/demo'
import { CAUTION_SOURCE, COMMON_CAUTIONS } from '@/lib/cautions'
import type { ProductDetail } from '@/lib/types'
import styles from './ProductNotes.module.css'

const NO_NOTES = { specs: [], usage: [], cautions: [] }

/** Facts, how to use it and what to watch out for. */
export default function ProductNotes({ product }: { product: ProductDetail }) {
  const { specs, usage, cautions } = product.notes ?? NO_NOTES
  const rows = [...(product.brandName ? [{ label: '브랜드', body: product.brandName }] : []), ...specs]
  return (
    <div className={styles.notes}>
      <section aria-labelledby="specs-title">
        <h2 id="specs-title">상품 정보</h2>
        <dl className={styles.specs}>
          {rows.map(({ label, body }) => <div key={label}><dt>{label}</dt><dd>{body}</dd></div>)}
        </dl>
        {IS_DEMO && <p className={styles.source}>데모용 가상 상품이라 전성분표는 없습니다.</p>}
      </section>
      {usage.length > 0 && (
        <section aria-labelledby="usage-title">
          <h2 id="usage-title">사용 방법</h2>
          <ol className={styles.usage}>{usage.map((step) => <li key={step}>{step}</li>)}</ol>
        </section>
      )}
      <section aria-labelledby="cautions-title">
        <h2 id="cautions-title">쓰기 전에 확인하세요</h2>
        <ul className={styles.cautions}>
          {[...cautions, ...COMMON_CAUTIONS].map((caution) => <li key={caution}>{caution}</li>)}
        </ul>
        <p className={styles.source}>
          모든 화장품에 공통인 내용은{' '}
          <a href={CAUTION_SOURCE.href} target="_blank" rel="noopener noreferrer">{CAUTION_SOURCE.label}</a>을 쉬운 말로 옮겼습니다.
        </p>
      </section>
    </div>
  )
}
