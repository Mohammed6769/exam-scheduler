import type { TimetableRow } from '../views/views.js'

const slash = String.fromCharCode(47)

export function clock(hour: number): string {
  return `${String(Math.floor(hour)).padStart(2, '0')}:${String(Math.round((hour % 1) * 60)).padStart(2, '0')}`
}

function icalStamp(date: string, hour: number): string {
  return `${date.replaceAll('-', '')}T${clock(hour).replace(':', '')}00`
}

function escapeText(value: string): string {
  return value.replaceAll('\\', '\\\\').replaceAll(';', '\;').replaceAll(',', '\\,').replaceAll('\n', '\\n')
}

function fold(line: string): string {
  const parts: string[] = []
  let rest = line
  while (Buffer.byteLength(rest) > 75) {
    let cut = 75
    while (Buffer.byteLength(rest.slice(0, cut)) > 75) cut -= 1
    parts.push(rest.slice(0, cut))
    rest = ` ${rest.slice(cut)}`
  }
  parts.push(rest)
  return parts.join('\r\n')
}

export function toIcal(calendarName: string, rows: readonly TimetableRow[], versionId: string, createdAt: string): string {
  const stamp = createdAt.replaceAll('-', '').replaceAll(':', '').slice(0, 15) + 'Z'
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:-${slash}${slash}P45${slash}Exam Planner${slash}RO`, 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${escapeText(calendarName)}`]
  for (const row of rows) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${row.examId}-${versionId}@p45`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${icalStamp(row.date, row.startHour)}`,
      `DTEND:${icalStamp(row.date, row.endHour)}`,
      `SUMMARY:${escapeText(`Exam ${row.examId}: ${row.name}`)}`,
      `LOCATION:${escapeText(`${row.roomId}, ${row.building}`)}`,
      `DESCRIPTION:${escapeText(`Instructor: ${row.instructorName}`)}`,
      'END:VEVENT'
    )
  }
  lines.push('END:VCALENDAR')
  return lines.map(fold).join('\r\n') + '\r\n'
}

function ascii(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7e]/g, '?')
    .replaceAll('\\', '\\\\')
    .replaceAll('(', '\\(')
    .replaceAll(')', '\\)')
}

export function buildPdf(title: string, lines: readonly string[]): Buffer {
  const perPage = 50
  const pages: string[][] = []
  for (let i = 0; i < Math.max(lines.length, 1); i += perPage) pages.push(lines.slice(i, i + perPage))
  const objects: string[] = []
  const pageIds = pages.map((_, index) => 5 + index * 2)
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>'
  objects[2] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>`
  objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'
  objects[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>'
  pages.forEach((pageLines, index) => {
    const pageId = 5 + index * 2
    const contentId = pageId + 1
    const body = [`BT /F2 14 Tf 40 800 Td (${ascii(title)}) Tj ET`]
    pageLines.forEach((line, row) => body.push(`BT /F1 9 Tf 40 ${775 - row * 14} Td (${ascii(line)}) Tj ET`))
    body.push(`BT /F1 8 Tf 40 24 Td (Page ${index + 1} of ${pages.length}) Tj ET`)
    const stream = body.join('\n')
    objects[pageId] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`
    objects[contentId] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`
  })
  let output = '%PDF-1.4\n'
  const offsets: number[] = []
  for (let id = 1; id < objects.length; id += 1) {
    offsets[id] = output.length
    output += `${id} 0 obj\n${objects[id]}\nendobj\n`
  }
  const xrefStart = output.length
  output += `xref\n0 ${objects.length}\n0000000000 65535 f \n`
  for (let id = 1; id < objects.length; id += 1) output += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`
  output += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`
  return Buffer.from(output, 'latin1')
}

export function timetableLines(rows: readonly TimetableRow[]): string[] {
  return rows.map((row) => `${row.date}  ${clock(row.startHour)}-${clock(row.endHour)}  ${row.roomId.padEnd(6)} ${row.examId.padEnd(6)} ${row.name}  (${row.instructorName})`)
}
