import { describe, expect, it } from 'vitest'
import { addressError, normalizeAddress, SAMPLE_ADDRESS } from './address'
import { ApiError } from './api'
import { errorMessage } from './errors'
import { bestCoupon, type MemberCoupon } from './pricing'
import { SEARCH_SORT_OPTIONS, SORT_OPTIONS, sortFrom } from './products'
import { createQueryClient } from './queryClient'
import { normalizeReview, reviewError } from './reviews'

const ADDRESS = { recipientName: '샘플 회원', phone: '010-0000-0000', zipcode: '04524', addressMain: '샘플시 예시로 1', isDefault: false }

describe('address', () => {
  it('names the field that is missing or too long', () => {
    expect(addressError(ADDRESS)).toBeNull()
    expect(addressError({ ...ADDRESS, recipientName: '  ' })).toEqual({ field: 'recipientName', message: '받는 사람 이름을 입력해주세요.' })
    expect(addressError({ ...ADDRESS, recipientName: '가'.repeat(101) })?.message).toBe('받는 사람 이름을 100자 이내로 입력해주세요.')
    expect(addressError(normalizeAddress({ ...ADDRESS, phone: '123' }))?.field).toBe('phone')
  })

  it.each(['abc', '1234', '123456', '135-080'])('refuses the postcode %s', (zipcode) => {
    expect(addressError({ ...ADDRESS, zipcode })).toEqual({ field: 'zipcode', message: '우편번호는 숫자 5자리로 입력해주세요.' })
  })

  it('offers a sample address that passes its own check', () => {
    expect(addressError({ ...SAMPLE_ADDRESS, isDefault: false })).toBeNull()
  })
})

describe('review', () => {
  const REVIEW = { rating: 4, title: ' 제목 ', body: '  열 글자가 넘는 내용입니다.  ' }

  it('trims the text before checking it', () => {
    expect(normalizeReview(REVIEW)).toEqual({ rating: 4, title: '제목', body: '열 글자가 넘는 내용입니다.' })
    expect(reviewError(normalizeReview({ ...REVIEW, body: `짧다${' '.repeat(20)}` }))?.field).toBe('body')
  })

  it.each([0, 6, 3.5, Number.NaN])('refuses a rating of %s', (rating) => {
    expect(reviewError({ ...REVIEW, rating })?.field).toBe('rating')
  })

  it('refuses text above the limits', () => {
    expect(reviewError({ ...REVIEW, title: '가'.repeat(61) })?.field).toBe('title')
    expect(reviewError({ ...REVIEW, body: '가'.repeat(1001) })?.field).toBe('body')
    expect(reviewError({ ...REVIEW, body: '가'.repeat(1000) })).toBeNull()
  })
})

describe('errorMessage', () => {
  it('keeps explanations from the server but not a crash', () => {
    expect(errorMessage(new ApiError('이미 리뷰를 썼습니다.', 409, 'REVIEW_ALREADY_WRITTEN'))).toBe('이미 리뷰를 썼습니다.')
    expect(errorMessage(new ApiError('결제사가 거절했습니다.', 502, 'PAYMENT_CANCEL_REJECTED'))).toBe('결제사가 거절했습니다.')
    expect(errorMessage(new ApiError('Bad Gateway', 502))).toContain('서버에 잠시 문제')
    expect(errorMessage(new TypeError('Failed to fetch'))).toContain('인터넷 연결')
  })
})

describe('sortFrom', () => {
  it('falls back when the address holds an unknown sort', () => {
    expect(sortFrom('PRICE_ASC', SORT_OPTIONS, 'POPULAR')).toBe('PRICE_ASC')
    expect(sortFrom('RELEVANCE', SORT_OPTIONS, 'POPULAR')).toBe('POPULAR')
    expect(sortFrom('RELEVANCE', SEARCH_SORT_OPTIONS, 'LATEST')).toBe('RELEVANCE')
    expect(sortFrom(null, SORT_OPTIONS, 'LATEST')).toBe('LATEST')
  })
})

describe('bestCoupon', () => {
  const coupon = (id: number, change: Partial<MemberCoupon>): MemberCoupon => ({
    id, couponId: id, couponName: `쿠폰 ${id}`, discountType: 'FIXED_AMOUNT', discountValue: 3000, minOrderAmount: null, expiresAt: null,
    status: 'ISSUED', issuedAt: null, ...change,
  } as MemberCoupon)

  it('picks the largest saving for this order', () => {
    const fixed = coupon(1, {})
    const percent = coupon(2, { discountType: 'PERCENTAGE', discountValue: 10 })
    expect(bestCoupon([fixed, percent], 20_000)).toBe(fixed)
    expect(bestCoupon([fixed, percent], 50_000)).toBe(percent)
  })

  it('skips used, expired and out-of-reach coupons, and any that save nothing', () => {
    expect(bestCoupon([
      coupon(1, { status: 'USED' }),
      coupon(2, { expiresAt: '2020-01-01T00:00:00Z' }),
      coupon(3, { minOrderAmount: 90_000 }),
      coupon(4, { discountType: 'FREE_SHIPPING', discountValue: 0 }),
    ], 50_000)).toBeNull()
  })
})

it('sends requests while offline, so pages can explain the failure', () => {
  const { queries, mutations } = createQueryClient().getDefaultOptions()
  expect(queries?.networkMode).toBe('always')
  expect(mutations?.networkMode).toBe('always')
  const retry = queries?.retry as (failures: number, error: Error) => boolean
  expect(retry(0, new ApiError('없음', 404))).toBe(false)
  expect(retry(0, new TypeError('offline'))).toBe(true)
  expect(retry(1, new TypeError('offline'))).toBe(false)
})
