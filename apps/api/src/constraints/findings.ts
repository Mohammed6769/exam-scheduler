export type HardKind =
  | 'studentConflict'
  | 'instructorOverlap'
  | 'roomDoubleBooked'
  | 'roomCapacity'
  | 'roomUnavailable'
  | 'instructorUnavailable'
  | 'labRequirement'
  | 'slotTooShort'
  | 'invalidPlacement'

export type SoftKind = 'cohortGap' | 'hardOnFirstDay' | 'instructorPreference' | 'roomProximity'

export type Finding = {
  readonly severity: 'hard' | 'soft'
  readonly kind: HardKind | SoftKind
  readonly examIds: readonly string[]
  readonly weight: number
  readonly message: string
}

export type Totals = {
  readonly hard: number
  readonly soft: number
}

export function totalsOf(findings: readonly Finding[]): Totals {
  let hard = 0
  let soft = 0
  for (const finding of findings) {
    if (finding.severity === 'hard') hard += finding.weight
    else soft += finding.weight
  }
  return { hard, soft }
}
