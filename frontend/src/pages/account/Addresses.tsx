import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAction } from '@/lib/useAction'
import { errorMessage } from '@/lib/errors'
import { deleteAddress, fetchAddresses, updateAddress } from '@/lib/orders'
import type { AddressResponse } from '@/lib/types'
import AddressForm from '@/components/AddressForm/AddressForm'
import EmptyState from '@/components/EmptyState/EmptyState'
import ErrorState from '@/components/ErrorState/ErrorState'
import checkout from '../Checkout.module.css'
import AccountPage from './AccountPage'
import styles from './Addresses.module.css'

function AddressCard({ address, onEdit }: { address: AddressResponse; onEdit: () => void }) {
  const queryClient = useQueryClient()
  const [asking, setAsking] = useState(false)
  const onSettled = () => queryClient.invalidateQueries({ queryKey: ['addresses'] })
  const makeDefault = useAction({
    mutationFn: () => updateAddress(address.id, { ...address, addressDetail: address.addressDetail ?? undefined, isDefault: true }),
    onSettled,
  })
  const remove = useAction({ mutationFn: () => deleteAddress(address.id), onSettled })
  const busy = makeDefault.isPending || remove.isPending
  const failure = makeDefault.error ?? remove.error

  return (
    <li className="sheet">
      <address className={`${checkout.address} ${styles.address}`}>
        <strong>{address.recipientName}{address.isDefault && <span className={checkout.tag}>기본</span>}</strong>
        <span>({address.zipcode}) {address.addressMain} {address.addressDetail}</span>
        <span>{address.phone}</span>
      </address>
      {asking ? (
        <div className={styles.actions} role="group" aria-label="배송지 삭제 확인">
          <p>이 배송지를 삭제할까요? 지난 주문에 적힌 주소는 그대로 남습니다.</p>
          <button type="button" className="btn btn--outline btn--small" autoFocus onClick={() => setAsking(false)} disabled={busy}>그대로 두기</button>
          <button type="button" className="btn btn--dark btn--small" onClick={() => remove.mutate()} disabled={busy}>{remove.isPending ? '삭제하는 중' : '삭제하기'}</button>
        </div>
      ) : (
        <div className={styles.actions}>
          <button type="button" className="btn btn--outline btn--small" onClick={onEdit} disabled={busy}>수정</button>
          <button type="button" className="btn btn--outline btn--small" onClick={() => setAsking(true)} disabled={busy}>삭제</button>
          {!address.isDefault && <button type="button" className="btn btn--outline btn--small" onClick={() => makeDefault.mutate()} disabled={busy}>기본으로 정하기</button>}
        </div>
      )}
      {failure && <p className="form-error" role="alert">{errorMessage(failure)}</p>}
    </li>
  )
}

export default function Addresses() {
  const { data, error, refetch } = useQuery({ queryKey: ['addresses'], queryFn: ({ signal }) => fetchAddresses(signal) })
  // An address id, 'new' for the empty form, or nothing open.
  const [editing, setEditing] = useState<number | 'new' | null>(null)
  const close = () => setEditing(null)
  const add = <button type="button" className="btn btn--primary btn--small" onClick={() => setEditing('new')}>새 배송지</button>

  return (
    <AccountPage title="배송지" count={data && `${data.length}곳`} action={data && data.length > 0 && editing !== 'new' && add}>
      {!data && (error
        ? <ErrorState title="배송지를 불러오지 못했습니다" error={error} onRetry={() => void refetch()} />
        : <div className={`${styles.skeleton} skeleton-shimmer`} aria-busy="true" aria-label="배송지를 불러오는 중" />)}

      {data && editing === 'new' && <div className="sheet"><AddressForm onSaved={close} onCancel={close} /></div>}

      {data?.length === 0 && editing !== 'new' && (
        <EmptyState icon="pin" title="저장한 배송지가 없습니다" actions={add}>
          <p>저장해두면 주문할 때 다시 쓰지 않아도 됩니다.</p>
        </EmptyState>
      )}

      {data && data.length > 0 && (
        <ul className={styles.list}>
          {data.map((address) => (editing === address.id
            ? <li key={address.id} className="sheet"><AddressForm address={address} onSaved={close} onCancel={close} /></li>
            : <AddressCard key={address.id} address={address} onEdit={() => setEditing(address.id)} />))}
        </ul>
      )}
    </AccountPage>
  )
}
