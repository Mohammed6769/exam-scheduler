export type Slot = {
  readonly id: string
  readonly date: string
  readonly dayIndex: number
  readonly dayNumber: number
  readonly startHour: number
  readonly endHour: number
}

export type Room = {
  readonly id: string
  readonly capacity: number
  readonly building: string
  readonly isLab: boolean
  readonly equipment: readonly string[]
  readonly unavailableSlotIds: readonly string[]
}

export type Instructor = {
  readonly id: string
  readonly name: string
  readonly unavailableSlotIds: readonly string[]
  readonly avoidSlotIds: readonly string[]
}

export type Cohort = {
  readonly id: string
  readonly name: string
  readonly year: number
}

export type Course = {
  readonly id: string
  readonly name: string
  readonly year: number
  readonly semester: number
  readonly instructorId: string
  readonly durationMin: number
  readonly studentCount: number
  readonly requiresLab: boolean
  readonly requiredEquipment: readonly string[]
  readonly hard: boolean
  readonly department: string
  readonly cohortIds: readonly string[]
}

export type Student = {
  readonly id: string
  readonly cohortId: string | null
}

export type Enrollment = {
  readonly studentId: string
  readonly courseId: string
  readonly retake: boolean
}

export type Dataset = {
  readonly days: readonly string[]
  readonly slots: readonly Slot[]
  readonly rooms: readonly Room[]
  readonly instructors: readonly Instructor[]
  readonly cohorts: readonly Cohort[]
  readonly courses: readonly Course[]
  readonly students: readonly Student[]
  readonly enrollments: readonly Enrollment[]
  readonly departmentBuildings: Readonly<Record<string, string>>
}
