import { describe, expect, it } from 'vitest'
import { studentConflictDelta } from '../../src/constraints/student.js'

describe('studentConflictDelta', () => {
  const existing = [{ examId: 'ALG', day: 1, startHour: 8, endHour: 10 }]

  it('flags two exams within the gap on the same day', () => {
    expect(studentConflictDelta(existing, { examId: 'POO', day: 1, startHour: 10, endHour: 12 })).toBe(1)
  })

  it('accepts exams on different days', () => {
    expect(studentConflictDelta(existing, { examId: 'POO', day: 2, startHour: 8, endHour: 10 })).toBe(0)
  })
})
