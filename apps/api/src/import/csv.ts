export type ParsedCsv = {
  readonly rows: readonly Record<string, string>[]
  readonly issues: readonly string[]
}

export function parseCsv(text: string): ParsedCsv {
  const records: string[][] = []
  const issues: string[] = []
  let field = ''
  let record: string[] = []
  let inQuotes = false
  let sawContent = false
  const source = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text

  const endRecord = (): void => {
    record.push(field)
    if (record.length > 1 || (record[0] ?? '').trim() !== '') records.push(record)
    record = []
    field = ''
    sawContent = false
  }

  for (let i = 0; i < source.length; i += 1) {
    const char = source[i] as string
    if (inQuotes) {
      if (char === '"' && source[i + 1] === '"') {
        field += '"'
        i += 1
      } else if (char === '"') {
        inQuotes = false
      } else {
        field += char
      }
    } else if (char === '"' && field === '') {
      inQuotes = true
      sawContent = true
    } else if (char === ',') {
      record.push(field)
      field = ''
      sawContent = true
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[i + 1] === '\n') i += 1
      endRecord()
    } else {
      field += char
      sawContent = true
    }
  }
  if (inQuotes) issues.push('unterminated quoted field')
  if (sawContent || field !== '' || record.length > 0) endRecord()

  const header = (records[0] ?? []).map((name) => name.trim())
  if (header.length === 0 || header.every((name) => name === '')) {
    return { rows: [], issues: [...issues, 'missing header row'] }
  }
  const rows: Record<string, string>[] = []
  records.slice(1).forEach((values, index) => {
    if (values.length !== header.length) {
      issues.push(`row ${index + 2} has ${values.length} columns, expected ${header.length}`)
      return
    }
    const row: Record<string, string> = {}
    header.forEach((name, column) => {
      row[name] = (values[column] ?? '').trim()
    })
    rows.push(row)
  })
  return { rows, issues }
}
