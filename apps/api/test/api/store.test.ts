import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, it } from 'vitest'
import { buildSampleSession } from '../../src/sample/session.js'
import { createMemoryStore } from '../../src/store/memory.js'
import { createPostgresStore } from '../../src/store/postgres.js'
import type { Project, ScheduleVersion, Store } from '../../src/store/types.js'

function contract(name: string, make: () => Promise<Store>): void {
  describe(`store contract: ${name}`, () => {
    const projectId = randomUUID()
    const project: Project = { id: projectId, name: 'Demo', dataset: buildSampleSession(), publishedVersionId: null, createdBy: 'planner@p45.test', createdAt: '2027-01-01T10:00:00.000Z' }
    const version = (id: string, parentId: string | null): ScheduleVersion => ({
      id,
      projectId,
      parentId,
      label: id,
      placements: [{ examId: 'ALG', slotId: 'd1s1', roomId: 'C101' }],
      lockedExamIds: ['ALG'],
      score: { hard: 0, soft: 3 },
      createdBy: 'planner@p45.test',
      createdAt: new Date(Date.parse('2027-01-01T10:00:00.000Z') + (parentId ? 1000 : 0)).toISOString()
    })
    let store: Store

    afterAll(async () => {
      await store?.close()
    })

    it('stores projects and returns them with their dataset', async () => {
      store = await make()
      await store.createProject(project)
      const loaded = await store.getProject(projectId)
      expect(loaded?.dataset.courses).toHaveLength(8)
      expect((await store.listProjects()).some((entry) => entry.id === projectId)).toBe(true)
      expect(await store.getProject(randomUUID())).toBeNull()
    })

    it('keeps versions immutable and ordered', async () => {
      const first = randomUUID()
      const second = randomUUID()
      await store.addVersion(version(first, null))
      await store.addVersion(version(second, first))
      await expect(store.addVersion(version(first, null))).rejects.toThrow()
      const list = await store.listVersions(projectId)
      expect(list.map((entry) => entry.id)).toEqual([first, second])
      const loaded = await store.getVersion(projectId, second)
      expect(loaded).toMatchObject({ parentId: first, lockedExamIds: ['ALG'], score: { hard: 0, soft: 3 } })
      expect(loaded?.placements).toEqual([{ examId: 'ALG', slotId: 'd1s1', roomId: 'C101' }])
    })

    it('publishes a version and stores instructor preferences', async () => {
      const versions = await store.listVersions(projectId)
      const target = versions[0]?.id ?? ''
      await store.publish(projectId, target)
      expect((await store.getProject(projectId))?.publishedVersionId).toBe(target)
      await store.setAvoidSlots(projectId, 'P1', ['d1s1'])
      await store.setAvoidSlots(projectId, 'P1', ['d2s1', 'd2s2'])
      expect(await store.getPreferences(projectId)).toEqual({ P1: ['d2s1', 'd2s2'] })
    })
  })
}

contract('memory', async () => createMemoryStore())

const databaseUrl = process.env['DATABASE_URL']
if (databaseUrl) {
  contract('postgres', () => createPostgresStore(databaseUrl))
  describe('postgres immutability', () => {
    it('rejects updates to a stored version', async () => {
      const store = await createPostgresStore(databaseUrl)
      const projectId = randomUUID()
      await store.createProject({ id: projectId, name: 'Immutable', dataset: buildSampleSession(), publishedVersionId: null, createdBy: 'x', createdAt: '2027-01-01T10:00:00.000Z' })
      const versionId = randomUUID()
      await store.addVersion({ id: versionId, projectId, parentId: null, label: 'a', placements: [], lockedExamIds: [], score: { hard: 0, soft: 0 }, createdBy: 'x', createdAt: '2027-01-01T10:00:00.000Z' })
      const { default: pg } = await import('pg')
      const pool = new pg.Pool({ connectionString: databaseUrl })
      await expect(pool.query('UPDATE schedule_versions SET label = $2 WHERE id = $1', [versionId, 'changed'])).rejects.toThrow(/immutable/)
      await expect(pool.query('DELETE FROM schedule_versions WHERE id = $1', [versionId])).rejects.toThrow(/immutable/)
      await pool.end()
      await store.close()
    })
  })
}
