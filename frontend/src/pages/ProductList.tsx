import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useCategoryTree } from '@/lib/categories'
import { listProducts, sortFrom, SORT_OPTIONS, useProductPages } from '@/lib/products'
import { isNotFound } from '@/lib/errors'
import { usePageTitle } from '@/lib/usePageTitle'
import CategoryChips from '@/components/CategoryChips'
import EmptyState from '@/components/EmptyState/EmptyState'
import FilterBar from '@/components/FilterBar/FilterBar'
import PageHead from '@/components/PageHead/PageHead'
import ProductGrid from '@/components/ProductGrid/ProductGrid'
import styles from './ProductList.module.css'

export default function ProductList() {
  const categoryId = Number(useParams<{ id: string }>().id)
  // In the URL, so a shared link and the back button keep the order.
  const [params, setParams] = useSearchParams()
  const sort = sortFrom(params.get('sort'), SORT_OPTIONS, 'POPULAR')

  const category = useCategoryTree().data?.categories.find((candidate) => candidate.id === categoryId)
  usePageTitle(category?.name ?? '카테고리')

  const query = useProductPages(['category', categoryId, sort], (page, signal) => listProducts({ categoryId, sort, page }, signal))

  if (!Number.isInteger(categoryId) || isNotFound(query.error)) {
    return (
      <div className="app-container">
        <EmptyState
          icon="search"
          heading="h1"
          title="없는 카테고리입니다"
          actions={<Link to="/search" className="btn btn--primary">전체 상품 보기</Link>}
        >
          <p>주소가 바뀌었거나 더 이상 쓰지 않는 카테고리입니다.</p>
        </EmptyState>
      </div>
    )
  }

  return (
    <div className={`app-container ${styles.page}`}>
      <PageHead
        title={category?.name ?? '카테고리'}
        slug={category?.slug}
        label={query.total !== undefined && `상품 ${query.total}개`}
        photos={query.products.slice(0, 3).flatMap((product) => product.thumbnailUrl ?? [])}
      />
      <div className={styles.controls}>
        <CategoryChips current={categoryId} hrefOf={(id) => (id === null ? '/search' : `/category/${id}`)} />
        <FilterBar sort={sort} onSortChange={(next) => setParams({ sort: next }, { replace: true })} />
      </div>
      <ProductGrid
        query={query}
        label={`${category?.name ?? '카테고리'} 상품 목록`}
        empty={
          <EmptyState icon="bag" slug={category?.slug} title="아직 등록된 상품이 없습니다" actions={<Link to="/search" className="btn btn--primary">전체 상품 보기</Link>} />
        }
      />
    </div>
  )
}
