import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { startApp, type App, type Json } from '../fixtures/http.js'

type Placement = { examId: string; slotId: string; roomId: string }

describe('projects, versions, diff, exports and roles', () => {
  let app: App
  let projectId = ''
  let placements: Placement[] = []
  let firstVersion = ''
  let secondVersion = ''

  beforeAll(async () => {
    app = await startApp()
    projectId = (await app.call('planner', 'POST', '/projects/demo')).body['id'] as string
    const started = await app.call('planner', 'POST', '/solve', { projectId, seed: 1, maxIterations: 4000 })
    const events = await app.events('planner', started.body['jobId'] as string)
    placements = ((events[events.length - 1]?.data as Json)['placements'] ?? []) as Placement[]
  }, 60000)

  afterAll(async () => {
    await app.close()
  })

  it('enforces roles on every area', async () => {
    expect((await app.call('anonymous', 'GET', '/projects')).status).toBe(401)
    expect((await app.call('student', 'GET', '/projects')).status).toBe(403)
    expect((await app.call('instructor', 'POST', '/solve', { projectId })).status).toBe(403)
    expect((await app.call('student', 'POST', `/projects/${projectId}/versions`, { placements })).status).toBe(403)
    expect((await app.call('admin', 'GET', '/projects')).status).toBe(200)
    expect((await app.call('planner', 'GET', `/projects/${projectId}`)).status).toBe(200)
  })

  it('logs in demo users and rejects bad credentials', async () => {
    const ok = await app.call('anonymous', 'POST', '/auth/login', { email: 'student@p45.test', password: 'student-demo-1' })
    expect(ok.status).toBe(200)
    expect(typeof ok.body['token']).toBe('string')
    expect((await app.call('anonymous', 'POST', '/auth/login', { email: 'student@p45.test', password: 'nope' })).status).toBe(401)
  })

  it('evaluates a drag move incrementally and lists the violated constraints', async () => {
    const clean = await app.call('planner', 'POST', `/projects/${projectId}/evaluate`, { placements })
    expect(clean.body['hard']).toBe(0)
    const bd = placements.find((entry) => entry.examId === 'BD')
    const moved = await app.call('planner', 'POST', `/projects/${projectId}/evaluate`, { placements, move: { examId: 'ALG', slotId: bd?.slotId, roomId: 'C102' } })
    const conflicts = moved.body['conflicts'] as { entries: { kind: string; message: string }[]; edges: { a: string; b: string; status: string; explanation: string }[] }
    expect((moved.body['delta'] as { hardDelta: number }).hardDelta).toBeGreaterThan(0)
    expect(conflicts.entries.some((entry) => entry.kind === 'studentConflict' && entry.message.includes('retake: S002 in ALG'))).toBe(true)
    expect(conflicts.edges.find((edge) => edge.a === 'ALG' && edge.b === 'BD')?.status).toBe('conflict')
    expect(((moved.body['views'] as { byDay: unknown[] }).byDay).length).toBeGreaterThan(0)
    expect((await app.call('planner', 'POST', `/projects/${projectId}/evaluate`, { placements, move: { examId: 'NOPE', slotId: 'x', roomId: 'y' } })).status).toBe(422)
  })

  it('stores immutable versions and diffs them', async () => {
    const first = await app.call('planner', 'POST', `/projects/${projectId}/versions`, { placements, label: 'solver run' })
    expect(first.status).toBe(201)
    firstVersion = first.body['id'] as string
    const edited = placements.map((entry) => (entry.examId === 'RC' ? { ...entry, slotId: 'd10s5', roomId: 'C101' } : entry))
    const second = await app.call('planner', 'POST', `/projects/${projectId}/versions`, { placements: edited, label: 'manual move', parentId: firstVersion, lockedExamIds: ['RC'] })
    secondVersion = second.body['id'] as string
    expect(second.body['parentId']).toBe(firstVersion)
    const diff = await app.call('planner', 'GET', `/projects/${projectId}/diff?from=${firstVersion}&to=${secondVersion}`)
    const moved = diff.body['moved'] as { examId: string; description: string }[]
    expect(moved.map((entry) => entry.examId)).toEqual(['RC'])
    expect(moved[0]?.description).toContain('to 2027-01-29 16:00-18:00 in C101')
    expect(diff.body['unchanged']).toBe(7)
    const stored = await app.call('planner', 'GET', `/projects/${projectId}/versions/${firstVersion}`)
    expect((stored.body['placements'] as unknown[]).length).toBe(8)
    expect((await app.call('planner', 'PUT', `/projects/${projectId}/versions/${firstVersion}`, {})).status).toBe(404)
    expect((await app.call('planner', 'DELETE', `/projects/${projectId}/versions/${firstVersion}`)).status).toBe(404)
    const list = await app.call('planner', 'GET', `/projects/${projectId}/versions`)
    expect((list.body['versions'] as unknown[]).length).toBe(2)
    expect((await app.call('planner', 'POST', `/projects/${projectId}/versions`, { placements: [{ examId: 'ALG', slotId: 'zz', roomId: 'C101' }] })).status).toBe(422)
  })

  it('re-runs the solver with locked exams fixed', async () => {
    const locked = { ALG: { slotId: 'd9s5', roomId: 'C101' } }
    const started = await app.call('planner', 'POST', '/solve', { projectId, seed: 2, maxIterations: 4000, locked })
    const events = await app.events('planner', started.body['jobId'] as string)
    const result = events[events.length - 1]?.data as { placements: Placement[]; feasible: boolean }
    expect(result.placements.find((entry) => entry.examId === 'ALG')).toMatchObject({ slotId: 'd9s5', roomId: 'C101' })
    expect(result.feasible).toBe(true)
    expect((await app.call('planner', 'POST', '/solve', { projectId, locked: { ALG: { slotId: 'zz', roomId: 'C101' } } })).status).toBe(422)
  })

  it('publishes a version and serves a read-only public timetable without student data', async () => {
    expect((await app.call('anonymous', 'GET', `/public/projects/${projectId}`)).status).toBe(404)
    expect((await app.call('instructor', 'POST', `/projects/${projectId}/publish`, { versionId: firstVersion })).status).toBe(403)
    expect((await app.call('planner', 'POST', `/projects/${projectId}/publish`, { versionId: firstVersion })).status).toBe(200)
    const publicView = await app.call('anonymous', 'GET', `/public/projects/${projectId}`)
    expect(publicView.status).toBe(200)
    expect((publicView.body['rows'] as unknown[]).length).toBe(8)
    expect(publicView.text).not.toContain('S002')
    expect(((await app.call('anonymous', 'GET', '/public/projects')).body['projects'] as unknown[]).length).toBe(1)
    expect((await app.call('anonymous', 'POST', `/public/projects/${projectId}`, {})).status).toBe(404)
  })

  it('exports ical and pdf per cohort and per instructor', async () => {
    const ics = await app.call('planner', 'GET', `/projects/${projectId}/versions/${firstVersion}/export/cohort/CTI3.ics`)
    expect(ics.contentType).toContain('text/calendar')
    expect(ics.text.match(/BEGIN:VEVENT/g)).toHaveLength(3)
    const pdf = await app.call('planner', 'GET', `/projects/${projectId}/versions/${firstVersion}/export/instructor/P1.pdf`)
    expect(pdf.contentType).toBe('application/pdf')
    expect(pdf.text.startsWith('%PDF-1.4')).toBe(true)
    expect(pdf.text).toContain('Algoritmi')
    expect((await app.call('planner', 'GET', `/projects/${projectId}/versions/${firstVersion}/export/cohort/NOPE.ics`)).status).toBe(404)
    expect((await app.call('student', 'GET', `/projects/${projectId}/versions/${firstVersion}/export/cohort/CTI3.ics`)).status).toBe(403)
    const publicIcs = await app.call('anonymous', 'GET', `/public/projects/${projectId}/export/instructor/P1.ics`)
    expect(publicIcs.text.match(/BEGIN:VEVENT/g)).toHaveLength(1)
  })

  it('shows a student their personal schedule including retakes', async () => {
    const mine = await app.call('student', 'GET', `/me/schedule?projectId=${projectId}`)
    const rows = mine.body['rows'] as { examId: string; retake: boolean }[]
    expect(rows.map((row) => row.examId).sort()).toEqual(['ALG', 'BD', 'RC', 'SO'])
    expect(rows.find((row) => row.examId === 'ALG')?.retake).toBe(true)
    expect(rows.find((row) => row.examId === 'BD')?.retake).toBe(false)
    const calendar = await app.call('student', 'GET', `/me/schedule.ics?projectId=${projectId}`)
    expect(calendar.text.match(/BEGIN:VEVENT/g)).toHaveLength(4)
    expect((await app.call('anonymous', 'GET', `/me/schedule?projectId=${projectId}`)).status).toBe(401)
    expect((await app.call('planner', 'GET', `/me/schedule?projectId=${projectId}`)).status).toBe(422)
    expect(((await app.call('planner', 'GET', `/me/schedule?projectId=${projectId}&studentId=S003`)).body['rows'] as unknown[]).length).toBe(5)
  })

  it('lets an instructor view their exams and set preferences that the evaluator uses', async () => {
    const mine = await app.call('instructor', 'GET', `/me/schedule?projectId=${projectId}`)
    expect((mine.body['rows'] as { examId: string }[]).map((row) => row.examId)).toEqual(['ALG'])
    expect((await app.call('instructor', 'PUT', `/projects/${projectId}/preferences/instructor/P2`, { avoidSlotIds: [] })).status).toBe(403)
    expect((await app.call('student', 'PUT', `/projects/${projectId}/preferences/instructor/P1`, { avoidSlotIds: [] })).status).toBe(403)
    expect((await app.call('instructor', 'PUT', `/projects/${projectId}/preferences/instructor/P1`, { avoidSlotIds: ['nope'] })).status).toBe(422)
    const saved = await app.call('instructor', 'PUT', `/projects/${projectId}/preferences/instructor/P1`, { avoidSlotIds: ['d3s1'] })
    expect(saved.status).toBe(200)
    const probe = placements.map((entry) => (entry.examId === 'ALG' ? { ...entry, slotId: 'd3s1', roomId: 'C102' } : entry))
    const evaluated = await app.call('planner', 'POST', `/projects/${projectId}/evaluate`, { placements: probe })
    const kinds = ((evaluated.body['conflicts'] as { entries: { kind: string }[] }).entries).map((entry) => entry.kind)
    expect(kinds).toContain('instructorPreference')
  })
})
