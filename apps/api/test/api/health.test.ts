import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { AddressInfo } from 'node:net'
import type { Server } from 'node:http'
import { buildServer } from '../../src/http/server.js'
import { bearer } from '../fixtures/http.js'
import { validCsv, validPayload } from '../fixtures/payload.js'

type Body = {
  status?: string
  error?: string
  summary?: Record<string, number>
  conflicts?: { crossYearEdgeCount: number; edges: { explanation: string }[] }
  issues?: { path: string; message: string }[]
}

type Reply = { status: number; body: Body }

describe('http api', () => {
  let server: Server
  let port = 0

  const call = async (method: string, path: string, body?: string): Promise<Reply> => {
    const url = ['http:', '', `localhost:${port}`, path.slice(1)].join('/')
    const init: RequestInit = body === undefined ? { method, headers: bearer('planner') } : { method, body, headers: { 'content-type': 'application/json', ...bearer('planner') } }
    const response = await fetch(url, init)
    return { status: response.status, body: (await response.json()) as Body }
  }

  beforeAll(async () => {
    server = buildServer()
    await new Promise<void>((resolve) => server.listen(0, resolve))
    port = (server.address() as AddressInfo).port
  })

  afterAll(() => {
    server.close()
  })

  it('GET /health returns ok', async () => {
    expect(await call('GET', '/health')).toEqual({ status: 200, body: { status: 'ok' } })
  })

  it('POST /import accepts a json payload and explains cross-year conflicts', async () => {
    const reply = await call('POST', '/import', JSON.stringify(validPayload()))
    expect(reply.status).toBe(200)
    expect(reply.body.summary).toMatchObject({ courses: 2, enrollments: 3, retakeEnrollments: 1 })
    expect(reply.body.conflicts?.crossYearEdgeCount).toBe(1)
    expect(reply.body.conflicts?.edges[0]?.explanation).toContain('S2 retakes ALG (year 2) while enrolled in BD (year 3)')
  })

  it('POST /import accepts csv files', async () => {
    const reply = await call('POST', '/import', JSON.stringify({ csv: validCsv }))
    expect(reply.status).toBe(200)
    expect(reply.body.summary).toMatchObject({ slots: 2, rooms: 1, courses: 2 })
  })

  it('POST /import returns 422 with precise issues', async () => {
    const payload = validPayload()
    payload['rooms'] = [{ id: 'R1', capacity: 0, building: 'A' }]
    const reply = await call('POST', '/import', JSON.stringify(payload))
    expect(reply.status).toBe(422)
    expect(reply.body.issues).toContainEqual({ path: 'rooms[0].capacity', message: 'must be an integer between 1 and 100000' })
  })

  it('POST /import returns 422 for a malformed csv field', async () => {
    const reply = await call('POST', '/import', JSON.stringify({ csv: 'nope' }))
    expect(reply.status).toBe(422)
  })

  it('POST /import returns 400 for invalid json', async () => {
    expect(await call('POST', '/import', '{oops')).toEqual({ status: 400, body: { error: 'invalid_json' } })
  })

  it('returns 404 for unknown routes', async () => {
    expect((await call('GET', '/nowhere')).status).toBe(404)
  })
})
