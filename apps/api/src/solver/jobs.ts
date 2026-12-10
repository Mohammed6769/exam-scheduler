import { randomUUID } from 'node:crypto'
import { Worker } from 'node:worker_threads'
import type { EvaluationConfig } from '../constraints/config.js'
import type { Dataset } from '../domain/types.js'
import type { WorkerInput } from './worker.js'
import type { SolveOptions, SolveProgress, SolveResult } from './types.js'

export type JobStatus = 'running' | 'completed' | 'cancelled' | 'failed'

export type JobEvent = {
  readonly id: number
  readonly event: 'progress' | 'done' | 'error'
  readonly data: unknown
}

export type Job = {
  readonly id: string
  status: JobStatus
  readonly events: JobEvent[]
  lastProgress: SolveProgress | null
  result: SolveResult | null
  error: string | null
  readonly listeners: Set<(event: JobEvent) => void>
  readonly stopFlag: Int32Array
  readonly worker: Worker
  readonly finishedAt: { value: number | null }
}

export type JobManager = {
  start(dataset: Dataset, config: EvaluationConfig, options: Partial<SolveOptions>): Job | null
  get(id: string): Job | undefined
  cancel(id: string): 'cancelling' | 'finished' | 'missing'
  subscribe(job: Job, listener: (event: JobEvent) => void): () => void
  shutdown(): Promise<void>
}

const maxStoredProgress = 300
const retainMs = 3600000

const runsFromSource = import.meta.url.endsWith('.ts')

export function createJobManager(maxConcurrent = 2): JobManager {
  const jobs = new Map<string, Job>()
  let counter = 0

  const emit = (job: Job, event: JobEvent['event'], data: unknown): void => {
    counter += 1
    const entry: JobEvent = { id: counter, event, data }
    job.events.push(entry)
    if (event === 'progress') {
      const progressCount = job.events.filter((item) => item.event === 'progress').length
      if (progressCount > maxStoredProgress) {
        const index = job.events.findIndex((item) => item.event === 'progress')
        job.events.splice(index, 1)
      }
    }
    for (const listener of job.listeners) listener(entry)
  }

  const prune = (): void => {
    const now = Date.now()
    for (const [id, job] of jobs) {
      if (job.finishedAt.value !== null && now - job.finishedAt.value > retainMs) jobs.delete(id)
    }
  }

  const running = (): number => [...jobs.values()].filter((job) => job.status === 'running').length

  return {
    start(dataset, config, options) {
      prune()
      if (running() >= maxConcurrent) return null
      const stopBuffer = new SharedArrayBuffer(4)
      const input: WorkerInput = { dataset, config, options, stopBuffer }
      const worker = new Worker(new URL(runsFromSource ? './worker.ts' : './worker.js', import.meta.url), {
        workerData: input,
        execArgv: runsFromSource ? ['--import', 'tsx'] : []
      })
      const job: Job = {
        id: randomUUID(),
        status: 'running',
        events: [],
        lastProgress: null,
        result: null,
        error: null,
        listeners: new Set(),
        stopFlag: new Int32Array(stopBuffer),
        worker,
        finishedAt: { value: null }
      }
      jobs.set(job.id, job)
      const finish = (status: JobStatus): void => {
        job.status = status
        job.finishedAt.value = Date.now()
      }
      worker.on('message', (message: { type: string; progress?: SolveProgress; result?: SolveResult; message?: string }) => {
        if (message.type === 'progress' && message.progress) {
          job.lastProgress = message.progress
          emit(job, 'progress', message.progress)
        } else if (message.type === 'done' && message.result) {
          job.result = message.result
          finish(message.result.status)
          emit(job, 'done', message.result)
        } else if (message.type === 'error') {
          job.error = message.message ?? 'solver failed'
          finish('failed')
          emit(job, 'error', { message: job.error })
        }
      })
      worker.on('error', (error) => {
        if (job.status !== 'running') return
        job.error = error.message
        finish('failed')
        emit(job, 'error', { message: job.error })
      })
      return job
    },
    get: (id) => jobs.get(id),
    cancel(id) {
      const job = jobs.get(id)
      if (!job) return 'missing'
      if (job.status !== 'running') return 'finished'
      Atomics.store(job.stopFlag, 0, 1)
      return 'cancelling'
    },
    subscribe(job, listener) {
      for (const event of job.events) listener(event)
      job.listeners.add(listener)
      return () => {
        job.listeners.delete(listener)
      }
    },
    async shutdown() {
      await Promise.all([...jobs.values()].map((job) => job.worker.terminate()))
      jobs.clear()
    }
  }
}
