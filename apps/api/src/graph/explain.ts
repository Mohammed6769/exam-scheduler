import { gapHours, studentSlotsConflict } from '../constraints/hard.js'
import type { Placement } from '../constraints/schedule.js'
import type { Context } from '../domain/context.js'
import type { ConflictEdge } from './conflictGraph.js'

function label(ctx: Context, examId: string): string {
  const course = ctx.coursesById.get(examId)
  return course ? `${examId} (year ${course.year})` : examId
}

export function explainEdge(ctx: Context, edge: ConflictEdge): string {
  const count = edge.studentIds.length
  const shared = `${label(ctx, edge.a)} and ${label(ctx, edge.b)} share ${count} student${count === 1 ? '' : 's'} (${edge.studentIds.join(', ')})`
  const retakes = edge.retakes.map((link) => {
    const other = link.courseId === edge.a ? edge.b : edge.a
    return `${link.studentId} retakes ${label(ctx, link.courseId)} while enrolled in ${label(ctx, other)}`
  })
  const rule = `they cannot be on the same day or less than ${ctx.config.minStudentGapHours}h apart`
  return [shared, ...retakes, rule].join('; ')
}

export function explainPlacement(ctx: Context, edge: ConflictEdge, first: Placement, second: Placement): string | null {
  const slotA = ctx.slotsById.get(first.slotId)
  const slotB = ctx.slotsById.get(second.slotId)
  if (!slotA || !slotB) return null
  if (!studentSlotsConflict(slotA, slotB, ctx.config.minStudentGapHours)) return null
  const who = edge.retakes.length > 0 ? `${edge.studentIds.join(', ')} (retake: ${edge.retakes.map((link) => `${link.studentId} in ${link.courseId}`).join(', ')})` : edge.studentIds.join(', ')
  const when =
    slotA.dayNumber === slotB.dayNumber
      ? `on the same day (${slotA.date})`
      : `only ${gapHours(slotA, slotB)}h apart, minimum is ${ctx.config.minStudentGapHours}h`
  return `${who} would have ${edge.a} and ${edge.b} ${when}`
}
