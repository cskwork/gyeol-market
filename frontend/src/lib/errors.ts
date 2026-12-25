import { ApiError } from './api'

/** A sentence the shopper can act on; server messages are already written for them. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    // A failure without its own explanation: a crash, or a proxy answering for the server.
    const unexplained = error.status >= 500 && (!error.code || error.code === 'INTERNAL_ERROR')
    return unexplained ? '서버에 잠시 문제가 생겼습니다. 조금 뒤에 다시 시도해주세요.' : error.message
  }
  // fetch() rejects with a TypeError when no response arrives at all.
  if (error instanceof TypeError) return '서버에 연결하지 못했습니다. 인터넷 연결을 확인한 뒤 다시 시도해주세요.'
  return error instanceof Error && error.message ? error.message : '알 수 없는 문제가 생겼습니다. 다시 시도해주세요.'
}

export const isNotFound = (error: unknown) => error instanceof ApiError && error.status === 404

export const isSignedOut = (error: unknown) => error instanceof ApiError && error.status === 401
