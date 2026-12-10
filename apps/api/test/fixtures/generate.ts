import type { Course, Dataset, Enrollment, Room, Slot, Student } from '../../src/domain/types.js'

export type GenerateOptions = {
  readonly exams: number
  readonly students: number
  readonly perStudent: number
  readonly days: number
  readonly slotsPerDay: number
  readonly rooms: number
  readonly retakeRate: number
  readonly seed: number
  readonly trackSize?: number
}

function lcg(seed: number): () => number {
  let state = seed
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296
    return state / 4294967296
  }
}

export function generateDataset(options: GenerateOptions): Dataset {
  const random = lcg(options.seed)
  const dates: string[] = []
  const slots: Slot[] = []
  for (let day = 0; day < options.days; day += 1) {
    const stamp = Date.UTC(2027, 0, 11 + day)
    const date = new Date(stamp).toISOString().slice(0, 10)
    dates.push(date)
    for (let index = 0; index < options.slotsPerDay; index += 1) {
      slots.push({ id: `d${day}s${index}`, date, dayIndex: day, dayNumber: Math.floor(stamp / 86400000), startHour: 8 + index * 2, endHour: 10 + index * 2 })
    }
  }
  const buildings = ['A', 'B', 'C']
  const rooms: Room[] = Array.from({ length: options.rooms }, (_, index) => ({
    id: `R${index}`,
    capacity: index % 4 === 0 ? 150 : 60,
    building: buildings[index % 3] as string,
    isLab: index % 3 === 0,
    equipment: index % 3 === 0 ? ['pc'] : [],
    unavailableSlotIds: []
  }))
  const instructorCount = Math.ceil(options.exams / 4)
  const instructors = Array.from({ length: instructorCount }, (_, index) => ({ id: `P${index}`, name: `P${index}`, unavailableSlotIds: [] as string[], avoidSlotIds: [] as string[] }))
  const byYear = new Map<number, string[]>()
  const baseCourses = Array.from({ length: options.exams }, (_, index) => {
    const year = 1 + (index % 4)
    byYear.set(year, [...(byYear.get(year) ?? []), `E${index}`])
    return { index, year }
  })
  const enrollments: Enrollment[] = []
  const students: Student[] = []
  const seen = new Set<string>()
  const enroll = (studentId: string, courseId: string, retake: boolean): void => {
    const key = `${studentId}|${courseId}`
    if (seen.has(key)) return
    seen.add(key)
    enrollments.push({ studentId, courseId, retake })
  }
  for (let student = 0; student < options.students; student += 1) {
    const year = 1 + (student % 4)
    const id = `S${student}`
    students.push({ id, cohortId: `C${year}` })
    const yearPool = byYear.get(year) ?? []
    const size = options.trackSize ?? 8
    const trackCount = Math.max(1, Math.ceil(yearPool.length / size))
    const track = Math.floor(student / 4) % trackCount
    const pool = yearPool.slice(track * size, track * size + size)
    for (let pick = 0; pick < options.perStudent; pick += 1) enroll(id, pool[Math.floor(random() * pool.length)] as string, false)
    if (random() < options.retakeRate) {
      const otherYear = 1 + ((year + Math.floor(random() * 3)) % 4)
      const otherPool = byYear.get(otherYear) ?? []
      enroll(id, otherPool[Math.floor(random() * otherPool.length)] as string, true)
    }
  }
  for (const { index } of baseCourses) {
    if (!enrollments.some((entry) => entry.courseId === `E${index}`)) enroll('S0', `E${index}`, false)
  }
  const counts = new Map<string, number>()
  for (const entry of enrollments) counts.set(entry.courseId, (counts.get(entry.courseId) ?? 0) + 1)
  const courses: Course[] = baseCourses.map(({ index, year }) => ({
    id: `E${index}`,
    name: `Exam ${index}`,
    year,
    semester: 1,
    instructorId: `P${index % instructorCount}`,
    durationMin: 120,
    studentCount: counts.get(`E${index}`) ?? 0,
    requiresLab: index % 7 === 0,
    requiredEquipment: index % 7 === 0 ? ['pc'] : [],
    hard: index % 5 === 0,
    department: `D${index % 3}`,
    cohortIds: [`C${year}`]
  }))
  return {
    days: dates,
    slots,
    rooms,
    instructors,
    cohorts: [1, 2, 3, 4].map((year) => ({ id: `C${year}`, name: `Year ${year}`, year })),
    courses,
    students,
    enrollments,
    departmentBuildings: { D0: 'A', D1: 'B', D2: 'C' }
  }
}

function clock(hour: number): string {
  return `${String(Math.floor(hour)).padStart(2, '0')}:${String(Math.round((hour % 1) * 60)).padStart(2, '0')}`
}

export function toPayload(dataset: Dataset): Record<string, unknown> {
  return {
    session: {
      days: dataset.days,
      slots: dataset.slots.map((slot) => ({ id: slot.id, day: slot.date, start: clock(slot.startHour), end: clock(slot.endHour) }))
    },
    rooms: dataset.rooms,
    instructors: dataset.instructors,
    cohorts: dataset.cohorts,
    courses: dataset.courses.map(({ studentCount: _count, ...course }) => course),
    students: dataset.students,
    enrollments: dataset.enrollments.map((entry) => ({ studentId: entry.studentId, courseId: entry.courseId, isRetake: entry.retake })),
    departmentBuildings: dataset.departmentBuildings
  }
}

export function buildTriangle(): Dataset {
  const slots: Slot[] = [
    { id: 'a1', date: '2027-01-18', dayIndex: 0, dayNumber: 20741, startHour: 8, endHour: 10 },
    { id: 'a2', date: '2027-01-18', dayIndex: 0, dayNumber: 20741, startHour: 10, endHour: 12 },
    { id: 'b1', date: '2027-01-19', dayIndex: 1, dayNumber: 20742, startHour: 8, endHour: 10 },
    { id: 'b2', date: '2027-01-19', dayIndex: 1, dayNumber: 20742, startHour: 10, endHour: 12 }
  ]
  const ids = ['A', 'B', 'C', 'D', 'E']
  const owners: Record<string, string[]> = { A: ['s1', 's3'], B: ['s1', 's2'], C: ['s2', 's3'], D: ['d1'], E: ['e1'] }
  return {
    days: ['2027-01-18', '2027-01-19'],
    slots,
    rooms: [
      { id: 'R1', capacity: 50, building: 'X', isLab: false, equipment: [], unavailableSlotIds: [] },
      { id: 'R2', capacity: 50, building: 'X', isLab: false, equipment: [], unavailableSlotIds: [] }
    ],
    instructors: ids.map((id) => ({ id: `P${id}`, name: `P${id}`, unavailableSlotIds: [], avoidSlotIds: [] })),
    cohorts: [],
    courses: ids.map((id) => ({ id, name: id, year: id === 'C' ? 3 : 2, semester: 1, instructorId: `P${id}`, durationMin: 120, studentCount: (owners[id] as string[]).length, requiresLab: false, requiredEquipment: [], hard: false, department: 'X', cohortIds: [] })),
    students: ['s1', 's2', 's3', 'd1', 'e1'].map((id) => ({ id, cohortId: null })),
    enrollments: ids.flatMap((id) => (owners[id] as string[]).map((studentId) => ({ studentId, courseId: id, retake: id === 'C' && studentId === 's3' }))),
    departmentBuildings: {}
  }
}
