import { useId, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { addressError, normalizeAddress } from '@/lib/address'
import { useAction } from '@/lib/useAction'
import { errorMessage } from '@/lib/errors'
import { createAddress, updateAddress } from '@/lib/orders'
import type { AddressResponse, CreateAddressRequest } from '@/lib/types'
import styles from './AddressForm.module.css'

type TextField = Exclude<keyof CreateAddressRequest, 'isDefault'>

const FIELDS: { name: TextField; label: string; placeholder: string; autoComplete: string; maxLength: number; type?: string }[] = [
  { name: 'recipientName', label: '받는 사람', placeholder: '홍길동', autoComplete: 'shipping name', maxLength: 100 },
  { name: 'phone', label: '휴대전화', placeholder: '010-0000-0000', autoComplete: 'shipping tel', maxLength: 20, type: 'tel' },
  { name: 'zipcode', label: '우편번호', placeholder: '12345', autoComplete: 'shipping postal-code', maxLength: 10 },
  { name: 'addressMain', label: '주소', placeholder: '도로명 또는 지번 주소', autoComplete: 'shipping address-line1', maxLength: 255 },
  { name: 'addressDetail', label: '상세 주소 (선택)', placeholder: '동과 호수', autoComplete: 'shipping address-line2', maxLength: 255 },
]

/** Adds a delivery address, or edits `address` when one is given. */
export default function AddressForm({ address, onSaved, onCancel }: {
  address?: AddressResponse
  onSaved: (address: AddressResponse) => void
  onCancel?: () => void
}) {
  const id = useId()
  const queryClient = useQueryClient()
  const [form, setForm] = useState<CreateAddressRequest>({
    recipientName: address?.recipientName ?? '',
    phone: address?.phone ?? '',
    zipcode: address?.zipcode ?? '',
    addressMain: address?.addressMain ?? '',
    addressDetail: address?.addressDetail ?? '',
    isDefault: address?.isDefault ?? false,
  })
  const [invalid, setInvalid] = useState<ReturnType<typeof addressError>>(null)

  const save = useAction({
    mutationFn: (body: CreateAddressRequest) => (address ? updateAddress(address.id, body) : createAddress(body)),
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({ queryKey: ['addresses'] })
      onSaved(saved)
    },
  })

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    if (save.isPending) return
    const body = normalizeAddress(form)
    const problem = addressError(body)
    setInvalid(problem)
    if (problem) document.getElementById(`${id}-${problem.field}`)?.focus()
    else save.mutate(body)
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate aria-label={address ? '배송지 수정' : '새 배송지'}>
      {FIELDS.map(({ name, label, ...input }) => (
        <div key={name} className={`field ${styles[name] ?? ''}`}>
          <label className="field__label" htmlFor={`${id}-${name}`}>{label}</label>
          <input
            id={`${id}-${name}`}
            className="field__input"
            value={form[name] ?? ''}
            onChange={(event) => { setForm({ ...form, [name]: event.target.value }); setInvalid(null) }}
            aria-invalid={invalid?.field === name || undefined}
            aria-describedby={invalid?.field === name ? `${id}-error` : undefined}
            {...input}
          />
        </div>
      ))}
      {address?.isDefault
        ? <p className={`field__hint ${styles.wide}`}>기본 배송지입니다. 다른 배송지를 기본으로 정하면 바뀝니다.</p>
        : (
          <label className={`checkbox-row ${styles.wide}`}>
            <input type="checkbox" checked={form.isDefault} onChange={(event) => setForm({ ...form, isDefault: event.target.checked })} />
            기본 배송지로 정하기
          </label>
          )}
      {(invalid || save.isError) && (
        <p id={`${id}-error`} className={`form-error ${styles.wide}`} role="alert">{invalid?.message ?? errorMessage(save.error)}</p>
      )}
      <div className={`${styles.actions} ${styles.wide}`}>
        <button type="submit" className="btn btn--primary" disabled={save.isPending} aria-busy={save.isPending}>
          {save.isPending ? '저장하는 중' : '배송지 저장'}
        </button>
        {onCancel && <button type="button" className="btn btn--outline" onClick={onCancel} disabled={save.isPending}>취소</button>}
      </div>
    </form>
  )
}
