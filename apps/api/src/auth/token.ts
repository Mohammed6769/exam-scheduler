import { createHmac, timingSafeEqual } from 'node:crypto'

export type Role = 'admin' | 'planner' | 'instructor' | 'student'

export type Session = {
  readonly userId: string
  readonly email: string
  readonly role: Role
  readonly instructorId?: string
  readonly studentId?: string
}

const tokenTtlMs = 8 * 3600 * 1000

function signature(payload: string, secret: string): string {
  return createHmac('sha256', secret).update(payload).digest('base64url')
}

export function signToken(session: Session, secret: string, now: number = Date.now()): string {
  const payload = Buffer.from(JSON.stringify({ session, exp: now + tokenTtlMs })).toString('base64url')
  return `${payload}.${signature(payload, secret)}`
}

export function verifyToken(token: string, secret: string, now: number = Date.now()): Session | null {
  const [payload, given] = token.split('.')
  if (!payload || !given) return null
  const expected = Buffer.from(signature(payload, secret))
  const actual = Buffer.from(given)
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { session: Session; exp: number }
    return parsed.exp > now ? parsed.session : null
  } catch {
    return null
  }
}
