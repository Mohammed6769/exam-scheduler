import type { Placement } from '../constraints/schedule.js'
import { unaryHard } from '../constraints/hard.js'
import type { Context } from '../domain/context.js'

export type Domains = ReadonlyMap<string, readonly Placement[]>

export function buildDomains(ctx: Context): Domains {
  const domains = new Map<string, Placement[]>()
  for (const course of ctx.dataset.courses) {
    const feasible: Placement[] = []
    for (const slot of ctx.dataset.slots) {
      for (const room of ctx.dataset.rooms) {
        if (unaryHard(ctx, course, { slot, room }).length === 0) feasible.push({ slotId: slot.id, roomId: room.id })
      }
    }
    domains.set(course.id, feasible)
  }
  return domains
}
