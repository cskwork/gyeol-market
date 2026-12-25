import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { addToCart, addedMessage, fetchCart, type AddResult } from '@/lib/cart'
import { pouchStyle } from '@/lib/categories'
import { checkoutPath } from '@/lib/checkout'
import { useAction } from '@/lib/useAction'
import { errorMessage, isNotFound } from '@/lib/errors'
import { formatKrw } from '@/lib/format'
import { FREE_SHIPPING_THRESHOLD, shippingFee } from '@/lib/pricing'
import { fetchProductDetail, listProducts } from '@/lib/products'
import type { ProductDetail as Product } from '@/lib/types'
import { usePageTitle } from '@/lib/usePageTitle'
import { useToast } from '@/lib/useToast'
import { useWishlistToggle } from '@/lib/useWishlist'
import EmptyState from '@/components/EmptyState/EmptyState'
import ErrorState from '@/components/ErrorState/ErrorState'
import Icon from '@/components/Icon/Icon'
import ImageCarousel from '@/components/ImageCarousel/ImageCarousel'
import Pouch from '@/components/Pouch/Pouch'
import PriceDisplay from '@/components/PriceDisplay/PriceDisplay'
import { ProductCards } from '@/components/ProductGrid/ProductGrid'
import QuantityOptionSelector, { type SelectedOption } from '@/components/QuantityOptionSelector/QuantityOptionSelector'
import RatingStars from '@/components/RatingStars/RatingStars'
import Toast from '@/components/Toast/Toast'
import ProductNotes from './product/ProductNotes'
import ProductReviews from './product/ProductReviews'
import styles from './ProductDetail.module.css'

/** The first row of the product information; also shown next to the price. */
const SKIN_LABEL = '어울리는 피부'

function useBuying(product: Product, selected: SelectedOption[]) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { toast, show } = useToast()

  const add = async () => {
    const results: AddResult[] = []
    for (const { optionId, quantity } of selected) {
      const available = product.options.find((option) => option.optionId === optionId)?.availableQuantity
      results.push(await addToCart({ productOptionId: optionId, quantity }, product, available))
    }
    return results
  }
  // Some options may be in the cart even when a later one failed.
  const onSettled = () => queryClient.invalidateQueries({ queryKey: ['cart'] })
  const onError = (error: unknown) => show(errorMessage(error))

  const cart = useAction({
    mutationFn: add,
    onSuccess: (results) => show(addedMessage(results), <Link to="/cart">장바구니 보기</Link>),
    onError,
    onSettled,
  })
  const buy = useAction({
    mutationFn: async () => {
      const ids = selected.map((option) => option.optionId)
      const before = await fetchCart()
      // Back from the order form and pressing again: the same choice is in the cart, not a second one.
      const same = selected.every(({ optionId, quantity }) =>
        before.items.some((item) => item.productOptionId === optionId && item.quantity === quantity))
      if (same) return checkoutPath(ids)
      await add()
      // An option that was already in the cart now has a higher quantity: show it before paying.
      return before.items.some((item) => ids.includes(item.productOptionId)) ? '/cart' : checkoutPath(ids)
    },
    onSuccess: (path) => navigate(path),
    onError,
    onSettled,
  })

  const withChoice = (run: () => void) => () => {
    if (selected.length === 0) show('옵션을 먼저 골라주세요.')
    else run()
  }
  return {
    toast,
    busy: cart.isPending || buy.isPending,
    addToCart: withChoice(() => cart.mutate()),
    buyNow: withChoice(() => buy.mutate()),
  }
}

function DeliveryNote({ amount }: { amount: number }) {
  const fee = shippingFee(amount)
  return (
    <p className={styles.delivery}>
      <Icon name="box" size={18} />
      <span>
        {fee === 0
          ? '무료배송으로 받을 수 있습니다.'
          : <>배송비 {formatKrw(fee)} · {formatKrw(FREE_SHIPPING_THRESHOLD - amount)} 더 담으면 무료배송</>}
      </span>
    </p>
  )
}

function RelatedProducts({ product }: { product: Product }) {
  const category = product.categories[0]
  const { data } = useQuery({
    queryKey: ['products', 'related', category?.categoryId],
    queryFn: ({ signal }) => listProducts({ categoryId: category.categoryId, sort: 'POPULAR', size: 5 }, signal),
    enabled: Boolean(category),
  })
  const products = data?.data.filter((other) => other.productId !== product.productId).slice(0, 4) ?? []
  if (products.length === 0) return null
  return (
    <section className={styles.related} aria-labelledby="related-title">
      <div className={styles.relatedHead}>
        <h2 id="related-title">{category.categoryName} 다른 상품</h2>
        <Link to={`/category/${category.categoryId}`} className="text-link">전체 보기<Icon name="right" size={16} /></Link>
      </div>
      <ProductCards products={products} label={`${category.categoryName} 다른 상품`} />
    </section>
  )
}

function ProductView({ product }: { product: Product }) {
  const [selected, setSelected] = useState<SelectedOption[]>([])
  const wishlist = useWishlistToggle(product.productId)
  const { toast, busy, addToCart: handleCart, buyNow } = useBuying(product, selected)

  const category = product.categories[0]
  const total = selected.reduce((sum, option) => sum + (product.salePrice + option.optionPrice) * option.quantity, 0)
  const forSale = product.options.some((option) => option.status === 'ON_SALE' && option.availableQuantity !== 0)
  const soldOut = !forSale && product.options.some((option) => option.status === 'SOLD_OUT' || option.availableQuantity === 0)
  const skin = product.notes?.specs.find((spec) => spec.label === SKIN_LABEL)?.body
  const images = product.images.toSorted((a, b) => a.sortOrder - b.sortOrder).map(({ url }) => ({ url, alt: product.productName }))

  const buyButtons = (
    <>
      <button type="button" className="btn btn--outline" onClick={handleCart} disabled={busy || !forSale}>장바구니 담기</button>
      <button type="button" className="btn btn--primary" onClick={buyNow} disabled={busy || !forSale} aria-busy={busy}>
        {soldOut ? '품절' : busy ? '담는 중' : '바로 구매'}
      </button>
    </>
  )

  return (
    <div className={`app-container ${styles.page}`} style={pouchStyle(category?.categorySlug)}>
      {/* categories lists siblings, not a path, so only the first one is shown. */}
      <nav className={styles.breadcrumb} aria-label="현재 위치">
        <Link to="/">홈</Link>
        {category && <><Icon name="right" size={14} /><Link to={`/category/${category.categoryId}`}>{category.categoryName}</Link></>}
      </nav>

      <div className={styles.layout}>
        <Pouch slug={category?.categorySlug} className={styles.photo}>
          <ImageCarousel images={images} />
        </Pouch>

        <div className={styles.info}>
          {product.brandName && (
            <Link to={`/search?${new URLSearchParams({ keyword: product.brandName })}`} className={styles.brand}>{product.brandName}</Link>
          )}
          <h1 className={styles.name}>{product.productName}</h1>
          {product.reviewCount > 0 && (
            <a href="#reviews" className={styles.rating}>
              <RatingStars rating={product.rating} />
              <span>{product.rating.toFixed(1)} · 리뷰 {product.reviewCount.toLocaleString('ko-KR')}개</span>
            </a>
          )}
          {product.description && <p className={styles.description}>{product.description}</p>}
          {skin && <p className={styles.skin}><strong>{SKIN_LABEL}</strong><span>{skin}</span></p>}
          <PriceDisplay size="lg" salePrice={product.salePrice} originalPrice={product.originalPrice} discountRate={product.discountRate} />

          <div className={styles.buy}>
            {forSale
              ? <QuantityOptionSelector options={product.options} unitPrice={product.salePrice} onChange={setSelected} />
              : (
                <div className={styles.soldOut} role="status">
                  <strong>{soldOut ? '품절된 상품입니다' : '지금은 살 수 없는 상품입니다'}</strong>
                  {category && <Link to={`/category/${category.categoryId}`} className="text-link">{category.categoryName} 다른 상품 보기<Icon name="right" size={16} /></Link>}
                </div>
                )}
            {selected.length > 0 && (
              <p className={styles.total}><span>총 상품 금액</span><strong>{formatKrw(total)}</strong></p>
            )}
            {forSale && <DeliveryNote amount={total || product.salePrice} />}
            <div className={styles.actions}>
              <button
                type="button"
                className={`btn btn--outline ${styles.wish}`}
                onClick={wishlist.toggle}
                aria-pressed={wishlist.wished}
                aria-label={wishlist.wished ? '찜 취소' : '찜하기'}
              >
                <Icon name="heart" size={22} filled={wishlist.wished} />
                <span>{wishlist.wished ? '찜한 상품' : '찜하기'}</span>
              </button>
              {buyButtons}
            </div>
            {wishlist.isError && <p className="form-error" role="alert">찜을 저장하지 못했습니다. 다시 눌러주세요.</p>}
          </div>
        </div>
      </div>

      <ProductNotes product={product} />
      <ProductReviews product={product} />
      <RelatedProducts product={product} />

      {/* Phones: the buy buttons stay in reach above the tab bar. */}
      <div className={styles.stickyBar} role="group" aria-label="구매">{buyButtons}</div>
      <Toast toast={toast} />
    </div>
  )
}

export default function ProductDetail() {
  const { id = '' } = useParams<{ id: string }>()
  const { data: product, error, refetch } = useQuery({
    queryKey: ['product', id],
    queryFn: ({ signal }) => fetchProductDetail(id, signal),
  })
  usePageTitle(product?.productName ?? '상품')

  // Keyed, so quantities and open forms do not carry over to another product.
  if (product) return <ProductView key={id} product={product} />
  if (!error) {
    return (
      <div className={`app-container ${styles.page}`} aria-busy="true" aria-label="상품을 불러오는 중">
        <div className={styles.layout}>
          <div className={`${styles.photoSkeleton} skeleton-shimmer`} />
          <div className={`${styles.infoSkeleton} skeleton-shimmer`} />
        </div>
      </div>
    )
  }
  const browse = <Link to="/search" className="btn btn--outline">전체 상품 보기</Link>
  return (
    <div className="app-container">
      {isNotFound(error) || !/^\d+$/.test(id)
        ? (
          <EmptyState icon="bag" torn heading="h1" title="찾을 수 없는 상품입니다" actions={browse}>
            <p>판매가 끝났거나 주소가 잘못되었습니다.</p>
          </EmptyState>
          )
        : <ErrorState title="상품을 불러오지 못했습니다" heading="h1" error={error} onRetry={() => void refetch()} actions={browse} />}
    </div>
  )
}
