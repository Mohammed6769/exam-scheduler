import type { Finding } from '../constraints/findings.js'
import type { Placement } from '../constraints/schedule.js'
import type { InfeasibilityReport } from './explain.js'

export type SolveOptions = {
  readonly seed: number
  readonly maxIterations: number
  readonly timeLimitMs: number
  readonly progressEvery: number
  readonly initialTemperature: number
  readonly finalTemperature: number
  readonly locked: Readonly<Record<string, Placement>>
}

export type SolvePhase = 'construct' | 'repair' | 'anneal' | 'done'

export type SolveProgress = {
  readonly phase: SolvePhase
  readonly iteration: number
  readonly placed: number
  readonly total: number
  readonly hard: number
  readonly soft: number
  readonly bestHard: number
  readonly bestSoft: number
  readonly elapsedMs: number
}

export type SolveHooks = {
  readonly onProgress: (progress: SolveProgress) => void
  readonly shouldStop: () => boolean
}

export type PlacementRecord = {
  readonly examId: string
  readonly slotId: string
  readonly roomId: string
}

export type SolveResult = {
  readonly status: 'completed' | 'cancelled'
  readonly stopReason: 'budget' | 'timeLimit' | 'cancelled' | 'optimal'
  readonly feasible: boolean
  readonly seed: number
  readonly iterations: number
  readonly hard: number
  readonly soft: number
  readonly elapsedMs: number
  readonly placements: readonly PlacementRecord[]
  readonly unplaced: readonly string[]
  readonly findings: readonly Finding[]
  readonly infeasibility: InfeasibilityReport | null
}

export function resolveOptions(examCount: number, partial: Partial<SolveOptions>): SolveOptions {
  return {
    seed: partial.seed ?? 1,
    maxIterations: partial.maxIterations ?? Math.min(1500000, Math.max(20000, examCount * 2000)),
    timeLimitMs: partial.timeLimitMs ?? 240000,
    progressEvery: partial.progressEvery ?? 2000,
    initialTemperature: partial.initialTemperature ?? 3,
    finalTemperature: partial.finalTemperature ?? 0.05,
    locked: partial.locked ?? {}
  }
}
