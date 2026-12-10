import { describe, expect, it } from 'vitest'
import { defaultConfig } from '../../src/constraints/config.js'
import { runSolver } from '../../src/solver/run.js'
import { fixtureDataset } from '../fixtures/dataset.js'
import { buildTriangle } from '../fixtures/generate.js'

const never = { onProgress: () => undefined, shouldStop: () => false }

describe('infeasibility explanation', () => {
  it('explains an exam with no feasible room and proposes a single relaxation', () => {
    const data = { ...fixtureDataset, courses: fixtureDataset.courses.map((course) => (course.id === 'ALG' ? { ...course, studentCount: 500 } : course)) }
    const result = runSolver(data, defaultConfig, { seed: 1, maxIterations: 2000 }, never)
    expect(result.feasible).toBe(false)
    expect(result.unplaced).toEqual(['ALG'])
    expect(result.infeasibility?.kind).toBe('emptyDomain')
    expect(result.infeasibility?.examIds).toEqual(['ALG'])
    expect(result.infeasibility?.relaxations.some((item) => item.type === 'roomCapacity' && item.description.includes('at least 500'))).toBe(true)
  })

  it('explains a missing lab', () => {
    const data = { ...fixtureDataset, courses: fixtureDataset.courses.map((course) => (course.id === 'POO' ? { ...course, requiredEquipment: ['gpu'] } : course)) }
    const result = runSolver(data, defaultConfig, { seed: 1, maxIterations: 2000 }, never)
    expect(result.infeasibility?.kind).toBe('emptyDomain')
    expect(result.infeasibility?.constraints.join(' ')).toContain('labRequirement')
    expect(result.infeasibility?.relaxations.some((item) => item.type === 'labRoom')).toBe(true)
  })

  it('finds the minimal unsatisfiable core of a retake triangle and ignores unrelated exams', () => {
    const result = runSolver(buildTriangle(), defaultConfig, { seed: 1, maxIterations: 5000 }, never)
    const report = result.infeasibility
    expect(result.feasible).toBe(false)
    expect(report?.kind).toBe('conflictCore')
    expect(report?.proof).toBe('exact')
    expect(report?.examIds).toEqual(['A', 'B', 'C'])
    expect(report?.summary).toContain('need 3 separate days but the session has 2')
    expect(report?.retakeEnrollments).toEqual([{ studentId: 's3', courseId: 'C' }])
    expect(report?.constraints.some((line) => line.includes('s3 retakes C (year 3) while enrolled in A (year 2)'))).toBe(true)
  })

  it('proposes verified relaxations for the triangle', () => {
    const report = runSolver(buildTriangle(), defaultConfig, { seed: 1, maxIterations: 5000 }, never).infeasibility
    const types = report?.relaxations.filter((item) => item.resolves).map((item) => item.type)
    expect(types).toEqual(expect.arrayContaining(['retakeSitting', 'extraDay']))
    expect(report?.relaxations.find((item) => item.type === 'retakeSitting')?.description).toContain('s3')
  })

  it('removing each core exam makes the rest solvable', () => {
    const data = buildTriangle()
    for (const removed of ['A', 'B', 'C']) {
      const reduced = {
        ...data,
        courses: data.courses.filter((course) => course.id !== removed),
        enrollments: data.enrollments.filter((entry) => entry.courseId !== removed)
      }
      expect(runSolver(reduced, defaultConfig, { seed: 1, maxIterations: 3000 }, never).feasible).toBe(true)
    }
  })

  it('reports no infeasibility for a feasible problem', () => {
    expect(runSolver(fixtureDataset, defaultConfig, { seed: 1, maxIterations: 3000 }, never).infeasibility).toBeNull()
  })
})
