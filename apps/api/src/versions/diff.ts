import type { Context } from '../domain/context.js'
import type { PlacementRecord } from '../solver/types.js'
import type { ScheduleVersion, Score } from '../store/types.js'

export type Where = { readonly slotId: string; readonly roomId: string }

export type MovedExam = {
  readonly examId: string
  readonly from: Where
  readonly to: Where
  readonly description: string
}

export type VersionDiff = {
  readonly fromId: string
  readonly toId: string
  readonly added: readonly PlacementRecord[]
  readonly removed: readonly PlacementRecord[]
  readonly moved: readonly MovedExam[]
  readonly unchanged: number
  readonly score: { readonly from: Score; readonly to: Score; readonly delta: Score }
}

function describe(ctx: Context | null, where: Where): string {
  const slot = ctx?.slotsById.get(where.slotId)
  const time = slot ? `${slot.date} ${clock(slot.startHour)}-${clock(slot.endHour)}` : where.slotId
  return `${time} in ${where.roomId}`
}

function clock(hour: number): string {
  return `${String(Math.floor(hour)).padStart(2, '0')}:${String(Math.round((hour % 1) * 60)).padStart(2, '0')}`
}

export function diffVersions(from: ScheduleVersion, to: ScheduleVersion, ctx: Context | null = null): VersionDiff {
  const before = new Map(from.placements.map((entry) => [entry.examId, entry]))
  const after = new Map(to.placements.map((entry) => [entry.examId, entry]))
  const added = to.placements.filter((entry) => !before.has(entry.examId))
  const removed = from.placements.filter((entry) => !after.has(entry.examId))
  const moved: MovedExam[] = []
  let unchanged = 0
  for (const entry of to.placements) {
    const previous = before.get(entry.examId)
    if (!previous) continue
    if (previous.slotId === entry.slotId && previous.roomId === entry.roomId) {
      unchanged += 1
      continue
    }
    const origin = { slotId: previous.slotId, roomId: previous.roomId }
    const target = { slotId: entry.slotId, roomId: entry.roomId }
    moved.push({ examId: entry.examId, from: origin, to: target, description: `${entry.examId} moved from ${describe(ctx, origin)} to ${describe(ctx, target)}` })
  }
  moved.sort((a, b) => (a.examId < b.examId ? -1 : 1))
  return {
    fromId: from.id,
    toId: to.id,
    added,
    removed,
    moved,
    unchanged,
    score: {
      from: from.score,
      to: to.score,
      delta: { hard: to.score.hard - from.score.hard, soft: to.score.soft - from.score.soft }
    }
  }
}
