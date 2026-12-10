import type { Finding } from '../constraints/findings.js'
import { evaluateSchedule } from '../constraints/evaluate.js'
import type { Schedule } from '../constraints/schedule.js'
import type { Context } from '../domain/context.js'
import { explainPlacement } from '../graph/explain.js'
import type { PlacementRecord } from '../solver/types.js'

export type TimetableRow = {
  readonly examId: string
  readonly name: string
  readonly year: number
  readonly date: string
  readonly dayIndex: number
  readonly slotId: string
  readonly startHour: number
  readonly endHour: number
  readonly roomId: string
  readonly building: string
  readonly instructorId: string
  readonly instructorName: string
  readonly cohortIds: readonly string[]
  readonly studentCount: number
  readonly hard: boolean
}

export type StudentRow = TimetableRow & { readonly retake: boolean }

export type Views = {
  readonly byDay: readonly { readonly date: string; readonly rows: readonly TimetableRow[] }[]
  readonly byRoom: readonly { readonly roomId: string; readonly rows: readonly TimetableRow[] }[]
  readonly byCohort: readonly { readonly cohortId: string; readonly name: string; readonly rows: readonly TimetableRow[] }[]
  readonly byInstructor: readonly { readonly instructorId: string; readonly name: string; readonly rows: readonly TimetableRow[] }[]
}

export type ConflictMapEdge = {
  readonly a: string
  readonly b: string
  readonly students: number
  readonly retake: boolean
  readonly crossYear: boolean
  readonly status: 'ok' | 'conflict'
  readonly explanation: string
}

export type ConflictMap = {
  readonly hard: number
  readonly soft: number
  readonly entries: readonly Finding[]
  readonly byExam: Readonly<Record<string, { readonly hard: number; readonly soft: number }>>
  readonly edges: readonly ConflictMapEdge[]
}

export function timetableRows(ctx: Context, placements: readonly PlacementRecord[]): TimetableRow[] {
  const rows: TimetableRow[] = []
  for (const placement of placements) {
    const course = ctx.coursesById.get(placement.examId)
    const slot = ctx.slotsById.get(placement.slotId)
    const room = ctx.roomsById.get(placement.roomId)
    if (!course || !slot || !room) continue
    rows.push({
      examId: course.id,
      name: course.name,
      year: course.year,
      date: slot.date,
      dayIndex: slot.dayIndex,
      slotId: slot.id,
      startHour: slot.startHour,
      endHour: slot.endHour,
      roomId: room.id,
      building: room.building,
      instructorId: course.instructorId,
      instructorName: ctx.instructorsById.get(course.instructorId)?.name ?? course.instructorId,
      cohortIds: course.cohortIds,
      studentCount: course.studentCount,
      hard: course.hard
    })
  }
  return rows.sort((a, b) => a.date.localeCompare(b.date) || a.startHour - b.startHour || (a.examId < b.examId ? -1 : 1))
}

function group<T>(rows: readonly TimetableRow[], keys: (row: TimetableRow) => readonly string[], make: (key: string, rows: TimetableRow[]) => T): T[] {
  const grouped = new Map<string, TimetableRow[]>()
  for (const row of rows) for (const key of keys(row)) grouped.set(key, [...(grouped.get(key) ?? []), row])
  return [...grouped].sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, list]) => make(key, list))
}

export function buildViews(ctx: Context, rows: readonly TimetableRow[]): Views {
  return {
    byDay: group(rows, (row) => [row.date], (date, list) => ({ date, rows: list })),
    byRoom: group(rows, (row) => [row.roomId], (roomId, list) => ({ roomId, rows: list })),
    byCohort: group(rows, (row) => row.cohortIds, (cohortId, list) => ({ cohortId, name: ctx.cohortsById.get(cohortId)?.name ?? cohortId, rows: list })),
    byInstructor: group(rows, (row) => [row.instructorId], (instructorId, list) => ({ instructorId, name: list[0]?.instructorName ?? instructorId, rows: list }))
  }
}

export function studentRows(ctx: Context, rows: readonly TimetableRow[], studentId: string): StudentRow[] {
  const retakes = new Map<string, boolean>()
  for (const enrollment of ctx.dataset.enrollments) if (enrollment.studentId === studentId) retakes.set(enrollment.courseId, enrollment.retake)
  return rows.filter((row) => retakes.has(row.examId)).map((row) => ({ ...row, retake: retakes.get(row.examId) ?? false }))
}

export function conflictMap(ctx: Context, schedule: Schedule): ConflictMap {
  const evaluation = evaluateSchedule(ctx, schedule)
  const byExam: Record<string, { hard: number; soft: number }> = {}
  for (const finding of evaluation.findings) {
    for (const id of finding.examIds) {
      const entry = byExam[id] ?? { hard: 0, soft: 0 }
      if (finding.severity === 'hard') entry.hard += finding.weight
      else entry.soft += finding.weight
      byExam[id] = entry
    }
  }
  const edges: ConflictMapEdge[] = []
  for (const edge of ctx.graph.edges) {
    const first = schedule.placements.get(edge.a)
    const second = schedule.placements.get(edge.b)
    if (!first || !second) continue
    const problem = explainPlacement(ctx, edge, first, second)
    edges.push({
      a: edge.a,
      b: edge.b,
      students: edge.studentIds.length,
      retake: edge.retakes.length > 0,
      crossYear: edge.crossYear,
      status: problem ? 'conflict' : 'ok',
      explanation: problem ?? `${edge.a} and ${edge.b} share ${edge.studentIds.length} student(s) and are far enough apart`
    })
  }
  return { hard: evaluation.hard, soft: evaluation.soft, entries: evaluation.findings, byExam, edges }
}
