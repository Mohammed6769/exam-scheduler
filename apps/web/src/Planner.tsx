import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import { call, clock, download, eventsUrl } from './api'
import { RowsTable } from './Public'
import type { Dataset, Diff, Evaluation, Placement, Progress, Row, VersionSummary } from './types'

type ProjectSummary = { id: string; name: string; exams: number; publishedVersionId: string | null }
type ViewName = 'grid' | 'day' | 'room' | 'cohort' | 'instructor'

export function Planner() {
  const [projects, setProjects] = useState<ProjectSummary[]>([])
  const [projectId, setProjectId] = useState('')
  const [dataset, setDataset] = useState<Dataset | null>(null)
  const [draft, setDraft] = useState<Placement[]>([])
  const [evaluation, setEvaluation] = useState<Evaluation | null>(null)
  const [locked, setLocked] = useState<string[]>([])
  const [selected, setSelected] = useState('')
  const [target, setTarget] = useState({ slotId: '', roomId: '' })
  const [view, setView] = useState<ViewName>('grid')
  const [pick, setPick] = useState('')
  const [versions, setVersions] = useState<VersionSummary[]>([])
  const [parentId, setParentId] = useState<string | null>(null)
  const [label, setLabel] = useState('')
  const [progress, setProgress] = useState<Progress | null>(null)
  const [jobId, setJobId] = useState('')
  const [message, setMessage] = useState('')
  const [diff, setDiff] = useState<Diff | null>(null)
  const [diffFrom, setDiffFrom] = useState('')
  const [diffTo, setDiffTo] = useState('')
  const [exportKind, setExportKind] = useState<'cohort' | 'instructor'>('cohort')
  const [exportId, setExportId] = useState('')
  const source = useRef<EventSource | null>(null)

  const refreshProjects = useCallback(async () => {
    const result = await call<{ projects: ProjectSummary[] }>('GET', '/projects')
    setProjects(result.data.projects)
  }, [])

  useEffect(() => {
    void refreshProjects()
  }, [refreshProjects])

  async function evaluate(placements: Placement[], move?: Placement): Promise<Evaluation | null> {
    const result = await call<Evaluation>('POST', `/projects/${projectId}/evaluate`, move ? { placements, move } : { placements })
    if (result.status !== 200) return null
    setEvaluation(result.data)
    setDraft(result.data.placements)
    return result.data
  }

  async function evaluateFor(id: string, placements: Placement[]): Promise<void> {
    const result = await call<Evaluation>('POST', `/projects/${id}/evaluate`, { placements })
    setEvaluation(result.data)
    setDraft(result.data.placements)
  }

  async function openProject(id: string): Promise<void> {
    setProjectId(id)
    setDiff(null)
    setSelected('')
    const loaded = await call<{ dataset: Dataset }>('GET', `/projects/${id}`)
    setDataset(loaded.data.dataset)
    const list = await call<{ versions: VersionSummary[] }>('GET', `/projects/${id}/versions`)
    setVersions(list.data.versions)
    const latest = list.data.versions[list.data.versions.length - 1]
    if (latest) {
      const full = await call<{ placements: Placement[]; lockedExamIds: string[] }>('GET', `/projects/${id}/versions/${latest.id}`)
      setLocked(full.data.lockedExamIds)
      setParentId(latest.id)
      await evaluateFor(id, full.data.placements)
      setDiffFrom(list.data.versions[0]?.id ?? '')
      setDiffTo(latest.id)
    } else {
      setLocked([])
      setParentId(null)
      await evaluateFor(id, [])
    }
  }

  async function createDemo(): Promise<void> {
    const result = await call<{ id: string }>('POST', '/projects/demo')
    await refreshProjects()
    await openProject(result.data.id)
  }

  async function moveExam(examId: string, slotId: string, roomId: string): Promise<void> {
    if (locked.includes(examId)) {
      setMessage(`${examId} is locked. Unlock it before moving.`)
      return
    }
    const result = await evaluate(draft, { examId, slotId, roomId })
    if (!result) return
    const change = result.delta
    setMessage(change ? `Moved ${examId}. Hard violations ${change.hardDelta >= 0 ? '+' : ''}${change.hardDelta}, soft penalty ${change.softDelta >= 0 ? '+' : ''}${change.softDelta}.` : `Moved ${examId}.`)
  }

  function toggleLock(examId: string): void {
    setLocked((current) => (current.includes(examId) ? current.filter((id) => id !== examId) : [...current, examId]))
  }

  async function solve(): Promise<void> {
    const lockedMap: Record<string, { slotId: string; roomId: string }> = {}
    for (const entry of draft) if (locked.includes(entry.examId)) lockedMap[entry.examId] = { slotId: entry.slotId, roomId: entry.roomId }
    const started = await call<{ jobId: string }>('POST', '/solve', { projectId, seed: 1, maxIterations: 20000, locked: lockedMap })
    if (started.status !== 202) {
      setMessage('Could not start the solver')
      return
    }
    setJobId(started.data.jobId)
    setProgress(null)
    const stream = new EventSource(eventsUrl(started.data.jobId))
    source.current = stream
    stream.addEventListener('progress', (event) => setProgress(JSON.parse((event as MessageEvent<string>).data) as Progress))
    stream.addEventListener('done', (event) => {
      const result = JSON.parse((event as MessageEvent<string>).data) as { placements: Placement[]; feasible: boolean; status: string; infeasibility: { summary: string } | null }
      stream.close()
      setJobId('')
      void evaluate(result.placements)
      setMessage(result.feasible ? `Solver ${result.status}: no hard violations` : `Solver ${result.status}: ${result.infeasibility?.summary ?? 'hard violations remain'}`)
    })
    stream.onerror = () => {
      stream.close()
      setJobId('')
    }
  }

  async function cancel(): Promise<void> {
    await call('POST', `/solve/${jobId}/cancel`)
  }

  async function saveVersion(): Promise<void> {
    const result = await call<VersionSummary>('POST', `/projects/${projectId}/versions`, { placements: draft, label: label || 'Manual edit', parentId, lockedExamIds: locked })
    if (result.status !== 201) return
    setParentId(result.data.id)
    setLabel('')
    setMessage(`Saved version "${result.data.label}"`)
    const list = await call<{ versions: VersionSummary[] }>('GET', `/projects/${projectId}/versions`)
    setVersions(list.data.versions)
    setDiffTo(result.data.id)
    setDiffFrom((current) => current || (list.data.versions[0]?.id ?? ''))
  }

  async function publish(versionId: string): Promise<void> {
    const result = await call('POST', `/projects/${projectId}/publish`, { versionId })
    setMessage(result.status === 200 ? 'Published. The public page is live.' : 'Publish failed')
    await refreshProjects()
  }

  async function loadVersion(versionId: string): Promise<void> {
    const full = await call<{ placements: Placement[]; lockedExamIds: string[] }>('GET', `/projects/${projectId}/versions/${versionId}`)
    setLocked(full.data.lockedExamIds)
    setParentId(versionId)
    await evaluate(full.data.placements)
  }

  async function runDiff(): Promise<void> {
    const result = await call<Diff>('GET', `/projects/${projectId}/diff?from=${diffFrom}&to=${diffTo}`)
    if (result.status === 200) setDiff(result.data)
  }

  const slotsByDate = useMemo(() => {
    const grouped = new Map<string, Dataset['slots']>()
    for (const slot of dataset?.slots ?? []) grouped.set(slot.date, [...(grouped.get(slot.date) ?? []), slot])
    return [...grouped]
  }, [dataset])

  const placed = new Map(draft.map((entry) => [entry.examId, entry]))
  const unplaced = (dataset?.courses ?? []).filter((course) => !placed.has(course.id))
  const byExam = evaluation?.conflicts.byExam ?? {}
  const selectedCourse = dataset?.courses.find((course) => course.id === selected)

  function onDrop(event: DragEvent, slotId: string, roomId: string): void {
    event.preventDefault()
    const examId = event.dataTransfer.getData('text/plain')
    if (examId) void moveExam(examId, slotId, roomId)
  }

  function card(examId: string) {
    const issue = byExam[examId]
    const className = ['exam', issue && issue.hard > 0 ? 'bad' : '', issue && issue.hard === 0 && issue.soft > 0 ? 'warn' : '', selected === examId ? 'selected' : ''].join(' ')
    return (
      <button
        key={examId}
        type="button"
        className={className}
        draggable={!locked.includes(examId)}
        onDragStart={(event) => event.dataTransfer.setData('text/plain', examId)}
        onClick={() => {
          setSelected(examId)
          const where = placed.get(examId)
          setTarget({ slotId: where?.slotId ?? dataset?.slots[0]?.id ?? '', roomId: where?.roomId ?? dataset?.rooms[0]?.id ?? '' })
        }}
        aria-label={`Exam ${examId}${locked.includes(examId) ? ', locked' : ''}${issue && issue.hard > 0 ? ', has hard violations' : ''}`}
      >
        {examId}
        {locked.includes(examId) ? ' [locked]' : ''}
      </button>
    )
  }

  function listView(rows: { key: string; title: string; rows: Row[] }[]) {
    const chosen = rows.find((entry) => entry.key === pick) ?? rows[0]
    return (
      <>
        <label>
          Choose
          <select value={chosen?.key ?? ''} onChange={(event) => setPick(event.target.value)}>
            {rows.map((entry) => <option key={entry.key} value={entry.key}>{entry.title}</option>)}
          </select>
        </label>
        {chosen ? <RowsTable rows={chosen.rows} /> : null}
      </>
    )
  }

  if (!projectId) {
    return (
      <main className="narrow">
        <h1>Exam sessions</h1>
        <button type="button" onClick={() => void createDemo()}>Load demo session</button>
        <ul>
          {projects.map((project) => (
            <li key={project.id}>
              <button type="button" className="link" onClick={() => void openProject(project.id)}>{project.name}</button> ({project.exams} exams)
            </li>
          ))}
        </ul>
      </main>
    )
  }

  const views = evaluation?.views
  return (
    <main>
      <div className="toolbar">
        <button type="button" onClick={() => { setProjectId(''); setDataset(null) }}>All sessions</button>
        <button type="button" onClick={() => void (jobId ? cancel() : solve())}>{jobId ? 'Stop solver' : 'Run solver on unlocked exams'}</button>
        {progress && jobId ? <span role="status">{progress.phase}: {progress.iteration} iterations, best {progress.bestHard} hard / {progress.bestSoft} soft</span> : null}
        <span aria-live="polite" data-testid="score">Hard violations: {evaluation?.hard ?? 0} | Soft penalty: {evaluation?.soft ?? 0}</span>
      </div>
      {message ? <p role="status" data-testid="message">{message}</p> : null}

      <div className="layout">
        <section aria-label="Timetable">
          <div className="tabs" role="tablist">
            {(['grid', 'day', 'room', 'cohort', 'instructor'] as ViewName[]).map((name) => (
              <button key={name} type="button" role="tab" aria-selected={view === name} onClick={() => { setView(name); setPick('') }}>{name === 'grid' ? 'Grid' : `By ${name}`}</button>
            ))}
          </div>
          {view === 'grid' ? (
            slotsByDate.map(([date, slots]) => (
              <table key={date} className="grid" aria-label={`Day ${date}`}>
                <caption>{date}</caption>
                <thead>
                  <tr><th>Slot</th>{dataset?.rooms.map((room) => <th key={room.id}>{room.id}</th>)}</tr>
                </thead>
                <tbody>
                  {slots.map((slot) => (
                    <tr key={slot.id}>
                      <th scope="row">{clock(slot.startHour)}-{clock(slot.endHour)}</th>
                      {dataset?.rooms.map((room) => (
                        <td
                          key={room.id}
                          aria-label={`${date} ${clock(slot.startHour)} ${room.id}`}
                          data-slot={slot.id}
                          data-room={room.id}
                          onDragOver={(event) => event.preventDefault()}
                          onDrop={(event) => onDrop(event, slot.id, room.id)}
                        >
                          {draft.filter((entry) => entry.slotId === slot.id && entry.roomId === room.id).map((entry) => card(entry.examId))}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            ))
          ) : null}
          {view === 'day' && views ? listView(views.byDay.map((entry) => ({ key: entry.date, title: entry.date, rows: entry.rows }))) : null}
          {view === 'room' && views ? listView(views.byRoom.map((entry) => ({ key: entry.roomId, title: entry.roomId, rows: entry.rows }))) : null}
          {view === 'cohort' && views ? listView(views.byCohort.map((entry) => ({ key: entry.cohortId, title: entry.name, rows: entry.rows }))) : null}
          {view === 'instructor' && views ? listView(views.byInstructor.map((entry) => ({ key: entry.instructorId, title: entry.name, rows: entry.rows }))) : null}
        </section>

        <aside>
          <section aria-label="Move controls">
            <h2>Move selected exam</h2>
            {selectedCourse ? (
              <>
                <p>{selectedCourse.id}: {selectedCourse.name} ({selectedCourse.studentCount} students)</p>
                <label>
                  Slot
                  <select value={target.slotId} onChange={(event) => setTarget({ ...target, slotId: event.target.value })}>
                    {dataset?.slots.map((slot) => <option key={slot.id} value={slot.id}>{slot.date} {clock(slot.startHour)}-{clock(slot.endHour)}</option>)}
                  </select>
                </label>
                <label>
                  Room
                  <select value={target.roomId} onChange={(event) => setTarget({ ...target, roomId: event.target.value })}>
                    {dataset?.rooms.map((room) => <option key={room.id} value={room.id}>{room.id} ({room.capacity})</option>)}
                  </select>
                </label>
                <button type="button" onClick={() => void moveExam(selected, target.slotId, target.roomId)}>Move exam</button>
                <button type="button" onClick={() => toggleLock(selected)}>{locked.includes(selected) ? 'Unlock exam' : 'Lock exam'}</button>
              </>
            ) : <p className="muted">Select an exam card to move or lock it.</p>}
            {unplaced.length > 0 ? <div><h3>Unplaced</h3>{unplaced.map((course) => card(course.id))}</div> : null}
          </section>

          <section aria-label="Violated constraints">
            <h2>Violated constraints ({evaluation?.conflicts.entries.filter((entry) => entry.severity === 'hard').length ?? 0} hard)</h2>
            <ul data-testid="violations">
              {(evaluation?.conflicts.entries ?? []).filter((entry) => entry.severity === 'hard').map((entry, index) => <li key={index} className="bad-text">{entry.message}</li>)}
            </ul>
            <h3>Preferences not met</h3>
            <ul>
              {(evaluation?.conflicts.entries ?? []).filter((entry) => entry.severity === 'soft').map((entry, index) => <li key={index}>{entry.message}</li>)}
            </ul>
          </section>

          <section aria-label="Conflict map">
            <h2>Conflict map</h2>
            <ul>
              {(evaluation?.conflicts.edges ?? []).map((edge) => (
                <li key={`${edge.a}-${edge.b}`} className={edge.status === 'conflict' ? 'bad-text' : ''}>
                  {edge.status === 'conflict' ? 'Conflict' : 'OK'}: {edge.explanation}{edge.retake ? ' [retake]' : ''}
                </li>
              ))}
            </ul>
          </section>

          <section aria-label="Versions">
            <h2>Versions</h2>
            <label>
              Label
              <input value={label} onChange={(event) => setLabel(event.target.value)} />
            </label>
            <button type="button" onClick={() => void saveVersion()}>Save as new version</button>
            <ol>
              {versions.map((version) => (
                <li key={version.id}>
                  {version.label} ({version.score.hard} hard, {version.score.soft} soft)
                  <button type="button" onClick={() => void loadVersion(version.id)}>Open</button>
                  <button type="button" onClick={() => void publish(version.id)}>Publish</button>
                </li>
              ))}
            </ol>
            {versions.length > 1 ? (
              <div>
                <label>
                  From
                  <select value={diffFrom} onChange={(event) => setDiffFrom(event.target.value)}>
                    {versions.map((version) => <option key={version.id} value={version.id}>{version.label}</option>)}
                  </select>
                </label>
                <label>
                  To
                  <select value={diffTo} onChange={(event) => setDiffTo(event.target.value)}>
                    {versions.map((version) => <option key={version.id} value={version.id}>{version.label}</option>)}
                  </select>
                </label>
                <button type="button" onClick={() => void runDiff()}>Compare</button>
              </div>
            ) : null}
            {diff ? (
              <ul data-testid="diff">
                {diff.moved.map((entry) => <li key={entry.examId}>{entry.description}</li>)}
                <li>{diff.unchanged} unchanged. Hard {diff.score.delta.hard >= 0 ? '+' : ''}{diff.score.delta.hard}, soft {diff.score.delta.soft >= 0 ? '+' : ''}{diff.score.delta.soft}</li>
              </ul>
            ) : null}
          </section>

          <section aria-label="Exports">
            <h2>Export</h2>
            <label>
              Type
              <select value={exportKind} onChange={(event) => { setExportKind(event.target.value as 'cohort' | 'instructor'); setExportId('') }}>
                <option value="cohort">Cohort</option>
                <option value="instructor">Instructor</option>
              </select>
            </label>
            <label>
              Who
              <select value={exportId} onChange={(event) => setExportId(event.target.value)}>
                <option value="">Choose</option>
                {(exportKind === 'cohort' ? dataset?.cohorts : dataset?.instructors)?.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
              </select>
            </label>
            {exportId && parentId ? (
              <>
                <button type="button" onClick={() => void download(`/projects/${projectId}/versions/${parentId}/export/${exportKind}/${exportId}.pdf`, `${exportKind}-${exportId}.pdf`)}>PDF</button>
                <button type="button" onClick={() => void download(`/projects/${projectId}/versions/${parentId}/export/${exportKind}/${exportId}.ics`, `${exportKind}-${exportId}.ics`)}>iCal</button>
              </>
            ) : <p className="muted">Save a version and choose who to export.</p>}
            <p><a href={`/public/${projectId}`} target="_blank" rel="noreferrer">Open public page</a></p>
          </section>
        </aside>
      </div>
    </main>
  )
}
