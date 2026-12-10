import { createHash, timingSafeEqual } from 'node:crypto'
import type { Role, Session } from './token.js'

type DemoUser = {
  readonly email: string
  readonly password: string
  readonly role: Role
  readonly instructorId?: string
  readonly studentId?: string
}

export const demoUsers: readonly DemoUser[] = [
  { email: 'admin@p45.test', password: 'admin-demo-1', role: 'admin' },
  { email: 'planner@p45.test', password: 'planner-demo-1', role: 'planner' },
  { email: 'instructor@p45.test', password: 'instructor-demo-1', role: 'instructor', instructorId: 'P1' },
  { email: 'student@p45.test', password: 'student-demo-1', role: 'student', studentId: 'S002' }
]

function digest(value: string): Buffer {
  return createHash('sha256').update(value).digest()
}

export function authenticate(email: string, password: string): Session | null {
  const user = demoUsers.find((candidate) => candidate.email === email)
  const matches = timingSafeEqual(digest(password), digest(user?.password ?? ''))
  if (!user || !matches) return null
  return {
    userId: user.email,
    email: user.email,
    role: user.role,
    ...(user.instructorId ? { instructorId: user.instructorId } : {}),
    ...(user.studentId ? { studentId: user.studentId } : {})
  }
}
