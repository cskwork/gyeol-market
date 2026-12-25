// Demo-mode catalog fixtures: the same rows as V2__catalog_seed.sql, V6 coupons and
// V21/V22 product notes, so the static demo shows the catalog of a fresh local backend.
import { PRODUCT_TEXTS } from './productNotes'

export interface DemoCategory {
  id: number
  name: string
  slug: string
}

export interface DemoProduct {
  id: number
  brandId: number
  name: string
  description: string
  basePrice: number
  salePrice: number
  categoryIds: number[]
  images: string[] // first entry is the thumbnail
  options: { id: number; name: string; price: number }[]
  createdOrder: number // higher = newer (insertion order)
}

export const DEMO_BRANDS: Record<number, { name: string; slug: string }> = {
  1: { name: '새봄담', slug: 'saebomdam' },
  2: { name: '도담랩', slug: 'dodamlab' },
  3: { name: '더마하랑', slug: 'dermaharang' },
  4: { name: '벨로아', slug: 'veloa' },
  5: { name: '힐로담', slug: 'hilodam' },
  6: { name: '솔향공방', slug: 'solhyang' },
  7: { name: '그린마루', slug: 'greenmaru' },
}

export const DEMO_CATEGORIES: DemoCategory[] = [
  { id: 1, name: '스킨케어', slug: 'skincare' },
  { id: 2, name: '메이크업', slug: 'makeup' },
  { id: 3, name: '헤어/바디', slug: 'hair-body' },
]

const img = (file: string) => `/images/products/${file}`

type Row = [brandId: number, name: string, base: number, sale: number, categoryId: number, image: string]

// Products 2..13 in seed order
const ROWS: Row[] = [
  [2, '새벽이슬 수분 토너 500ml', 28000, 22400, 1, 'dodamlab-dew-toner-500ml.png'],
  [3, '카밍 시카 진정 크림 70ml', 36000, 25200, 1, 'dermaharang-calming-cica-cream-70ml.png'],
  [7, '티트리 카밍 트러블 세럼 30ml', 24000, 16800, 1, 'greenmaru-teatree-calming-serum-30ml.png'],
  [1, '약산성 버블 클렌징 폼 150ml', 15000, 9900, 1, 'saebomdam-low-ph-bubble-cleansing-foam-150ml.png'],
  [5, '콜라겐 탄력 시트 마스크팩 10매', 22000, 14900, 1, 'hilodam-collagen-sheet-mask-10ea.png'],
  [4, '컬링 픽서 워터프루프 마스카라 블랙', 18000, 12600, 2, 'veloa-curl-fixer-waterproof-mascara-black.png'],
  [4, '소프트 매트 립 틴트 로즈', 16000, 11200, 2, 'veloa-soft-matte-lip-tint-rose.png'],
  [4, '데일리 밀착 쿠션 파운데이션 21N', 32000, 25600, 2, 'veloa-daily-fit-cushion-foundation-21n.png'],
  [6, '로즈마리 두피 쿨링 샴푸 500ml', 21000, 16800, 3, 'solhyang-rosemary-scalp-cooling-shampoo-500ml.png'],
  [6, '퍼퓸 바디워시 피그 480ml', 19000, 15200, 3, 'solhyang-perfume-bodywash-fig-480ml.png'],
  [1, '시어버터 핸드크림 3종 세트', 12000, 8900, 3, 'saebomdam-sheabutter-handcream-3set.png'],
  [3, '남성 올인원 플루이드 150ml', 26000, 19500, 1, 'dermaharang-men-all-in-one-fluid-150ml.png'],
]

export const DEMO_PRODUCTS: DemoProduct[] = [
  {
    id: 1,
    brandId: 1,
    name: '키즈 매일 선크림 SPF50+ PA++++',
    description: PRODUCT_TEXTS[1].description,
    basePrice: 25000,
    salePrice: 20000,
    // V3 maps the sunscreen to every root category (CROSS JOIN).
    categoryIds: [1, 2, 3],
    images: [
      img('saebomdam-kids-suncream-spf50-thumb.png'),
      img('saebomdam-kids-suncream-detail-1.png'),
      img('saebomdam-kids-suncream-detail-2.png'),
    ],
    options: [
      { id: 1, name: '50ml', price: 0 },
      { id: 2, name: '100ml', price: 5000 },
    ],
    createdOrder: 1,
  },
  ...ROWS.map(([brandId, name, basePrice, salePrice, categoryId, image], i): DemoProduct => ({
    id: i + 2,
    brandId,
    name,
    description: PRODUCT_TEXTS[i + 2].description,
    basePrice,
    salePrice,
    categoryIds: [categoryId],
    images: [img(image)],
    options: [{ id: i + 3, name: '기본', price: 0 }],
    createdOrder: i + 2,
  })),
]

/**
 * Finite stock by option id, so the demo shows a sold-out and an almost sold-out product.
 * The seed itself leaves every option unlimited.
 */
export const DEMO_STOCK: Record<number, number> = {
  9: 3, // 소프트 매트 립 틴트 로즈
  12: 0, // 퍼퓸 바디워시 피그
}

// V6 demo coupons, issued to the demo member on first login.
export const DEMO_COUPONS = [
  { couponId: 1, couponName: '신규 회원 3000원 쿠폰', discountType: 'FIXED_AMOUNT', discountValue: 3000, minOrderAmount: 10000 },
  { couponId: 2, couponName: '10% 할인 쿠폰', discountType: 'PERCENTAGE', discountValue: 10, minOrderAmount: 30000 },
  { couponId: 3, couponName: '무료 배송 쿠폰', discountType: 'FREE_SHIPPING', discountValue: 0, minOrderAmount: 15000 },
] as const

/** Demo sign-in shown on the login screen. Any valid email/password also works. */
export const DEMO_ACCOUNT = { email: 'demo@example.com', password: 'demo1234', name: '데모 회원' }

/** Starting point balance for the demo member (not seeded; demo-only value). */
export const DEMO_START_POINTS = 5000

export const DEMO_POPULAR_KEYWORDS = ['선크림', '토너', '마스크팩', '쿠션', '샴푸', '립 틴트']

// Mirrors DomainProperties defaults used by OrderPricingCalculator.
export const FREE_SHIPPING_THRESHOLD = 30000
export const DEFAULT_SHIPPING_FEE = 3000
