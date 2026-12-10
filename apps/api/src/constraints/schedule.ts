export type Placement = {
  readonly slotId: string
  readonly roomId: string
}

export type Schedule = {
  readonly placements: ReadonlyMap<string, Placement>
  readonly byRoom: ReadonlyMap<string, readonly string[]>
}

export const emptySchedule: Schedule = { placements: new Map(), byRoom: new Map() }

export function scheduleFrom(entries: Iterable<readonly [string, Placement]>): Schedule {
  const placements = new Map<string, Placement>()
  const byRoom = new Map<string, string[]>()
  for (const [examId, placement] of entries) {
    placements.set(examId, placement)
    const list = byRoom.get(placement.roomId) ?? []
    list.push(examId)
    byRoom.set(placement.roomId, list)
  }
  return { placements, byRoom }
}

export function assign(schedule: Schedule, examId: string, placement: Placement | null): Schedule {
  const placements = new Map(schedule.placements)
  const byRoom = new Map(schedule.byRoom)
  const previous = schedule.placements.get(examId)
  if (previous) {
    const remaining = (byRoom.get(previous.roomId) ?? []).filter((id) => id !== examId)
    if (remaining.length > 0) byRoom.set(previous.roomId, remaining)
    else byRoom.delete(previous.roomId)
  }
  if (placement) {
    placements.set(examId, placement)
    byRoom.set(placement.roomId, [...(byRoom.get(placement.roomId) ?? []), examId])
  } else {
    placements.delete(examId)
  }
  return { placements, byRoom }
}
