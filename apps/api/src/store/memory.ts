import type { Preferences, Project, ScheduleVersion, Store } from './types.js'

function frozen<T>(value: T): T {
  return Object.freeze(structuredClone(value))
}

export function createMemoryStore(): Store {
  const projects = new Map<string, Project>()
  const versions = new Map<string, ScheduleVersion[]>()
  const preferences = new Map<string, Map<string, readonly string[]>>()

  return {
    async createProject(project) {
      if (projects.has(project.id)) throw new Error(`project ${project.id} exists`)
      projects.set(project.id, frozen(project))
      versions.set(project.id, [])
    },
    async getProject(id) {
      return projects.get(id) ?? null
    },
    async listProjects() {
      return [...projects.values()].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
    },
    async publish(projectId, versionId) {
      const project = projects.get(projectId)
      if (!project) throw new Error('unknown project')
      projects.set(projectId, frozen({ ...project, publishedVersionId: versionId }))
    },
    async addVersion(version) {
      const list = versions.get(version.projectId)
      if (!list) throw new Error('unknown project')
      if (list.some((entry) => entry.id === version.id)) throw new Error(`version ${version.id} exists`)
      list.push(frozen(version))
    },
    async getVersion(projectId, versionId) {
      return versions.get(projectId)?.find((entry) => entry.id === versionId) ?? null
    },
    async listVersions(projectId) {
      return [...(versions.get(projectId) ?? [])]
    },
    async setAvoidSlots(projectId, instructorId, slotIds) {
      const map = preferences.get(projectId) ?? new Map<string, readonly string[]>()
      map.set(instructorId, [...slotIds])
      preferences.set(projectId, map)
    },
    async getPreferences(projectId): Promise<Preferences> {
      return Object.fromEntries(preferences.get(projectId) ?? [])
    },
    async close() {
      projects.clear()
      versions.clear()
      preferences.clear()
    }
  }
}
