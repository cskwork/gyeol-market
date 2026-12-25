import type { ReactNode } from 'react'
import ProductCard from '@/components/ProductCard/ProductCard'
import ErrorState from '@/components/ErrorState/ErrorState'
import type { ProductListItem } from '@/lib/types'
import type { ProductPagesQuery } from '@/lib/products'
import styles from './ProductGrid.module.css'

export function GridSkeleton({ count = 10 }: { count?: number }) {
  return (
    <div className={styles.grid} aria-busy="true" aria-label="상품을 불러오는 중">
      {Array.from({ length: count }, (_, i) => <div key={i} className={`${styles.skeleton} skeleton-shimmer`} aria-hidden="true" />)}
    </div>
  )
}

export function ProductCards({ products, label }: { products: ProductListItem[]; label: string }) {
  return (
    <ul className={styles.grid} aria-label={label}>
      {products.map((product) => <li key={product.productId}><ProductCard product={product} /></li>)}
    </ul>
  )
}

/** Every state of a paged product list: loading, failed, empty, filled and loading more. */
export default function ProductGrid({ query, label, empty }: { query: ProductPagesQuery; label: string; empty: ReactNode }) {
  const { products, isLoading, error, refetch, hasNextPage, isFetchingNextPage, fetchNextPage, isFetchNextPageError } = query
  if (isLoading) return <GridSkeleton />
  if (products.length === 0) {
    return error
      ? <ErrorState title="상품을 불러오지 못했습니다" error={error} onRetry={() => void refetch()} />
      : empty
  }
  return (
    <>
      <ProductCards products={products} label={label} />
      {hasNextPage && (
        <div className={styles.more}>
          {isFetchNextPageError && <p className="form-error" role="alert">다음 상품을 불러오지 못했습니다. 다시 눌러주세요.</p>}
          <button type="button" className="btn btn--outline" onClick={() => void fetchNextPage()} disabled={isFetchingNextPage} aria-busy={isFetchingNextPage}>
            {isFetchingNextPage ? '불러오는 중' : '상품 더 보기'}
          </button>
        </div>
      )}
    </>
  )
}
