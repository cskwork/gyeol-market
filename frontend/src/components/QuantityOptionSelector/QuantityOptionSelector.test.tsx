import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import QuantityOptionSelector, { type SelectedOption } from './QuantityOptionSelector'
import type { ProductOptionSummary } from '@/lib/types'
import { byText, click, render, type Rendered } from '@/testing/render'

const OPTIONS: ProductOptionSummary[] = [
  { optionId: 1, optionName: '50ml', optionPrice: 0, status: 'ON_SALE', availableQuantity: null },
  { optionId: 2, optionName: '100ml', optionPrice: 5000, status: 'ON_SALE', availableQuantity: null },
]

// Stands in for ProductDetailView: the parent stores the selection in its own state.
function Parent({ onSelected }: { onSelected: (s: SelectedOption[]) => void }) {
  const [selected, setSelected] = useState<SelectedOption[]>([])
  return (
    <>
      <QuantityOptionSelector
        options={OPTIONS}
        unitPrice={20000}
        onChange={(next) => { setSelected(next); onSelected(next) }}
      />
      <output>{selected.map((s) => `${s.optionId}x${s.quantity}`).join(',')}</output>
    </>
  )
}

describe('QuantityOptionSelector', () => {
  let view: Rendered | undefined
  afterEach(() => { view?.unmount(); vi.restoreAllMocks() })

  it('notifies the parent without a "Cannot update a component while rendering" warning', () => {
    const consoleError = vi.spyOn(console, 'error')
    const onSelected = vi.fn()
    view = render(<Parent onSelected={onSelected} />)
    const choose = (name: RegExp) => click(byText(view!.container, 'button[aria-pressed]', name))

    choose(/^50ml/)
    choose(/^100ml/)
    click(view.container.querySelector('button[aria-label="50ml 수량 늘리기"]'))
    click(view.container.querySelector('button[aria-label="50ml 옵션 제거"]'))

    expect(consoleError).not.toHaveBeenCalled()
    expect(onSelected.mock.calls.map(([s]) => s.map((o: SelectedOption) => `${o.optionId}x${o.quantity}`).join(','))).toEqual([
      '1x1',
      '1x1,2x1',
      '1x2,2x1',
      '2x1',
    ])
    expect(view.container.querySelector('output')?.textContent).toBe('2x1')
  })

  it('ignores re-selecting an option that is already chosen', () => {
    const onSelected = vi.fn()
    view = render(<Parent onSelected={onSelected} />)
    const choose = (name: RegExp) => click(byText(view!.container, 'button[aria-pressed]', name))
    choose(/^100ml/)
    choose(/^100ml/)
    expect(onSelected).toHaveBeenCalledTimes(1)
  })

  it('shows a sold-out option without letting anyone choose it', () => {
    const onSelected = vi.fn()
    view = render(
      <QuantityOptionSelector
        options={[...OPTIONS, { optionId: 3, optionName: '리필', optionPrice: 0, status: 'SOLD_OUT', availableQuantity: 0 }]}
        unitPrice={20000}
        onChange={onSelected}
      />,
    )
    const refill = byText<HTMLButtonElement>(view.container, 'button', '리필')
    expect(refill?.textContent).toContain('품절')
    click(refill)
    expect(refill?.disabled).toBe(true)
    expect(onSelected).not.toHaveBeenCalled()
  })
})
