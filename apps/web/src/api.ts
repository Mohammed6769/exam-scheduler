import type { Session } from './types'

const base = '/api'
const tokenKey = 'p45-token'
const sessionKey = 'p45-session'

export function token(): string | null {
  return sessionStorage.getItem(tokenKey)
}

export function currentSession(): Session | null {
  const raw = sessionStorage.getItem(sessionKey)
  return raw ? (JSON.parse(raw) as Session) : null
}

export function saveSession(value: string, session: Session): void {
  sessionStorage.setItem(tokenKey, value)
  sessionStorage.setItem(sessionKey, JSON.stringify(session))
}

export function clearSession(): void {
  sessionStorage.removeItem(tokenKey)
  sessionStorage.removeItem(sessionKey)
}

export function apiUrl(path: string): string {
  return `${base}${path}`
}

export function eventsUrl(jobId: string): string {
  return `${base}/solve/${jobId}/events?access_token=${encodeURIComponent(token() ?? '')}`
}

export async function call<T>(method: string, path: string, body?: unknown): Promise<{ status: number; data: T }> {
  const headers: Record<string, string> = {}
  const value = token()
  if (value) headers['authorization'] = `Bearer ${value}`
  if (body !== undefined) headers['content-type'] = 'application/json'
  const response = await fetch(apiUrl(path), body === undefined ? { method, headers } : { method, headers, body: JSON.stringify(body) })
  const text = await response.text()
  return { status: response.status, data: (text ? JSON.parse(text) : {}) as T }
}

export async function download(path: string, filename: string): Promise<void> {
  const headers: Record<string, string> = {}
  const value = token()
  if (value) headers['authorization'] = `Bearer ${value}`
  const response = await fetch(apiUrl(path), { headers })
  if (!response.ok) return
  const url = URL.createObjectURL(await response.blob())
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

export function clock(hour: number): string {
  return `${String(Math.floor(hour)).padStart(2, '0')}:${String(Math.round((hour % 1) * 60)).padStart(2, '0')}`
}
