import { Link } from 'react-router-dom'
import { usePageTitle } from '@/lib/usePageTitle'
import CategoryChips from '@/components/CategoryChips'
import EmptyState from '@/components/EmptyState/EmptyState'
import SearchBox from '@/components/SearchBox/SearchBox'
import styles from './NotFound.module.css'

export default function NotFound() {
  usePageTitle('페이지를 찾을 수 없습니다')
  return (
    <div className={`app-container ${styles.page}`}>
      <EmptyState icon="search" torn heading="h1" title="페이지를 찾을 수 없습니다" actions={<Link to="/" className="btn btn--primary">홈으로 가기</Link>}>
        <p>주소가 바뀌었거나 잘못 입력되었습니다. 찾는 상품이 있다면 바로 검색해보세요.</p>
      </EmptyState>
      <div className={styles.find}>
        <SearchBox />
        <CategoryChips current={-1} hrefOf={(id) => (id === null ? '/search' : `/category/${id}`)} />
      </div>
    </div>
  )
}
