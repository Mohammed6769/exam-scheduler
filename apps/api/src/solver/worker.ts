import { parentPort, workerData } from 'node:worker_threads'
import type { EvaluationConfig } from '../constraints/config.js'
import type { Dataset } from '../domain/types.js'
import { runSolver } from './run.js'
import type { SolveOptions } from './types.js'

export type WorkerInput = {
  readonly dataset: Dataset
  readonly config: EvaluationConfig
  readonly options: Partial<SolveOptions>
  readonly stopBuffer: SharedArrayBuffer
}

const input = workerData as WorkerInput
const stopFlag = new Int32Array(input.stopBuffer)

try {
  const result = runSolver(input.dataset, input.config, input.options, {
    onProgress: (progress) => parentPort?.postMessage({ type: 'progress', progress }),
    shouldStop: () => Atomics.load(stopFlag, 0) === 1
  })
  parentPort?.postMessage({ type: 'done', result })
} catch (error) {
  parentPort?.postMessage({ type: 'error', message: error instanceof Error ? error.message : String(error) })
}
