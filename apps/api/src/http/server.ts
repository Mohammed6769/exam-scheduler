import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { handleImport } from './importRoute.js'
import { createJobManager, type JobManager } from '../solver/jobs.js'
import { handleSolveCancel, handleSolveStart, handleSolveStatus, streamEvents } from './solveRoutes.js'

const maxBodyBytes = 5 * 1024 * 1024

export type JsonReply = {
  readonly status: number
  readonly body: unknown
}

function send(response: ServerResponse, reply: JsonReply): void {
  response.writeHead(reply.status, { 'content-type': 'application/json' })
  response.end(JSON.stringify(reply.body))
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

export function buildServer(manager: JobManager = createJobManager()): Server {
  const server = createServer((request, response) => {
    void route(manager, request, response)
  })
  server.on('close', () => {
    void manager.shutdown()
  })
  return server
}

async function readJson(request: IncomingMessage, response: ServerResponse): Promise<{ ok: true; value: unknown } | { ok: false }> {
  const raw = await readBody(request)
  if (raw === null) {
    send(response, { status: 413, body: { error: 'payload_too_large' } })
    return { ok: false }
  }
  try {
    return { ok: true, value: JSON.parse(raw) }
  } catch {
    send(response, { status: 400, body: { error: 'invalid_json' } })
    return { ok: false }
  }
}

async function route(manager: JobManager, request: IncomingMessage, response: ServerResponse): Promise<void> {
  const path = (request.url ?? '').split('?')[0] ?? ''
  const solveMatch = /^\/solve\/([\w-]+)(\/events|\/cancel)?$/.exec(path)
  if (request.method === 'POST' && path === '/solve') {
    const body = await readJson(request, response)
    if (body.ok) send(response, handleSolveStart(manager, body.value))
    return
  }
  if (solveMatch) {
    const id = solveMatch[1] as string
    if (request.method === 'GET' && solveMatch[2] === '/events') {
      if (!streamEvents(manager, id, request, response)) send(response, { status: 404, body: { error: 'job_not_found' } })
      return
    }
    if (request.method === 'POST' && solveMatch[2] === '/cancel') {
      send(response, handleSolveCancel(manager, id))
      return
    }
    if (request.method === 'GET' && solveMatch[2] === undefined) {
      send(response, handleSolveStatus(manager, id))
      return
    }
  }
  if (request.method === 'GET' && request.url === '/health') {
    send(response, { status: 200, body: { status: 'ok' } })
    return
  }
  if (request.method === 'POST' && request.url === '/import') {
    const body = await readJson(request, response)
    if (body.ok) send(response, handleImport(body.value))
    return
  }
  send(response, { status: 404, body: { error: 'not_found' } })
}
