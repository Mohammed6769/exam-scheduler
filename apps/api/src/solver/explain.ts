import { unaryHard } from '../constraints/hard.js'
import type { Schedule } from '../constraints/schedule.js'
import { evaluateSchedule } from '../constraints/evaluate.js'
import { buildContext, type Context } from '../domain/context.js'
import type { Dataset, Slot } from '../domain/types.js'
import { explainEdge } from '../graph/explain.js'
import { buildDomains, type Domains } from './domains.js'
import { checkSatisfiable, type SatOutcome } from './sat.js'

export type Relaxation = {
  readonly type: 'retakeSitting' | 'instructorAvailability' | 'extraDay' | 'roomCapacity' | 'labRoom' | 'roomAvailability' | 'slotLength' | 'manual'
  readonly description: string
  readonly resolves: boolean
}

export type InfeasibilityReport = {
  readonly kind: 'emptyDomain' | 'conflictCore' | 'unproven'
  readonly proof: 'exact' | 'bounded' | 'none'
  readonly examIds: readonly string[]
  readonly constraints: readonly string[]
  readonly retakeEnrollments: readonly { readonly studentId: string; readonly courseId: string }[]
  readonly summary: string
  readonly relaxations: readonly Relaxation[]
}

const nodeLimit = 200000
const explainBudgetMs = 20000

type Checker = (ctx: Context, domains: Domains, ids: readonly string[]) => SatOutcome
const maxCoreSize = 60
const expansionRounds = 8

function explainEmptyDomain(ctx: Context, examId: string): InfeasibilityReport {
  const course = ctx.coursesById.get(examId)
  const counts = new Map<string, number>()
  const single = new Map<string, Set<string>>()
  let total = 0
  if (course) {
    for (const slot of ctx.dataset.slots) {
      for (const room of ctx.dataset.rooms) {
        total += 1
        const findings = unaryHard(ctx, course, { slot, room })
        for (const kind of new Set(findings.map((finding) => finding.kind))) counts.set(kind, (counts.get(kind) ?? 0) + 1)
        const only = findings[0]
        if (findings.length === 1 && only) {
          const options = single.get(only.kind) ?? new Set<string>()
          options.add(only.kind === 'roomCapacity' || only.kind === 'labRequirement' ? room.id : `${only.kind === 'roomUnavailable' ? room.id : only.kind === 'instructorUnavailable' ? course.instructorId : slot.id}@${slot.id}`)
          single.set(only.kind, options)
        }
      }
    }
  }
  const constraints = [...counts].sort().map(([kind, count]) => `${kind}: blocks ${count} of ${total} slot and room combinations for ${examId}`)
  const relaxations: Relaxation[] = []
  const first = (kind: string): string[] => [...(single.get(kind) ?? [])].sort().slice(0, 3)
  if (course) {
    for (const room of first('roomCapacity')) relaxations.push({ type: 'roomCapacity', description: `Raise the capacity of ${room} to at least ${course.studentCount}, or split ${examId} across rooms`, resolves: true })
    for (const room of first('labRequirement')) relaxations.push({ type: 'labRoom', description: `Equip ${room} as a lab with ${course.requiredEquipment.join(', ') || 'the required equipment'} for ${examId}`, resolves: true })
    for (const entry of first('roomUnavailable')) relaxations.push({ type: 'roomAvailability', description: `Make room ${entry.replace('@', ' available in slot ')} for ${examId}`, resolves: true })
    for (const entry of first('instructorUnavailable')) relaxations.push({ type: 'instructorAvailability', description: `Free instructor ${entry.replace('@', ' in slot ')} for ${examId}`, resolves: true })
    for (const entry of first('slotTooShort')) relaxations.push({ type: 'slotLength', description: `Lengthen slot ${entry.split('@')[0]} to at least ${course.durationMin} minutes or shorten ${examId}`, resolves: true })
  }
  if (relaxations.length === 0) relaxations.push({ type: 'manual', description: `Several hard constraints block ${examId} at once, relax at least two of: ${[...counts.keys()].sort().join(', ')}`, resolves: false })
  return {
    kind: 'emptyDomain',
    proof: 'exact',
    examIds: [examId],
    constraints,
    retakeEnrollments: [],
    summary: `${examId} has no feasible slot and room on its own: ${[...counts.keys()].sort().join(', ')} rule out all ${total} combinations`,
    relaxations
  }
}

function neighborhood(ctx: Context, ids: ReadonlySet<string>): Set<string> {
  const grown = new Set(ids)
  for (const id of ids) {
    for (const edge of ctx.graph.neighbors.get(id) ?? []) {
      grown.add(edge.a)
      grown.add(edge.b)
    }
    const instructorId = ctx.coursesById.get(id)?.instructorId
    for (const other of (instructorId ? ctx.courseIdsByInstructor.get(instructorId) : undefined) ?? []) grown.add(other)
  }
  return grown
}

function minimize(check: Checker, ctx: Context, domains: Domains, start: readonly string[]): { ids: string[]; exact: boolean } {
  let core = [...start].sort()
  let exact = true
  for (const id of [...core]) {
    if (core.length <= 1) break
    const without = core.filter((other) => other !== id)
    const outcome = check(ctx, domains, without)
    if (outcome === 'unsat') core = without
    else if (outcome === 'unknown') exact = false
  }
  return { ids: core, exact }
}

function withDataset(ctx: Context, change: (dataset: Dataset) => Dataset): { ctx: Context; domains: Domains } {
  const next = buildContext(change(ctx.dataset), ctx.config)
  return { ctx: next, domains: buildDomains(next) }
}

function extraDay(dataset: Dataset): Dataset {
  const lastDay = dataset.days[dataset.days.length - 1]
  const last = lastDay ? dataset.slots.filter((slot) => slot.date === lastDay) : []
  const base = last[0]
  if (!base) return dataset
  const date = new Date((base.dayNumber + 1) * 86400000).toISOString().slice(0, 10)
  const added: Slot[] = last.map((slot) => ({ ...slot, id: `${slot.id}+extra`, date, dayIndex: slot.dayIndex + 1, dayNumber: slot.dayNumber + 1 }))
  return { ...dataset, days: [...dataset.days, date], slots: [...dataset.slots, ...added] }
}

function relaxationsFor(check: Checker, ctx: Context, core: readonly string[], retakes: readonly { studentId: string; courseId: string }[]): Relaxation[] {
  const results: Relaxation[] = []
  const test = (change: (dataset: Dataset) => Dataset): boolean => {
    const relaxed = withDataset(ctx, change)
    return check(relaxed.ctx, relaxed.domains, core) === 'sat'
  }
  for (const link of retakes.slice(0, 6)) {
    results.push({
      type: 'retakeSitting',
      description: `Give ${link.studentId} a separate sitting for ${link.courseId} (remove the retake enrollment from this session)`,
      resolves: test((dataset) => ({ ...dataset, enrollments: dataset.enrollments.filter((entry) => !(entry.studentId === link.studentId && entry.courseId === link.courseId)) }))
    })
  }
  const instructors = [...new Set(core.map((id) => ctx.coursesById.get(id)?.instructorId ?? ''))].filter((id) => (ctx.instructorsById.get(id)?.unavailableSlotIds.length ?? 0) > 0)
  for (const instructorId of instructors) {
    results.push({
      type: 'instructorAvailability',
      description: `Release the unavailability of instructor ${instructorId}`,
      resolves: test((dataset) => ({ ...dataset, instructors: dataset.instructors.map((entry) => (entry.id === instructorId ? { ...entry, unavailableSlotIds: [] } : entry)) }))
    })
  }
  results.push({
    type: 'extraDay',
    description: 'Add one more exam day with the same slots as the last day',
    resolves: test(extraDay)
  })
  return results.sort((x, y) => Number(y.resolves) - Number(x.resolves))
}

export function explainInfeasibility(ctx: Context, domains: Domains, schedule: Schedule, emptyDomains: readonly string[]): InfeasibilityReport | null {
  const deadline = Date.now() + explainBudgetMs
  const check: Checker = (context, domainMap, ids) => checkSatisfiable(context, domainMap, ids, nodeLimit, deadline)
  const empty = emptyDomains[0]
  if (empty !== undefined) return explainEmptyDomain(ctx, empty)

  const evaluation = evaluateSchedule(ctx, schedule)
  const violated = new Set<string>()
  for (const finding of evaluation.findings) if (finding.severity === 'hard') for (const id of finding.examIds) violated.add(id)
  if (violated.size === 0) return null

  let candidate: Set<string> = violated
  for (let round = 0; round < expansionRounds && candidate.size <= maxCoreSize; round += 1) {
    const outcome = check(ctx, domains, [...candidate])
    if (outcome === 'unsat') {
      const { ids, exact } = minimize(check, ctx, domains, [...candidate])
      return describeCore(check, ctx, ids, exact)
    }
    const grown = neighborhood(ctx, candidate)
    if (grown.size === candidate.size) break
    candidate = grown
  }
  return {
    kind: 'unproven',
    proof: 'none',
    examIds: [...violated].sort(),
    constraints: evaluation.findings.filter((finding) => finding.severity === 'hard').map((finding) => finding.message),
    retakeEnrollments: [],
    summary: `The solver could not remove ${evaluation.hard} hard violation(s) and no small unsatisfiable core was proven; the problem may still be feasible with a longer run or another seed`,
    relaxations: [{ type: 'manual', description: 'Retry with a different seed or a larger iteration budget', resolves: false }]
  }
}

function describeCore(check: Checker, ctx: Context, ids: readonly string[], exact: boolean): InfeasibilityReport {
  const members = new Set(ids)
  const edges = ctx.graph.edges.filter((edge) => members.has(edge.a) && members.has(edge.b))
  const retakes = new Map<string, { studentId: string; courseId: string }>()
  for (const edge of edges) for (const link of edge.retakes) retakes.set(`${link.studentId}|${link.courseId}`, link)
  const constraints = edges.map((edge) => explainEdge(ctx, edge))
  const byInstructor = new Map<string, string[]>()
  for (const id of ids) {
    const instructorId = ctx.coursesById.get(id)?.instructorId ?? ''
    byInstructor.set(instructorId, [...(byInstructor.get(instructorId) ?? []), id])
  }
  for (const [instructorId, group] of [...byInstructor].sort()) {
    if (group.length > 1) constraints.push(`${instructorId} examines ${group.join(', ')} and cannot be in two places at once`)
  }
  const pairCount = (ids.length * (ids.length - 1)) / 2
  const clique = ids.length > 2 && edges.length === pairCount
  const days = ctx.dataset.days.length
  const reason = clique
    ? `every pair shares students, so they need ${ids.length} separate days but the session has ${days}`
    : 'no assignment of slots and rooms satisfies all their hard constraints together'
  const links = [...retakes.values()].sort((x, y) => (x.studentId + x.courseId < y.studentId + y.courseId ? -1 : 1))
  return {
    kind: 'conflictCore',
    proof: exact ? 'exact' : 'bounded',
    examIds: [...ids],
    constraints,
    retakeEnrollments: links,
    summary: `${ids.length} exams (${ids.join(', ')}) cannot be scheduled together: ${reason}`,
    relaxations: relaxationsFor(check, ctx, ids, links)
  }
}
