import type { AddressInfo } from 'node:net'
import type { Server } from 'node:http'
import { signToken, type Role, type Session } from '../../src/auth/token.js'
import { buildServer } from '../../src/http/server.js'
import { createMemoryStore } from '../../src/store/memory.js'
import type { Store } from '../../src/store/types.js'

export type Json = Record<string, unknown>
export type Reply = { status: number; body: Json; text: string; contentType: string | null }
export type Who = Role | 'anonymous'

const sessions: Record<Role, Session> = {
  admin: { userId: 'admin@p45.test', email: 'admin@p45.test', role: 'admin' },
  planner: { userId: 'planner@p45.test', email: 'planner@p45.test', role: 'planner' },
  instructor: { userId: 'instructor@p45.test', email: 'instructor@p45.test', role: 'instructor', instructorId: 'P1' },
  student: { userId: 'student@p45.test', email: 'student@p45.test', role: 'student', studentId: 'S002' }
}

export function bearer(who: Who): Record<string, string> {
  return who === 'anonymous' ? {} : { authorization: `Bearer ${signToken(sessions[who], 'dev-secret-change-me')}` }
}

export type App = {
  readonly store: Store
  call(who: Who, method: string, path: string, body?: unknown): Promise<Reply>
  events(who: Who, jobId: string, onEvent?: (name: string, data: Json) => void): Promise<{ name: string; data: Json }[]>
  close(): Promise<void>
}

export async function startApp(): Promise<App> {
  const store = createMemoryStore()
  const server: Server = buildServer({ store })
  await new Promise<void>((resolve) => server.listen(0, resolve))
  const port = (server.address() as AddressInfo).port
  const url = (path: string): string => ['http:', '', `localhost:${port}`, path.slice(1)].join('/')

  return {
    store,
    async call(who, method, path, body) {
      const headers: Record<string, string> = { ...bearer(who) }
      if (body !== undefined) headers['content-type'] = 'application/json'
      const init: RequestInit = body === undefined ? { method, headers } : { method, headers, body: JSON.stringify(body) }
      const response = await fetch(url(path), init)
      const text = await response.text()
      let parsed: Json = {}
      try {
        parsed = JSON.parse(text) as Json
      } catch {
        parsed = {}
      }
      return { status: response.status, body: parsed, text, contentType: response.headers.get('content-type') }
    },
    async events(who, jobId, onEvent) {
      const response = await fetch(url(`/solve/${jobId}/events`), { headers: bearer(who) })
      const decoder = new TextDecoder()
      const events: { name: string; data: Json }[] = []
      let buffer = ''
      for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
        buffer += decoder.decode(chunk, { stream: true })
        let split = buffer.indexOf('\n\n')
        while (split >= 0) {
          const block = buffer.slice(0, split)
          buffer = buffer.slice(split + 2)
          const name = /event: (\w+)/.exec(block)?.[1] ?? ''
          const data = JSON.parse(/data: (.*)/.exec(block)?.[1] ?? '{}') as Json
          events.push({ name, data })
          onEvent?.(name, data)
          split = buffer.indexOf('\n\n')
        }
      }
      return events
    },
    async close() {
      await new Promise<void>((resolve) => server.close(() => resolve()))
    }
  }
}
