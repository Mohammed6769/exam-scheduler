import type { IncomingMessage, ServerResponse } from 'node:http'
import { defaultConfig, type EvaluationConfig } from '../constraints/config.js'
import type { JobManager } from '../solver/jobs.js'
import type { SolveOptions } from '../solver/types.js'
import { parseDataset } from './importRoute.js'
import type { JsonReply } from './server.js'

type SolveRequest = {
  readonly data?: unknown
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

export function handleSolveStart(manager: JobManager, payload: unknown): JsonReply {
  const request = (typeof payload === 'object' && payload !== null ? payload : {}) as SolveRequest
  const parsed = parseDataset(request.data)
  if (!parsed.ok) return { status: 422, body: { error: 'validation_failed', issues: parsed.issues } }
  const issues: { path: string; message: string }[] = []
  const seed = positiveInt(request.seed, 'seed', issues)
  const maxIterations = positiveInt(request.maxIterations, 'maxIterations', issues)
  const timeLimitMs = positiveInt(request.timeLimitMs, 'timeLimitMs', issues)
  const progressEvery = positiveInt(request.progressEvery, 'progressEvery', issues)
  const gap = request.minStudentGapHours
  if (gap !== undefined && (typeof gap !== 'number' || gap < 0)) issues.push({ path: 'minStudentGapHours', message: 'must be a non-negative number' })
  if (issues.length > 0) return { status: 422, body: { error: 'validation_failed', issues } }

  const options: Partial<SolveOptions> = {
    ...(seed !== undefined ? { seed } : {}),
    ...(maxIterations !== undefined ? { maxIterations } : {}),
    ...(timeLimitMs !== undefined ? { timeLimitMs } : {}),
    ...(progressEvery !== undefined && progressEvery > 0 ? { progressEvery } : {})
  }
  const config: EvaluationConfig = typeof gap === 'number' ? { ...defaultConfig, minStudentGapHours: gap } : defaultConfig
  const job = manager.start(parsed.dataset, config, options)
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
