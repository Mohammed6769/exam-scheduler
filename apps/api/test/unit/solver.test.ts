import { describe, expect, it } from 'vitest'
import { defaultConfig } from '../../src/constraints/config.js'
import { runSolver } from '../../src/solver/run.js'
import { createRandom } from '../../src/solver/rng.js'
import type { SolveProgress } from '../../src/solver/types.js'
import { fixtureDataset } from '../fixtures/dataset.js'
import { generateDataset } from '../fixtures/generate.js'

const never = { onProgress: () => undefined, shouldStop: () => false }

describe('seeded random', () => {
  it('repeats for the same seed and differs across seeds', () => {
    const first = createRandom(7)
    const second = createRandom(7)
    const other = createRandom(8)
    const a = [first(), first(), first()]
    expect([second(), second(), second()]).toEqual(a)
    expect([other(), other(), other()]).not.toEqual(a)
  })
})

describe('solver', () => {
  it('finds a feasible schedule for the fixture and is deterministic by seed', () => {
    const one = runSolver(fixtureDataset, defaultConfig, { seed: 5, maxIterations: 4000 }, never)
    const two = runSolver(fixtureDataset, defaultConfig, { seed: 5, maxIterations: 4000 }, never)
    expect(one.feasible).toBe(true)
    expect(one.hard).toBe(0)
    expect(one.placements).toEqual(two.placements)
    expect(one.soft).toBe(two.soft)
    expect(one.placements).toHaveLength(fixtureDataset.courses.length)
  })

  it('reports progress phases ending with done', () => {
    const events: SolveProgress[] = []
    const data = generateDataset({ exams: 40, students: 80, perStudent: 5, days: 10, slotsPerDay: 4, rooms: 6, retakeRate: 0.3, seed: 3 })
    runSolver(data, defaultConfig, { seed: 1, maxIterations: 6000, progressEvery: 500 }, { onProgress: (progress) => events.push(progress), shouldStop: () => false })
    expect(events.length).toBeGreaterThan(3)
    expect(events[0]?.phase).toBe('construct')
    expect(events[events.length - 1]?.phase).toBe('done')
    const iterations = events.map((event) => event.iteration)
    expect([...iterations].sort((x, y) => x - y)).toEqual(iterations)
  })

  it('schedules cross-year retake chains in a tight session without hard violations', () => {
    const data = generateDataset({ exams: 60, students: 240, perStudent: 4, days: 10, slotsPerDay: 3, rooms: 5, retakeRate: 0.8, seed: 11, trackSize: 6 })
    const result = runSolver(data, defaultConfig, { seed: 2, maxIterations: 20000 }, never)
    expect(data.enrollments.filter((entry) => entry.retake).length).toBeGreaterThan(100)
    expect(result.feasible).toBe(true)
  })

  it('improves the soft penalty over the construction phase', () => {
    const data = generateDataset({ exams: 50, students: 150, perStudent: 5, days: 12, slotsPerDay: 4, rooms: 6, retakeRate: 0.2, seed: 5, trackSize: 6 })
    const construct = runSolver(data, defaultConfig, { seed: 4, maxIterations: 0 }, never)
    const refined = runSolver(data, defaultConfig, { seed: 4, maxIterations: 40000 }, never)
    expect(refined.hard).toBe(0)
    expect(refined.soft).toBeLessThanOrEqual(construct.soft)
  })

  it('stops on request and returns a complete best-so-far schedule', () => {
    const data = generateDataset({ exams: 80, students: 200, perStudent: 5, days: 14, slotsPerDay: 4, rooms: 8, retakeRate: 0.2, seed: 9 })
    let calls = 0
    const result = runSolver(data, defaultConfig, { seed: 1, maxIterations: 5000000, progressEvery: 200 }, { onProgress: () => undefined, shouldStop: () => (calls += 1) > 40 })
    expect(result.status).toBe('cancelled')
    expect(result.stopReason).toBe('cancelled')
    expect(result.iterations).toBeLessThan(5000000)
    expect(result.placements).toHaveLength(data.courses.length)
    expect(result.infeasibility).toBeNull()
  })

  it('returns a complete schedule even when cancelled before construction ends', () => {
    const data = generateDataset({ exams: 40, students: 80, perStudent: 5, days: 10, slotsPerDay: 4, rooms: 6, retakeRate: 0.2, seed: 2 })
    const result = runSolver(data, defaultConfig, { seed: 1 }, { onProgress: () => undefined, shouldStop: () => true })
    expect(result.status).toBe('cancelled')
    expect(result.placements).toHaveLength(data.courses.length)
  })

  it('stops at the time limit', () => {
    const data = generateDataset({ exams: 80, students: 200, perStudent: 5, days: 14, slotsPerDay: 4, rooms: 8, retakeRate: 0.2, seed: 9 })
    const result = runSolver(data, defaultConfig, { seed: 1, maxIterations: 50000000, timeLimitMs: 300 }, never)
    expect(result.stopReason).toBe('timeLimit')
    expect(result.status).toBe('completed')
  })

  it('handles hundreds of exams and thousands of enrollments well under five minutes', () => {
    const data = generateDataset({ exams: 300, students: 800, perStudent: 6, days: 25, slotsPerDay: 5, rooms: 12, retakeRate: 0.3, seed: 21, trackSize: 10 })
    expect(data.enrollments.length).toBeGreaterThan(3000)
    const started = Date.now()
    const result = runSolver(data, defaultConfig, { seed: 1, timeLimitMs: 120000 }, never)
    expect(result.feasible).toBe(true)
    expect(Date.now() - started).toBeLessThan(150000)
  }, 200000)
})
