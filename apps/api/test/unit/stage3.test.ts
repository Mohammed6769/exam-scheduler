import { describe, expect, it } from 'vitest'
import { signToken, verifyToken } from '../../src/auth/token.js'
import { authenticate } from '../../src/auth/users.js'
import { defaultConfig } from '../../src/constraints/config.js'
import { buildContext } from '../../src/domain/context.js'
import { buildPdf, timetableLines, toIcal } from '../../src/export/render.js'
import { buildSampleSession } from '../../src/sample/session.js'
import { runSolver } from '../../src/solver/run.js'
import type { ScheduleVersion } from '../../src/store/types.js'
import { diffVersions } from '../../src/versions/diff.js'
import { buildViews, conflictMap, studentRows, timetableRows } from '../../src/views/views.js'
import { scheduleFrom } from '../../src/constraints/schedule.js'

const never = { onProgress: () => undefined, shouldStop: () => false }
const dataset = buildSampleSession()
const ctx = buildContext(dataset)
const solved = runSolver(dataset, defaultConfig, { seed: 1, maxIterations: 4000 }, never)

function version(id: string, placements: ScheduleVersion['placements'], hard = 0, soft = 0): ScheduleVersion {
  return { id, projectId: 'p', parentId: null, label: id, placements, lockedExamIds: [], score: { hard, soft }, createdBy: 'test', createdAt: '2027-01-01T10:00:00.000Z' }
}

describe('sample session', () => {
  it('is feasible and covers cross-year retakes', () => {
    expect(solved.feasible).toBe(true)
    expect(dataset.enrollments.filter((entry) => entry.retake).length).toBe(6)
    expect(ctx.graph.edges.some((edge) => edge.crossYear && edge.retakes.length > 0)).toBe(true)
  })
})

describe('views', () => {
  const rows = timetableRows(ctx, solved.placements)
  const views = buildViews(ctx, rows)

  it('builds day, room, cohort and instructor views covering every exam', () => {
    for (const grouped of [views.byDay, views.byRoom, views.byInstructor]) {
      expect(grouped.flatMap((entry) => entry.rows).length).toBe(rows.length)
    }
    expect(views.byCohort.flatMap((entry) => entry.rows).length).toBe(rows.length)
    expect(views.byCohort.map((entry) => entry.cohortId)).toEqual(['CTI1', 'CTI2', 'CTI3'])
    expect(views.byDay.map((entry) => entry.date)).toEqual([...views.byDay.map((entry) => entry.date)].sort())
  })

  it('marks retake exams in a student personal schedule', () => {
    const mine = studentRows(ctx, rows, 'S003')
    expect(mine.map((row) => row.examId).sort()).toEqual(['BD', 'PCLP', 'POO', 'RC', 'SO'])
    expect(mine.filter((row) => row.retake).map((row) => row.examId).sort()).toEqual(['PCLP', 'POO'])
  })
})

describe('conflict map', () => {
  it('explains a retake student with two exams on the same day', () => {
    const base = new Map(solved.placements.map((entry) => [entry.examId, { slotId: entry.slotId, roomId: entry.roomId }]))
    const bd = base.get('BD')
    expect(bd).toBeDefined()
    const moved = new Map(base)
    moved.set('ALG', { slotId: bd?.slotId ?? '', roomId: 'C102' })
    const map = conflictMap(ctx, scheduleFrom(moved))
    const edge = map.edges.find((entry) => entry.a === 'ALG' && entry.b === 'BD')
    expect(edge?.status).toBe('conflict')
    expect(edge?.retake).toBe(true)
    expect(edge?.explanation).toContain('S002')
    expect(edge?.explanation).toContain('on the same day')
    expect(map.hard).toBeGreaterThan(0)
    expect(map.byExam['ALG']?.hard).toBeGreaterThan(0)
    expect(map.entries.some((entry) => entry.kind === 'studentConflict' && entry.message.includes('retake: S002 in ALG'))).toBe(true)
  })

  it('reports no conflicts for the solved schedule', () => {
    const map = conflictMap(ctx, scheduleFrom(solved.placements.map((entry) => [entry.examId, { slotId: entry.slotId, roomId: entry.roomId }] as const)))
    expect(map.hard).toBe(0)
    expect(map.edges.every((edge) => edge.status === 'ok')).toBe(true)
  })
})

describe('version diff', () => {
  const first = version('v1', [{ examId: 'ALG', slotId: 'd1s1', roomId: 'C101' }, { examId: 'BD', slotId: 'd2s1', roomId: 'L201' }, { examId: 'SO', slotId: 'd3s1', roomId: 'C102' }], 0, 4)
  const second = version('v2', [{ examId: 'ALG', slotId: 'd1s2', roomId: 'C101' }, { examId: 'BD', slotId: 'd2s1', roomId: 'L201' }, { examId: 'RC', slotId: 'd4s1', roomId: 'C102' }], 1, 9)

  it('lists added, removed and moved exams with a readable description', () => {
    const result = diffVersions(first, second, ctx)
    expect(result.added.map((entry) => entry.examId)).toEqual(['RC'])
    expect(result.removed.map((entry) => entry.examId)).toEqual(['SO'])
    expect(result.moved.map((entry) => entry.examId)).toEqual(['ALG'])
    expect(result.moved[0]?.description).toBe('ALG moved from 2027-01-18 08:00-10:00 in C101 to 2027-01-18 10:00-12:00 in C101')
    expect(result.unchanged).toBe(1)
    expect(result.score.delta).toEqual({ hard: 1, soft: 5 })
  })

  it('is empty for identical versions and symmetric in moves', () => {
    const same = diffVersions(first, first)
    expect([same.added, same.removed, same.moved]).toEqual([[], [], []])
    expect(diffVersions(second, first).added.map((entry) => entry.examId)).toEqual(['SO'])
  })
})

describe('exports', () => {
  const rows = timetableRows(ctx, solved.placements).filter((row) => row.cohortIds.includes('CTI3'))

  it('writes a valid icalendar with CRLF lines, folded at 75 bytes', () => {
    const text = toIcal('CTI anul 3', rows, 'v1', '2027-01-01T10:00:00.000Z')
    expect(text.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true)
    expect(text.endsWith('END:VCALENDAR\r\n')).toBe(true)
    expect(text.match(/BEGIN:VEVENT/g)).toHaveLength(3)
    expect(text).toMatch(/DTSTART:20270\d{3}T\d{6}/)
    expect(text.split('\r\n').every((line) => Buffer.byteLength(line) <= 75)).toBe(true)
    expect(text).toContain('DTSTAMP:20270101T100000Z')
  })

  it('writes a well-formed pdf with an xref table', () => {
    const pdf = buildPdf('Exam timetable - CTI anul 3 (Scoala)', timetableLines(rows))
    const text = pdf.toString('latin1')
    expect(text.startsWith('%PDF-1.4')).toBe(true)
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true)
    expect(text).toContain('Exam timetable - CTI anul 3 \\(Scoala\\)')
    const start = Number(/startxref\n(\d+)/.exec(text)?.[1])
    expect(text.slice(start, start + 4)).toBe('xref')
  })

  it('paginates long timetables', () => {
    const pdf = buildPdf('Long', Array.from({ length: 120 }, (_, index) => `line ${index}`)).toString('latin1')
    expect(pdf).toContain('/Count 3')
  })
})

describe('auth tokens', () => {
  const session = { userId: 'a', email: 'a@p45.test', role: 'planner' as const }

  it('round-trips, expires and rejects tampering', () => {
    const token = signToken(session, 'secret', 1000)
    expect(verifyToken(token, 'secret', 2000)).toEqual(session)
    expect(verifyToken(token, 'other', 2000)).toBeNull()
    expect(verifyToken(token, 'secret', 1000 + 9 * 3600 * 1000)).toBeNull()
    expect(verifyToken(`${token.slice(0, -2)}xx`, 'secret', 2000)).toBeNull()
    expect(verifyToken('garbage', 'secret')).toBeNull()
  })

  it('authenticates demo users only with the right password', () => {
    expect(authenticate('planner@p45.test', 'planner-demo-1')?.role).toBe('planner')
    expect(authenticate('student@p45.test', 'student-demo-1')?.studentId).toBe('S002')
    expect(authenticate('planner@p45.test', 'wrong')).toBeNull()
    expect(authenticate('nobody@p45.test', 'x')).toBeNull()
  })
})

describe('locked exams in the solver', () => {
  it('keeps locked placements fixed and still solves the rest', () => {
    const locked = { ALG: { slotId: 'd9s5', roomId: 'C101' }, BD: { slotId: 'd2s1', roomId: 'L201' } }
    const result = runSolver(dataset, defaultConfig, { seed: 3, maxIterations: 6000, locked }, never)
    const where = (id: string) => result.placements.find((entry) => entry.examId === id)
    expect(where('ALG')).toMatchObject(locked.ALG)
    expect(where('BD')).toMatchObject(locked.BD)
    expect(result.placements).toHaveLength(dataset.courses.length)
    expect(result.feasible).toBe(true)
  })

  it('reports locked placements that cannot be satisfied', () => {
    const locked = { ALG: { slotId: 'd1s1', roomId: 'C101' }, SO: { slotId: 'd1s1', roomId: 'C101' } }
    const result = runSolver(dataset, defaultConfig, { seed: 3, maxIterations: 2000, locked }, never)
    expect(result.feasible).toBe(false)
    expect(result.placements.find((entry) => entry.examId === 'ALG')).toMatchObject(locked.ALG)
  })
})
