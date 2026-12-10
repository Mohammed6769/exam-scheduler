import type { Context } from '../domain/context.js'
import type { Course, Room, Slot } from '../domain/types.js'
import type { ConflictEdge } from '../graph/conflictGraph.js'
import type { Finding } from './findings.js'

export type Resolved = {
  readonly slot: Slot
  readonly room: Room
}

export function absoluteStart(slot: Slot): number {
  return slot.dayNumber * 24 + slot.startHour
}

export function absoluteEnd(slot: Slot): number {
  return slot.dayNumber * 24 + slot.endHour
}

export function gapHours(first: Slot, second: Slot): number {
  return Math.max(absoluteStart(second) - absoluteEnd(first), absoluteStart(first) - absoluteEnd(second))
}

export function slotsOverlap(first: Slot, second: Slot): boolean {
  return gapHours(first, second) < 0
}

export function studentSlotsConflict(first: Slot, second: Slot, minGapHours: number): boolean {
  return first.dayNumber === second.dayNumber || gapHours(first, second) < minGapHours
}

export function unaryHard(ctx: Context, course: Course, resolved: Resolved): Finding[] {
  const { slot, room } = resolved
  const findings: Finding[] = []
  const hard = (kind: Finding['kind'], message: string): void => {
    findings.push({ severity: 'hard', kind, examIds: [course.id], weight: 1, message })
  }
  if (course.studentCount > room.capacity) {
    hard('roomCapacity', `${course.id} has ${course.studentCount} students but ${room.id} seats ${room.capacity}`)
  }
  if (room.unavailableSlotIds.includes(slot.id)) {
    hard('roomUnavailable', `${room.id} is unavailable in slot ${slot.id}`)
  }
  const instructor = ctx.instructorsById.get(course.instructorId)
  if (instructor?.unavailableSlotIds.includes(slot.id)) {
    hard('instructorUnavailable', `${instructor.id} is unavailable in slot ${slot.id}`)
  }
  if (course.requiresLab) {
    const hasEquipment = course.requiredEquipment.every((item) => room.equipment.includes(item))
    if (!room.isLab || !hasEquipment) {
      hard('labRequirement', `${course.id} needs a lab with ${course.requiredEquipment.join(', ') || 'lab equipment'} but ${room.id} does not provide it`)
    }
  }
  if (course.durationMin > (slot.endHour - slot.startHour) * 60) {
    hard('slotTooShort', `${course.id} lasts ${course.durationMin} min but slot ${slot.id} is shorter`)
  }
  return findings
}

function retakeNote(edge: ConflictEdge): string {
  if (edge.retakes.length === 0) return ''
  return ` (retake: ${edge.retakes.map((link) => `${link.studentId} in ${link.courseId}`).join(', ')})`
}

export function studentPairHard(ctx: Context, edge: ConflictEdge, mine: Resolved, theirs: Resolved): Finding[] {
  if (!studentSlotsConflict(mine.slot, theirs.slot, ctx.config.minStudentGapHours)) return []
  const sameDay = mine.slot.dayNumber === theirs.slot.dayNumber
  const reason = sameDay ? 'on the same day' : `only ${gapHours(mine.slot, theirs.slot)}h apart (minimum ${ctx.config.minStudentGapHours}h)`
  return [
    {
      severity: 'hard',
      kind: 'studentConflict',
      examIds: [edge.a, edge.b],
      weight: edge.studentIds.length,
      message: `${edge.studentIds.join(', ')} have ${edge.a} and ${edge.b} ${reason}${retakeNote(edge)}`
    }
  ]
}

export function instructorPairHard(course: Course, other: Course, mine: Resolved, theirs: Resolved): Finding[] {
  if (!slotsOverlap(mine.slot, theirs.slot)) return []
  return [
    {
      severity: 'hard',
      kind: 'instructorOverlap',
      examIds: [course.id, other.id],
      weight: 1,
      message: `${course.instructorId} examines ${course.id} and ${other.id} at overlapping times`
    }
  ]
}

export function roomPairHard(course: Course, other: Course, mine: Resolved, theirs: Resolved): Finding[] {
  if (!slotsOverlap(mine.slot, theirs.slot)) return []
  return [
    {
      severity: 'hard',
      kind: 'roomDoubleBooked',
      examIds: [course.id, other.id],
      weight: 1,
      message: `${mine.room.id} is booked for ${course.id} and ${other.id} at overlapping times`
    }
  ]
}
