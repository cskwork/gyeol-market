import type { ProductListItem } from './types'

/**
 * The daytime skincare order the home page explains. Each step finds its product
 * by name, so it keeps working when ids change; a step without one is left out.
 */
export const ROUTINE_STEPS = [
  { name: '씻기', keyword: '클렌징', why: '밤새 쌓인 유분과 먼지를 거품으로 씻어냅니다.' },
  { name: '결 정돈', keyword: '토너', why: '세안 직후에 발라 다음 단계가 고르게 발리게 합니다.' },
  { name: '집중', keyword: '세럼', why: '가벼운 제형을 크림보다 먼저 바릅니다.' },
  { name: '보습', keyword: '크림 70ml', why: '앞에서 바른 수분이 날아가지 않게 덮어줍니다.' },
  { name: '자외선 차단', keyword: '선크림', why: '아침 루틴의 마지막입니다. 외출하기 15분 전에 바릅니다.' },
] as const

export interface RoutineStep {
  name: string
  why: string
  product: ProductListItem
}

export function buildRoutine(products: ProductListItem[]): RoutineStep[] {
  return ROUTINE_STEPS.flatMap(({ name, why, keyword }) => {
    const product = products.find((candidate) => candidate.productName.includes(keyword))
    return product ? [{ name, why, product }] : []
  })
}
