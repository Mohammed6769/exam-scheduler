import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { AddressInfo } from 'node:net'
import type { Server } from 'node:http'
import { buildServer } from '../../src/http/server.js'

describe('GET /health', () => {
  let server: Server
  let port = 0

  beforeAll(async () => {
    server = buildServer()
    await new Promise<void>((resolve) => server.listen(0, resolve))
    port = (server.address() as AddressInfo).port
  })

  afterAll(() => {
    server.close()
  })

  it('returns ok', async () => {
    const response = await fetch(['http:', '', `localhost:${port}`, 'health'].join('/'))
    expect(await response.json()).toEqual({ status: 'ok' })
  })
})
