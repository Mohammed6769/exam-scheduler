import type { Cohort, Course, Dataset, Enrollment, Instructor, Room, Slot, Student } from '../domain/types.js'

const dates = ['2027-01-18', '2027-01-19', '2027-01-20', '2027-01-21', '2027-01-22', '2027-01-25', '2027-01-26', '2027-01-27', '2027-01-28', '2027-01-29']
const slotHours: readonly (readonly [number, number])[] = [[8, 10], [10, 12], [12, 14], [14, 16], [16, 18]]

function buildSlots(): Slot[] {
  return dates.flatMap((date, dayIndex) =>
    slotHours.map(([startHour, endHour], index) => ({
      id: `d${dayIndex + 1}s${index + 1}`,
      date,
      dayIndex,
      dayNumber: Math.floor(Date.parse(`${date}T00:00:00Z`) / 86400000),
      startHour,
      endHour
    }))
  )
}

export function buildSampleSession(): Dataset {
  const slots = buildSlots()
  const rooms: Room[] = [
    { id: 'C101', capacity: 120, building: 'Corp C', isLab: false, equipment: ['projector'], unavailableSlotIds: ['d5s1', 'd5s2'] },
    { id: 'C102', capacity: 60, building: 'Corp C', isLab: false, equipment: ['projector'], unavailableSlotIds: [] },
    { id: 'L201', capacity: 30, building: 'Corp L', isLab: true, equipment: ['pc'], unavailableSlotIds: [] },
    { id: 'L202', capacity: 30, building: 'Corp L', isLab: true, equipment: ['pc'], unavailableSlotIds: slots.filter((slot) => slot.date === '2027-01-27').map((slot) => slot.id) },
    { id: 'L301', capacity: 24, building: 'Corp L', isLab: true, equipment: ['electronics'], unavailableSlotIds: [] }
  ]
  const instructors: Instructor[] = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8'].map((id) => ({
    id,
    name: `Instructor ${id}`,
    unavailableSlotIds: id === 'P2' ? ['d1s1', 'd1s2', 'd1s3', 'd1s4', 'd1s5'] : [],
    avoidSlotIds: id === 'P1' ? ['d2s5'] : []
  }))
  const cohorts: Cohort[] = [
    { id: 'CTI1', name: 'CTI anul 1', year: 1 },
    { id: 'CTI2', name: 'CTI anul 2', year: 2 },
    { id: 'CTI3', name: 'CTI anul 3', year: 3 }
  ]
  const year1 = Array.from({ length: 28 }, (_, index) => `Y${String(index + 1).padStart(2, '0')}`)
  const year2 = ['S001', 'S004', ...Array.from({ length: 26 }, (_, index) => `A${String(index + 1).padStart(2, '0')}`)]
  const year3 = ['S002', 'S003', 'S005', ...Array.from({ length: 25 }, (_, index) => `B${String(index + 1).padStart(2, '0')}`)]
  const students: Student[] = [
    ...year1.map((id) => ({ id, cohortId: 'CTI1' })),
    ...year2.map((id) => ({ id, cohortId: 'CTI2' })),
    ...year3.map((id) => ({ id, cohortId: 'CTI3' }))
  ]
  const enrollments: Enrollment[] = []
  const enroll = (ids: readonly string[], courseId: string, retake = false): void => {
    for (const studentId of ids) enrollments.push({ studentId, courseId, retake })
  }
  enroll(year1, 'MAT')
  enroll(year1, 'PCLP')
  enroll(year2, 'ALG')
  enroll(year2, 'POO')
  enroll(year2.slice(0, 21), 'CE')
  enroll(year3, 'BD')
  enroll(year3, 'SO')
  enroll(year3, 'RC')
  enroll(['S001'], 'MAT', true)
  enroll(['S002'], 'ALG', true)
  enroll(['S003'], 'POO', true)
  enroll(['S003', 'S004'], 'PCLP', true)
  enroll(['S005'], 'CE', true)
  const counts = new Map<string, number>()
  for (const entry of enrollments) counts.set(entry.courseId, (counts.get(entry.courseId) ?? 0) + 1)
  const make = (id: string, name: string, year: number, instructorId: string, hard: boolean, lab: string | null, cohortId: string): Course => ({
    id,
    name,
    year,
    semester: 1,
    instructorId,
    durationMin: 120,
    studentCount: counts.get(id) ?? 0,
    requiresLab: lab !== null,
    requiredEquipment: lab ? [lab] : [],
    hard,
    department: lab === 'electronics' ? 'Electronica' : 'Calculatoare',
    cohortIds: [cohortId]
  })
  const courses: Course[] = [
    make('ALG', 'Algoritmi si structuri de date', 2, 'P1', true, null, 'CTI2'),
    make('POO', 'Programare orientata pe obiecte', 2, 'P2', false, 'pc', 'CTI2'),
    make('BD', 'Baze de date', 3, 'P3', false, 'pc', 'CTI3'),
    make('SO', 'Sisteme de operare', 3, 'P4', true, null, 'CTI3'),
    make('RC', 'Retele de calculatoare', 3, 'P5', false, null, 'CTI3'),
    make('CE', 'Circuite electronice', 2, 'P6', true, 'electronics', 'CTI2'),
    make('MAT', 'Matematici speciale', 1, 'P7', true, null, 'CTI1'),
    make('PCLP', 'Programarea calculatoarelor', 1, 'P8', false, 'pc', 'CTI1')
  ]
  return {
    days: dates,
    slots,
    rooms,
    instructors,
    cohorts,
    courses,
    students,
    enrollments,
    departmentBuildings: { Calculatoare: 'Corp C', Electronica: 'Corp L' }
  }
}
