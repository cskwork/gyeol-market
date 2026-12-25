import { useState, useEffect } from 'react'
import type { ProductOptionSummary } from '@/lib/types'
import { MAX_QUANTITY } from '@/lib/checkout'
import { formatKrw } from '@/lib/format'
import Icon from '@/components/Icon/Icon'
import QuantityStepper from '@/components/QuantityStepper/QuantityStepper'
import styles from './QuantityOptionSelector.module.css'

export interface SelectedOption {
  optionId: number
  optionName: string
  optionPrice: number
  quantity: number
}

const LOW_STOCK = 5

interface QuantityOptionSelectorProps {
  options: ProductOptionSummary[]
  /** Product sale price; each option's price is added on top of it. */
  unitPrice: number
  onChange: (selected: SelectedOption[]) => void
}

export default function QuantityOptionSelector({ options, unitPrice, onChange }: QuantityOptionSelectorProps) {
  const [selected, setSelected] = useState<SelectedOption[]>([])

  // Only options the backend reports as ON_SALE can be bought.
  const activeOptions = options.filter((o) => o.status === 'ON_SALE')

  // A product with a single purchasable option (e.g. "기본") needs no choice:
  // preselect it so the buy buttons work straight away.
  const soleOption = activeOptions.length === 1 ? activeOptions[0] : null
  useEffect(() => {
    if (!soleOption) return
    const next = [{ optionId: soleOption.optionId, optionName: soleOption.optionName, optionPrice: soleOption.optionPrice, quantity: 1 }]
    setSelected(next)
    onChange(next)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once per product option
  }, [soleOption?.optionId])

  // Notify the parent from the event handler, never inside a setState updater:
  // updaters run during render, and updating ProductDetailView there makes React
  // warn "Cannot update a component while rendering a different component".
  const commit = (next: SelectedOption[]) => {
    setSelected(next)
    onChange(next)
  }

  const choose = (opt: ProductOptionSummary) => {
    if (selected.some((s) => s.optionId === opt.optionId)) return
    commit([...selected, { optionId: opt.optionId, optionName: opt.optionName, optionPrice: opt.optionPrice, quantity: 1 }])
  }

  const updateQty = (optionId: number, quantity: number) => {
    commit(selected.map((s) => (s.optionId === optionId ? { ...s, quantity } : s)))
  }

  const removeOption = (optionId: number) => {
    commit(selected.filter((s) => s.optionId !== optionId))
  }

  return (
    <div className={styles.root}>
      {options.length > 1 && (
        <fieldset className={styles.options}>
          <legend>옵션 선택</legend>
          <div className={styles.choices}>
            {options.filter((opt) => opt.status === 'ON_SALE' || opt.status === 'SOLD_OUT').map((opt) => {
              const soldOut = opt.status === 'SOLD_OUT' || opt.availableQuantity === 0
              return (
                <button
                  key={opt.optionId}
                  type="button"
                  className={styles.choice}
                  aria-pressed={selected.some((s) => s.optionId === opt.optionId)}
                  disabled={soldOut}
                  onClick={() => choose(opt)}
                >
                  <span className={styles.choiceName}>{opt.optionName}</span>
                  <span className={styles.choicePrice}>{soldOut ? '품절' : formatKrw(unitPrice + opt.optionPrice)}</span>
                  {!soldOut && opt.availableQuantity !== null && opt.availableQuantity <= LOW_STOCK && (
                    <span className={styles.choiceStock}>{opt.availableQuantity}개 남음</span>
                  )}
                </button>
              )
            })}
          </div>
        </fieldset>
      )}

      {selected.length > 0 && (
        <ul className={styles.selectedList} aria-label="선택한 옵션">
          {selected.map((s) => {
            const stock = options.find((o) => o.optionId === s.optionId)?.availableQuantity ?? null
            const max = Math.min(MAX_QUANTITY, stock ?? MAX_QUANTITY)
            const low = stock !== null && stock <= LOW_STOCK
            return (
            <li key={s.optionId} className={styles.selectedRow}>
              <span className={styles.selectedName}>{soleOption ? '수량' : s.optionName}</span>
              <QuantityStepper
                name={s.optionName}
                value={s.quantity}
                max={max}
                onChange={(quantity) => updateQty(s.optionId, quantity)}
              />
              <span className={styles.subtotal}>{formatKrw((unitPrice + s.optionPrice) * s.quantity)}</span>
              {!soleOption && (
                <button type="button" className={styles.removeBtn} onClick={() => removeOption(s.optionId)} aria-label={`${s.optionName} 옵션 제거`}>
                  <Icon name="close" size={16} />
                </button>
              )}
              {(low || s.quantity >= max) && (
                <p className={styles.limit}>{low ? `${stock}개 남았습니다.` : `한 상품은 ${max}개까지 담을 수 있습니다.`}</p>
              )}
            </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
