import { useInfiniteQuery } from '@tanstack/react-query'
import { apiGet, apiGetPage } from './api'
import type { PageMeta, ProductDetail, ProductListItem, SearchSortOption, SortOption } from './types'

/** Named after what the backend really sorts by: POPULAR is the discount rate, not sales or views. */
export const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: 'POPULAR', label: '할인율순' },
  { value: 'LATEST', label: '신상품순' },
  { value: 'PRICE_ASC', label: '낮은 가격순' },
  { value: 'PRICE_DESC', label: '높은 가격순' },
  { value: 'RATING', label: '별점순' },
]

export const SEARCH_SORT_OPTIONS: { value: SearchSortOption; label: string }[] = [
  { value: 'RELEVANCE', label: '관련도순' }, ...SORT_OPTIONS,
]

/** Reads a sort from the address bar; anything unknown falls back. */
export function sortFrom<T extends string>(value: string | null, options: { value: T }[], fallback: T): T {
  return options.find((option) => option.value === value)?.value ?? fallback
}

export const PAGE_SIZE = 20

export interface ProductPage {
  data: ProductListItem[]
  meta: PageMeta | undefined
}

/** GET /api/products or /api/categories/{id}/products, sorted and paged. */
export function listProducts(
  { categoryId, sort, page = 0, size = PAGE_SIZE }: { categoryId?: number; sort: SortOption; page?: number; size?: number },
  signal?: AbortSignal,
): Promise<ProductPage> {
  const path = categoryId === undefined ? '/products' : `/categories/${categoryId}/products`
  return apiGetPage<ProductListItem[]>(`${path}?sort=${sort}&page=${page}&size=${size}`, signal)
}

export const fetchProductDetail = (id: number | string, signal?: AbortSignal) => apiGet<ProductDetail>(`/products/${id}`, signal)

/** Product list that grows page by page. The key starts with 'products', so new ratings reload it. */
export function useProductPages(key: unknown[], fetchPage: (page: number, signal: AbortSignal) => Promise<ProductPage>) {
  const query = useInfiniteQuery({
    queryKey: ['products', ...key],
    queryFn: ({ pageParam, signal }) => fetchPage(pageParam, signal),
    initialPageParam: 0,
    getNextPageParam: ({ meta }) => (meta && (meta.page + 1) * meta.size < meta.total ? meta.page + 1 : undefined),
  })
  return {
    ...query,
    // The list can shift between two page loads, so the same product may arrive twice.
    products: [...new Map(query.data?.pages.flatMap((page) => page.data).map((product) => [product.productId, product])).values()],
    total: query.data?.pages[0]?.meta?.total,
  }
}

export type ProductPagesQuery = ReturnType<typeof useProductPages>
