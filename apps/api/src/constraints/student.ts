export type ExamPlacement = {
  readonly examId: string
  readonly day: number
  readonly startHour: number
  readonly endHour: number
}

export type StudentLoad = ReadonlyMap<string, readonly ExamPlacement[]>

export const minStudentGapHours = 4

export function studentConflictDelta(
  existing: readonly ExamPlacement[],
  candidate: ExamPlacement,
  gapHours: number = minStudentGapHours
): number {
  let violations = 0
  for (const other of existing) {
    if (other.examId === candidate.examId) continue
    if (other.day !== candidate.day) continue
    const gap = Math.max(candidate.startHour - other.endHour, other.startHour - candidate.endHour)
    if (gap < gapHours) violations += 1
  }
  return violations
}
