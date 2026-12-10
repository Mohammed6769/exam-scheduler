import type { Context } from '../domain/context.js'
import type { PlacementRecord } from '../solver/types.js'

export type ParsedPlacements = { readonly ok: true; readonly placements: PlacementRecord[] } | { readonly ok: false; readonly issues: { path: string; message: string }[] }

export function parsePlacements(ctx: Context, value: unknown, path = 'placements'): ParsedPlacements {
  const issues: { path: string; message: string }[] = []
  if (!Array.isArray(value)) return { ok: false, issues: [{ path, message: 'must be an array' }] }
  const placements: PlacementRecord[] = []
  const seen = new Set<string>()
  value.forEach((entry: unknown, index: number) => {
    const at = `${path}[${index}]`
    const row = typeof entry === 'object' && entry !== null ? (entry as Record<string, unknown>) : null
    const examId = row?.['examId']
    const slotId = row?.['slotId']
    const roomId = row?.['roomId']
    if (typeof examId !== 'string' || typeof slotId !== 'string' || typeof roomId !== 'string') {
      issues.push({ path: at, message: 'needs string examId, slotId and roomId' })
      return
    }
    if (!ctx.coursesById.has(examId)) issues.push({ path: `${at}.examId`, message: `unknown exam ${examId}` })
    if (!ctx.slotsById.has(slotId)) issues.push({ path: `${at}.slotId`, message: `unknown slot ${slotId}` })
    if (!ctx.roomsById.has(roomId)) issues.push({ path: `${at}.roomId`, message: `unknown room ${roomId}` })
    if (seen.has(examId)) issues.push({ path: `${at}.examId`, message: `exam ${examId} placed twice` })
    seen.add(examId)
    placements.push({ examId, slotId, roomId })
  })
  return issues.length > 0 ? { ok: false, issues } : { ok: true, placements }
}
