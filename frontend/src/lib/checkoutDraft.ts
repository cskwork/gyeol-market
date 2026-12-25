import type { CreateAddressRequest } from './types'

// The order form as far as it was filled in. It stays in this tab until the order is placed, so
// going back or reloading loses nothing, and disappears with the tab because it holds an address.

const STORAGE_KEY = 'lunepick.checkoutDraft.v1'
const OWNER_KEY = 'lunepick.checkoutDraft.owner'

export interface AddressDraft {
  /** The saved address being corrected, or null for a new one. */
  id: number | null
  values: CreateAddressRequest
}

export interface CheckoutDraft {
  addressId: number | null
  couponId: number | null
  /** As typed. */
  points: string
  /** The open address form, or null when it is closed. */
  form: AddressDraft | null
}

export const EMPTY_DRAFT: CheckoutDraft = { addressId: null, couponId: null, points: '', form: null }

const text = (value: unknown) => (typeof value === 'string' ? value : '')
const id = (value: unknown) => (typeof value === 'number' && Number.isSafeInteger(value) ? value : null)

function readForm(stored: unknown): AddressDraft | null {
  const form = stored as { id?: unknown; values?: Record<string, unknown> } | null | undefined
  const values = form?.values
  if (typeof values !== 'object' || values === null) return null
  return {
    id: id(form!.id),
    values: {
      recipientName: text(values.recipientName),
      phone: text(values.phone),
      zipcode: text(values.zipcode),
      addressMain: text(values.addressMain),
      addressDetail: text(values.addressDetail),
      isDefault: values.isDefault === true,
    },
  }
}

export function readCheckoutDraft(): CheckoutDraft {
  try {
    const stored = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null') as Record<string, unknown> | null
    if (typeof stored !== 'object' || stored === null) return EMPTY_DRAFT
    return {
      addressId: id(stored.addressId),
      couponId: id(stored.couponId),
      points: text(stored.points).replace(/\D/g, ''),
      form: readForm(stored.form),
    }
  } catch {
    return EMPTY_DRAFT
  }
}

export function writeCheckoutDraft(draft: CheckoutDraft): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(draft))
  } catch {
    // Without storage the form still works; it only cannot be restored.
  }
}

/** On sign-in: after an expired session the same member goes on, anyone else starts empty. */
export function claimCheckoutDraft(email: string): void {
  const owner = email.trim().toLowerCase()
  try {
    if (sessionStorage.getItem(OWNER_KEY) !== owner) clearCheckoutDraft()
    sessionStorage.setItem(OWNER_KEY, owner)
  } catch {
    // Nothing was stored.
  }
}

export function clearCheckoutDraft(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY)
    sessionStorage.removeItem(OWNER_KEY)
  } catch {
    // Nothing was stored.
  }
}
