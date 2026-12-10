import { describe, expect, it } from 'vitest'
import { validateCsvFiles } from '../../src/import/fromCsv.js'
import { validateDataset } from '../../src/import/validate.js'
import { validCsv, validPayload } from '../fixtures/payload.js'

function issuesOf(payload: unknown): { path: string; message: string }[] {
  const result = validateDataset(payload)
  if (result.ok) throw new Error('expected validation to fail')
  return [...result.issues]
}

describe('validateDataset', () => {
  it('normalizes a valid payload', () => {
    const result = validateDataset(validPayload())
    if (!result.ok) throw new Error(JSON.stringify(result.issues))
    const { dataset } = result
    expect(dataset.slots.map((slot) => [slot.id, slot.dayIndex, slot.startHour, slot.endHour])).toEqual([
      ['s1', 0, 8, 10],
      ['s2', 1, 10.5, 12.5]
    ])
    expect(dataset.courses.map((course) => [course.id, course.studentCount])).toEqual([['ALG', 2], ['BD', 1]])
    expect(dataset.instructors.map((instructor) => instructor.id)).toEqual(['P1', 'P2'])
  })

  it('infers a retake when a student enrolls outside the home cohort year', () => {
    const result = validateDataset(validPayload())
    if (!result.ok) throw new Error('invalid')
    const crossYear = result.dataset.enrollments.find((enrollment) => enrollment.studentId === 'S2' && enrollment.courseId === 'ALG')
    expect(crossYear?.retake).toBe(true)
    expect(result.dataset.enrollments.find((enrollment) => enrollment.studentId === 'S1')?.retake).toBe(false)
  })

  it('rejects a non-object payload and missing sections', () => {
    expect(issuesOf(null)).toEqual([{ path: '', message: 'payload must be an object' }])
    const paths = issuesOf({}).map((issue) => issue.path)
    expect(paths).toEqual(expect.arrayContaining(['session', 'rooms', 'cohorts', 'enrollments', 'courses']))
  })

  it('reports invalid times and dates with exact paths', () => {
    const payload = validPayload()
    payload['session'] = { days: ['2027-02-30'], slots: [{ id: 's1', day: '2027-01-18', start: '25:00', end: '10:00' }] }
    const paths = issuesOf(payload).map((issue) => issue.path)
    expect(paths).toContain('session.days[0]')
    expect(paths).toContain('session.slots[0].start')
    expect(paths).toContain('session.slots[0].day')
  })

  it('rejects a slot that ends before it starts', () => {
    const payload = validPayload()
    payload['session'] = { days: ['2027-01-18'], slots: [{ id: 's1', day: '2027-01-18', start: '10:00', end: '09:00' }] }
    expect(issuesOf(payload)).toContainEqual({ path: 'session.slots[0].end', message: 'must be after start' })
  })

  it('rejects duplicate ids and duplicate enrollments', () => {
    const payload = validPayload()
    payload['cohorts'] = [{ id: 'C2', name: 'a', year: 2 }, { id: 'C2', name: 'b', year: 2 }, { id: 'C3', name: 'c', year: 3 }]
    payload['enrollments'] = [{ studentId: 'S1', courseId: 'ALG' }, { studentId: 'S1', courseId: 'ALG' }, { studentId: 'S2', courseId: 'BD' }]
    const messages = issuesOf(payload).map((issue) => issue.message)
    expect(messages).toContain('duplicate id C2')
    expect(messages).toContain('duplicate enrollment of S1 in ALG')
  })

  it('rejects unknown references', () => {
    const payload = validPayload()
    payload['enrollments'] = [{ studentId: 'S9', courseId: 'ALG' }, { studentId: 'S1', courseId: 'XXX' }, { studentId: 'S2', courseId: 'BD' }]
    const rooms = payload['rooms'] as Record<string, unknown>[]
    rooms[0] = { ...rooms[0], unavailableSlotIds: ['nope'] }
    const messages = issuesOf(payload).map((issue) => issue.message)
    expect(messages).toContain('unknown student S9')
    expect(messages).toContain('unknown course XXX')
    expect(messages).toContain('unknown slot nope')
  })

  it('rejects a studentCount that disagrees with the enrollments', () => {
    const payload = validPayload()
    const courses = payload['courses'] as Record<string, unknown>[]
    courses[0] = { ...courses[0], studentCount: 99 }
    expect(issuesOf(payload)).toContainEqual({ path: 'courses[0].studentCount', message: 'is 99 but 2 enrollments exist for ALG' })
  })

  it('rejects wrong types and out-of-range numbers', () => {
    const payload = validPayload()
    payload['rooms'] = [{ id: 'R1', capacity: 'big', building: 'A' }]
    const courses = payload['courses'] as Record<string, unknown>[]
    courses[0] = { ...courses[0], year: 9, hard: 'maybe' }
    const paths = issuesOf(payload).map((issue) => issue.path)
    expect(paths).toEqual(expect.arrayContaining(['rooms[0].capacity', 'courses[0].year', 'courses[0].hard']))
  })

  it('rejects a course with an unknown instructor when instructors are listed', () => {
    const payload = validPayload()
    payload['instructors'] = [{ id: 'P1', name: 'One' }]
    expect(issuesOf(payload)).toContainEqual({ path: 'courses[1].instructorId', message: 'unknown instructor P2' })
  })
})

describe('validateCsvFiles', () => {
  it('imports the csv bundle with lists, booleans and quoted commas', () => {
    const result = validateCsvFiles(validCsv)
    if (!result.ok) throw new Error(JSON.stringify(result.issues))
    const bd = result.dataset.courses.find((course) => course.id === 'BD')
    expect(bd?.name).toBe('Baze de date, avansat')
    expect(bd?.requiresLab).toBe(true)
    expect(result.dataset.rooms[0]?.unavailableSlotIds).toEqual(['s2'])
    expect(result.dataset.days).toEqual(['2027-01-18', '2027-01-19'])
    expect(result.dataset.departmentBuildings).toEqual({ CS: 'A' })
  })

  it('reports bad numbers and structural csv problems', () => {
    const result = validateCsvFiles({ ...validCsv, cohorts: 'id,name,year\nC2,CTI-2,two\nC3,CTI-3\n', extra: 'a\n1\n' })
    if (result.ok) throw new Error('expected failure')
    const messages = result.issues.map((issue) => `${issue.path}: ${issue.message}`)
    expect(messages).toContain('cohorts.csv: row 3 has 2 columns, expected 3')
    expect(messages.some((message) => message.startsWith('extra:'))).toBe(true)
    expect(messages.some((message) => message.startsWith('cohorts[0].year'))).toBe(true)
  })
})
