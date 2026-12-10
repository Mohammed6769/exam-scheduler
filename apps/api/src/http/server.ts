import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { handleImport } from './importRoute.js'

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

export function buildServer(): Server {
  return createServer((request, response) => {
    void route(request, response)
  })
}

async function route(request: IncomingMessage, response: ServerResponse): Promise<void> {
  if (request.method === 'GET' && request.url === '/health') {
    send(response, { status: 200, body: { status: 'ok' } })
    return
  }
  if (request.method === 'POST' && request.url === '/import') {
    const raw = await readBody(request)
    if (raw === null) {
      send(response, { status: 413, body: { error: 'payload_too_large' } })
      return
    }
    let payload: unknown
    try {
      payload = JSON.parse(raw)
    } catch {
      send(response, { status: 400, body: { error: 'invalid_json' } })
      return
    }
    send(response, handleImport(payload))
    return
  }
  send(response, { status: 404, body: { error: 'not_found' } })
}
