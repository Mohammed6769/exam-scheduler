import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Placement } from '../constraints/schedule.js'
import { defaultConfig, type EvaluationConfig } from '../constraints/config.js'
import type { Dataset } from '../domain/types.js'
import type { JobManager } from '../solver/jobs.js'
import type { SolveOptions } from '../solver/types.js'
import { parseDataset } from './importRoute.js'
import type { Deps, JsonReply } from './types.js'

type SolveRequest = {
  readonly data?: unknown
  readonly projectId?: unknown
  readonly locked?: unknown
  readonly seed?: unknown
  readonly maxIterations?: unknown
  readonly timeLimitMs?: unknown
  readonly progressEvery?: unknown
  readonly minStudentGapHours?: unknown
}

function positiveInt(value: unknown, name: string, issues: { path: string; message: string }[]): number | undefined {
  if (value === undefined) return undefined
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0) return value
  issues.push({ path: name, message: 'must be a non-negative integer' })
  return undefined
}

export async function handleSolveStart(deps: Deps, payload: unknown): Promise<JsonReply> {
  const manager = deps.manager
  const request = (typeof payload === 'object' && payload !== null ? payload : {}) as SolveRequest
  let dataset: Dataset
  const lockedSource: Record<string, Placement> = {}
  if (typeof request.projectId === 'string') {
    const project = await deps.store.getProject(request.projectId)
    if (!project) return { status: 404, body: { error: 'project_not_found' } }
    const ctx = await deps.contextFor(project)
    dataset = ctx.dataset
    const rawLocked = typeof request.locked === 'object' && request.locked !== null ? (request.locked as Record<string, unknown>) : {}
    const lockIssues: { path: string; message: string }[] = []
    for (const [examId, value] of Object.entries(rawLocked)) {
      const row = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}
      const slotId = row['slotId']
      const roomId = row['roomId']
      if (!ctx.coursesById.has(examId) || typeof slotId !== 'string' || typeof roomId !== 'string' || !ctx.slotsById.has(slotId) || !ctx.roomsById.has(roomId)) {
        lockIssues.push({ path: `locked.${examId}`, message: 'needs a known exam, slotId and roomId' })
      } else {
        lockedSource[examId] = { slotId, roomId }
      }
    }
    if (lockIssues.length > 0) return { status: 422, body: { error: 'validation_failed', issues: lockIssues } }
  } else {
    const parsed = parseDataset(request.data)
    if (!parsed.ok) return { status: 422, body: { error: 'validation_failed', issues: parsed.issues } }
    dataset = parsed.dataset
  }
  const issues: { path: string; message: string }[] = []
  const seed = positiveInt(request.seed, 'seed', issues)
  const maxIterations = positiveInt(request.maxIterations, 'maxIterations', issues)
  const timeLimitMs = positiveInt(request.timeLimitMs, 'timeLimitMs', issues)
  const progressEvery = positiveInt(request.progressEvery, 'progressEvery', issues)
  const gap = request.minStudentGapHours
  if (gap !== undefined && (typeof gap !== 'number' || gap < 0)) issues.push({ path: 'minStudentGapHours', message: 'must be a non-negative number' })
  if (issues.length > 0) return { status: 422, body: { error: 'validation_failed', issues } }

  const options: Partial<SolveOptions> = {
    locked: lockedSource,
    ...(seed !== undefined ? { seed } : {}),
    ...(maxIterations !== undefined ? { maxIterations } : {}),
    ...(timeLimitMs !== undefined ? { timeLimitMs } : {}),
    ...(progressEvery !== undefined && progressEvery > 0 ? { progressEvery } : {})
  }
  const config: EvaluationConfig = typeof gap === 'number' ? { ...defaultConfig, minStudentGapHours: gap } : defaultConfig
  const job = manager.start(dataset, config, options)
  if (!job) return { status: 429, body: { error: 'too_many_running_jobs' } }
  return { status: 202, body: { jobId: job.id, status: job.status, seed: options.seed ?? 1 } }
}

export function handleSolveStatus(manager: JobManager, id: string): JsonReply {
  const job = manager.get(id)
  if (!job) return { status: 404, body: { error: 'job_not_found' } }
  return { status: 200, body: { id: job.id, status: job.status, progress: job.lastProgress, result: job.result, error: job.error } }
}

export function handleSolveCancel(manager: JobManager, id: string): JsonReply {
  const outcome = manager.cancel(id)
  if (outcome === 'missing') return { status: 404, body: { error: 'job_not_found' } }
  if (outcome === 'finished') return { status: 409, body: { error: 'job_already_finished' } }
  return { status: 202, body: { id, status: 'cancelling' } }
}

export function streamEvents(manager: JobManager, id: string, request: IncomingMessage, response: ServerResponse): boolean {
  const job = manager.get(id)
  if (!job) return false
  response.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' })
  const unsubscribe = manager.subscribe(job, (event) => {
    response.write(`id: ${event.id}\nevent: ${event.event}\ndata: ${JSON.stringify(event.data)}\n\n`)
    if (event.event !== 'progress') {
      unsubscribe()
      response.end()
    }
  })
  request.on('close', unsubscribe)
  return true
}
