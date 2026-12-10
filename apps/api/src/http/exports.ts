import type { Context } from '../domain/context.js'
import { buildPdf, timetableLines, toIcal } from '../export/render.js'
import type { ScheduleVersion } from '../store/types.js'
import { timetableRows } from '../views/views.js'
import type { Reply } from './types.js'

export function buildExport(ctx: Context, version: ScheduleVersion, kind: 'cohort' | 'instructor', id: string, format: 'ics' | 'pdf'): Reply {
  const label = kind === 'cohort' ? ctx.cohortsById.get(id)?.name : ctx.instructorsById.get(id)?.name
  if (label === undefined) return { status: 404, body: { error: `${kind}_not_found` } }
  const rows = timetableRows(ctx, version.placements).filter((row) => (kind === 'cohort' ? row.cohortIds.includes(id) : row.instructorId === id))
  const filename = `${kind}-${id}.${format}`
  const headers = { 'content-disposition': `attachment; filename="${filename}"` }
  if (format === 'ics') return { status: 200, raw: toIcal(label, rows, version.id, version.createdAt), contentType: 'text/calendar; charset=utf-8', headers }
  return { status: 200, raw: buildPdf(`Exam timetable - ${label}`, timetableLines(rows)), contentType: 'application/pdf', headers }
}
