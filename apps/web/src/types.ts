export type Role = 'admin' | 'planner' | 'instructor' | 'student'

export type Session = {
  email: string
  role: Role
  instructorId?: string
  studentId?: string
}

export type Slot = { id: string; date: string; dayIndex: number; startHour: number; endHour: number }
export type Room = { id: string; capacity: number; building: string }
export type Course = { id: string; name: string; instructorId: string; hard: boolean; studentCount: number }
export type Dataset = { slots: Slot[]; rooms: Room[]; courses: Course[]; instructors: { id: string; name: string }[]; cohorts: { id: string; name: string }[] }

export type Placement = { examId: string; slotId: string; roomId: string }

export type Row = {
  examId: string
  name: string
  date: string
  slotId: string
  startHour: number
  endHour: number
  roomId: string
  building: string
  instructorId: string
  instructorName: string
  cohortIds: string[]
  studentCount: number
  hard: boolean
  retake?: boolean
}

export type Finding = { severity: 'hard' | 'soft'; kind: string; examIds: string[]; weight: number; message: string }
export type Edge = { a: string; b: string; students: number; retake: boolean; status: 'ok' | 'conflict'; explanation: string }
export type Conflicts = { hard: number; soft: number; entries: Finding[]; byExam: Record<string, { hard: number; soft: number }>; edges: Edge[] }

export type Views = {
  byDay: { date: string; rows: Row[] }[]
  byRoom: { roomId: string; rows: Row[] }[]
  byCohort: { cohortId: string; name: string; rows: Row[] }[]
  byInstructor: { instructorId: string; name: string; rows: Row[] }[]
}

export type Evaluation = { hard: number; soft: number; delta: { hardDelta: number; softDelta: number } | null; placements: Placement[]; rows: Row[]; views: Views; conflicts: Conflicts }

export type VersionSummary = { id: string; parentId: string | null; label: string; score: { hard: number; soft: number }; createdBy: string; createdAt: string; exams: number; lockedExamIds: string[] }

export type Diff = {
  added: Placement[]
  removed: Placement[]
  moved: { examId: string; description: string }[]
  unchanged: number
  score: { from: { hard: number; soft: number }; to: { hard: number; soft: number }; delta: { hard: number; soft: number } }
}

export type Progress = { phase: string; iteration: number; hard: number; soft: number; bestHard: number; bestSoft: number }
