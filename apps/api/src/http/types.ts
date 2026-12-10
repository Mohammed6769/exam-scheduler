import type { Session } from '../auth/token.js'
import type { Context } from '../domain/context.js'
import type { JobManager } from '../solver/jobs.js'
import type { Project, Store } from '../store/types.js'

export type Reply = {
  readonly status: number
  readonly body?: unknown
  readonly raw?: string | Buffer
  readonly contentType?: string
  readonly headers?: Readonly<Record<string, string>>
}

export type JsonReply = Reply

export type Request = {
  readonly method: string
  readonly path: string
  readonly query: URLSearchParams
  readonly body: unknown
  readonly session: Session | null
  readonly params: readonly string[]
}

export type Deps = {
  readonly store: Store
  readonly manager: JobManager
  readonly secret: string
  contextFor(project: Project): Promise<Context>
}

export type Route = {
  readonly method: string
  readonly pattern: RegExp
  readonly handler: (request: Request, deps: Deps) => Promise<Reply>
}
