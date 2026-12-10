import { evaluateExam, evaluateSchedule, moveDelta, type MoveDelta } from '../constraints/evaluate.js'
import { assign, emptySchedule, type Placement, type Schedule } from '../constraints/schedule.js'
import type { Context } from '../domain/context.js'
import type { Domains } from './domains.js'
import { createRandom, randomInt, type Random } from './rng.js'
import type { SolveHooks, SolveOptions, SolvePhase } from './types.js'

const hardWeight = 10000
const candidateSample = 400
const repairSample = 200
const ejectionDepth = 2
const ejectionBranching = 6
const maxViolators = 4

type State = {
  readonly schedule: Schedule
  readonly hard: number
  readonly soft: number
}

export type SolveRun = {
  readonly schedule: Schedule
  readonly hard: number
  readonly soft: number
  readonly iterations: number
  readonly stopReason: 'budget' | 'timeLimit' | 'cancelled' | 'optimal'
  readonly emptyDomains: readonly string[]
}

function cost(delta: MoveDelta): number {
  return delta.hardDelta * hardWeight + delta.softDelta
}

function sample<T>(items: readonly T[], limit: number, random: Random): readonly T[] {
  if (items.length <= limit) return items
  const copy = [...items]
  for (let i = 0; i < limit; i += 1) {
    const j = i + randomInt(random, copy.length - i)
    const held = copy[i] as T
    copy[i] = copy[j] as T
    copy[j] = held
  }
  return copy.slice(0, limit)
}

function better(hard: number, soft: number, bestHard: number, bestSoft: number): boolean {
  return hard < bestHard || (hard === bestHard && soft < bestSoft)
}

export function solve(ctx: Context, domains: Domains, options: SolveOptions, hooks: SolveHooks): SolveRun {
  const random = createRandom(options.seed)
  const started = Date.now()
  const allIds = ctx.dataset.courses.map((course) => course.id).sort()
  const examIds = allIds.filter((id) => (domains.get(id)?.length ?? 0) > 0)
  const lockedIds = examIds.filter((id) => options.locked[id] !== undefined)
  const movable = examIds.filter((id) => options.locked[id] === undefined)
  const emptyDomains = allIds.filter((id) => (domains.get(id)?.length ?? 0) === 0)
  const domainOf = (id: string): readonly Placement[] => domains.get(id) ?? []

  let state: State = { schedule: emptySchedule, hard: 0, soft: 0 }
  let best: State = { schedule: emptySchedule, hard: Number.POSITIVE_INFINITY, soft: Number.POSITIVE_INFINITY }
  let iterations = 0
  let stopReason: SolveRun['stopReason'] = 'budget'
  let stopped = false

  const checkStop = (): boolean => {
    if (stopped) return true
    if (hooks.shouldStop()) {
      stopped = true
      stopReason = 'cancelled'
    } else if (Date.now() - started > options.timeLimitMs) {
      stopped = true
      stopReason = 'timeLimit'
    }
    return stopped
  }

  const report = (phase: SolvePhase): void => {
    hooks.onProgress({
      phase,
      iteration: iterations,
      placed: state.schedule.placements.size,
      total: examIds.length,
      hard: state.hard,
      soft: state.soft,
      bestHard: best.hard === Number.POSITIVE_INFINITY ? state.hard : best.hard,
      bestSoft: best.soft === Number.POSITIVE_INFINITY ? state.soft : best.soft,
      elapsedMs: Date.now() - started
    })
  }

  const remember = (): void => {
    if (state.schedule.placements.size === examIds.length && better(state.hard, state.soft, best.hard, best.soft)) best = state
  }

  const apply = (from: State, examId: string, to: Placement | null): State => {
    const delta = moveDelta(ctx, from.schedule, examId, to)
    return { schedule: assign(from.schedule, examId, to), hard: from.hard + delta.hardDelta, soft: from.soft + delta.softDelta }
  }

  const fullState = (schedule: Schedule): State => {
    const evaluation = evaluateSchedule(ctx, schedule)
    return { schedule, hard: evaluation.hard, soft: evaluation.soft }
  }

  const scoreCandidates = (schedule: Schedule, examId: string): { placement: Placement; delta: MoveDelta }[] =>
    sample(domainOf(examId), candidateSample, random).map((placement) => ({ placement, delta: moveDelta(ctx, schedule, examId, placement) }))

  const hardPeers = (schedule: Schedule, examId: string, placement: Placement): string[] => {
    const local = evaluateExam(ctx, schedule, examId, placement)
    const peers = new Set<string>()
    for (const finding of local.pairs) {
      if (finding.severity !== 'hard') continue
      for (const id of finding.examIds) if (id !== examId) peers.add(id)
    }
    return [...peers].sort()
  }

  const tryPlace = (schedule: Schedule, examId: string, depth: number, locked: ReadonlySet<string>): Schedule | null => {
    const scored = scoreCandidates(schedule, examId).sort((x, y) => cost(x.delta) - cost(y.delta))
    const clean = scored.find((entry) => entry.delta.hardDelta <= 0)
    if (clean) return assign(schedule, examId, clean.placement)
    if (depth === 0) return null
    const nextLocked = new Set(locked).add(examId)
    for (const candidate of scored.slice(0, ejectionBranching)) {
      let working = assign(schedule, examId, candidate.placement)
      const peers = hardPeers(working, examId, candidate.placement)
      if (peers.some((id) => options.locked[id] !== undefined)) continue
      const violators = peers.filter((id) => !nextLocked.has(id))
      if (violators.length === 0 || violators.length > maxViolators) continue
      let succeeded = true
      for (const violator of violators) {
        const without = assign(working, violator, null)
        const moved = tryPlace(without, violator, depth - 1, nextLocked)
        if (!moved) {
          succeeded = false
          break
        }
        working = moved
      }
      if (succeeded && hardPeers(working, examId, candidate.placement).length === 0) return working
    }
    return null
  }

  const degree = (id: string): number => (ctx.graph.neighbors.get(id) ?? []).reduce((sum, edge) => sum + edge.studentIds.length, 0)
  for (const lockedId of lockedIds) state = apply(state, lockedId, options.locked[lockedId] ?? null)
  const order = [...movable].sort((a, b) => domainOf(a).length - domainOf(b).length || degree(b) - degree(a) || (a < b ? -1 : 1))

  for (const examId of order) {
    if (checkStop()) {
      state = apply(state, examId, domainOf(examId)[0] ?? null)
      continue
    }
    const scored = scoreCandidates(state.schedule, examId)
    let minCost = Number.POSITIVE_INFINITY
    let pool: Placement[] = []
    for (const entry of scored) {
      const value = cost(entry.delta)
      if (value < minCost) {
        minCost = value
        pool = [entry.placement]
      } else if (value === minCost) {
        pool.push(entry.placement)
      }
    }
    if (minCost >= hardWeight) {
      const repaired = tryPlace(state.schedule, examId, ejectionDepth, new Set())
      if (repaired) {
        state = fullState(repaired)
        continue
      }
    }
    state = apply(state, examId, pool[randomInt(random, pool.length)] ?? null)
  }
  remember()
  report('construct')

  const violatedExams = (): string[] => {
    const ids = new Set<string>()
    for (const finding of evaluateSchedule(ctx, state.schedule).findings) {
      if (finding.severity === 'hard') for (const id of finding.examIds) if (options.locked[id] === undefined) ids.add(id)
    }
    return [...ids].sort()
  }

  const repairBudget = Math.floor(options.maxIterations / 3)
  if (!stopped && state.hard > 0 && movable.length > 0) {
    const tabu = new Map<string, number>()
    let violated = violatedExams()
    for (let step = 0; step < repairBudget && state.hard > 0; step += 1) {
      if (step % 32 === 0 && checkStop()) break
      if (step % 50 === 0 || violated.length === 0) violated = violatedExams()
      const examId = violated[randomInt(random, violated.length)]
      if (examId === undefined) break
      const current = state.schedule.placements.get(examId)
      let chosen: { placement: Placement; delta: MoveDelta } | null = null
      for (const entry of sample(domainOf(examId), repairSample, random)) {
        if (current && entry.slotId === current.slotId && entry.roomId === current.roomId) continue
        const delta = moveDelta(ctx, state.schedule, examId, entry)
        const isTabu = (tabu.get(`${examId}|${entry.slotId}|${entry.roomId}`) ?? -1) > step
        const aspires = state.hard + delta.hardDelta < best.hard
        if (isTabu && !aspires) continue
        if (!chosen || cost(delta) < cost(chosen.delta)) chosen = { placement: entry, delta }
      }
      iterations += 1
      if (!chosen) continue
      if (current) tabu.set(`${examId}|${current.slotId}|${current.roomId}`, step + 15 + randomInt(random, 10))
      state = apply(state, examId, chosen.placement)
      remember()
      if (iterations % options.progressEvery === 0) report('repair')
    }
    report('repair')
  }

  const annealBudget = Math.max(0, options.maxIterations - iterations)
  const startIterations = iterations
  if (!stopped && movable.length > 0) {
    for (let step = 0; step < annealBudget; step += 1) {
      if (step % 32 === 0 && checkStop()) break
      if (best.hard === 0 && best.soft === 0) {
        stopReason = 'optimal'
        break
      }
      const temperature = options.initialTemperature * Math.pow(options.finalTemperature / options.initialTemperature, step / annealBudget)
      iterations = startIterations + step + 1
      const examId = movable[randomInt(random, movable.length)] as string
      const current = state.schedule.placements.get(examId)
      const candidateDomain = domainOf(examId)
      if (random() < 0.2 && movable.length > 1) {
        const otherId = movable[randomInt(random, movable.length)] as string
        const other = state.schedule.placements.get(otherId)
        if (otherId === examId || !current || !other) continue
        const allowed = (id: string, target: Placement): boolean => domainOf(id).some((entry) => entry.slotId === target.slotId && entry.roomId === target.roomId)
        if (!allowed(examId, other) || !allowed(otherId, current)) continue
        const first = apply(state, examId, other)
        const second = apply(first, otherId, current)
        const change = (second.hard - state.hard) * hardWeight + (second.soft - state.soft)
        if (change <= 0 || random() < Math.exp(-change / temperature)) {
          state = second
          remember()
        }
      } else {
        const target = candidateDomain[randomInt(random, candidateDomain.length)]
        if (!target || (current && target.slotId === current.slotId && target.roomId === current.roomId)) continue
        const delta = moveDelta(ctx, state.schedule, examId, target)
        const change = cost(delta)
        if (change <= 0 || random() < Math.exp(-change / temperature)) {
          state = apply(state, examId, target)
          remember()
        }
      }
      if (iterations % options.progressEvery === 0) report('anneal')
    }
  }

  const final = best.hard === Number.POSITIVE_INFINITY ? state : best
  return { schedule: final.schedule, hard: final.hard, soft: final.soft, iterations, stopReason, emptyDomains }
}
