import type { Dataset } from '../domain/types.js'
import type { PlacementRecord } from '../solver/types.js'

export type Project = {
  readonly id: string
  readonly name: string
  readonly dataset: Dataset
  readonly publishedVersionId: string | null
  readonly createdBy: string
  readonly createdAt: string
}

export type Score = {
  readonly hard: number
  readonly soft: number
}

export type ScheduleVersion = {
  readonly id: string
  readonly projectId: string
  readonly parentId: string | null
  readonly label: string
  readonly placements: readonly PlacementRecord[]
  readonly lockedExamIds: readonly string[]
  readonly score: Score
  readonly createdBy: string
  readonly createdAt: string
}

export type Preferences = Readonly<Record<string, readonly string[]>>

export type Store = {
  createProject(project: Project): Promise<void>
  getProject(id: string): Promise<Project | null>
  listProjects(): Promise<Project[]>
  publish(projectId: string, versionId: string): Promise<void>
  addVersion(version: ScheduleVersion): Promise<void>
  getVersion(projectId: string, versionId: string): Promise<ScheduleVersion | null>
  listVersions(projectId: string): Promise<ScheduleVersion[]>
  setAvoidSlots(projectId: string, instructorId: string, slotIds: readonly string[]): Promise<void>
  getPreferences(projectId: string): Promise<Preferences>
  close(): Promise<void>
}
