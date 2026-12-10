import { createMemoryStore } from './memory.js'
import { createPostgresStore } from './postgres.js'
import type { Store } from './types.js'

export async function createStore(databaseUrl: string | undefined): Promise<Store> {
  return databaseUrl ? createPostgresStore(databaseUrl) : createMemoryStore()
}
