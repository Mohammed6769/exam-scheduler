import { useEffect, useState } from 'react'
import { call, download } from './api'
import { RowsTable } from './Public'
import type { Row, Session, Slot } from './types'

type Mine = { projectId: string; rows: Row[] }

export function MySchedule({ session }: { session: Session }) {
  const [projects, setProjects] = useState<{ id: string; name: string }[]>([])
  const [projectId, setProjectId] = useState('')
  const [mine, setMine] = useState<Mine | null>(null)
  const [slots, setSlots] = useState<Slot[]>([])
  const [avoid, setAvoid] = useState<string[]>([])
  const [saved, setSaved] = useState('')

  useEffect(() => {
    void call<{ projects: { id: string; name: string }[] }>('GET', '/public/projects').then((result) => {
      setProjects(result.data.projects)
      setProjectId(result.data.projects[0]?.id ?? '')
    })
  }, [])

  useEffect(() => {
    if (!projectId) return
    void call<Mine>('GET', `/me/schedule?projectId=${projectId}`).then((result) => setMine(result.data))
    void call<{ slots: Slot[] }>('GET', `/public/projects/${projectId}`).then((result) => setSlots(result.data.slots))
    if (session.role === 'instructor') {
      void call<{ preferences: Record<string, string[]> }>('GET', `/projects/${projectId}/preferences`).then((result) => setAvoid(result.data.preferences[session.instructorId ?? ''] ?? []))
    }
  }, [projectId, session])

  async function savePreferences(): Promise<void> {
    const result = await call('PUT', `/projects/${projectId}/preferences/instructor/${session.instructorId}`, { avoidSlotIds: avoid })
    setSaved(result.status === 200 ? 'Preferences saved' : 'Could not save preferences')
  }

  if (projects.length === 0) return <main className="narrow"><h1>My exams</h1><p>No timetable has been published yet.</p></main>

  return (
    <main>
      <h1>{session.role === 'student' ? 'My exam schedule' : 'My exams and preferences'}</h1>
      <div className="toolbar">
        <label>
          Session
          <select value={projectId} onChange={(event) => setProjectId(event.target.value)}>
            {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
          </select>
        </label>
        <button type="button" onClick={() => void download(`/me/schedule.ics?projectId=${projectId}`, 'my-exams.ics')}>Download iCal</button>
      </div>
      {mine ? <RowsTable rows={mine.rows} /> : null}
      {session.role === 'instructor' ? (
        <section aria-label="Preferences">
          <h2>Slots I would rather avoid</h2>
          <div className="slots">
            {slots.map((slot) => (
              <label key={slot.id}>
                <input
                  type="checkbox"
                  checked={avoid.includes(slot.id)}
                  onChange={(event) => setAvoid(event.target.checked ? [...avoid, slot.id] : avoid.filter((id) => id !== slot.id))}
                />
                {slot.date} {slot.startHour}:00
              </label>
            ))}
          </div>
          <button type="button" onClick={() => void savePreferences()}>Save preferences</button>
          {saved ? <p role="status">{saved}</p> : null}
        </section>
      ) : null}
    </main>
  )
}
