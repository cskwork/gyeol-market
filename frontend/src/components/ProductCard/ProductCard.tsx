import { Link } from 'react-router-dom'
import type { ProductListItem } from '@/lib/types'
import { useWishlistToggle } from '@/lib/useWishlist'
import Icon from '@/components/Icon/Icon'
import RatingStars from '@/components/RatingStars/RatingStars'
import PriceDisplay from '@/components/PriceDisplay/PriceDisplay'
import styles from './ProductCard.module.css'

export default function ProductCard({ product }: { product: ProductListItem }) {
  const { wished, toggle, isPending, isError } = useWishlistToggle(product.productId)

  const soldOut = product.inStock === false

  return (
    <article className={styles.card} data-sold-out={soldOut || undefined}>
      <Link
        to={`/products/${product.productId}`}
        className={styles.link}
        aria-label={`${product.brandName ? product.brandName + ' ' : ''}${product.productName} 상품 상세 보기${soldOut ? ', 품절' : ''}`}
      >
        <div className={styles.imageWrap}>
          {product.thumbnailUrl ? (
            <img
              src={product.thumbnailUrl}
              alt={product.productName}
              className={styles.image}
              loading="lazy"
              decoding="async"
            />
          ) : (
            <div className={styles.imagePlaceholder} aria-hidden="true">
              <Icon name="bag" size={36} />
            </div>
          )}
          {soldOut && <span className={styles.soldOut}>품절</span>}
        </div>

        <div className={styles.info}>
          {product.brandName && <p className={styles.brand}>{product.brandName}</p>}
          <p className={styles.name}>{product.productName}</p>
          <div className={styles.priceRow}>
            <PriceDisplay
              salePrice={product.salePrice}
              originalPrice={product.originalPrice}
              discountRate={product.discountRate}
            />
          </div>
          {(product.reviewCount > 0 || product.rating > 0) && (
            <div className={styles.ratingRow}>
              <RatingStars rating={product.rating} reviewCount={product.reviewCount} size="sm" />
            </div>
          )}
        </div>
      </Link>

      {/* Sibling of the link, not nested: a button inside <a> is invalid and unreachable by keyboard. */}
      <button
        type="button"
        className={`${styles.wishlistBtn} ${wished ? styles.wished : ''}`}
        onClick={toggle}
        aria-label={wished ? `${product.productName} 찜 해제` : `${product.productName} 찜하기`}
        aria-pressed={wished}
        aria-busy={isPending}
      >
        <Icon name="heart" size={18} filled={wished} />
      </button>
      {isError && <p className={styles.error} role="alert">찜을 저장하지 못했습니다. 다시 눌러주세요.</p>}
    </article>
  )
}
