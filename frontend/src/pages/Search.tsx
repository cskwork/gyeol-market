import { Link, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { popularKeywords, searchProducts } from '@/lib/search'
import { listProducts, SEARCH_SORT_OPTIONS, SORT_OPTIONS, sortFrom, useProductPages } from '@/lib/products'
import { useCategoryTree } from '@/lib/categories'
import { usePageTitle } from '@/lib/usePageTitle'
import type { SearchSortOption } from '@/lib/types'
import CategoryChips from '@/components/CategoryChips'
import EmptyState from '@/components/EmptyState/EmptyState'
import FilterBar from '@/components/FilterBar/FilterBar'
import PageHead from '@/components/PageHead/PageHead'
import ProductGrid, { ProductCards } from '@/components/ProductGrid/ProductGrid'
import SearchBox from '@/components/SearchBox/SearchBox'
import styles from './ProductList.module.css'

const searchLink = (keyword: string) => `/search?${new URLSearchParams({ keyword })}`

/** The backend keeps an edited list of keywords; it is not measured search traffic. */
function SuggestedKeywords() {
  const { data } = useQuery({
    queryKey: ['search', 'popular'],
    queryFn: ({ signal }) => popularKeywords(10, signal),
    staleTime: 5 * 60 * 1000,
  })
  if (!data?.keywords.length) return null
  return (
    <section className={styles.keywords} aria-labelledby="keywords-title">
      <h2 id="keywords-title">추천 검색어</h2>
      <ul className="chips">
        {data.keywords.map(({ keyword }) => <li key={keyword}><Link to={searchLink(keyword)} className="chip">{keyword}</Link></li>)}
      </ul>
    </section>
  )
}

const INSTEAD_SIZE = 4

/** Products for one of the words when all of them together find nothing; otherwise the best discounts. */
function Instead({ keyword }: { keyword: string }) {
  const { data } = useQuery({
    queryKey: ['products', 'instead', keyword],
    queryFn: async ({ signal }) => {
      const words = keyword.split(/\s+/)
      if (words.length > 1) {
        for (const word of words) {
          const { data: products } = await searchProducts({ keyword: word, sort: 'RELEVANCE', size: INSTEAD_SIZE }, signal)
          if (products.length > 0) return { title: `‘${word}’ 검색 결과`, products }
        }
      }
      return { title: '할인율이 높은 상품', products: (await listProducts({ sort: 'POPULAR', size: INSTEAD_SIZE }, signal)).data }
    },
  })
  if (!data?.products.length) return null
  return (
    <section className={styles.instead} aria-labelledby="instead-title">
      <h2 id="instead-title">{data.title}</h2>
      <ProductCards products={data.products} label={data.title} />
    </section>
  )
}

export default function Search() {
  const [params, setParams] = useSearchParams()
  const keyword = params.get('keyword')?.trim() ?? ''
  const tree = useCategoryTree().data
  const category = tree?.categories.find((candidate) => String(candidate.id) === params.get('category'))
  // Relevance means nothing without a keyword: the full list starts with the newest.
  const options: { value: SearchSortOption; label: string }[] = keyword ? SEARCH_SORT_OPTIONS : SORT_OPTIONS
  const sort = sortFrom(params.get('sort'), options, keyword ? 'RELEVANCE' : 'LATEST')
  usePageTitle(keyword ? `${keyword} 검색 결과` : '전체 상품')

  const query = useProductPages(['search', keyword, category?.id, sort], (page, signal) =>
    keyword
      ? searchProducts({ keyword, categoryId: category?.id, sort, page }, signal)
      : listProducts({ categoryId: category?.id, sort: sort === 'RELEVANCE' ? 'LATEST' : sort, page }, signal))

  const withCategory = (id: number | null) => {
    const next = new URLSearchParams(params)
    if (id === null) next.delete('category')
    else next.set('category', String(id))
    return `/search?${next}`
  }
  const changeSort = (value: SearchSortOption) => {
    const next = new URLSearchParams(params)
    next.set('sort', value)
    setParams(next, { replace: true })
  }

  return (
    <div className={`app-container ${styles.page}`}>
      <div className={styles.search}><SearchBox /></div>
      <PageHead
        title={keyword ? `“${keyword}”` : '전체 상품'}
        slug={category?.slug}
        compact
        label={query.total !== undefined && `${keyword ? '검색 결과' : '상품'} ${query.total.toLocaleString('ko-KR')}개`}
        photos={query.products.slice(0, 3).flatMap((product) => product.thumbnailUrl ?? [])}
      />
      {!keyword && <SuggestedKeywords />}
      {/* One result or none leaves nothing to narrow down or to sort. */}
      {(!keyword || category || (query.total ?? 0) > 1) && (
        <div className={styles.controls}>
          <CategoryChips current={category?.id ?? null} hrefOf={withCategory} />
          <FilterBar sort={sort} onSortChange={changeSort} options={options} />
        </div>
      )}
      <ProductGrid
        query={query}
        label={keyword ? `${keyword} 검색 결과` : '전체 상품 목록'}
        empty={
          category ? (
            <EmptyState
              icon="search"
              title={`${category.name}에는 찾는 상품이 없습니다`}
              actions={<Link to={withCategory(null)} className="btn btn--primary">모든 카테고리에서 찾기</Link>}
            />
          ) : (
            <>
              <p className={styles.nothing}>
                <strong>‘{keyword}’에 맞는 상품이 없습니다.</strong> 상품 종류나 브랜드 이름으로 찾아보세요.{' '}
                <Link to="/search" className="text-link">전체 상품 보기</Link>
              </p>
              <Instead keyword={keyword} />
              <SuggestedKeywords />
            </>
          )
        }
      />
    </div>
  )
}
