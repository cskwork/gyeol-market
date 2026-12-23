import { useState, useEffect, useRef } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { fetchCart } from '@/lib/cart'
import { fetchAddresses, createOrder, confirmPayment, createAddress, insufficientPointsMessage, refreshAfterOrderChange } from '@/lib/orders'
import { couponDiscount, isCouponAvailable, meetsCouponMinimum, quoteOrder, type MemberCoupon } from '@/lib/pricing'
import { formatKrw } from '@/lib/format'
import { usePageTitle } from '@/lib/usePageTitle'
import { getMySummary } from '@/lib/mypage'
import { apiGet, ApiError } from '@/lib/api'
import { useRequireAuth } from '@/lib/useRequireAuth'
import type { CreateAddressRequest } from '@/lib/types'
import styles from './Checkout.module.css'
import { IS_DEMO } from '@/lib/demo'
import { normalizeAddress, addressError } from '@/lib/address'
import ShoppingSteps from '@/components/ShoppingSteps/ShoppingSteps'

interface AddressFormData {
  recipientName: string
  phone: string
  zipcode: string
  addressMain: string
  addressDetail: string
  isDefault: boolean
}

const emptyForm: AddressFormData = {
  recipientName: '',
  phone: '',
  zipcode: '',
  addressMain: '',
  addressDetail: '',
  isDefault: false,
}

export default function Checkout() {
  useRequireAuth()
  usePageTitle('주문 확인')

  const navigate = useNavigate()
  const queryClient = useQueryClient()

  // One Idempotency-Key per distinct order attempt: a retry after a network error
  // re-sends the same key (so the server returns the same order instead of creating
  // a duplicate); changing the cart, address, coupon, or points starts a new attempt.
  const attemptRef = useRef<{ signature: string; orderKey: string; paymentKey: string } | null>(null)

  const [selectedAddressId, setSelectedAddressId] = useState<number | null>(null)
  const [showAddressForm, setShowAddressForm] = useState(false)
  const [addressForm, setAddressForm] = useState<AddressFormData>(emptyForm)
  const [formError, setFormError] = useState<string | null>(null)
  const [invalidAddressField, setInvalidAddressField] = useState<string | null>(null)
  const [globalError, setGlobalError] = useState<string | null>(null)

  // Coupon + point state
  const [selectedCouponId, setSelectedCouponId] = useState<number | null>(null)
  const [showCouponPanel, setShowCouponPanel] = useState(false)
  const [pointInput, setPointInput] = useState('')

  // Queries
  const { data: cart, isLoading: cartLoading, isError: cartError, refetch: refetchCart } = useQuery({
    queryKey: ['cart'],
    queryFn: ({ signal }) => fetchCart(signal),
  })

  const { data: addresses, isLoading: addressesLoading, isError: addressesError, refetch: refetchAddresses } = useQuery({
    queryKey: ['addresses'],
    queryFn: ({ signal }) => fetchAddresses(signal),
  })

  const { data: mySummary, isLoading: summaryLoading, isError: summaryError, refetch: refetchSummary } = useQuery({
    queryKey: ['my-summary'],
    queryFn: ({ signal }) => getMySummary(signal),
  })

  const { data: coupons, isLoading: couponsLoading, isError: couponsError, refetch: refetchCoupons } = useQuery({
    queryKey: ['my-coupons'],
    // Fetch all coupons; filter ISSUED (usable) client-side
    queryFn: ({ signal }) => apiGet<MemberCoupon[]>('/me/coupons', signal),
  })

  // Auto-select default address when addresses load
  useEffect(() => {
    if (addresses && addresses.length > 0 && selectedAddressId === null) {
      const defaultAddr = addresses.find((a) => a.isDefault) ?? addresses[0]
      setSelectedAddressId(defaultAddr.id)
    }
  }, [addresses, selectedAddressId])

  // Create address mutation
  const createAddressMutation = useMutation({
    mutationFn: (body: CreateAddressRequest) => createAddress(body),
    onSuccess: async (addr) => {
      setSelectedAddressId(addr.id)
      setShowAddressForm(false)
      setAddressForm(emptyForm)
      await refetchAddresses()
    },
    onError: (err: unknown) => {
      const msg = err instanceof ApiError ? err.message : '배송지 추가에 실패했습니다.'
      setFormError(msg)
    },
  })

  // Derived values
  const productAmount = cart?.totalAmount ?? 0
  const selectedCoupon = coupons?.find((c) => c.id === selectedCouponId
    && isCouponAvailable(c) && meetsCouponMinimum(c, productAmount)) ?? null
  const pointBalance = mySummary?.pointBalance ?? 0
  const requestedPoints = Number(pointInput || '0')
  // The fee keeps its own row; a free-shipping coupon shows up as a coupon discount.
  const quote = quoteOrder({ productAmount, coupon: selectedCoupon, points: requestedPoints, pointBalance })
  const pointError = requestedPoints > pointBalance
    ? `보유 포인트(${formatKrw(pointBalance)})를 초과할 수 없습니다.`
    : requestedPoints > quote.payable ? '포인트는 주문금액을 초과할 수 없습니다.' : null

  const handlePointInputChange = (raw: string) => {
    // Allow only digits
    const digits = raw.replace(/[^0-9]/g, '')
    setPointInput(digits)
  }

  const handleUseAllPoints = () => {
    setPointInput(String(quote.maxPoints))
  }

  // Place order mutation
  const placeMutation = useMutation({
    mutationFn: async () => {
      if (!cart || cart.items.length === 0) throw new Error('장바구니가 비어있습니다.')
      if (!selectedAddressId) throw new Error('배송지를 선택해주세요.')
      if (pointError) throw new Error(pointError)

      const body = {
        items: cart.items.map((item) => ({
          productOptionId: item.productOptionId,
          quantity: item.quantity,
        })),
        deliveryAddressId: selectedAddressId,
        couponId: selectedCoupon?.id ?? null,
        usePointAmount: quote.pointsUsed > 0 ? quote.pointsUsed : null,
      }
      const signature = JSON.stringify(body)
      if (attemptRef.current?.signature !== signature) {
        attemptRef.current = { signature, orderKey: crypto.randomUUID(), paymentKey: crypto.randomUUID() }
      }
      const { orderKey, paymentKey: paymentIdempotencyKey } = attemptRef.current

      const order = await createOrder(body, orderKey)

      const confirmed = await confirmPayment(
        {
          orderNo: order.orderNo,
          paymentKey: String(order.paymentKey),
          amount: order.amount,
        },
        paymentIdempotencyKey,
      )

      return { orderNo: confirmed.orderNo }
    },
    onSuccess: ({ orderNo }) => {
      attemptRef.current = null
      refreshAfterOrderChange(queryClient)
      navigate(`/orders/${encodeURIComponent(orderNo)}`, { replace: true, state: { justOrdered: true } })
    },
    onError: (err: unknown) => {
      if (err instanceof ApiError && err.code === 'INSUFFICIENT_POINTS') {
        // The balance may have changed since the page loaded: reload it so the
        // inline check below the input reflects the server's current balance.
        void queryClient.invalidateQueries({ queryKey: ['my-summary'] })
        setGlobalError(insufficientPointsMessage(quote.pointsUsed, quote.payable))
        return
      }
      const msg =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
          ? err.message
          : '주문 처리 중 오류가 발생했습니다.'
      setGlobalError(msg)
    },
  })

  const handleAddressFormSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)
    setInvalidAddressField(null)
    const address = normalizeAddress(addressForm)
    const invalid = addressError(address)
    if (invalid) {
      setFormError(invalid.message)
      setInvalidAddressField(invalid.field)
      document.getElementById(invalid.field)?.focus()
      return
    }
    createAddressMutation.mutate(address)
  }

  const isLoading = cartLoading || addressesLoading || summaryLoading || couponsLoading

  if (isLoading) {
    return (
      <div className={styles.page}>
        <div className="app-container">
          <div className={styles.skeleton} aria-busy="true" aria-label="체크아웃 로딩 중" />
        </div>
      </div>
    )
  }

  if (cartError || addressesError || summaryError || couponsError) {
    return (
      <div className={styles.page}>
        <div className="app-container error-state" role="alert">
          <p>주문 정보를 불러오지 못했습니다. 다시 시도해주세요.</p>
          <button type="button" className={styles.saveAddressBtn} onClick={() => {
            void refetchCart(); void refetchAddresses(); void refetchSummary(); void refetchCoupons()
          }}>다시 시도</button>
          <Link to="/cart">장바구니로 돌아가기</Link>
        </div>
      </div>
    )
  }

  if (!cart || cart.items.length === 0) {
    return (
      <div className={styles.page}>
        <div className="app-container empty-state">
          <h1 className="empty-state__title">주문할 상품이 없습니다</h1>
          <p>먼저 원하는 상품을 장바구니에 담아주세요.</p>
          <Link to="/search" className={styles.recoveryLink}>상품 둘러보기</Link>
        </div>
      </div>
    )
  }

  const availableCoupons = coupons?.filter((coupon) => isCouponAvailable(coupon)) ?? []

  return (
    <div className={styles.page}>
      <div className="app-container">
        <div className={styles.pageHeader}>
          <ShoppingSteps current={2} />
          <h1 className={styles.heading}>주문 확인</h1>
          <Link to="/cart" className={styles.backLink}>장바구니 수정</Link>
        </div>

        <div className={styles.layout}>
          {/* Left column */}
          <div className={styles.leftCol}>
            {/* Address section */}
            <section className={styles.section} aria-label="배송지">
              <h2 className={styles.sectionTitle}>배송지</h2>

              {addresses && addresses.length > 0 ? (
                <ul className={styles.addressList}>
                  {addresses.map((addr) => (
                    <li key={addr.id}>
                      <label
                        className={`${styles.addressCard} ${selectedAddressId === addr.id ? styles.selected : ''}`}
                      >
                        <input
                          type="radio"
                          name="address"
                          className={styles.radioInput}
                          checked={selectedAddressId === addr.id}
                          onChange={() => setSelectedAddressId(addr.id)}
                          aria-label={`${addr.recipientName} 배송지 선택`}
                        />
                        <div className={styles.addressInfo}>
                          <p className={styles.addressName}>
                            {addr.recipientName}
                            {addr.isDefault && (
                              <span className={styles.defaultBadge}>기본</span>
                            )}
                          </p>
                          <p className={styles.addressText}>
                            ({addr.zipcode}) {addr.addressMain}
                            {addr.addressDetail ? ` ${addr.addressDetail}` : ''}
                          </p>
                          <p className={styles.addressPhone}>{addr.phone}</p>
                        </div>
                      </label>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className={styles.noAddress}>등록된 배송지가 없습니다.</p>
              )}

              <button
                type="button"
                className={styles.addAddressBtn}
                aria-expanded={showAddressForm}
                onClick={() => setShowAddressForm((v) => !v)}
              >
                {showAddressForm ? '닫기' : '+ 새 배송지 추가'}
              </button>

              {showAddressForm && (
                <form
                  className={styles.addressForm}
                  onSubmit={handleAddressFormSubmit}
                  noValidate
                >
                  {formError && (
                    <p id="address-error" className={styles.formError} role="alert">
                      {formError}
                    </p>
                  )}

                  <div className={styles.formRow}>
                    <label className={styles.formLabel} htmlFor="recipientName">
                      수령인 *
                    </label>
                    <input
                      id="recipientName"
                      autoComplete="shipping name"
                      maxLength={100}
                      aria-invalid={invalidAddressField === 'recipientName'}
                      aria-describedby={invalidAddressField === 'recipientName' ? 'address-error' : undefined}
                      className={styles.formInput}
                      value={addressForm.recipientName}
                      onChange={(e) =>
                        setAddressForm((f) => ({ ...f, recipientName: e.target.value }))
                      }
                      placeholder="홍길동"
                    />
                  </div>

                  <div className={styles.formRow}>
                    <label className={styles.formLabel} htmlFor="phone">
                      연락처 *
                    </label>
                    <input
                      id="phone"
                      type="tel"
                      autoComplete="shipping tel"
                      maxLength={20}
                      aria-invalid={invalidAddressField === 'phone'}
                      aria-describedby={invalidAddressField === 'phone' ? 'address-error' : undefined}
                      className={styles.formInput}
                      value={addressForm.phone}
                      onChange={(e) =>
                        setAddressForm((f) => ({ ...f, phone: e.target.value }))
                      }
                      placeholder="010-0000-0000"
                    />
                  </div>

                  <div className={styles.formRow}>
                    <label className={styles.formLabel} htmlFor="zipcode">
                      우편번호 *
                    </label>
                    <input
                      id="zipcode"
                      autoComplete="shipping postal-code"
                      maxLength={10}
                      aria-invalid={invalidAddressField === 'zipcode'}
                      aria-describedby={invalidAddressField === 'zipcode' ? 'address-error' : undefined}
                      className={styles.formInput}
                      value={addressForm.zipcode}
                      onChange={(e) =>
                        setAddressForm((f) => ({ ...f, zipcode: e.target.value }))
                      }
                      placeholder="12345"
                    />
                  </div>

                  <div className={styles.formRow}>
                    <label className={styles.formLabel} htmlFor="addressMain">
                      기본 주소 *
                    </label>
                    <input
                      id="addressMain"
                      autoComplete="shipping address-line1"
                      maxLength={255}
                      aria-invalid={invalidAddressField === 'addressMain'}
                      aria-describedby={invalidAddressField === 'addressMain' ? 'address-error' : undefined}
                      className={styles.formInput}
                      value={addressForm.addressMain}
                      onChange={(e) =>
                        setAddressForm((f) => ({ ...f, addressMain: e.target.value }))
                      }
                      placeholder="서울시 강남구 테헤란로 123"
                    />
                  </div>

                  <div className={styles.formRow}>
                    <label className={styles.formLabel} htmlFor="addressDetail">
                      상세 주소
                    </label>
                    <input
                      id="addressDetail"
                      autoComplete="shipping address-line2"
                      maxLength={255}
                      className={styles.formInput}
                      value={addressForm.addressDetail}
                      onChange={(e) =>
                        setAddressForm((f) => ({ ...f, addressDetail: e.target.value }))
                      }
                      placeholder="101동 202호"
                    />
                  </div>

                  <label className={styles.checkboxRow}>
                    <input
                      type="checkbox"
                      checked={addressForm.isDefault}
                      onChange={(e) =>
                        setAddressForm((f) => ({ ...f, isDefault: e.target.checked }))
                      }
                    />
                    기본 배송지로 설정
                  </label>

                  <button
                    type="submit"
                    className={styles.saveAddressBtn}
                    disabled={createAddressMutation.isPending}
                    aria-busy={createAddressMutation.isPending}
                  >
                    {createAddressMutation.isPending ? '저장 중...' : '배송지 저장'}
                  </button>
                </form>
              )}
            </section>

            {/* Coupon section */}
            <section className={styles.section} aria-label="쿠폰">
              <h2 className={styles.sectionTitle}>쿠폰</h2>

              {availableCoupons.length === 0 ? (
                <p className={styles.noAddress}>사용 가능한 쿠폰이 없습니다.</p>
              ) : (
                <>
                  <button
                    type="button"
                    className={styles.couponToggleBtn}
                    onClick={() => setShowCouponPanel((v) => !v)}
                    aria-expanded={showCouponPanel}
                  >
                    {selectedCoupon
                      ? `선택됨: ${selectedCoupon.couponName}`
                      : `쿠폰 선택 (${availableCoupons.length}개 보유)`}
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      aria-hidden="true"
                      className={showCouponPanel ? styles.chevronUp : ''}
                    >
                      <polyline points="6 9 12 15 18 9" />
                    </svg>
                  </button>

                  {showCouponPanel && (
                    <ul className={styles.couponList} aria-label="쿠폰 선택">
                      {/* Option: no coupon */}
                      <li>
                        <button
                          type="button"
                          className={`${styles.couponOption} ${selectedCouponId === null ? styles.couponOptionSelected : ''}`}
                          onClick={() => {
                            setSelectedCouponId(null)
                            setShowCouponPanel(false)
                          }}
                          aria-pressed={selectedCouponId === null}
                        >
                          쿠폰 사용 안 함
                        </button>
                      </li>

                      {availableCoupons.map((coupon) => {
                        const discount = Math.round(couponDiscount(coupon, productAmount))
                        const isSelected = selectedCouponId === coupon.id
                        const meetsMin = meetsCouponMinimum(coupon, productAmount)
                        return (
                          <li key={coupon.id}>
                            <button
                              type="button"
                              className={`${styles.couponOption} ${isSelected ? styles.couponOptionSelected : ''} ${!meetsMin ? styles.couponOptionDisabled : ''}`}
                              onClick={() => {
                                if (!meetsMin) return
                                setSelectedCouponId(coupon.id)
                                setShowCouponPanel(false)
                              }}
                              disabled={!meetsMin}
                              aria-pressed={isSelected}
                            >
                              <div className={styles.couponOptionRow}>
                                <span className={styles.couponName}>{coupon.couponName}</span>
                                <span className={styles.couponDiscount}>
                                  {coupon.discountType === 'FREE_SHIPPING' ? '배송비 무료' : `-${formatKrw(discount)}`}
                                </span>
                              </div>
                              {!meetsMin && coupon.minOrderAmount !== null && (
                                <p className={styles.couponMinNote}>
                                  {formatKrw(coupon.minOrderAmount)} 이상 주문 시 사용 가능
                                </p>
                              )}
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </>
              )}
            </section>

            {/* Point section */}
            <section className={styles.section} aria-label="포인트">
              <h2 className={styles.sectionTitle}>포인트</h2>
              <p className={styles.pointBalance}>
                보유 포인트: <strong>{formatKrw(pointBalance)}</strong>
              </p>

              <div className={styles.pointInputRow}>
                <input
                  type="text"
                  inputMode="numeric"
                  className={`${styles.formInput} ${styles.pointInput} ${pointError ? styles.inputError : ''}`}
                  value={pointInput}
                  onChange={(e) => handlePointInputChange(e.target.value)}
                  placeholder="사용할 포인트"
                  aria-label="사용할 포인트 금액"
                  aria-describedby={pointError ? 'point-error' : undefined}
                  aria-invalid={Boolean(pointError)}
                />
                <button
                  type="button"
                  className={styles.pointAllBtn}
                  onClick={handleUseAllPoints}
                  disabled={quote.maxPoints === 0}
                >
                  전액 사용
                </button>
              </div>

              {pointError && (
                <p id="point-error" className={styles.formError} role="alert">
                  {pointError}
                </p>
              )}

              {quote.pointsUsed > 0 && !pointError && (
                <p className={styles.pointApplied}>
                  {formatKrw(quote.pointsUsed)} 포인트 적용
                </p>
              )}
            </section>

            {/* Order items summary */}
            <section className={styles.section} aria-label="주문 상품">
              <h2 className={styles.sectionTitle}>주문 상품</h2>
              {cart && cart.items.length > 0 ? (
                <ul className={styles.orderItemList}>
                  {cart.items.map((item) => (
                    <li key={item.cartItemId} className={styles.orderItem}>
                      <span className={styles.orderItemName}>
                        {item.productName}
                        {item.optionName ? ` · ${item.optionName}` : ''}
                      </span>
                      <span className={styles.orderItemQty}>× {item.quantity}</span>
                      <span className={styles.orderItemPrice}>
                        {formatKrw(item.lineSubtotal)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className={styles.noAddress}>장바구니가 비어있습니다.</p>
              )}
            </section>
          </div>

          {/* Right: payment summary */}
          <aside className={styles.summary} aria-label="결제 정보">
            <h2 className={styles.summaryTitle}>결제 금액</h2>

            <dl className={styles.summaryList}>
              <div className={styles.summaryRow}>
                <dt>상품 금액</dt>
                <dd>{cart ? formatKrw(cart.totalAmount) : '-'}</dd>
              </div>
              <div className={styles.summaryRow}>
                <dt>배송비</dt>
                <dd>
                  {quote.shipping === 0 ? (
                    <span className={styles.freeLabel}>무료</span>
                  ) : (
                    formatKrw(quote.shipping)
                  )}
                </dd>
              </div>
              {quote.discount > 0 && (
                <div className={styles.summaryRow}>
                  <dt>쿠폰 할인</dt>
                  <dd className={styles.discountAmount}>-{formatKrw(quote.discount)}</dd>
                </div>
              )}
              {quote.pointsUsed > 0 && (
                <div className={styles.summaryRow}>
                  <dt>포인트 사용</dt>
                  <dd className={styles.discountAmount}>-{formatKrw(quote.pointsUsed)}</dd>
                </div>
              )}
              {quote.discount === 0 && quote.pointsUsed === 0 && (
                <div className={styles.summaryRow}>
                  <dt>할인</dt>
                  <dd className={styles.noDiscount}>없음</dd>
                </div>
              )}
            </dl>

            <div className={styles.totalRow}>
              <span className={styles.totalLabel}>총 결제 금액</span>
              <strong className={styles.totalAmount}>{formatKrw(quote.total)}</strong>
            </div>

            {globalError && (
              <p className={styles.globalError} role="alert">
                {globalError}
              </p>
            )}

            <button
              type="button"
              className={styles.placeOrderBtn}
              onClick={() => { setGlobalError(null); placeMutation.mutate() }}
              disabled={
                placeMutation.isPending ||
                !selectedAddressId ||
                !cart ||
                cart.items.length === 0 ||
                Boolean(pointError)
              }
              aria-busy={placeMutation.isPending}
            >
              {placeMutation.isPending ? '주문 처리 중...' : `${formatKrw(quote.total)} ${IS_DEMO ? '데모 주문하기' : '결제하기'}`}
            </button>

            {!selectedAddressId && <p className={styles.disclaimer}>배송지를 추가하면 주문할 수 있습니다.</p>}
            <p className={styles.disclaimer}>{IS_DEMO ? '실제 결제와 배송 없이 주문 흐름만 체험합니다. 샘플 배송지를 입력해주세요.' : '주문 내용을 확인하였으며, 정보 제공 등에 동의합니다.'}</p>
          </aside>
        </div>
      </div>
    </div>
  )
}
