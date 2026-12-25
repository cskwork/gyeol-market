import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { getMySummary } from '@/lib/mypage'
import { useLogout } from '@/lib/useLogout'
import Icon, { type IconName } from '@/components/Icon/Icon'
import Pouch from '@/components/Pouch/Pouch'
import styles from './AccountLayout.module.css'

const MENU: { to: string; label: string; icon: IconName }[] = [
  { to: '/mypage', label: '마이 홈', icon: 'user' },
  { to: '/orders', label: '주문 내역', icon: 'box' },
  { to: '/mypage/reviews', label: '내 리뷰', icon: 'pen' },
  { to: '/wishlist', label: '찜한 상품', icon: 'heart' },
  { to: '/mypage/coupons', label: '쿠폰', icon: 'ticket' },
  { to: '/mypage/addresses', label: '배송지', icon: 'pin' },
]

/** The member's own pouch: who is signed in and what they can spend. */
function MemberPouch() {
  const { data } = useQuery({ queryKey: ['my-summary'], queryFn: ({ signal }) => getMySummary(signal) })
  const name = data?.name?.trim()
  return (
    <Pouch className={styles.member}>
      <p className={styles.name}>{data ? `${name || '회원'}님` : '\u00a0'}</p>
      <dl className={styles.figures}>
        <div><dt>포인트</dt><dd>{data ? data.pointBalance.toLocaleString('ko-KR') : '-'}</dd></div>
        <div><dt>쿠폰</dt><dd>{data ? `${data.usableCouponCount}장` : '-'}</dd></div>
        <div><dt>등급</dt><dd>{data ? data.gradeName : '-'}</dd></div>
      </dl>
    </Pouch>
  )
}

export default function AccountLayout() {
  const { pathname } = useLocation()
  const logout = useLogout()
  return (
    <div className={`app-container ${styles.layout}`} data-home={pathname === '/mypage' || undefined}>
      <aside className={styles.side}>
        <MemberPouch />
        <nav aria-label="마이페이지">
          <ul className={styles.menu}>
            {MENU.map(({ to, label, icon }) => (
              <li key={to}>
                <NavLink to={to} end className={styles.item}><Icon name={icon} size={18} />{label}</NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <button type="button" className={`text-link ${styles.logout}`} onClick={() => void logout()}>로그아웃</button>
      </aside>
      <div className={styles.content}><Outlet /></div>
    </div>
  )
}
