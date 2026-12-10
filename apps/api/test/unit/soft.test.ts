import { describe, expect, it } from 'vitest'
import { defaultConfig } from '../../src/constraints/config.js'
import { evaluateSchedule } from '../../src/constraints/evaluate.js'
import { scheduleFrom, type Placement } from '../../src/constraints/schedule.js'
import { buildContext } from '../../src/domain/context.js'
import { fixtureContext, fixtureDataset } from '../fixtures/dataset.js'

function place(slotId: string, roomId: string): Placement {
  return { slotId, roomId }
}

function softOf(entries: [string, Placement][], kind: string, ctx = fixtureContext()): number[] {
  return evaluateSchedule(ctx, scheduleFrom(entries)).findings.filter((finding) => finding.kind === kind).map((finding) => finding.weight)
}

describe('soft preferences', () => {
  it('penalises cohort exams less than 2 days apart in proportion to the shortfall', () => {
    expect(softOf([['ALG', place('d1b', 'R1')], ['POO', place('d2a', 'R2')]], 'cohortGap')).toEqual([5])
    expect(softOf([['ALG', place('d1b', 'R1')], ['POO', place('d1c', 'R2')]], 'cohortGap')).toEqual([10])
    expect(softOf([['ALG', place('d1b', 'R1')], ['POO', place('d3a', 'R2')]], 'cohortGap')).toEqual([])
  })

  it('penalises hard exams on day 1 only', () => {
    expect(softOf([['ALG', place('d1b', 'R1')]], 'hardOnFirstDay')).toEqual([10])
    expect(softOf([['ALG', place('d2a', 'R1')]], 'hardOnFirstDay')).toEqual([])
    expect(softOf([['NET', place('d1b', 'R4')]], 'hardOnFirstDay')).toEqual([])
  })

  it('penalises slots an instructor wants to avoid', () => {
    expect(softOf([['NET', place('d3a', 'R4')]], 'instructorPreference')).toEqual([3])
    expect(softOf([['NET', place('d2a', 'R4')]], 'instructorPreference')).toEqual([])
  })

  it('penalises rooms outside the department building', () => {
    expect(softOf([['POO', place('d2a', 'R2')]], 'roomProximity')).toEqual([2])
    expect(softOf([['NET', place('d2a', 'R4')]], 'roomProximity')).toEqual([])
  })

  it('uses the configured weights', () => {
    const ctx = buildContext(fixtureDataset, { ...defaultConfig, weights: { ...defaultConfig.weights, hardOnFirstDay: 40 } })
    expect(softOf([['ALG', place('d1b', 'R1')]], 'hardOnFirstDay', ctx)).toEqual([40])
  })
})
