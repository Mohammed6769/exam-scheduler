import type { Role, Session } from '../auth/token.js'
import type { Reply, Request } from './types.js'

export function need(request: Request, ...roles: Role[]): Reply | null {
  if (!request.session) return { status: 401, body: { error: 'unauthorized' } }
  if (!roles.includes(request.session.role)) return { status: 403, body: { error: 'forbidden' } }
  return null
}

export function sessionOf(request: Request): Session {
  if (!request.session) throw new Error('session required')
  return request.session
}
