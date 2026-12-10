import { useState, type FormEvent } from 'react'
import { call, saveSession } from './api'
import type { Session } from './types'

const demo = [
  ['planner@p45.test', 'planner-demo-1'],
  ['admin@p45.test', 'admin-demo-1'],
  ['instructor@p45.test', 'instructor-demo-1'],
  ['student@p45.test', 'student-demo-1']
] as const

export function Login({ onLogin }: { onLogin: (session: Session) => void }) {
  const [email, setEmail] = useState('planner@p45.test')
  const [password, setPassword] = useState('planner-demo-1')
  const [error, setError] = useState('')

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault()
    const result = await call<{ token: string; session: Session }>('POST', '/auth/login', { email, password })
    if (result.status !== 200) {
      setError('Invalid email or password')
      return
    }
    saveSession(result.data.token, result.data.session)
    onLogin(result.data.session)
  }

  return (
    <main className="narrow">
      <h1>Planificator de sesiune</h1>
      <form onSubmit={submit} aria-label="Sign in">
        <label>
          Email
          <input value={email} onChange={(event) => setEmail(event.target.value)} />
        </label>
        <label>
          Password
          <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} />
        </label>
        <button type="submit">Sign in</button>
        {error ? <p role="alert">{error}</p> : null}
      </form>
      <p className="muted">Demo accounts:</p>
      <ul>
        {demo.map(([mail, secret]) => (
          <li key={mail}>
            <button type="button" className="link" onClick={() => { setEmail(mail); setPassword(secret) }}>{mail}</button>
          </li>
        ))}
      </ul>
    </main>
  )
}
