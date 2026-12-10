import { defaultConfig, type EvaluationConfig } from '../constraints/config.js'
import { buildConflictGraph, type ConflictGraph } from '../graph/conflictGraph.js'
import type { Cohort, Course, Dataset, Instructor, Room, Slot } from './types.js'

export type Context = {
  readonly dataset: Dataset
  readonly config: EvaluationConfig
  readonly graph: ConflictGraph
  readonly slotsById: ReadonlyMap<string, Slot>
  readonly roomsById: ReadonlyMap<string, Room>
  readonly coursesById: ReadonlyMap<string, Course>
  readonly instructorsById: ReadonlyMap<string, Instructor>
  readonly cohortsById: ReadonlyMap<string, Cohort>
  readonly courseIdsByInstructor: ReadonlyMap<string, readonly string[]>
  readonly courseIdsByCohort: ReadonlyMap<string, readonly string[]>
}

function groupCourseIds(courses: readonly Course[], keys: (course: Course) => readonly string[]): Map<string, string[]> {
  const grouped = new Map<string, string[]>()
  for (const course of courses) {
    for (const key of keys(course)) {
      const list = grouped.get(key) ?? []
      list.push(course.id)
      grouped.set(key, list)
    }
  }
  return grouped
}

export function buildContext(dataset: Dataset, config: EvaluationConfig = defaultConfig): Context {
  return {
    dataset,
    config,
    graph: buildConflictGraph(dataset),
    slotsById: new Map(dataset.slots.map((slot) => [slot.id, slot])),
    roomsById: new Map(dataset.rooms.map((room) => [room.id, room])),
    coursesById: new Map(dataset.courses.map((course) => [course.id, course])),
    instructorsById: new Map(dataset.instructors.map((instructor) => [instructor.id, instructor])),
    cohortsById: new Map(dataset.cohorts.map((cohort) => [cohort.id, cohort])),
    courseIdsByInstructor: groupCourseIds(dataset.courses, (course) => [course.instructorId]),
    courseIdsByCohort: groupCourseIds(dataset.courses, (course) => course.cohortIds)
  }
}
