import type { Context } from '../domain/context.js'
import type { Course } from '../domain/types.js'
import { otherEnd } from '../graph/conflictGraph.js'
import type { Finding, Totals } from './findings.js'
import { totalsOf } from './findings.js'
import { instructorPairHard, roomPairHard, studentPairHard, unaryHard, type Resolved } from './hard.js'
import type { Placement, Schedule } from './schedule.js'
import { cohortPairSoft, unarySoft } from './soft.js'

export type LocalEvaluation = {
  readonly unary: readonly Finding[]
  readonly pairs: readonly Finding[]
  readonly examined: readonly string[]
}

export type Evaluation = Totals & {
  readonly findings: readonly Finding[]
}

export type MoveDelta = {
  readonly hardDelta: number
  readonly softDelta: number
  readonly before: LocalEvaluation
  readonly after: LocalEvaluation
}

const noFindings: LocalEvaluation = { unary: [], pairs: [], examined: [] }

function resolve(ctx: Context, placement: Placement): Resolved | null {
  const slot = ctx.slotsById.get(placement.slotId)
  const room = ctx.roomsById.get(placement.roomId)
  return slot && room ? { slot, room } : null
}

export function evaluateExam(ctx: Context, schedule: Schedule, examId: string, placement: Placement): LocalEvaluation {
  const course = ctx.coursesById.get(examId)
  if (!course) throw new Error(`unknown exam ${examId}`)
  const mine = resolve(ctx, placement)
  if (!mine) {
    const invalid: Finding = {
      severity: 'hard',
      kind: 'invalidPlacement',
      examIds: [examId],
      weight: 1,
      message: `${examId} placed in unknown slot ${placement.slotId} or room ${placement.roomId}`
    }
    return { unary: [invalid], pairs: [], examined: [] }
  }

  const unary = [...unaryHard(ctx, course, mine), ...unarySoft(ctx, course, mine)]
  const pairs: Finding[] = []
  const examined = new Set<string>()

  const peer = (otherId: string): { other: Course; theirs: Resolved } | null => {
    if (otherId === examId) return null
    const otherPlacement = schedule.placements.get(otherId)
    const other = ctx.coursesById.get(otherId)
    if (!otherPlacement || !other) return null
    const theirs = resolve(ctx, otherPlacement)
    if (!theirs) return null
    examined.add(otherId)
    return { other, theirs }
  }

  for (const edge of ctx.graph.neighbors.get(examId) ?? []) {
    const found = peer(otherEnd(edge, examId))
    if (found) pairs.push(...studentPairHard(ctx, edge, mine, found.theirs))
  }
  for (const otherId of ctx.courseIdsByInstructor.get(course.instructorId) ?? []) {
    const found = peer(otherId)
    if (found) pairs.push(...instructorPairHard(course, found.other, mine, found.theirs))
  }
  for (const otherId of schedule.byRoom.get(placement.roomId) ?? []) {
    const found = peer(otherId)
    if (found) pairs.push(...roomPairHard(course, found.other, mine, found.theirs))
  }
  for (const cohortId of course.cohortIds) {
    for (const otherId of ctx.courseIdsByCohort.get(cohortId) ?? []) {
      const found = peer(otherId)
      if (found) pairs.push(...cohortPairSoft(ctx, cohortId, course, found.other, mine, found.theirs))
    }
  }
  return { unary, pairs, examined: [...examined] }
}

function totalsOfLocal(local: LocalEvaluation): Totals {
  return totalsOf([...local.unary, ...local.pairs])
}

export function moveDelta(ctx: Context, schedule: Schedule, examId: string, to: Placement | null): MoveDelta {
  const from = schedule.placements.get(examId)
  const before = from ? evaluateExam(ctx, schedule, examId, from) : noFindings
  const after = to ? evaluateExam(ctx, schedule, examId, to) : noFindings
  const beforeTotals = totalsOfLocal(before)
  const afterTotals = totalsOfLocal(after)
  return {
    hardDelta: afterTotals.hard - beforeTotals.hard,
    softDelta: afterTotals.soft - beforeTotals.soft,
    before,
    after
  }
}

export function evaluateSchedule(ctx: Context, schedule: Schedule): Evaluation {
  const findings: Finding[] = []
  for (const [examId, placement] of schedule.placements) {
    const local = evaluateExam(ctx, schedule, examId, placement)
    findings.push(...local.unary)
    for (const finding of local.pairs) {
      const owner = finding.examIds.reduce((lowest, id) => (id < lowest ? id : lowest))
      if (owner === examId) findings.push(finding)
    }
  }
  return { ...totalsOf(findings), findings }
}
