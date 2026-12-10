import type { Context } from '../domain/context.js'
import type { Course } from '../domain/types.js'
import type { Finding } from './findings.js'
import type { Resolved } from './hard.js'

export function unarySoft(ctx: Context, course: Course, resolved: Resolved): Finding[] {
  const { weights } = ctx.config
  const { slot, room } = resolved
  const findings: Finding[] = []
  if (course.hard && slot.dayIndex === 0) {
    findings.push({
      severity: 'soft',
      kind: 'hardOnFirstDay',
      examIds: [course.id],
      weight: weights.hardOnFirstDay,
      message: `${course.id} is a hard exam placed on day 1`
    })
  }
  const instructor = ctx.instructorsById.get(course.instructorId)
  if (instructor?.avoidSlotIds.includes(slot.id)) {
    findings.push({
      severity: 'soft',
      kind: 'instructorPreference',
      examIds: [course.id],
      weight: weights.instructorPreference,
      message: `${instructor.id} prefers to avoid slot ${slot.id}`
    })
  }
  const preferredBuilding = ctx.dataset.departmentBuildings[course.department]
  if (preferredBuilding !== undefined && preferredBuilding !== room.building) {
    findings.push({
      severity: 'soft',
      kind: 'roomProximity',
      examIds: [course.id],
      weight: weights.roomProximity,
      message: `${course.id} (${course.department}) is in ${room.building}, department is in ${preferredBuilding}`
    })
  }
  return findings
}

export function cohortPairSoft(ctx: Context, cohortId: string, course: Course, other: Course, mine: Resolved, theirs: Resolved): Finding[] {
  const dayGap = Math.abs(mine.slot.dayNumber - theirs.slot.dayNumber)
  const target = ctx.config.targetCohortGapDays
  if (dayGap >= target) return []
  return [
    {
      severity: 'soft',
      kind: 'cohortGap',
      examIds: [course.id, other.id],
      weight: ctx.config.weights.cohortGap * (target - dayGap),
      message: `cohort ${cohortId} has ${course.id} and ${other.id} ${dayGap} day(s) apart, target ${target}`
    }
  ]
}
