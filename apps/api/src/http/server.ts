import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { verifyToken, type Session } from '../auth/token.js'
import { buildContext, type Context } from '../domain/context.js'
import { createJobManager, type JobManager } from '../solver/jobs.js'
import { createMemoryStore } from '../store/memory.js'
import type { Project, Store } from '../store/types.js'
import { need } from './guard.js'
import { routes } from './routes.js'
import { streamEvents } from './solveRoutes.js'
import type { Deps, Reply } from './types.js'

export type { JsonReply } from './types.js'

const maxBodyBytes = 5 * 1024 * 1024
const defaultSecret = 'dev-secret-change-me'

export type ServerOptions = {
  readonly store?: Store
  readonly manager?: JobManager
  readonly secret?: string
}

function send(response: ServerResponse, reply: Reply): void {
  if (reply.raw !== undefined) {
    response.writeHead(reply.status, { 'content-type': reply.contentType ?? 'application/octet-stream', ...reply.headers })
    response.end(reply.raw)
    return
  }
  response.writeHead(reply.status, { 'content-type': 'application/json', ...reply.headers })
  response.end(JSON.stringify(reply.body ?? {}))
}

async function readBody(request: IncomingMessage): Promise<string | null> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of request) {
    const buffer = chunk as Buffer
    size += buffer.length
    if (size > maxBodyBytes) return null
    chunks.push(buffer)
  }
  return Buffer.concat(chunks).toString('utf8')
}

function sessionFrom(request: IncomingMessage, query: URLSearchParams, secret: string): Session | null {
  const header = request.headers.authorization
  const token = header?.startsWith('Bearer ') ? header.slice(7) : query.get('access_token')
  return token ? verifyToken(token, secret) : null
}

export function buildServer(options: ServerOptions = {}): Server {
  const store = options.store ?? createMemoryStore()
  const manager = options.manager ?? createJobManager()
  const secret = options.secret ?? process.env['AUTH_SECRET'] ?? defaultSecret
  const contexts = new Map<string, Context>()
  const deps: Deps = {
    store,
    manager,
    secret,
    async contextFor(project: Project) {
      const preferences = await store.getPreferences(project.id)
      const key = `${project.id}|${JSON.stringify(preferences)}`
      const cached = contexts.get(key)
      if (cached) return cached
      const dataset = {
        ...project.dataset,
        instructors: project.dataset.instructors.map((instructor) => (preferences[instructor.id] ? { ...instructor, avoidSlotIds: [...(preferences[instructor.id] ?? [])] } : instructor))
      }
      const built = buildContext(dataset)
      contexts.set(key, built)
      return built
    }
  }

  const server = createServer((request, response) => {
    void handle(deps, request, response).catch(() => {
      if (!response.headersSent) send(response, { status: 500, body: { error: 'internal_error' } })
      else response.end()
    })
  })
  server.on('close', () => {
    void manager.shutdown().then(() => store.close())
  })
  return server
}

async function handle(deps: Deps, request: IncomingMessage, response: ServerResponse): Promise<void> {
  const [path = '', queryString = ''] = (request.url ?? '').split('?')
  const query = new URLSearchParams(queryString)
  const method = request.method ?? 'GET'
  const session = sessionFrom(request, query, deps.secret)

  if (method === 'GET' && path === '/health') {
    send(response, { status: 200, body: { status: 'ok' } })
    return
  }

  const events = /^\/solve\/([\w-]+)\/events$/.exec(path)
  if (method === 'GET' && events) {
    const denied = need({ method, path, query, body: null, session, params: [] }, 'planner', 'admin')
    if (denied) {
      send(response, denied)
      return
    }
    if (!streamEvents(deps.manager, events[1] ?? '', request, response)) send(response, { status: 404, body: { error: 'job_not_found' } })
    return
  }

  let body: unknown = null
  if (method === 'POST' || method === 'PUT') {
    const raw = await readBody(request)
    if (raw === null) {
      send(response, { status: 413, body: { error: 'payload_too_large' } })
      return
    }
    if (raw.trim() !== '') {
      try {
        body = JSON.parse(raw)
      } catch {
        send(response, { status: 400, body: { error: 'invalid_json' } })
        return
      }
    }
  }

  for (const route of routes) {
    if (route.method !== method) continue
    const match = route.pattern.exec(path)
    if (!match) continue
    send(response, await route.handler({ method, path, query, body, session, params: match.slice(1) }, deps))
    return
  }
  send(response, { status: 404, body: { error: 'not_found' } })
}
