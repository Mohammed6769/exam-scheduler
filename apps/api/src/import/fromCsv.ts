import { parseCsv } from './csv.js'
import { validateDataset, type ImportIssue, type ImportResult } from './validate.js'

const integerColumns = new Set(['capacity', 'year', 'semester', 'durationMin', 'studentCount'])
const booleanColumns = new Set(['isLab', 'requiresLab', 'hard', 'retake', 'isRetake'])
const listColumns = new Set(['equipment', 'unavailableSlotIds', 'avoidSlotIds', 'requiredEquipment', 'cohortIds'])
const knownFiles = ['slots', 'rooms', 'instructors', 'cohorts', 'courses', 'students', 'enrollments', 'departments'] as const

function coerce(column: string, value: string): unknown {
  if (listColumns.has(column)) return value === '' ? [] : value.split(';').map((part) => part.trim()).filter((part) => part !== '')
  if (value === '') return undefined
  if (integerColumns.has(column)) return /^-?\d+$/.test(value) ? Number(value) : value
  if (booleanColumns.has(column)) {
    const lowered = value.toLowerCase()
    if (['true', '1', 'yes', 'da'].includes(lowered)) return true
    if (['false', '0', 'no', 'nu'].includes(lowered)) return false
    return value
  }
  return value
}

function table(files: Readonly<Record<string, string>>, name: string, issues: ImportIssue[]): Record<string, unknown>[] | undefined {
  const content = files[name]
  if (content === undefined) return undefined
  const parsed = parseCsv(content)
  for (const message of parsed.issues) issues.push({ path: `${name}.csv`, message })
  return parsed.rows.map((row) => {
    const out: Record<string, unknown> = {}
    for (const [column, value] of Object.entries(row)) {
      const coerced = coerce(column, value)
      if (coerced !== undefined) out[column] = coerced
    }
    return out
  })
}

export function validateCsvFiles(files: Readonly<Record<string, string>>): ImportResult {
  const issues: ImportIssue[] = []
  for (const name of Object.keys(files)) {
    if (!(knownFiles as readonly string[]).includes(name)) issues.push({ path: name, message: `unknown csv file, expected one of ${knownFiles.join(', ')}` })
  }
  const slots = table(files, 'slots', issues) ?? []
  const departments = table(files, 'departments', issues)
  const payload: Record<string, unknown> = {
    session: {
      days: [...new Set(slots.map((slot) => slot['day']).filter((day): day is string => typeof day === 'string'))],
      slots
    },
    rooms: table(files, 'rooms', issues),
    instructors: table(files, 'instructors', issues),
    cohorts: table(files, 'cohorts', issues),
    courses: table(files, 'courses', issues),
    students: table(files, 'students', issues),
    enrollments: table(files, 'enrollments', issues)
  }
  if (departments) {
    payload['departmentBuildings'] = Object.fromEntries(departments.map((row) => [String(row['department']), row['building']]))
  }
  for (const key of Object.keys(payload)) if (payload[key] === undefined) delete payload[key]
  const result = validateDataset(payload)
  if (result.ok && issues.length === 0) return result
  return { ok: false, issues: [...issues, ...(result.ok ? [] : result.issues)] }
}
