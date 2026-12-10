import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { AddressInfo } from 'node:net'
import type { Server } from 'node:http'
import { defaultConfig } from '../../src/constraints/config.js'
import { buildServer } from '../../src/http/server.js'
import { createJobManager, type JobEvent } from '../../src/solver/jobs.js'
import { generateDataset, toPayload } from '../fixtures/generate.js'
import { bearer } from '../fixtures/http.js'
import { validPayload } from '../fixtures/payload.js'

type Json = Record<string, unknown>

describe('solver over http with a worker thread and sse', () => {
  let server: Server
  let port = 0
  const url = (path: string): string => ['http:', '', `localhost:${port}`, path.slice(1)].join('/')

  const post = async (path: string, body?: unknown): Promise<{ status: number; body: Json }> => {
    const init: RequestInit = body === undefined ? { method: 'POST', headers: bearer('planner') } : { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json', ...bearer('planner') } }
    const response = await fetch(url(path), init)
    return { status: response.status, body: (await response.json()) as Json }
  }

  const readEvents = async (id: string, onEvent?: (name: string, data: Json) => void): Promise<{ name: string; data: Json }[]> => {
    const response = await fetch(url(`/solve/${id}/events`), { headers: bearer('planner') })
    expect(response.headers.get('content-type')).toBe('text/event-stream')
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
  }

  beforeAll(async () => {
    server = buildServer()
    await new Promise<void>((resolve) => server.listen(0, resolve))
    port = (server.address() as AddressInfo).port
  })

  afterAll(() => {
    server.close()
  })

  const feasiblePayload = (): Json => {
    const payload = validPayload()
    const rooms = payload['rooms'] as Json[]
    rooms[0] = { ...rooms[0], unavailableSlotIds: [] }
    return payload
  }

  it('streams progress then a done event with a feasible result', async () => {
    const started = await post('/solve', { data: feasiblePayload(), seed: 3, maxIterations: 3000, progressEvery: 500 })
    expect(started.status).toBe(202)
    const events = await readEvents(started.body['jobId'] as string)
    const names = events.map((event) => event.name)
    expect(names).toContain('progress')
    expect(names[names.length - 1]).toBe('done')
    const result = events[events.length - 1]?.data as Json
    expect(result['feasible']).toBe(true)
    expect(result['seed']).toBe(3)
    const status = await fetch(url(`/solve/${started.body['jobId'] as string}`), { headers: bearer('planner') })
    expect(((await status.json()) as Json)['status']).toBe('completed')
  })

  it('returns the same schedule for the same seed', async () => {
    const run = async (): Promise<unknown> => {
      const started = await post('/solve', { data: toPayload(generateDataset({ exams: 30, students: 60, perStudent: 5, days: 8, slotsPerDay: 4, rooms: 5, retakeRate: 0.3, seed: 4 })), seed: 9, maxIterations: 3000 })
      const events = await readEvents(started.body['jobId'] as string)
      return (events[events.length - 1]?.data as Json)['placements']
    }
    expect(await run()).toEqual(await run())
  }, 60000)

  it('explains an infeasible instance with a minimal core', async () => {
    const started = await post('/solve', { data: validPayload(), maxIterations: 2000 })
    const events = await readEvents(started.body['jobId'] as string)
    const result = events[events.length - 1]?.data as { feasible: boolean; infeasibility: { kind: string; examIds: string[]; relaxations: { resolves: boolean }[] } }
    expect(result.feasible).toBe(false)
    expect(result.infeasibility.kind).toBe('conflictCore')
    expect(result.infeasibility.examIds).toEqual(['ALG', 'BD'])
    expect(result.infeasibility.relaxations.some((item) => item.resolves)).toBe(true)
  })

  it('cancels a running job and returns the best schedule so far', async () => {
    const payload = toPayload(generateDataset({ exams: 150, students: 400, perStudent: 5, days: 20, slotsPerDay: 5, rooms: 10, retakeRate: 0.3, seed: 6 }))
    const started = await post('/solve', { data: payload, maxIterations: 50000000, progressEvery: 200, timeLimitMs: 120000 })
    const id = started.body['jobId'] as string
    let cancelled = false
    const events = await readEvents(id, (name) => {
      if (name === 'progress' && !cancelled) {
        cancelled = true
        void post(`/solve/${id}/cancel`)
      }
    })
    const result = events[events.length - 1]?.data as { status: string; placements: unknown[] }
    expect(result.status).toBe('cancelled')
    expect(result.placements).toHaveLength(150)
    expect((await post(`/solve/${id}/cancel`)).status).toBe(409)
  }, 60000)

  it('validates the request and unknown jobs', async () => {
    expect((await post('/solve', { data: { nope: true } })).status).toBe(422)
    expect((await post('/solve', { data: feasiblePayload(), seed: -1 })).body['issues']).toEqual([{ path: 'seed', message: 'must be a non-negative integer' }])
    expect((await post('/solve/missing/cancel')).status).toBe(404)
    expect((await fetch(url('/solve/missing/events'), { headers: bearer('planner') })).status).toBe(404)
  })
})

describe('job manager', () => {
  it('runs the solver in a worker thread and limits concurrency', async () => {
    const manager = createJobManager(1)
    const data = generateDataset({ exams: 150, students: 300, perStudent: 5, days: 20, slotsPerDay: 5, rooms: 8, retakeRate: 0.2, seed: 8 })
    const first = manager.start(data, defaultConfig, { maxIterations: 50000000, timeLimitMs: 60000 })
    expect(first).not.toBeNull()
    expect(manager.start(data, defaultConfig, {})).toBeNull()
    const seen: JobEvent[] = []
    if (first) manager.subscribe(first, (event) => seen.push(event))
    expect(manager.cancel(first?.id ?? '')).toBe('cancelling')
    await new Promise<void>((resolve) => {
      const wait = setInterval(() => {
        if (first && first.status !== 'running') {
          clearInterval(wait)
          resolve()
        }
      }, 25)
    })
    expect(first?.status).toBe('cancelled')
    expect(seen[seen.length - 1]?.event).toBe('done')
    await manager.shutdown()
  }, 60000)
})
