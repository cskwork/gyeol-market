import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { listProducts } from '@/lib/products'
import Icon from '@/components/Icon/Icon'
import Pouch from '@/components/Pouch/Pouch'
import styles from './auth.module.css'

// What an account really gives here; every line is a feature of the shop.
const BENEFITS = [
  '처음 가입하면 쿠폰 3장을 받습니다.',
  '담아둔 장바구니가 로그인한 뒤에도 이어집니다.',
  '구매한 상품에 리뷰를 쓰고 주문을 직접 취소할 수 있습니다.',
]

/** Sign-in and sign-up: a pouch with the member benefits beside the form. */
export default function AuthLayout({ title, children }: { title: string; children: ReactNode }) {
  const { data } = useQuery({
    queryKey: ['products', 'auth'],
    queryFn: ({ signal }) => listProducts({ sort: 'LATEST', size: 3 }, signal),
  })
  return (
    <main className={styles.page}>
      <Pouch className={styles.side}>
        <p className={styles.slogan}>매일의 루틴,<br />나다운 한 가지.</p>
        <div className={styles.photos} aria-hidden="true">
          {data?.data.map(({ productId, thumbnailUrl }) => thumbnailUrl && <img key={productId} src={thumbnailUrl} alt="" />)}
        </div>
        <ul className={styles.benefits}>
          {BENEFITS.map((benefit) => <li key={benefit}><Icon name="check" size={18} />{benefit}</li>)}
        </ul>
      </Pouch>
      <div className={styles.panel}>
        <Link to="/" className={styles.logo} aria-label="루네픽 홈으로">
          <span className={styles.logoMark} aria-hidden="true">루</span>
          <span>LUNEPICK</span>
        </Link>
        <h1 className={styles.title}>{title}</h1>
        {children}
      </div>
    </main>
  )
}
