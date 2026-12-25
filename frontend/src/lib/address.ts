import type { AddressResponse, CreateAddressRequest } from './types'

/** 우체국 (Korea Post) postcode search. */
export const ZIPCODE_SEARCH = 'https://www.epost.go.kr/search.RetrieveIntegrationNewZipCdList.comm'

/** A public building, so nobody needs to type a real home address into the demo. */
export const SAMPLE_ADDRESS = {
  recipientName: '홍길동',
  phone: '010-0000-0000',
  zipcode: '04524',
  addressMain: '서울 중구 세종대로 110',
  addressDetail: '샘플동 101호',
}

/** Form values of a saved address, or an empty form. */
export function addressValues(address?: AddressResponse): CreateAddressRequest {
  return {
    recipientName: address?.recipientName ?? '',
    phone: address?.phone ?? '',
    zipcode: address?.zipcode ?? '',
    addressMain: address?.addressMain ?? '',
    addressDetail: address?.addressDetail ?? '',
    isDefault: address?.isDefault ?? false,
  }
}

/** True while nothing has been typed into the form. */
export const isBlankAddress = ({ isDefault: _isDefault, ...texts }: CreateAddressRequest) =>
  Object.values(texts).every((text) => !text?.trim())

/** Matches MemberDtos.CreateAddressRequest; accepts a pasted mobile number too. */
export function normalizeAddress(address: CreateAddressRequest): CreateAddressRequest {
  return {
    ...address,
    recipientName: address.recipientName.trim(),
    phone: address.phone.trim().replace(/^(01[016789])(\d{3,4})(\d{4})$/, '$1-$2-$3'),
    zipcode: address.zipcode.trim(),
    addressMain: address.addressMain.trim(),
    addressDetail: address.addressDetail?.trim() || undefined,
  }
}

export function addressError(address: CreateAddressRequest): { field: keyof CreateAddressRequest; message: string } | null {
  const required = [
    ['recipientName', '받는 사람 이름을', 100],
    ['phone', '휴대전화 번호를', 20],
    ['zipcode', '우편번호를', Infinity],
    ['addressMain', '주소를', 255],
  ] as const
  for (const [field, label, max] of required) {
    if (!address[field].trim()) return { field, message: `${label} 입력해주세요.` }
    if (address[field].length > max) return { field, message: `${label} ${max}자 이내로 입력해주세요.` }
  }
  if (!/^01[016789]-\d{3,4}-\d{4}$/.test(address.phone)) {
    return { field: 'phone', message: '휴대전화 번호를 010-1234-5678 형식으로 입력해주세요.' }
  }
  if (!/^\d{5}$/.test(address.zipcode)) return { field: 'zipcode', message: '우편번호는 숫자 5자리로 입력해주세요.' }
  if ((address.addressDetail?.length ?? 0) > 255) {
    return { field: 'addressDetail', message: '상세 주소는 255자 이내로 입력해주세요.' }
  }
  return null
}
