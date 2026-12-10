import { useEffect, useState } from 'react'
import { apiUrl, clock } from './api'
import type { Row, Views } from './types'

type PublicData = {
  name: string
  versionId: string
  rows: Row[]
  cohorts: { id: string; name: string }[]
  instructors: { id: string; name: string }[]
  views: Views
}

export function RowsTable({ rows }: { rows: Row[] }) {
  return (
    <table>
      <thead>
        <tr><th>Date</th><th>Time</th><th>Room</th><th>Exam</th><th>Instructor</th></tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.examId}>
            <td>{row.date}</td>
            <td>{clock(row.startHour)}-{clock(row.endHour)}</td>
            <td>{row.roomId}</td>
            <td>{row.examId} {row.name}{row.retake ? ' (retake)' : ''}</td>
            <td>{row.instructorName}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function PublicPage({ projectId }: { projectId: string }) {
  const [data, setData] = useState<PublicData | null>(null)
  const [missing, setMissing] = useState(false)
  const [kind, setKind] = useState<'cohort' | 'instructor' | 'all'>('all')
  const [pick, setPick] = useState('')

  useEffect(() => {
    void fetch(apiUrl(`/public/projects/${projectId}`)).then(async (response) => {
      if (response.ok) setData((await response.json()) as PublicData)
      else setMissing(true)
    })
  }, [projectId])

  if (missing) return <main className="narrow"><h1>Timetable not published yet</h1></main>
  if (!data) return <main className="narrow"><p>Loading</p></main>

  const options = kind === 'cohort' ? data.cohorts : kind === 'instructor' ? data.instructors : []
  const rows = kind === 'cohort' && pick ? data.rows.filter((row) => row.cohortIds.includes(pick)) : kind === 'instructor' && pick ? data.rows.filter((row) => row.instructorId === pick) : data.rows

  return (
    <main>
      <h1>{data.name}</h1>
      <p className="muted">Public read-only timetable</p>
      <div className="toolbar">
        <label>
          Show
          <select value={kind} onChange={(event) => { setKind(event.target.value as typeof kind); setPick('') }}>
            <option value="all">Whole faculty</option>
            <option value="cohort">By cohort</option>
            <option value="instructor">By instructor</option>
          </select>
        </label>
        {kind !== 'all' ? (
          <label>
            {kind === 'cohort' ? 'Cohort' : 'Instructor'}
            <select value={pick} onChange={(event) => setPick(event.target.value)}>
              <option value="">Choose</option>
              {options.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
            </select>
          </label>
        ) : null}
        {kind !== 'all' && pick ? (
          <>
            <a href={apiUrl(`/public/projects/${projectId}/export/${kind}/${pick}.pdf`)}>PDF</a>
            <a href={apiUrl(`/public/projects/${projectId}/export/${kind}/${pick}.ics`)}>iCal</a>
          </>
        ) : null}
      </div>
      <RowsTable rows={rows} />
    </main>
  )
}
