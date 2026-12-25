// In-browser stand-in for the Spring Boot API, used only when the storefront is
// built with VITE_DEMO=1. It answers the same /api paths with the same
// ApiResponse envelope, status codes, and error codes as the backend, so the
// pages and lib/api.ts run unchanged. State (members, cart, orders, wishlist,
// reviews) lives in localStorage; nothing leaves the browser.
import { account, addresses } from './account'
import { auth, requireMember, session } from './auth'
import { cart } from './cart'
import { catalog } from './catalog'
import { HttpError, type DemoRequest, type MemberHandler, type PublicHandler, type Result } from './http'
import { orders } from './orders'
import { memberReviews, publicReviews } from './reviews'
import { loadState, saveState } from './state'

export { resetDemoState } from './state'

const PUBLIC_HANDLERS: PublicHandler[] = [catalog, publicReviews, auth]
const MEMBER_HANDLERS: MemberHandler[] = [session, cart, account, addresses, memberReviews, orders]

function route(request: DemoRequest): Result {
  for (const handle of PUBLIC_HANDLERS) {
    const result = handle(request)
    if (result) return result
  }
  // Every other path requires a member session.
  const me = requireMember(request.state, request.headers)
  for (const handle of MEMBER_HANDLERS) {
    const result = handle(request, me)
    if (result) return result
  }
  throw new HttpError(404, 'NOT_FOUND', '데모 모드에서는 지원하지 않는 기능입니다.')
}

/**
 * fetch-compatible entry point. `url` is the full request path including the
 * `/api` prefix, e.g. `/api/products?page=0`.
 */
export async function demoFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const parsed = new URL(url, 'http://demo.local')
  const path = parsed.pathname.replace(/^\/api/, '')
  const method = (init.method ?? 'GET').toUpperCase()
  const headers = new Headers(init.headers)
  let body: Record<string, unknown> = {}
  if (typeof init.body === 'string' && init.body.length > 0) body = JSON.parse(init.body) as Record<string, unknown>

  if (init.signal?.aborted) throw new DOMException('Aborted', 'AbortError')

  const state = loadState()
  let result: Result
  try {
    result = route({ state, method, path, query: parsed.searchParams, body, headers })
    saveState(state)
  } catch (err) {
    const e = err instanceof HttpError ? err : new HttpError(500, 'INTERNAL_ERROR', '데모 처리 중 오류가 발생했습니다.')
    result = { status: e.status, body: { success: false, error: { code: e.code, message: e.message, path: `/api${path}` } } }
  }
  // Commit browser-local state before the response delay: navigation must not
  // discard a write already reflected by an optimistic control.
  await new Promise((r) => setTimeout(r, 120))
  if (init.signal?.aborted) throw new DOMException('Aborted', 'AbortError')
  return new Response(JSON.stringify(result.body), {
    status: result.status,
    headers: { 'Content-Type': 'application/json' },
  })
}
