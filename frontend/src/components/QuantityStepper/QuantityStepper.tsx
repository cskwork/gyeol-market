import Icon from '@/components/Icon/Icon'
import styles from './QuantityStepper.module.css'

export default function QuantityStepper({ name, value, max = 99, disabled = false, onChange }: {
  /** What is being counted; read out with every button. */
  name: string
  value: number
  max?: number
  disabled?: boolean
  onChange: (next: number) => void
}) {
  return (
    <div className={styles.stepper} role="group" aria-label={`${name} 수량`}>
      <button type="button" onClick={() => onChange(value - 1)} disabled={disabled || value <= 1} aria-label={`${name} 수량 줄이기`}>
        <Icon name="minus" size={16} />
      </button>
      <span className={styles.count} aria-live="polite" aria-label={`수량 ${value}`}>{value}</span>
      <button type="button" onClick={() => onChange(value + 1)} disabled={disabled || value >= max} aria-label={`${name} 수량 늘리기`}>
        <Icon name="plus" size={16} />
      </button>
    </div>
  )
}
