import { useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError } from '@/lib/api'
import { fetchCart } from '@/lib/cart'
import { amountOf, countOf, lineProblem, orderLines } from '@/lib/checkout'
import { IS_DEMO } from '@/lib/demo'
import { errorMessage } from '@/lib/errors'
import { formatKrw } from '@/lib/format'
import { getMyCoupons, getMySummary } from '@/lib/mypage'
import { confirmPayment, createOrder, fetchAddresses, insufficientPointsMessage, refreshAfterOrderChange } from '@/lib/orders'
import { bestCoupon, couponDiscount, isCouponAvailable, meetsCouponMinimum, quoteOrder, type MemberCoupon, type OrderQuote } from '@/lib/pricing'
import type { AddressResponse, CartItem, CreateOrderRequest } from '@/lib/types'
import { usePageTitle } from '@/lib/usePageTitle'
import AddressForm from '@/components/AddressForm/AddressForm'
import CouponTicket from '@/components/CouponTicket/CouponTicket'
import EmptyState from '@/components/EmptyState/EmptyState'
import ErrorState from '@/components/ErrorState/ErrorState'
import Icon from '@/components/Icon/Icon'
import ShoppingSteps from '@/components/ShoppingSteps/ShoppingSteps'
import cart from './Cart.module.css'
import styles from './Checkout.module.css'

/** Creates the order and confirms the mock payment. */
function usePlaceOrder(onFailed: (error: unknown) => void) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  // One Idempotency-Key per distinct order attempt: a retry after a network error
  // re-sends the same key (so the server returns the same order instead of creating
  // a duplicate); changing the lines, address, coupon, or points starts a new attempt.
  const attempt = useRef<{ signature: string; orderKey: string; paymentKey: string } | null>(null)

  return useMutation({
    mutationFn: async (body: CreateOrderRequest) => {
      const signature = JSON.stringify(body)
      if (attempt.current?.signature !== signature) {
        attempt.current = { signature, orderKey: crypto.randomUUID(), paymentKey: crypto.randomUUID() }
      }
      const { orderKey, paymentKey } = attempt.current
      const order = await createOrder(body, orderKey)
      return confirmPayment({ orderNo: order.orderNo, paymentKey: String(order.paymentKey), amount: order.amount }, paymentKey)
    },
    onSuccess: ({ orderNo }) => {
      attempt.current = null
      refreshAfterOrderChange(queryClient)
      navigate(`/orders/${encodeURIComponent(orderNo)}`, { replace: true, state: { justOrdered: true } })
    },
    onError: onFailed,
  })
}

function AddressSection({ addresses, selectedId, onSelect }: {
  addresses: AddressResponse[]
  selectedId: number | null
  onSelect: (id: number) => void
}) {
  const [adding, setAdding] = useState(addresses.length === 0)
  return (
    <section className="sheet" aria-labelledby="address-title">
      <div className="sheet__head">
        <h2 id="address-title" className="sheet__title">배송지</h2>
        {!adding && <button type="button" className="text-link" onClick={() => setAdding(true)}><Icon name="plus" size={16} />새 배송지 추가</button>}
      </div>
      {addresses.length > 0 && (
        <ul className={styles.choices}>
          {addresses.map((address) => (
            <li key={address.id}>
              <label className={styles.choice}>
                <input type="radio" name="address" checked={selectedId === address.id} onChange={() => onSelect(address.id)} />
                <span className={styles.address}>
                  <strong>{address.recipientName}{address.isDefault && <span className={styles.tag}>기본</span>}</strong>
                  <span>({address.zipcode}) {address.addressMain} {address.addressDetail}</span>
                  <span>{address.phone}</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}
      {adding && (
        <div className={addresses.length > 0 ? styles.newAddress : undefined}>
          <AddressForm
            onSaved={(address) => { onSelect(address.id); setAdding(false) }}
            onCancel={addresses.length > 0 ? () => setAdding(false) : undefined}
          />
        </div>
      )}
    </section>
  )
}

function CouponSection({ coupons, amount, selected, onSelect }: {
  coupons: MemberCoupon[]
  amount: number
  selected: MemberCoupon | null
  onSelect: (id: number | null) => void
}) {
  const [open, setOpen] = useState(false)
  const available = coupons.filter((coupon) => isCouponAvailable(coupon))
  const best = bestCoupon(coupons, amount)
  const choose = (id: number | null) => {
    onSelect(id)
    setOpen(false)
  }

  return (
    <section className="sheet" aria-labelledby="coupon-title">
      <h2 id="coupon-title" className={`sheet__title ${styles.title}`}>쿠폰</h2>
      {available.length === 0 ? <p className={styles.quiet}>쓸 수 있는 쿠폰이 없습니다.</p> : (
        <>
          <button type="button" className={styles.couponToggle} onClick={() => setOpen(!open)} aria-expanded={open}>
            <span>
              {selected ? `${selected.couponName} 적용` : `쿠폰 선택 (${available.length}장 보유)`}
            </span>
            <Icon name="down" size={18} className={open ? styles.up : undefined} />
          </button>
          {best && best.id !== selected?.id && !open && (
            <button type="button" className="text-link" onClick={() => choose(best.id)}>
              가장 많이 할인되는 쿠폰 쓰기 (-{formatKrw(Math.round(couponDiscount(best, amount)))})
            </button>
          )}
          {open && (
            <ul className={styles.choices} aria-label="쿠폰 선택">
              <li>
                <button type="button" className={styles.noCoupon} aria-pressed={selected === null} onClick={() => choose(null)}>쿠폰 쓰지 않기</button>
              </li>
              {available.map((coupon) => {
                const saving = Math.round(couponDiscount(coupon, amount))
                const reached = meetsCouponMinimum(coupon, amount)
                const usable = reached && saving > 0
                return (
                  <li key={coupon.id}>
                    <button type="button" className={styles.coupon} aria-pressed={selected?.id === coupon.id} disabled={!usable} onClick={() => choose(coupon.id)}>
                      <CouponTicket coupon={coupon} muted={!usable}>
                        <span className={usable ? styles.saves : undefined}>
                          {!reached && `${formatKrw(coupon.minOrderAmount! - amount)} 더 담으면 쓸 수 있습니다.`}
                          {reached && (usable ? `이 주문에서 ${formatKrw(saving)} 할인` : '이미 무료배송이라 더 할인되지 않습니다.')}
                        </span>
                      </CouponTicket>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}
    </section>
  )
}

function PointSection({ balance, quote, value, error, onChange }: {
  balance: number
  quote: OrderQuote
  value: string
  error: string | null
  onChange: (value: string) => void
}) {
  return (
    <section className="sheet" aria-labelledby="point-title">
      <div className="sheet__head">
        <h2 id="point-title" className="sheet__title">포인트</h2>
        <p className={styles.quiet}>보유 {formatKrw(balance)}</p>
      </div>
      <div className={styles.points}>
        <input
          type="text"
          inputMode="numeric"
          className="field__input"
          value={value}
          onChange={(event) => onChange(event.target.value.replace(/\D/g, ''))}
          placeholder="0"
          aria-label="사용할 포인트 금액"
          aria-describedby={error ? 'point-error' : undefined}
          aria-invalid={Boolean(error)}
        />
        <button type="button" className="btn btn--outline" onClick={() => onChange(String(quote.maxPoints))} disabled={quote.maxPoints === 0}>전액 사용</button>
      </div>
      {error && <p id="point-error" className="form-error" role="alert">{error}</p>}
    </section>
  )
}

function OrderLines({ lines }: { lines: CartItem[] }) {
  return (
    <section className="sheet" aria-labelledby="lines-title">
      <div className="sheet__head">
        <h2 id="lines-title" className="sheet__title">주문 상품 {countOf(lines)}개</h2>
        <Link to="/cart" className="text-link">장바구니에서 고치기</Link>
      </div>
      <ul className={styles.lines}>
        {lines.map((item) => (
          <li key={item.cartItemId}>
            <span className="thumb" aria-hidden="true">{item.thumbnailUrl && <img src={item.thumbnailUrl} alt="" />}</span>
            <span className={styles.lineText}>
              <strong>{item.productName}</strong>
              <span>{item.optionName} · {item.quantity}개</span>
              {lineProblem(item) && <span className="form-error">{lineProblem(item)}</span>}
            </span>
            <span className={styles.lineTotal}>{formatKrw(item.lineSubtotal)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default function Checkout() {
  usePageTitle('주문 확인')
  const queryClient = useQueryClient()
  const [params] = useSearchParams()
  const [addressId, setAddressId] = useState<number | null>(null)
  const [couponId, setCouponId] = useState<number | null>(null)
  const [pointInput, setPointInput] = useState('')
  const [failure, setFailure] = useState<string | null>(null)

  const cartQuery = useQuery({ queryKey: ['cart'], queryFn: ({ signal }) => fetchCart(signal) })
  const addressQuery = useQuery({ queryKey: ['addresses'], queryFn: ({ signal }) => fetchAddresses(signal) })
  const summaryQuery = useQuery({ queryKey: ['my-summary'], queryFn: ({ signal }) => getMySummary(signal) })
  const couponQuery = useQuery({ queryKey: ['my-coupons'], queryFn: ({ signal }) => getMyCoupons(signal) })
  const queries = [cartQuery, addressQuery, summaryQuery, couponQuery]

  const placeOrder = usePlaceOrder((error) => {
    if (error instanceof ApiError && error.code === 'INSUFFICIENT_POINTS') {
      // The balance may have changed since the page loaded: reload it so the
      // inline check below the input reflects the server's current balance.
      void queryClient.invalidateQueries({ queryKey: ['my-summary'] })
      setFailure(insufficientPointsMessage(quote.pointsUsed, quote.payable))
    } else {
      setFailure(errorMessage(error))
    }
  })

  const lines = orderLines(cartQuery.data?.items ?? [], params.get('items'))
  const amount = amountOf(lines)
  const coupon = couponQuery.data?.find((candidate) =>
    candidate.id === couponId && isCouponAvailable(candidate) && meetsCouponMinimum(candidate, amount)) ?? null
  const balance = summaryQuery.data?.pointBalance ?? 0
  const points = Number(pointInput || '0')
  // The fee keeps its own row; a free-shipping coupon shows up as a coupon discount.
  const quote = quoteOrder({ productAmount: amount, coupon, points, pointBalance: balance })
  const pointError = points > balance
    ? `보유 포인트(${formatKrw(balance)})를 초과할 수 없습니다.`
    : points > quote.payable ? '포인트는 주문금액을 초과할 수 없습니다.' : null

  if (queries.some((query) => !query.data)) {
    const failed = queries.find((query) => query.error)
    return (
      <div className={`app-container ${cart.page}`}>
        {failed
          ? (
            <ErrorState
              title="주문 정보를 불러오지 못했습니다"
              heading="h1"
              error={failed.error}
              onRetry={() => queries.forEach((query) => { if (query.error) void query.refetch() })}
              actions={<Link to="/cart" className="btn btn--outline">장바구니로 돌아가기</Link>}
            />
            )
          : <div className={`${cart.skeleton} skeleton-shimmer`} aria-busy="true" aria-label="주문 정보를 불러오는 중" />}
      </div>
    )
  }

  // The order leaves the cart before the page changes to the finished order.
  if (lines.length === 0 && !placeOrder.isSuccess) {
    return (
      <div className="app-container">
        <EmptyState
          icon="bag"
          heading="h1"
          title="주문할 상품이 없습니다"
          actions={
            <>
              <Link to="/cart" className="btn btn--primary">장바구니 보기</Link>
              <Link to="/search" className="btn btn--outline">상품 둘러보기</Link>
            </>
          }
        >
          <p>이미 주문했거나 장바구니에서 삭제한 상품입니다.</p>
        </EmptyState>
      </div>
    )
  }

  const addresses = addressQuery.data!
  const address = addresses.find((candidate) => candidate.id === addressId)
    ?? addresses.find((candidate) => candidate.isDefault) ?? addresses[0]
  const blocked = lines.some((item) => lineProblem(item) !== null)

  const submit = () => {
    if (!address || pointError || placeOrder.isPending) return
    setFailure(null)
    placeOrder.mutate({
      items: lines.map(({ productOptionId, quantity }) => ({ productOptionId, quantity })),
      deliveryAddressId: address.id,
      couponId: coupon?.id ?? null,
      usePointAmount: quote.pointsUsed > 0 ? quote.pointsUsed : null,
    })
  }

  return (
    <div className={`app-container ${cart.page}`}>
      <header className={cart.header}>
        <h1 className={cart.heading}>주문 확인</h1>
        <ShoppingSteps current={2} />
      </header>

      <div className={cart.layout}>
        <div className={styles.sections}>
          <AddressSection addresses={addresses} selectedId={address?.id ?? null} onSelect={setAddressId} />
          <OrderLines lines={lines} />
          <CouponSection coupons={couponQuery.data!} amount={amount} selected={coupon} onSelect={setCouponId} />
          <PointSection balance={balance} quote={quote} value={pointInput} error={pointError} onChange={setPointInput} />
        </div>

        <aside className={`sheet receipt ${cart.summary}`} aria-label="결제 정보">
          <h2 className="sheet__title">결제 금액</h2>
          <dl className="amounts">
            <div><dt>상품 금액</dt><dd>{formatKrw(amount)}</dd></div>
            <div><dt>배송비</dt><dd>{quote.shipping === 0 ? '무료' : formatKrw(quote.shipping)}</dd></div>
            {quote.discount > 0 && <div><dt>쿠폰 할인</dt><dd className="amounts__off">-{formatKrw(quote.discount)}</dd></div>}
            {quote.pointsUsed > 0 && <div><dt>포인트 사용</dt><dd className="amounts__off">-{formatKrw(quote.pointsUsed)}</dd></div>}
            <div className="amounts__total"><dt>총 결제 금액</dt><dd>{formatKrw(quote.total)}</dd></div>
          </dl>

          {failure && <p className="form-error" role="alert">{failure}</p>}

          <button
            type="button"
            className="btn btn--primary btn--block"
            onClick={submit}
            disabled={placeOrder.isPending || !address || blocked || Boolean(pointError)}
            aria-busy={placeOrder.isPending}
          >
            {placeOrder.isPending ? '주문하는 중' : `${formatKrw(quote.total)} ${IS_DEMO ? '데모 주문하기' : '결제하기'}`}
          </button>
          <p className={cart.note}>
            {!address
              ? '배송지를 저장하면 주문할 수 있습니다.'
              : blocked
                ? '살 수 없는 상품을 장바구니에서 빼면 주문할 수 있습니다.'
                : IS_DEMO
                  ? '실제 결제와 배송 없이 주문 과정만 체험합니다. 실제 주소 대신 샘플 주소를 써주세요.'
                  : '주문 내용을 확인한 뒤 결제해주세요.'}
          </p>
        </aside>
      </div>
    </div>
  )
}
