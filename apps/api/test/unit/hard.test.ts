import { describe, expect, it } from 'vitest'
import { evaluateSchedule } from '../../src/constraints/evaluate.js'
import { scheduleFrom, type Placement } from '../../src/constraints/schedule.js'
import type { Finding } from '../../src/constraints/findings.js'
import { fixtureContext } from '../fixtures/dataset.js'

function place(slotId: string, roomId: string): Placement {
  return { slotId, roomId }
}

function hardKinds(findings: readonly Finding[]): string[] {
  return findings.filter((finding) => finding.severity === 'hard').map((finding) => finding.kind)
}

describe('hard constraints', () => {
  const ctx = fixtureContext()
  const run = (entries: [string, Placement][]) => evaluateSchedule(ctx, scheduleFrom(entries))

  it('accepts a schedule with no hard violations', () => {
    const result = run([
      ['ALG', place('d2a', 'R1')],
      ['POO', place('d4a', 'R2')],
      ['BD', place('d3a', 'R1')],
      ['NET', place('d1b', 'R4')]
    ])
    expect(result.hard).toBe(0)
    expect(result.soft).toBe(2)
  })

  it('flags a student with two exams on the same day, even hours apart', () => {
    const result = run([
      ['ALG', place('d1a', 'R1')],
      ['BD', place('d1c', 'R4')]
    ])
    expect(hardKinds(result.findings)).toEqual(['studentConflict'])
    expect(result.hard).toBe(1)
  })

  it('flags exams on different days closer than the configured gap', () => {
    const entries: [string, Placement][] = [
      ['ALG', place('d1late', 'R1')],
      ['BD', place('d2early', 'R4')]
    ]
    expect(evaluateSchedule(fixtureContext({ minStudentGapHours: 12 }), scheduleFrom(entries)).hard).toBe(1)
    expect(evaluateSchedule(fixtureContext({ minStudentGapHours: 8 }), scheduleFrom(entries)).hard).toBe(0)
    expect(run(entries).hard).toBe(0)
  })

  it('accepts the same students on different days', () => {
    expect(run([['ALG', place('d1a', 'R1')], ['BD', place('d2a', 'R4')]]).hard).toBe(0)
  })

  it('weights the student conflict by the number of affected students', () => {
    const result = run([
      ['ALG', place('d2a', 'R1')],
      ['POO', place('d2a', 'R2')]
    ])
    expect(result.findings.find((finding) => finding.kind === 'studentConflict')?.weight).toBe(2)
  })

  it('flags an instructor with overlapping exams', () => {
    const result = run([
      ['ALG', place('d1a', 'R1')],
      ['NET', place('d1a', 'R4')]
    ])
    expect(hardKinds(result.findings)).toEqual(['instructorOverlap'])
  })

  it('flags two exams in the same room at the same time', () => {
    const result = run([
      ['POO', place('d2a', 'R2')],
      ['BD', place('d2a', 'R2')]
    ])
    expect(hardKinds(result.findings)).toEqual(['roomDoubleBooked'])
  })

  it('flags a room whose capacity is exceeded', () => {
    expect(hardKinds(run([['ALG', place('d2a', 'R3')]]).findings)).toEqual(['roomCapacity'])
  })

  it('flags a room used while unavailable', () => {
    expect(hardKinds(run([['NET', place('d4a', 'R1')]]).findings)).toEqual(['roomUnavailable'])
  })

  it('flags an instructor examining while unavailable', () => {
    expect(hardKinds(run([['POO', place('d3a', 'R2')]]).findings)).toEqual(['instructorUnavailable'])
  })

  it('flags a lab exam placed in a non-lab room', () => {
    expect(hardKinds(run([['POO', place('d2a', 'R1')]]).findings)).toEqual(['labRequirement'])
  })

  it('flags an exam longer than its slot', () => {
    expect(hardKinds(run([['NET', place('d3short', 'R1')]]).findings)).toEqual(['slotTooShort'])
  })

  it('flags a placement referencing an unknown slot or room', () => {
    expect(hardKinds(run([['NET', place('nope', 'R1')]]).findings)).toEqual(['invalidPlacement'])
  })
})
