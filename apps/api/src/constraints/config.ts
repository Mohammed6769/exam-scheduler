export type SoftWeights = {
  readonly cohortGap: number
  readonly hardOnFirstDay: number
  readonly instructorPreference: number
  readonly roomProximity: number
}

export type EvaluationConfig = {
  readonly minStudentGapHours: number
  readonly targetCohortGapDays: number
  readonly weights: SoftWeights
}

export const placeholderMinStudentGapHours = 4

export const defaultConfig: EvaluationConfig = {
  minStudentGapHours: placeholderMinStudentGapHours,
  targetCohortGapDays: 2,
  weights: { cohortGap: 5, hardOnFirstDay: 10, instructorPreference: 3, roomProximity: 2 }
}
