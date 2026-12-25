import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { apiGetPage } from '@/lib/api'
import { listProducts } from '@/lib/products'
import type { ProductListItem, SortOption } from '@/lib/types'
import ErrorState from '@/components/ErrorState/ErrorState'
import Icon from '@/components/Icon/Icon'
import { GridSkeleton, ProductCards } from '@/components/ProductGrid/ProductGrid'
import { useCategoryTree, pouchName, pouchStyle, type CategoryNode } from '@/lib/categories'
import { usePageTitle } from '@/lib/usePageTitle'
import Routine from './home/Routine'
import styles from './Home.module.css'

// Two short rails over two backend orders. Neither claims popularity: the shop
// does not measure views or sales.
const RAILS: { sort: SortOption; title: string }[] = [
  { sort: 'POPULAR', title: '할인율이 높은 상품' },
  { sort: 'LATEST', title: '새로 들어온 상품' },
]

function ProductRail({ sort, title }: { sort: SortOption; title: string }) {
  const { data, error, refetch } = useQuery({
    queryKey: ['products', 'rail', sort],
    queryFn: ({ signal }) => listProducts({ sort, size: 4 }, signal),
  })
  return (
    <section className={styles.rail} aria-label={title}>
      <div className={styles.railHeader}>
        <h2 className={styles.railTitle}>{title}</h2>
        <Link to={`/search?sort=${sort}`} className="text-link" aria-label={`${title} 전체 보기`}>
          전체 보기<Icon name="right" size={16} />
        </Link>
      </div>
      {!data && (error
        ? <ErrorState title="상품을 불러오지 못했습니다" error={error} onRetry={() => void refetch()} />
        : <GridSkeleton count={4} />)}
      {data && <ProductCards products={data.data} label={title} />}
    </section>
  )
}

// ---- Category pouch rack -----------------------------------------------------------

function CategoryPouch({ category }: { category: CategoryNode }) {
  // One small query per pouch: total count + the top product's photo for the label window.
  const { data } = useQuery({
    queryKey: ['products', 'pouch', category.id],
    queryFn: ({ signal }) =>
      apiGetPage<ProductListItem[]>(`/categories/${category.id}/products?sort=POPULAR&page=0&size=1`, signal),
    staleTime: 5 * 60 * 1000,
  })
  const lead = data?.data[0]
  const total = data?.meta?.total

  return (
    <li className={styles.pouchItem} style={pouchStyle(category.slug)} data-pouch={pouchName(category.slug)}>
      <div className={styles.pouch}>
        <Link to={`/category/${category.id}`} className={styles.pouchHead}>
          <span className={styles.pouchName}>{category.name}</span>
          <span className={styles.pouchCount}>
            {total === undefined ? '상품 불러오는 중' : <>상품 {total}개 모두 보기<Icon name="right" size={16} /></>}
          </span>
        </Link>
        <Link to={lead ? `/products/${lead.productId}` : `/category/${category.id}`} className={styles.pouchProduct}>
        <span className={styles.pouchWindow} aria-hidden="true">
          {lead?.thumbnailUrl ? (
            <img src={lead.thumbnailUrl} alt="" className={styles.pouchImg} loading="eager" decoding="async" />
          ) : (
            <span className={`${styles.pouchImg} skeleton-shimmer`} />
          )}
        </span>
        <span className={styles.pouchFoot}>
          <span className={styles.pouchLeadWrap}>
            <span className={styles.pouchLead}>{lead ? lead.productName : '\u00a0'}</span>
            {lead && (
              <span className={styles.pouchPrice}>{lead.salePrice.toLocaleString('ko-KR')}원</span>
            )}
          </span>
          <span className={styles.pouchGo} aria-hidden="true">
            <Icon name="right" />
          </span>
        </span>
        </Link>
      </div>
    </li>
  )
}

function PouchRack() {
  const { data, isLoading, error, refetch } = useCategoryTree()
  const categories = data?.categories ?? []

  return (
    <section className={styles.rack} aria-labelledby="rack-title">
      <div className={styles.rackHead}>
        <h2 id="rack-title" className={styles.rackTitle}>카테고리별로 골라보세요</h2>
        <Link to="/search" className={styles.rackSearch}>전체 상품 보기</Link>
      </div>
      {error && <ErrorState title="카테고리를 불러오지 못했습니다" error={error} onRetry={() => void refetch()} />}
      <ul className={styles.rackList} aria-busy={isLoading}>
        {isLoading &&
          Array.from({ length: 3 }, (_, i) => (
            <li key={i} className={styles.pouchItem}>
              <span className={`${styles.pouchSkeleton} skeleton-shimmer`} />
            </li>
          ))}
        {categories.map((category) => (
          <CategoryPouch key={category.id} category={category} />
        ))}
      </ul>
    </section>
  )
}

// ---- Page -----------------------------------------------------------------------

export default function Home() {
  usePageTitle()
  return (
    <div className={styles.page}>
      <div className={styles.intro}>
        <h1>매일의 루틴, 나다운 한 가지.</h1>
        <p>루네픽, 뷰티·라이프스타일 데모 스토어.<br />스킨케어부터 메이크업, 헤어와 바디까지 둘러보세요.</p>
      </div>
      <PouchRack />

      <div className={`app-container ${styles.rails}`}>
        <Routine />
        {RAILS.map((rail) => <ProductRail key={rail.sort} {...rail} />)}
      </div>
    </div>
  )
}
