import { useState } from 'react'
import { clearSession, currentSession } from './api'
import { Login } from './Login'
import { MySchedule } from './MySchedule'
import { Planner } from './Planner'
import { PublicPage } from './Public'
import type { Session } from './types'

export function App() {
  const [session, setSession] = useState<Session | null>(currentSession())
  const publicMatch = /^\/public\/([\w-]+)$/.exec(window.location.pathname)
  if (publicMatch) return <PublicPage projectId={publicMatch[1] ?? ''} />
  if (!session) return <Login onLogin={setSession} />

  return (
    <>
      <header className="top">
        <strong>P45 Planificator</strong>
        <span>{session.email} ({session.role})</span>
        <button type="button" onClick={() => { clearSession(); setSession(null) }}>Sign out</button>
      </header>
      {session.role === 'planner' || session.role === 'admin' ? <Planner /> : <MySchedule session={session} />}
    </>
  )
}
