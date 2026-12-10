import { describe, expect, it } from 'vitest'
import { explainEdge, explainPlacement } from '../../src/graph/explain.js'
import { fixtureContext } from '../fixtures/dataset.js'

describe('student-level conflict graph', () => {
  const ctx = fixtureContext()
  const retakeEdge = ctx.graph.edges.find((candidate) => candidate.b === 'BD')

  it('connects exams sharing at least one student, including cross-year retakes', () => {
    expect(ctx.graph.edges.map((edge) => `${edge.a}-${edge.b}`)).toEqual(['ALG-BD', 'ALG-POO'])
  })

  it('marks the retake edge as cross-year with the retaking student', () => {
    expect(retakeEdge?.crossYear).toBe(true)
    expect(retakeEdge?.studentIds).toEqual(['r1'])
    expect(retakeEdge?.retakes).toEqual([{ studentId: 'r1', courseId: 'ALG' }])
  })

  it('does not connect cohort mates that share no student', () => {
    expect(ctx.graph.edges.some((edge) => edge.a === 'BD' && edge.b === 'NET')).toBe(false)
  })

  it('explains an edge naming the retake student and both years', () => {
    expect(retakeEdge && explainEdge(ctx, retakeEdge)).toContain('r1 retakes ALG (year 2) while enrolled in BD (year 3)')
  })

  it('explains a same-day placement', () => {
    const text = retakeEdge && explainPlacement(ctx, retakeEdge, { slotId: 'd1a', roomId: 'R1' }, { slotId: 'd1c', roomId: 'R4' })
    expect(text).toContain('on the same day (2027-01-18)')
    expect(text).toContain('retake: r1 in ALG')
  })

  it('explains a too-small gap and returns null for a valid placement', () => {
    const tight = fixtureContext({ minStudentGapHours: 12 })
    const tightEdge = tight.graph.edges.find((candidate) => candidate.b === 'BD')
    expect(tightEdge && explainPlacement(tight, tightEdge, { slotId: 'd1late', roomId: 'R1' }, { slotId: 'd2early', roomId: 'R4' })).toContain('only 8h apart, minimum is 12h')
    expect(retakeEdge && explainPlacement(ctx, retakeEdge, { slotId: 'd1a', roomId: 'R1' }, { slotId: 'd2a', roomId: 'R4' })).toBeNull()
  })
})
