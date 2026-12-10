import { describe, expect, it } from 'vitest'
import { evaluateSchedule, moveDelta } from '../../src/constraints/evaluate.js'
import { assign, emptySchedule, scheduleFrom, type Placement, type Schedule } from '../../src/constraints/schedule.js'
import { fixtureContext, fixtureDataset } from '../fixtures/dataset.js'

function lcg(seed: number): () => number {
  let state = seed
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296
    return state / 4294967296
  }
}

describe('incremental evaluation', () => {
  const ctx = fixtureContext()
  const examIds = fixtureDataset.courses.map((course) => course.id)

  it('matches full re-evaluation after every random move or removal', () => {
    const random = lcg(45)
    let schedule: Schedule = emptySchedule
    let hard = 0
    let soft = 0
    for (let step = 0; step < 300; step += 1) {
      const examId = examIds[Math.floor(random() * examIds.length)] as string
      const remove = random() < 0.1
      const slot = fixtureDataset.slots[Math.floor(random() * fixtureDataset.slots.length)]
      const room = fixtureDataset.rooms[Math.floor(random() * fixtureDataset.rooms.length)]
      const target: Placement | null = remove || !slot || !room ? null : { slotId: slot.id, roomId: room.id }
      const delta = moveDelta(ctx, schedule, examId, target)
      schedule = assign(schedule, examId, target)
      hard += delta.hardDelta
      soft += delta.softDelta
      const full = evaluateSchedule(ctx, schedule)
      expect({ hard, soft }).toEqual({ hard: full.hard, soft: full.soft })
    }
  })

  it('only examines affected neighbors, instructors, rooms and cohorts', () => {
    const schedule = scheduleFrom([
      ['ALG', { slotId: 'd2a', roomId: 'R1' }],
      ['POO', { slotId: 'd4a', roomId: 'R2' }],
      ['BD', { slotId: 'd3a', roomId: 'R4' }],
      ['NET', { slotId: 'd1b', roomId: 'R3' }]
    ])
    const delta = moveDelta(ctx, schedule, 'BD', { slotId: 'd1a', roomId: 'R4' })
    const examined = new Set([...delta.before.examined, ...delta.after.examined])
    expect(examined.has('POO')).toBe(false)
    expect(examined.has('ALG')).toBe(true)
    expect(examined.has('NET')).toBe(true)
  })

  it('examines the exams already in the target room', () => {
    const schedule = scheduleFrom([
      ['ALG', { slotId: 'd2a', roomId: 'R1' }],
      ['POO', { slotId: 'd4a', roomId: 'R2' }]
    ])
    const delta = moveDelta(ctx, schedule, 'NET', { slotId: 'd4a', roomId: 'R2' })
    expect(delta.after.examined).toContain('POO')
  })

  it('does not mutate the input schedule', () => {
    const schedule = scheduleFrom([['ALG', { slotId: 'd2a', roomId: 'R1' }]])
    const next = assign(schedule, 'ALG', { slotId: 'd3a', roomId: 'R4' })
    moveDelta(ctx, schedule, 'ALG', { slotId: 'd1a', roomId: 'R2' })
    expect(schedule.placements.get('ALG')).toEqual({ slotId: 'd2a', roomId: 'R1' })
    expect(schedule.byRoom.get('R1')).toEqual(['ALG'])
    expect(next).not.toBe(schedule)
    expect(next.byRoom.has('R1')).toBe(false)
    expect(next.byRoom.get('R4')).toEqual(['ALG'])
  })

  it('reports a negative delta when a move fixes a violation', () => {
    const schedule = scheduleFrom([
      ['ALG', { slotId: 'd1a', roomId: 'R1' }],
      ['BD', { slotId: 'd1c', roomId: 'R4' }]
    ])
    expect(moveDelta(ctx, schedule, 'BD', { slotId: 'd2a', roomId: 'R4' }).hardDelta).toBe(-1)
  })
})
