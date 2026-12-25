// The backend's envelope, status codes and paging for the demo handlers.
import type { DemoMember, DemoState } from './state'

export interface DemoRequest {
  state: DemoState
  method: string
  /** Path below /api, without the query. */
  path: string
  query: URLSearchParams
  body: Record<string, unknown>
  headers: Headers
}

/** Answers the paths it knows and returns undefined for the others. */
export type PublicHandler = (request: DemoRequest) => Result | undefined
export type MemberHandler = (request: DemoRequest, me: DemoMember) => Result | undefined

export class HttpError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message)
  }
}

export interface Result { status: number; body: unknown }

export const ok = (data: unknown, meta?: { page: number; size: number; total: number }): Result => ({
  status: 200,
  body: meta ? { success: true, data, meta } : { success: true, data },
})

export function page<T>(items: T[], q: URLSearchParams, defaultSize = 20): Result {
  const p = Math.max(0, Number(q.get('page') ?? 0) || 0)
  let size = Number(q.get('size') ?? defaultSize) || defaultSize
  if (size < 1 || size > 100) size = defaultSize
  return ok(items.slice(p * size, p * size + size), { page: p, size, total: items.length })
}

export const created = (data: unknown): Result => ({ status: 201, body: { success: true, data } })
