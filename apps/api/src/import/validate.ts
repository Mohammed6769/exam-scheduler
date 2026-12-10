import type { Cohort, Course, Dataset, Enrollment, Instructor, Room, Slot, Student } from '../domain/types.js'

export type ImportIssue = {
  readonly path: string
  readonly message: string
}

export type ImportResult =
  | { readonly ok: true; readonly dataset: Dataset }
  | { readonly ok: false; readonly issues: readonly ImportIssue[] }

type Row = Record<string, unknown>
type Item = { readonly row: Row; readonly path: string }
type Issues = ImportIssue[]

function isRow(value: unknown): value is Row {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function items(root: Row, key: string, issues: Issues, required: boolean): Item[] {
  const value = root[key]
  if (value === undefined) {
    if (required) issues.push({ path: key, message: 'is required' })
    return []
  }
  if (!Array.isArray(value)) {
    issues.push({ path: key, message: 'must be an array' })
    return []
  }
  const out: Item[] = []
  value.forEach((entry: unknown, index: number) => {
    const path = `${key}[${index}]`
    if (isRow(entry)) out.push({ row: entry, path })
    else issues.push({ path, message: 'must be an object' })
  })
  return out
}

function text(item: Item, key: string, issues: Issues): string | null {
  const value = item.row[key]
  if (typeof value === 'string' && value.trim() !== '') return value.trim()
  issues.push({ path: `${item.path}.${key}`, message: 'must be a non-empty string' })
  return null
}

function integer(item: Item, key: string, issues: Issues, min: number, max: number, optional = false): number | null {
  const value = item.row[key]
  if (value === undefined && optional) return null
  if (typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max) return value
  issues.push({ path: `${item.path}.${key}`, message: `must be an integer between ${min} and ${max}` })
  return null
}

function flag(item: Item, key: string, issues: Issues): boolean | null {
  const value = item.row[key]
  if (value === undefined) return null
  if (typeof value === 'boolean') return value
  issues.push({ path: `${item.path}.${key}`, message: 'must be true or false' })
  return null
}

function list(item: Item, key: string, issues: Issues): string[] {
  const value = item.row[key]
  if (value === undefined) return []
  if (Array.isArray(value) && value.every((entry: unknown) => typeof entry === 'string')) {
    return (value as string[]).map((entry) => entry.trim()).filter((entry) => entry !== '')
  }
  issues.push({ path: `${item.path}.${key}`, message: 'must be an array of strings' })
  return []
}

function unique<T extends { readonly id: string }>(entries: readonly (T & { readonly path: string })[], issues: Issues): T[] {
  const seen = new Set<string>()
  const out: T[] = []
  for (const entry of entries) {
    if (seen.has(entry.id)) {
      issues.push({ path: `${entry.path}.id`, message: `duplicate id ${entry.id}` })
      continue
    }
    seen.add(entry.id)
    out.push(entry)
  }
  return out
}

function parseTime(value: string): number | null {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(value)
  if (!match) return null
  return Number(match[1]) + Number(match[2]) / 60
}

function parseDate(value: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return null
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const stamp = Date.UTC(year, month - 1, day)
  const check = new Date(stamp)
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null
  return Math.floor(stamp / 86400000)
}

function readSession(root: Row, issues: Issues): { days: string[]; slots: Slot[] } {
  const session = root['session']
  if (!isRow(session)) {
    issues.push({ path: 'session', message: 'is required and must be an object' })
    return { days: [], slots: [] }
  }
  const rawDays = session['days']
  const days: string[] = []
  if (!Array.isArray(rawDays) || rawDays.length === 0) {
    issues.push({ path: 'session.days', message: 'must be a non-empty array of YYYY-MM-DD dates' })
  } else {
    rawDays.forEach((value: unknown, index: number) => {
      if (typeof value !== 'string' || parseDate(value) === null) {
        issues.push({ path: `session.days[${index}]`, message: 'must be a valid YYYY-MM-DD date' })
      } else if (days.includes(value)) {
        issues.push({ path: `session.days[${index}]`, message: `duplicate day ${value}` })
      } else {
        days.push(value)
      }
    })
  }
  days.sort()

  const slots: Slot[] = []
  const seen = new Set<string>()
  for (const item of items(session, 'slots', issues, true).map((entry) => ({ ...entry, path: `session.${entry.path}` }))) {
    const id = text(item, 'id', issues)
    const day = text(item, 'day', issues)
    const start = text(item, 'start', issues)
    const end = text(item, 'end', issues)
    if (id === null || day === null || start === null || end === null) continue
    const startHour = parseTime(start)
    const endHour = parseTime(end)
    if (startHour === null) issues.push({ path: `${item.path}.start`, message: 'must be HH:MM' })
    if (endHour === null) issues.push({ path: `${item.path}.end`, message: 'must be HH:MM' })
    if (startHour !== null && endHour !== null && endHour <= startHour) {
      issues.push({ path: `${item.path}.end`, message: 'must be after start' })
    }
    const dayIndex = days.indexOf(day)
    if (dayIndex < 0) issues.push({ path: `${item.path}.day`, message: `${day} is not listed in session.days` })
    if (seen.has(id)) issues.push({ path: `${item.path}.id`, message: `duplicate id ${id}` })
    seen.add(id)
    const dayNumber = parseDate(day)
    if (startHour === null || endHour === null || endHour <= startHour || dayIndex < 0 || dayNumber === null) continue
    slots.push({ id, date: day, dayIndex, dayNumber, startHour, endHour })
  }
  slots.sort((x, y) => x.dayNumber - y.dayNumber || x.startHour - y.startHour)
  return { days, slots }
}

function checkRefs(refs: readonly string[], known: ReadonlySet<string>, path: string, label: string, issues: Issues): void {
  refs.forEach((ref, index) => {
    if (!known.has(ref)) issues.push({ path: `${path}[${index}]`, message: `unknown ${label} ${ref}` })
  })
}

export function validateDataset(payload: unknown): ImportResult {
  const issues: Issues = []
  if (!isRow(payload)) return { ok: false, issues: [{ path: '', message: 'payload must be an object' }] }

  const { days, slots } = readSession(payload, issues)
  const slotIds = new Set(slots.map((slot) => slot.id))

  const rooms = unique<Room & { path: string }>(
    items(payload, 'rooms', issues, true).flatMap((item) => {
      const id = text(item, 'id', issues)
      const capacity = integer(item, 'capacity', issues, 1, 100000)
      const building = text(item, 'building', issues)
      const isLab = flag(item, 'isLab', issues) ?? false
      const equipment = list(item, 'equipment', issues)
      const unavailableSlotIds = list(item, 'unavailableSlotIds', issues)
      checkRefs(unavailableSlotIds, slotIds, `${item.path}.unavailableSlotIds`, 'slot', issues)
      return id !== null && capacity !== null && building !== null
        ? [{ id, capacity, building, isLab, equipment, unavailableSlotIds, path: item.path }]
        : []
    }),
    issues
  )

  const cohorts = unique<Cohort & { path: string }>(
    items(payload, 'cohorts', issues, true).flatMap((item) => {
      const id = text(item, 'id', issues)
      const name = text(item, 'name', issues)
      const year = integer(item, 'year', issues, 1, 6)
      return id !== null && name !== null && year !== null ? [{ id, name, year, path: item.path }] : []
    }),
    issues
  )
  const cohortIds = new Set(cohorts.map((cohort) => cohort.id))

  const providedInstructors = payload['instructors'] !== undefined
  const instructors = unique<Instructor & { path: string }>(
    items(payload, 'instructors', issues, false).flatMap((item) => {
      const id = text(item, 'id', issues)
      const name = text(item, 'name', issues)
      const unavailableSlotIds = list(item, 'unavailableSlotIds', issues)
      const avoidSlotIds = list(item, 'avoidSlotIds', issues)
      checkRefs(unavailableSlotIds, slotIds, `${item.path}.unavailableSlotIds`, 'slot', issues)
      checkRefs(avoidSlotIds, slotIds, `${item.path}.avoidSlotIds`, 'slot', issues)
      return id !== null && name !== null ? [{ id, name, unavailableSlotIds, avoidSlotIds, path: item.path }] : []
    }),
    issues
  )
  const instructorIds = new Set(instructors.map((instructor) => instructor.id))

  const rawEnrollments = items(payload, 'enrollments', issues, true)
  const providedStudents = payload['students'] !== undefined
  const students = unique<Student & { path: string }>(
    items(payload, 'students', issues, false).flatMap((item) => {
      const id = text(item, 'id', issues)
      const cohortId = item.row['cohortId'] === undefined ? null : text(item, 'cohortId', issues)
      if (cohortId !== null && !cohortIds.has(cohortId)) {
        issues.push({ path: `${item.path}.cohortId`, message: `unknown cohort ${cohortId}` })
      }
      return id !== null ? [{ id, cohortId, path: item.path }] : []
    }),
    issues
  )
  const studentIds = new Set(students.map((student) => student.id))

  const enrollmentDrafts: { studentId: string; courseId: string; retake: boolean | null; path: string }[] = []
  const pairs = new Set<string>()
  for (const item of rawEnrollments) {
    const studentId = text(item, 'studentId', issues)
    const courseId = text(item, 'courseId', issues)
    const retake = item.row['isRetake'] !== undefined ? flag(item, 'isRetake', issues) : flag(item, 'retake', issues)
    if (studentId === null || courseId === null) continue
    const key = `${studentId}::${courseId}`
    if (pairs.has(key)) {
      issues.push({ path: item.path, message: `duplicate enrollment of ${studentId} in ${courseId}` })
      continue
    }
    pairs.add(key)
    enrollmentDrafts.push({ studentId, courseId, retake, path: item.path })
  }
  if (!providedStudents) {
    for (const draft of enrollmentDrafts) {
      if (!studentIds.has(draft.studentId)) {
        studentIds.add(draft.studentId)
        students.push({ id: draft.studentId, cohortId: null, path: draft.path })
      }
    }
  }
  for (const draft of enrollmentDrafts) {
    if (!studentIds.has(draft.studentId)) issues.push({ path: `${draft.path}.studentId`, message: `unknown student ${draft.studentId}` })
  }

  const enrolledCount = new Map<string, number>()
  for (const draft of enrollmentDrafts) enrolledCount.set(draft.courseId, (enrolledCount.get(draft.courseId) ?? 0) + 1)

  const courseDrafts = items(payload, 'courses', issues, true).flatMap((item) => {
    const id = text(item, 'id', issues)
    const name = text(item, 'name', issues)
    const year = integer(item, 'year', issues, 1, 6)
    const semester = integer(item, 'semester', issues, 1, 2)
    const instructorId = text(item, 'instructorId', issues)
    const durationMin = integer(item, 'durationMin', issues, 1, 1440)
    const declared = integer(item, 'studentCount', issues, 0, 100000, true)
    const requiresLab = flag(item, 'requiresLab', issues) ?? false
    const hard = flag(item, 'hard', issues) ?? false
    const department = text(item, 'department', issues)
    const requiredEquipment = list(item, 'requiredEquipment', issues)
    const courseCohorts = list(item, 'cohortIds', issues)
    checkRefs(courseCohorts, cohortIds, `${item.path}.cohortIds`, 'cohort', issues)
    if (instructorId !== null && providedInstructors && !instructorIds.has(instructorId)) {
      issues.push({ path: `${item.path}.instructorId`, message: `unknown instructor ${instructorId}` })
    }
    if (id === null || name === null || year === null || semester === null || instructorId === null || durationMin === null || department === null) return []
    const derived = enrolledCount.get(id) ?? 0
    if (declared !== null && declared !== derived) {
      issues.push({ path: `${item.path}.studentCount`, message: `is ${declared} but ${derived} enrollments exist for ${id}` })
    }
    if (declared === null && derived === 0) {
      issues.push({ path: item.path, message: `course ${id} has no enrollments` })
    }
    const course: Course & { path: string } = {
      id, name, year, semester, instructorId, durationMin, studentCount: derived,
      requiresLab, requiredEquipment, hard, department, cohortIds: courseCohorts, path: item.path
    }
    return [course]
  })
  const courses = unique<Course & { path: string }>(courseDrafts, issues)
  const courseIds = new Set(courses.map((course) => course.id))
  const courseYears = new Map(courses.map((course) => [course.id, course.year]))
  const cohortYears = new Map(cohorts.map((cohort) => [cohort.id, cohort.year]))
  const studentCohorts = new Map(students.map((student) => [student.id, student.cohortId]))

  const enrollments: Enrollment[] = []
  for (const draft of enrollmentDrafts) {
    if (!courseIds.has(draft.courseId)) {
      issues.push({ path: `${draft.path}.courseId`, message: `unknown course ${draft.courseId}` })
      continue
    }
    const homeCohort = studentCohorts.get(draft.studentId)
    const homeYear = homeCohort ? cohortYears.get(homeCohort) : undefined
    const inferred = homeYear !== undefined && homeYear !== courseYears.get(draft.courseId)
    enrollments.push({ studentId: draft.studentId, courseId: draft.courseId, retake: draft.retake ?? inferred })
  }

  const rawBuildings = payload['departmentBuildings']
  const departmentBuildings: Record<string, string> = {}
  if (rawBuildings !== undefined) {
    if (!isRow(rawBuildings)) {
      issues.push({ path: 'departmentBuildings', message: 'must be an object mapping department to building' })
    } else {
      for (const [department, building] of Object.entries(rawBuildings)) {
        if (typeof building === 'string' && building.trim() !== '') departmentBuildings[department] = building.trim()
        else issues.push({ path: `departmentBuildings.${department}`, message: 'must be a non-empty string' })
      }
    }
  }

  if (issues.length > 0) return { ok: false, issues }

  const finalInstructors: Instructor[] = providedInstructors
    ? instructors.map(({ path: _path, ...rest }) => rest)
    : [...new Set(courses.map((course) => course.instructorId))].sort().map((id) => ({ id, name: id, unavailableSlotIds: [], avoidSlotIds: [] }))

  return {
    ok: true,
    dataset: {
      days,
      slots,
      rooms: rooms.map(({ path: _path, ...rest }) => rest),
      instructors: finalInstructors,
      cohorts: cohorts.map(({ path: _path, ...rest }) => rest),
      courses: courses.map(({ path: _path, ...rest }) => rest),
      students: students.map(({ path: _path, ...rest }) => ({ id: rest.id, cohortId: rest.cohortId })),
      enrollments,
      departmentBuildings
    }
  }
}
