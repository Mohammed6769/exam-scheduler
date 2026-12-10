import { slotsOverlap, studentSlotsConflict, type Resolved } from '../constraints/hard.js'
import type { Context } from '../domain/context.js'
import { edgeKey } from '../graph/conflictGraph.js'
import type { Domains } from './domains.js'

export type SatOutcome = 'sat' | 'unsat' | 'unknown'

type Relation = { readonly student: boolean; readonly instructor: boolean }

class NodeLimit extends Error {}

function compatible(relation: Relation, x: Resolved, y: Resolved, minGapHours: number): boolean {
  if (relation.student && studentSlotsConflict(x.slot, y.slot, minGapHours)) return false
  if (relation.instructor && slotsOverlap(x.slot, y.slot)) return false
  if (x.room.id === y.room.id && slotsOverlap(x.slot, y.slot)) return false
  return true
}

export function checkSatisfiable(ctx: Context, domains: Domains, examIds: readonly string[], nodeLimit: number, deadline = Number.POSITIVE_INFINITY): SatOutcome {
  const ids = [...examIds].sort()
  const edges = new Set(ctx.graph.edges.map((edge) => edgeKey(edge.a, edge.b)))
  const relations: Relation[][] = ids.map((a) =>
    ids.map((b) => ({
      student: edges.has(edgeKey(a, b)),
      instructor: a !== b && ctx.coursesById.get(a)?.instructorId === ctx.coursesById.get(b)?.instructorId
    }))
  )
  const initial: Resolved[][] = ids.map((id) =>
    (domains.get(id) ?? []).flatMap((placement) => {
      const slot = ctx.slotsById.get(placement.slotId)
      const room = ctx.roomsById.get(placement.roomId)
      return slot && room ? [{ slot, room }] : []
    })
  )
  if (initial.some((domain) => domain.length === 0)) return 'unsat'

  let nodes = 0
  const assigned: boolean[] = ids.map(() => false)

  const search = (current: Resolved[][]): boolean => {
    nodes += 1
    if (nodes > nodeLimit || ((nodes & 255) === 0 && Date.now() > deadline)) throw new NodeLimit()
    let pick = -1
    for (let i = 0; i < ids.length; i += 1) {
      if (assigned[i]) continue
      if (pick < 0 || (current[i] as Resolved[]).length < (current[pick] as Resolved[]).length) pick = i
    }
    if (pick < 0) return true
    for (const value of current[pick] as Resolved[]) {
      const next: Resolved[][] = []
      let viable = true
      for (let k = 0; k < ids.length; k += 1) {
        const domain = current[k] as Resolved[]
        if (k === pick || assigned[k]) {
          next.push(domain)
          continue
        }
        const relation = (relations[pick] as Relation[])[k] as Relation
        const filtered = domain.filter((candidate) => compatible(relation, value, candidate, ctx.config.minStudentGapHours))
        if (filtered.length === 0) {
          viable = false
          break
        }
        next.push(filtered)
      }
      if (!viable) continue
      assigned[pick] = true
      const found = search(next)
      assigned[pick] = false
      if (found) return true
    }
    return false
  }

  try {
    return search(initial) ? 'sat' : 'unsat'
  } catch (error) {
    if (error instanceof NodeLimit) return 'unknown'
    throw error
  }
}
