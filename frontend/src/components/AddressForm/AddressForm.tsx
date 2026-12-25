import { useEffect, useId, useImperativeHandle, useState, type Ref } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { addressError, addressValues, normalizeAddress, SAMPLE_ADDRESS, ZIPCODE_SEARCH } from '@/lib/address'
import { useAction } from '@/lib/useAction'
import { IS_DEMO } from '@/lib/demo'
import { errorMessage } from '@/lib/errors'
import { saveAddress } from '@/lib/orders'
import type { AddressResponse, CreateAddressRequest } from '@/lib/types'
import Icon from '@/components/Icon/Icon'
import styles from './AddressForm.module.css'

type TextField = Exclude<keyof CreateAddressRequest, 'isDefault'>

const FIELDS: { name: TextField; label: string; placeholder: string; autoComplete: string; maxLength: number; type?: string; inputMode?: 'numeric' }[] = [
  { name: 'recipientName', label: '받는 사람', placeholder: '홍길동', autoComplete: 'shipping name', maxLength: 100 },
  { name: 'phone', label: '휴대전화', placeholder: '010-0000-0000', autoComplete: 'shipping tel', maxLength: 20, type: 'tel' },
  { name: 'zipcode', label: '우편번호', placeholder: '숫자 5자리', autoComplete: 'shipping postal-code', maxLength: 10, inputMode: 'numeric' },
  { name: 'addressMain', label: '주소', placeholder: '도로명 또는 지번 주소', autoComplete: 'shipping address-line1', maxLength: 255 },
  { name: 'addressDetail', label: '상세 주소 (선택)', placeholder: '동과 호수', autoComplete: 'shipping address-line2', maxLength: 255 },
]

export interface AddressFormHandle {
  /** The address ready to save, or null after pointing at the field to correct. */
  check: () => CreateAddressRequest | null
}

/** Adds a delivery address, or edits `address` when one is given. */
export default function AddressForm({ address, values, checkFirst = false, buttons = true, onChange, onSaved, onCancel, handle }: {
  address?: AddressResponse
  /** What was typed before, when the page keeps it. */
  values?: CreateAddressRequest
  /** Points at a problem straight away. */
  checkFirst?: boolean
  /** Without its own buttons, the page saves the address through `handle`. */
  buttons?: boolean
  onChange?: (values: CreateAddressRequest) => void
  onSaved: (address: AddressResponse) => void
  onCancel?: () => void
  handle?: Ref<AddressFormHandle>
}) {
  const id = useId()
  const queryClient = useQueryClient()
  const [form, setForm] = useState<CreateAddressRequest>(values ?? addressValues(address))
  const [invalid, setInvalid] = useState<ReturnType<typeof addressError>>(null)

  const save = useAction({
    mutationFn: (body: CreateAddressRequest) => saveAddress(address?.id ?? null, body),
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({ queryKey: ['addresses'] })
      onSaved(saved)
    },
  })

  const change = (next: CreateAddressRequest) => {
    setForm(next)
    setInvalid(null)
    onChange?.(next)
  }
  const fillSample = () => change({
    ...form,
    ...SAMPLE_ADDRESS,
    recipientName: form.recipientName.trim() || SAMPLE_ADDRESS.recipientName,
    phone: form.phone.trim() || SAMPLE_ADDRESS.phone,
  })
  const check = () => {
    const body = normalizeAddress(form)
    const problem = addressError(body)
    setInvalid(problem)
    if (problem) document.getElementById(`${id}-${problem.field}`)?.focus()
    return problem ? null : body
  }
  useImperativeHandle(handle, () => ({ check }))
  // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the form opens
  useEffect(() => { if (checkFirst) check() }, [])

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    if (save.isPending || !buttons) return
    const body = check()
    if (body) save.mutate(body)
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate aria-label={address ? '배송지 수정' : '새 배송지'}>
      {IS_DEMO && (
        <div className={`${styles.sample} ${styles.wide}`}>
          <p><strong>실제 주소는 적지 마세요.</strong> 체험용이라 배송되지 않습니다.</p>
          <button type="button" className="btn btn--outline btn--small" onClick={fillSample}><Icon name="pin" size={18} />샘플 주소로 채우기</button>
        </div>
      )}
      {FIELDS.map(({ name, label, ...input }) => (
        <div key={name} className={`field ${styles[name] ?? ''}`}>
          <div className={styles.labelRow}>
            <label className="field__label" htmlFor={`${id}-${name}`}>{label}</label>
            {name === 'zipcode' && <a href={ZIPCODE_SEARCH} target="_blank" rel="noopener noreferrer" className={styles.lookup}>우체국에서 찾기</a>}
          </div>
          <input
            id={`${id}-${name}`}
            className="field__input"
            value={form[name] ?? ''}
            onChange={(event) => change({ ...form, [name]: event.target.value })}
            aria-invalid={invalid?.field === name || undefined}
            aria-describedby={invalid?.field === name ? `${id}-error` : undefined}
            {...input}
          />
          {invalid?.field === name && <p id={`${id}-error`} className="form-error" role="alert">{invalid.message}</p>}
        </div>
      ))}
      {address?.isDefault
        ? <p className={`field__hint ${styles.wide}`}>기본 배송지입니다. 다른 배송지를 기본으로 정하면 바뀝니다.</p>
        : buttons && (
          <label className={`checkbox-row ${styles.wide}`}>
            <input type="checkbox" checked={form.isDefault} onChange={(event) => change({ ...form, isDefault: event.target.checked })} />
            기본 배송지로 정하기
          </label>
          )}
      {save.isError && <p className={`form-error ${styles.wide}`} role="alert">{errorMessage(save.error)}</p>}
      {buttons && (
        <div className={`${styles.actions} ${styles.wide}`}>
          <button type="submit" className="btn btn--primary" disabled={save.isPending} aria-busy={save.isPending}>
            {save.isPending ? '저장하는 중' : '배송지 저장'}
          </button>
          {onCancel && <button type="button" className="btn btn--outline" onClick={onCancel} disabled={save.isPending}>취소</button>}
        </div>
      )}
    </form>
  )
}
