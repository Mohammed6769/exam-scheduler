import { buildContext } from '../domain/context.js'
import { explainEdge } from '../graph/explain.js'
import { validateCsvFiles } from '../import/fromCsv.js'
import { validateDataset, type ImportResult } from '../import/validate.js'
import type { JsonReply } from './server.js'

function isStringMap(value: unknown): value is Record<string, string> {
  return typeof value === 'object' && value !== null && Object.values(value).every((entry) => typeof entry === 'string')
}

export function parseDataset(payload: unknown): ImportResult {
  if (typeof payload === 'object' && payload !== null && 'csv' in payload) {
    const files = (payload as { csv: unknown }).csv
    if (!isStringMap(files)) return { ok: false, issues: [{ path: 'csv', message: 'must map file names to csv text' }] }
    return validateCsvFiles(files)
  }
  return validateDataset(payload)
}

export function handleImport(payload: unknown): JsonReply {
  const result = parseDataset(payload)
  if (!result.ok) return { status: 422, body: { error: 'validation_failed', issues: result.issues } }
  const ctx = buildContext(result.dataset)
  const { dataset, graph } = ctx
  return {
    status: 200,
    body: {
      summary: {
        days: dataset.days.length,
        slots: dataset.slots.length,
        rooms: dataset.rooms.length,
        courses: dataset.courses.length,
        cohorts: dataset.cohorts.length,
        students: dataset.students.length,
        enrollments: dataset.enrollments.length,
        retakeEnrollments: dataset.enrollments.filter((enrollment) => enrollment.retake).length
      },
      conflicts: {
        edgeCount: graph.edges.length,
        crossYearEdgeCount: graph.edges.filter((edge) => edge.crossYear).length,
        edges: graph.edges.map((edge) => ({ ...edge, explanation: explainEdge(ctx, edge) }))
      },
      dataset
    }
  }
}
