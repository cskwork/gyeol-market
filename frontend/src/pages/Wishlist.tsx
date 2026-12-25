import { Link } from 'react-router-dom'
import { useWishlistItems } from '@/lib/useWishlist'
import EmptyState from '@/components/EmptyState/EmptyState'
import ErrorState from '@/components/ErrorState/ErrorState'
import { GridSkeleton, ProductCards } from '@/components/ProductGrid/ProductGrid'
import AccountPage from './account/AccountPage'

export default function Wishlist() {
  const { data, error, refetch } = useWishlistItems()
  const items = data?.data

  return (
    <AccountPage title="찜한 상품" count={items && `${items.length}개`}>
      {!items && (error
        ? <ErrorState title="찜한 상품을 불러오지 못했습니다" error={error} onRetry={() => void refetch()} />
        : <GridSkeleton count={4} />)}
      {items?.length === 0 && (
        <EmptyState icon="heart" title="찜한 상품이 없습니다" actions={<Link to="/search" className="btn btn--primary">상품 둘러보기</Link>}>
          <p>마음에 드는 상품의 하트를 누르면 여기에 모입니다.</p>
        </EmptyState>
      )}
      {items && items.length > 0 && (
        // The wishlist answer carries no ratings, and a card without reviews shows none.
        <ProductCards products={items.map((item) => ({ ...item, rating: 0, reviewCount: 0 }))} label="찜한 상품 목록" />
      )}
    </AccountPage>
  )
}
