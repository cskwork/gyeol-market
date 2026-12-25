// Demo sign-up, sign-in and token rotation.
import { DEMO_COUPONS, DEMO_START_POINTS } from './fixtures'
import { created, HttpError, ok, type MemberHandler, type PublicHandler } from './http'
import { nextId, type DemoMember, type DemoState } from './state'

function issueTokens(s: DemoState, memberId: number) {
  const rand = () => Math.random().toString(36).slice(2)
  const accessToken = `demo-access.${memberId}.${rand()}`
  const refreshToken = `demo-refresh.${memberId}.${rand()}`
  s.tokens[accessToken] = memberId
  s.tokens[refreshToken] = memberId
  if (!s.coupons[memberId]) {
    const now = new Date()
    const expires = new Date(now.getTime() + 90 * 86_400_000).toISOString()
    s.coupons[memberId] = DEMO_COUPONS.map((c) => ({
      id: nextId(s),
      couponId: c.couponId,
      status: 'ISSUED' as const,
      issuedAt: now.toISOString(),
      expiresAt: expires,
    }))
  }
  return { accessToken, refreshToken, expiresInSec: 1800 }
}

export function requireMember(s: DemoState, headers: Headers): DemoMember {
  const auth = headers.get('Authorization') ?? ''
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : ''
  const memberId = token.startsWith('demo-access.') ? s.tokens[token] : undefined
  const member = s.members.find((m) => m.id === memberId)
  if (!member) throw new HttpError(401, 'UNAUTHORIZED', '로그인이 필요합니다.')
  return member
}

export const auth: PublicHandler = ({ state: s, method, path, body }) => {
  if (method === 'POST' && path === '/auth/login') {
    const email = String(body.email ?? '').trim().toLowerCase()
    const password = String(body.password ?? '')
    let member = s.members.find((x) => x.email === email)
    if (member && member.password !== password) {
      throw new HttpError(401, 'INVALID_CREDENTIALS', '이메일 또는 비밀번호가 올바르지 않습니다.')
    }
    if (!member) {
      // Demo convenience: any new email signs straight in as a fresh member.
      member = { id: nextId(s), email, password, name: email.split('@')[0], points: DEMO_START_POINTS }
      s.members.push(member)
    }
    return ok(issueTokens(s, member.id))
  }
  if (method === 'POST' && path === '/auth/signup') {
    const email = String(body.email ?? '').trim().toLowerCase()
    if (s.members.some((x) => x.email === email)) throw new HttpError(409, 'EMAIL_DUPLICATED', '이미 가입된 이메일입니다.')
    const member = { id: nextId(s), email, password: String(body.password ?? ''), name: String(body.name ?? ''), points: DEMO_START_POINTS }
    s.members.push(member)
    return created({ memberId: member.id })
  }
  if (method === 'POST' && path === '/auth/refresh') {
    const token = String(body.refreshToken ?? '')
    const memberId = token.startsWith('demo-refresh.') ? s.tokens[token] : undefined
    if (!memberId) throw new HttpError(401, 'INVALID_TOKEN', '세션이 만료되었습니다.')
    delete s.tokens[token]
    return ok(issueTokens(s, memberId))
  }
  return undefined
}

export const session: MemberHandler = ({ state: s, method, path }, me) => {
  if (method === 'POST' && path === '/auth/logout') {
    for (const [token, id] of Object.entries(s.tokens)) if (id === me.id) delete s.tokens[token]
    return ok(null)
  }
  return undefined
}
