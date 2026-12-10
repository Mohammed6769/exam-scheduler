import pg from 'pg'
import type { Preferences, Project, ScheduleVersion, Store } from './types.js'

const schema = `
CREATE TABLE IF NOT EXISTS projects (
  id text PRIMARY KEY,
  name text NOT NULL,
  dataset jsonb NOT NULL,
  published_version_id text,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS schedule_versions (
  id text PRIMARY KEY,
  project_id text NOT NULL REFERENCES projects(id),
  parent_id text,
  label text NOT NULL,
  placements jsonb NOT NULL,
  locked_exam_ids jsonb NOT NULL,
  score jsonb NOT NULL,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL
);
CREATE OR REPLACE FUNCTION schedule_versions_immutable() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'schedule versions are immutable';
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS schedule_versions_no_change ON schedule_versions;
CREATE TRIGGER schedule_versions_no_change BEFORE UPDATE OR DELETE ON schedule_versions
  FOR EACH ROW EXECUTE FUNCTION schedule_versions_immutable();
CREATE TABLE IF NOT EXISTS instructor_preferences (
  project_id text NOT NULL REFERENCES projects(id),
  instructor_id text NOT NULL,
  avoid_slot_ids jsonb NOT NULL,
  PRIMARY KEY (project_id, instructor_id)
);
`

type ProjectRow = {
  id: string
  name: string
  dataset: Project['dataset']
  published_version_id: string | null
  created_by: string
  created_at: Date
}

type VersionRow = {
  id: string
  project_id: string
  parent_id: string | null
  label: string
  placements: ScheduleVersion['placements']
  locked_exam_ids: string[]
  score: ScheduleVersion['score']
  created_by: string
  created_at: Date
}

function toProject(row: ProjectRow): Project {
  return { id: row.id, name: row.name, dataset: row.dataset, publishedVersionId: row.published_version_id, createdBy: row.created_by, createdAt: row.created_at.toISOString() }
}

function toVersion(row: VersionRow): ScheduleVersion {
  return {
    id: row.id,
    projectId: row.project_id,
    parentId: row.parent_id,
    label: row.label,
    placements: row.placements,
    lockedExamIds: row.locked_exam_ids,
    score: row.score,
    createdBy: row.created_by,
    createdAt: row.created_at.toISOString()
  }
}

export async function createPostgresStore(connectionString: string): Promise<Store> {
  const pool = new pg.Pool({ connectionString })
  await pool.query(schema)

  return {
    async createProject(project) {
      await pool.query('INSERT INTO projects (id, name, dataset, published_version_id, created_by, created_at) VALUES ($1, $2, $3, $4, $5, $6)', [
        project.id,
        project.name,
        JSON.stringify(project.dataset),
        project.publishedVersionId,
        project.createdBy,
        project.createdAt
      ])
    },
    async getProject(id) {
      const result = await pool.query<ProjectRow>('SELECT * FROM projects WHERE id = $1', [id])
      const row = result.rows[0]
      return row ? toProject(row) : null
    },
    async listProjects() {
      const result = await pool.query<ProjectRow>('SELECT * FROM projects ORDER BY created_at DESC')
      return result.rows.map(toProject)
    },
    async publish(projectId, versionId) {
      await pool.query('UPDATE projects SET published_version_id = $2 WHERE id = $1', [projectId, versionId])
    },
    async addVersion(version) {
      await pool.query(
        'INSERT INTO schedule_versions (id, project_id, parent_id, label, placements, locked_exam_ids, score, created_by, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)',
        [
          version.id,
          version.projectId,
          version.parentId,
          version.label,
          JSON.stringify(version.placements),
          JSON.stringify(version.lockedExamIds),
          JSON.stringify(version.score),
          version.createdBy,
          version.createdAt
        ]
      )
    },
    async getVersion(projectId, versionId) {
      const result = await pool.query<VersionRow>('SELECT * FROM schedule_versions WHERE project_id = $1 AND id = $2', [projectId, versionId])
      const row = result.rows[0]
      return row ? toVersion(row) : null
    },
    async listVersions(projectId) {
      const result = await pool.query<VersionRow>('SELECT * FROM schedule_versions WHERE project_id = $1 ORDER BY created_at ASC, id ASC', [projectId])
      return result.rows.map(toVersion)
    },
    async setAvoidSlots(projectId, instructorId, slotIds) {
      await pool.query(
        'INSERT INTO instructor_preferences (project_id, instructor_id, avoid_slot_ids) VALUES ($1, $2, $3) ON CONFLICT (project_id, instructor_id) DO UPDATE SET avoid_slot_ids = EXCLUDED.avoid_slot_ids',
        [projectId, instructorId, JSON.stringify(slotIds)]
      )
    },
    async getPreferences(projectId): Promise<Preferences> {
      const result = await pool.query<{ instructor_id: string; avoid_slot_ids: string[] }>('SELECT instructor_id, avoid_slot_ids FROM instructor_preferences WHERE project_id = $1', [projectId])
      return Object.fromEntries(result.rows.map((row) => [row.instructor_id, row.avoid_slot_ids]))
    },
    async close() {
      await pool.end()
    }
  }
}
