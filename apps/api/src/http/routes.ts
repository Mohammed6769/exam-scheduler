import { randomUUID } from 'node:crypto'
import { authenticate } from '../auth/users.js'
import { signToken } from '../auth/token.js'
import { evaluateSchedule, moveDelta } from '../constraints/evaluate.js'
import { assign, scheduleFrom, type Placement } from '../constraints/schedule.js'
import type { Context } from '../domain/context.js'
import { buildExport } from './exports.js'
import { need, sessionOf } from './guard.js'
import { handleImport, parseDataset } from './importRoute.js'
import { parsePlacements } from './placements.js'
import { handleSolveCancel, handleSolveStart, handleSolveStatus } from './solveRoutes.js'
import type { Deps, Reply, Request, Route } from './types.js'
import { buildSampleSession } from '../sample/session.js'
import type { Project, ScheduleVersion } from '../store/types.js'
import { diffVersions } from '../versions/diff.js'
import { buildViews, conflictMap, studentRows, timetableRows } from '../views/views.js'

const notFound = (what: string): Reply => ({ status: 404, body: { error: `${what}_not_found` } })

async function projectOf(request: Request, deps: Deps, index = 0): Promise<{ project: Project; ctx: Context } | Reply> {
  const project = await deps.store.getProject(request.params[index] ?? '')
  if (!project) return notFound('project')
  return { project, ctx: await deps.contextFor(project) }
}

function isReply(value: unknown): value is Reply {
  return typeof value === 'object' && value !== null && 'status' in value
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}
}

function summarize(version: ScheduleVersion): Omit<ScheduleVersion, 'placements'> & { exams: number } {
  const { placements, ...rest } = version
  return { ...rest, exams: placements.length }
}

async function createProject(request: Request, deps: Deps, name: string, dataset: Project['dataset']): Promise<Reply> {
  const project: Project = { id: randomUUID(), name, dataset, publishedVersionId: null, createdBy: sessionOf(request).email, createdAt: new Date().toISOString() }
  await deps.store.createProject(project)
  return { status: 201, body: { id: project.id, name: project.name, exams: dataset.courses.length } }
}

const evaluate = async (request: Request, deps: Deps): Promise<Reply> => {
  const denied = need(request, 'planner', 'admin')
  if (denied) return denied
  const found = await projectOf(request, deps)
  if (isReply(found)) return found
  const { ctx } = found
  const body = asRecord(request.body)
  const parsed = parsePlacements(ctx, body['placements'])
  if (!parsed.ok) return { status: 422, body: { error: 'validation_failed', issues: parsed.issues } }
  let schedule = scheduleFrom(parsed.placements.map((entry) => [entry.examId, { slotId: entry.slotId, roomId: entry.roomId }] as const))
  let delta: { hardDelta: number; softDelta: number } | null = null
  const move = body['move']
  if (move !== undefined) {
    const row = asRecord(move)
    const examId = row['examId']
    const slotId = row['slotId']
    const roomId = row['roomId']
    if (typeof examId !== 'string' || typeof slotId !== 'string' || typeof roomId !== 'string' || !ctx.coursesById.has(examId) || !ctx.slotsById.has(slotId) || !ctx.roomsById.has(roomId)) {
      return { status: 422, body: { error: 'validation_failed', issues: [{ path: 'move', message: 'needs a known examId, slotId and roomId' }] } }
    }
    const target: Placement = { slotId, roomId }
    const change = moveDelta(ctx, schedule, examId, target)
    delta = { hardDelta: change.hardDelta, softDelta: change.softDelta }
    schedule = assign(schedule, examId, target)
  }
  const placements = [...schedule.placements].map(([examId, placement]) => ({ examId, slotId: placement.slotId, roomId: placement.roomId }))
  const rows = timetableRows(ctx, placements)
  const map = conflictMap(ctx, schedule)
  return { status: 200, body: { hard: map.hard, soft: map.soft, delta, placements, rows, views: buildViews(ctx, rows), conflicts: map } }
}

const createVersion = async (request: Request, deps: Deps): Promise<Reply> => {
  const denied = need(request, 'planner', 'admin')
  if (denied) return denied
  const found = await projectOf(request, deps)
  if (isReply(found)) return found
  const { project, ctx } = found
  const body = asRecord(request.body)
  const parsed = parsePlacements(ctx, body['placements'])
  if (!parsed.ok) return { status: 422, body: { error: 'validation_failed', issues: parsed.issues } }
  const parentId = typeof body['parentId'] === 'string' ? body['parentId'] : null
  if (parentId && !(await deps.store.getVersion(project.id, parentId))) return { status: 422, body: { error: 'validation_failed', issues: [{ path: 'parentId', message: 'unknown version' }] } }
  const locked = Array.isArray(body['lockedExamIds']) ? (body['lockedExamIds'] as unknown[]).filter((id): id is string => typeof id === 'string' && ctx.coursesById.has(id)) : []
  const evaluation = evaluateSchedule(ctx, scheduleFrom(parsed.placements.map((entry) => [entry.examId, { slotId: entry.slotId, roomId: entry.roomId }] as const)))
  const version: ScheduleVersion = {
    id: randomUUID(),
    projectId: project.id,
    parentId,
    label: typeof body['label'] === 'string' && body['label'].trim() !== '' ? body['label'].trim() : 'Untitled version',
    placements: [...parsed.placements].sort((a, b) => (a.examId < b.examId ? -1 : 1)),
    lockedExamIds: [...new Set(locked)].sort(),
    score: { hard: evaluation.hard, soft: evaluation.soft },
    createdBy: sessionOf(request).email,
    createdAt: new Date().toISOString()
  }
  await deps.store.addVersion(version)
  return { status: 201, body: summarize(version) }
}

const diff = async (request: Request, deps: Deps): Promise<Reply> => {
  const denied = need(request, 'planner', 'admin')
  if (denied) return denied
  const found = await projectOf(request, deps)
  if (isReply(found)) return found
  const from = await deps.store.getVersion(found.project.id, request.query.get('from') ?? '')
  const to = await deps.store.getVersion(found.project.id, request.query.get('to') ?? '')
  if (!from || !to) return notFound('version')
  return { status: 200, body: diffVersions(from, to, found.ctx) }
}

const publishVersion = async (request: Request, deps: Deps): Promise<Reply> => {
  const denied = need(request, 'planner', 'admin')
  if (denied) return denied
  const found = await projectOf(request, deps)
  if (isReply(found)) return found
  const versionId = asRecord(request.body)['versionId']
  const version = typeof versionId === 'string' ? await deps.store.getVersion(found.project.id, versionId) : null
  if (!version) return { status: 422, body: { error: 'validation_failed', issues: [{ path: 'versionId', message: 'unknown version' }] } }
  await deps.store.publish(found.project.id, version.id)
  return { status: 200, body: { projectId: found.project.id, publishedVersionId: version.id } }
}

async function publishedOf(request: Request, deps: Deps): Promise<{ project: Project; ctx: Context; version: ScheduleVersion } | Reply> {
  const found = await projectOf(request, deps)
  if (isReply(found)) return found
  const versionId = found.project.publishedVersionId
  const version = versionId ? await deps.store.getVersion(found.project.id, versionId) : null
  if (!version) return notFound('published_version')
  return { ...found, version }
}

const publicTimetable = async (request: Request, deps: Deps): Promise<Reply> => {
  const found = await publishedOf(request, deps)
  if (isReply(found)) return found
  const { project, ctx, version } = found
  const rows = timetableRows(ctx, version.placements)
  return {
    status: 200,
    body: {
      projectId: project.id,
      name: project.name,
      versionId: version.id,
      publishedAt: version.createdAt,
      rows,
      slots: ctx.dataset.slots,
      cohorts: ctx.dataset.cohorts.map((cohort) => ({ id: cohort.id, name: cohort.name })),
      instructors: ctx.dataset.instructors.map((instructor) => ({ id: instructor.id, name: instructor.name })),
      views: buildViews(ctx, rows)
    }
  }
}

const mySchedule = async (request: Request, deps: Deps): Promise<Reply> => {
  const denied = need(request, 'student', 'instructor', 'planner', 'admin')
  if (denied) return denied
  const session = sessionOf(request)
  const project = await deps.store.getProject(request.query.get('projectId') ?? '')
  if (!project) return notFound('project')
  const found = await publishedOf({ ...request, params: [project.id] }, deps)
  if (isReply(found)) return found
  const { ctx, version } = found
  const rows = timetableRows(ctx, version.placements)
  const studentId = session.role === 'student' ? session.studentId : request.query.get('studentId')
  const instructorId = session.role === 'instructor' ? session.instructorId : request.query.get('instructorId')
  if (studentId) return { status: 200, body: { projectId: project.id, versionId: version.id, role: 'student', studentId, rows: studentRows(ctx, rows, studentId) } }
  if (instructorId) return { status: 200, body: { projectId: project.id, versionId: version.id, role: 'instructor', instructorId, rows: rows.filter((row) => row.instructorId === instructorId) } }
  return { status: 422, body: { error: 'validation_failed', issues: [{ path: 'studentId', message: 'planner and admin must pass studentId or instructorId' }] } }
}

const myCalendar = async (request: Request, deps: Deps): Promise<Reply> => {
  const reply = await mySchedule(request, deps)
  if (reply.status !== 200) return reply
  const body = reply.body as { versionId: string; rows: ReturnType<typeof timetableRows> }
  const { toIcal } = await import('../export/render.js')
  return { status: 200, raw: toIcal('My exams', body.rows, body.versionId, new Date().toISOString()), contentType: 'text/calendar; charset=utf-8', headers: { 'content-disposition': 'attachment; filename="my-exams.ics"' } }
}

const setPreferences = async (request: Request, deps: Deps): Promise<Reply> => {
  const denied = need(request, 'instructor', 'planner', 'admin')
  if (denied) return denied
  const session = sessionOf(request)
  const instructorId = request.params[1] ?? ''
  if (session.role === 'instructor' && session.instructorId !== instructorId) return { status: 403, body: { error: 'forbidden' } }
  const found = await projectOf(request, deps)
  if (isReply(found)) return found
  if (!found.ctx.instructorsById.has(instructorId)) return notFound('instructor')
  const slots = asRecord(request.body)['avoidSlotIds']
  if (!Array.isArray(slots) || !slots.every((id) => typeof id === 'string' && found.ctx.slotsById.has(id))) {
    return { status: 422, body: { error: 'validation_failed', issues: [{ path: 'avoidSlotIds', message: 'must be an array of known slot ids' }] } }
  }
  await deps.store.setAvoidSlots(found.project.id, instructorId, slots as string[])
  return { status: 200, body: { instructorId, avoidSlotIds: slots } }
}

export const routes: Route[] = [
  {
    method: 'POST',
    pattern: /^\/auth\/login$/,
    handler: async (request, deps) => {
      const body = asRecord(request.body)
      const session = typeof body['email'] === 'string' && typeof body['password'] === 'string' ? authenticate(body['email'], body['password']) : null
      if (!session) return { status: 401, body: { error: 'invalid_credentials' } }
      return { status: 200, body: { token: signToken(session, deps.secret), session } }
    }
  },
  { method: 'GET', pattern: /^\/auth\/me$/, handler: async (request) => need(request, 'admin', 'planner', 'instructor', 'student') ?? { status: 200, body: { session: request.session } } },
  { method: 'POST', pattern: /^\/import$/, handler: async (request) => need(request, 'planner', 'admin') ?? handleImport(request.body) },
  { method: 'POST', pattern: /^\/solve$/, handler: async (request, deps) => need(request, 'planner', 'admin') ?? handleSolveStart(deps, request.body) },
  { method: 'GET', pattern: /^\/solve\/([\w-]+)$/, handler: async (request, deps) => need(request, 'planner', 'admin') ?? handleSolveStatus(deps.manager, request.params[0] ?? '') },
  { method: 'POST', pattern: /^\/solve\/([\w-]+)\/cancel$/, handler: async (request, deps) => need(request, 'planner', 'admin') ?? handleSolveCancel(deps.manager, request.params[0] ?? '') },
  {
    method: 'POST',
    pattern: /^\/projects$/,
    handler: async (request, deps) => {
      const denied = need(request, 'planner', 'admin')
      if (denied) return denied
      const body = asRecord(request.body)
      const parsed = parseDataset(body['data'])
      if (!parsed.ok) return { status: 422, body: { error: 'validation_failed', issues: parsed.issues } }
      const name = typeof body['name'] === 'string' && body['name'].trim() !== '' ? body['name'].trim() : 'Untitled session'
      return createProject(request, deps, name, parsed.dataset)
    }
  },
  { method: 'POST', pattern: /^\/projects\/demo$/, handler: async (request, deps) => need(request, 'planner', 'admin') ?? createProject(request, deps, 'Sesiune iarna 2027 (demo)', buildSampleSession()) },
  {
    method: 'GET',
    pattern: /^\/projects$/,
    handler: async (request, deps) => {
      const denied = need(request, 'planner', 'admin')
      if (denied) return denied
      const projects = await deps.store.listProjects()
      return { status: 200, body: { projects: projects.map((project) => ({ id: project.id, name: project.name, exams: project.dataset.courses.length, publishedVersionId: project.publishedVersionId, createdAt: project.createdAt })) } }
    }
  },
  {
    method: 'GET',
    pattern: /^\/projects\/([\w-]+)$/,
    handler: async (request, deps) => {
      const denied = need(request, 'planner', 'admin')
      if (denied) return denied
      const found = await projectOf(request, deps)
      if (isReply(found)) return found
      return { status: 200, body: { id: found.project.id, name: found.project.name, publishedVersionId: found.project.publishedVersionId, dataset: found.ctx.dataset } }
    }
  },
  { method: 'POST', pattern: /^\/projects\/([\w-]+)\/evaluate$/, handler: evaluate },
  { method: 'POST', pattern: /^\/projects\/([\w-]+)\/versions$/, handler: createVersion },
  {
    method: 'GET',
    pattern: /^\/projects\/([\w-]+)\/versions$/,
    handler: async (request, deps) => {
      const denied = need(request, 'planner', 'admin')
      if (denied) return denied
      const found = await projectOf(request, deps)
      if (isReply(found)) return found
      return { status: 200, body: { versions: (await deps.store.listVersions(found.project.id)).map(summarize) } }
    }
  },
  {
    method: 'GET',
    pattern: /^\/projects\/([\w-]+)\/versions\/([\w-]+)$/,
    handler: async (request, deps) => {
      const denied = need(request, 'planner', 'admin')
      if (denied) return denied
      const version = await deps.store.getVersion(request.params[0] ?? '', request.params[1] ?? '')
      return version ? { status: 200, body: version } : notFound('version')
    }
  },
  { method: 'GET', pattern: /^\/projects\/([\w-]+)\/diff$/, handler: diff },
  { method: 'POST', pattern: /^\/projects\/([\w-]+)\/publish$/, handler: publishVersion },
  {
    method: 'GET',
    pattern: /^\/projects\/([\w-]+)\/versions\/([\w-]+)\/export\/(cohort|instructor)\/([\w-]+)\.(ics|pdf)$/,
    handler: async (request, deps) => {
      const denied = need(request, 'planner', 'admin')
      if (denied) return denied
      const found = await projectOf(request, deps)
      if (isReply(found)) return found
      const version = await deps.store.getVersion(found.project.id, request.params[1] ?? '')
      if (!version) return notFound('version')
      return buildExport(found.ctx, version, request.params[2] as 'cohort' | 'instructor', request.params[3] ?? '', request.params[4] as 'ics' | 'pdf')
    }
  },
  { method: 'PUT', pattern: /^\/projects\/([\w-]+)\/preferences\/instructor\/([\w-]+)$/, handler: setPreferences },
  {
    method: 'GET',
    pattern: /^\/projects\/([\w-]+)\/preferences$/,
    handler: async (request, deps) => need(request, 'instructor', 'planner', 'admin') ?? { status: 200, body: { preferences: await deps.store.getPreferences(request.params[0] ?? '') } }
  },
  { method: 'GET', pattern: /^\/me\/schedule$/, handler: mySchedule },
  { method: 'GET', pattern: /^\/me\/schedule\.ics$/, handler: myCalendar },
  {
    method: 'GET',
    pattern: /^\/public\/projects$/,
    handler: async (_request, deps) => ({ status: 200, body: { projects: (await deps.store.listProjects()).filter((project) => project.publishedVersionId).map((project) => ({ id: project.id, name: project.name })) } })
  },
  { method: 'GET', pattern: /^\/public\/projects\/([\w-]+)$/, handler: publicTimetable },
  {
    method: 'GET',
    pattern: /^\/public\/projects\/([\w-]+)\/export\/(cohort|instructor)\/([\w-]+)\.(ics|pdf)$/,
    handler: async (request, deps) => {
      const found = await publishedOf(request, deps)
      if (isReply(found)) return found
      return buildExport(found.ctx, found.version, request.params[1] as 'cohort' | 'instructor', request.params[2] ?? '', request.params[3] as 'ics' | 'pdf')
    }
  }
]
