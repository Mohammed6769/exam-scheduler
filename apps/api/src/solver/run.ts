import { evaluateSchedule } from '../constraints/evaluate.js'
import type { EvaluationConfig } from '../constraints/config.js'
import { buildContext } from '../domain/context.js'
import type { Dataset } from '../domain/types.js'
import { buildDomains } from './domains.js'
import { explainInfeasibility } from './explain.js'
import { solve } from './solve.js'
import { resolveOptions, type SolveHooks, type SolveOptions, type SolveResult } from './types.js'

export function runSolver(dataset: Dataset, config: EvaluationConfig, partial: Partial<SolveOptions>, hooks: SolveHooks): SolveResult {
  const started = Date.now()
  const ctx = buildContext(dataset, config)
  const options = resolveOptions(dataset.courses.length, partial)
  const baseDomains = buildDomains(ctx)
  const domains = new Map(baseDomains)
  for (const [examId, placement] of Object.entries(options.locked)) {
    if (ctx.coursesById.has(examId)) domains.set(examId, [placement])
  }
  const run = solve(ctx, domains, options, hooks)
  const evaluation = evaluateSchedule(ctx, run.schedule)
  const cancelled = run.stopReason === 'cancelled'
  const feasible = evaluation.hard === 0 && run.emptyDomains.length === 0
  const infeasibility = feasible || cancelled ? null : explainInfeasibility(ctx, domains, run.schedule, run.emptyDomains)
  const placements = [...run.schedule.placements].sort(([a], [b]) => (a < b ? -1 : 1)).map(([examId, placement]) => ({ examId, slotId: placement.slotId, roomId: placement.roomId }))
  const result: SolveResult = {
    status: cancelled ? 'cancelled' : 'completed',
    stopReason: run.stopReason,
    feasible,
    seed: options.seed,
    iterations: run.iterations,
    hard: evaluation.hard,
    soft: evaluation.soft,
    elapsedMs: Date.now() - started,
    placements,
    unplaced: run.emptyDomains,
    findings: evaluation.findings,
    infeasibility
  }
  hooks.onProgress({
    phase: 'done',
    iteration: run.iterations,
    placed: placements.length,
    total: dataset.courses.length,
    hard: evaluation.hard,
    soft: evaluation.soft,
    bestHard: evaluation.hard,
    bestSoft: evaluation.soft,
    elapsedMs: result.elapsedMs
  })
  return result
}
