import type { Course, Dataset } from '../domain/types.js'

export type RetakeLink = {
  readonly studentId: string
  readonly courseId: string
}

export type ConflictEdge = {
  readonly a: string
  readonly b: string
  readonly studentIds: readonly string[]
  readonly retakes: readonly RetakeLink[]
  readonly crossYear: boolean
}

export type ConflictGraph = {
  readonly edges: readonly ConflictEdge[]
  readonly neighbors: ReadonlyMap<string, readonly ConflictEdge[]>
}

export function edgeKey(a: string, b: string): string {
  return a < b ? `${a}::${b}` : `${b}::${a}`
}

export function otherEnd(edge: ConflictEdge, examId: string): string {
  return edge.a === examId ? edge.b : edge.a
}

export function buildConflictGraph(dataset: Dataset): ConflictGraph {
  const coursesById = new Map<string, Course>(dataset.courses.map((course) => [course.id, course]))
  const retakeKeys = new Set<string>()
  const coursesByStudent = new Map<string, string[]>()
  for (const enrollment of dataset.enrollments) {
    const list = coursesByStudent.get(enrollment.studentId) ?? []
    list.push(enrollment.courseId)
    coursesByStudent.set(enrollment.studentId, list)
    if (enrollment.retake) retakeKeys.add(`${enrollment.studentId}::${enrollment.courseId}`)
  }

  const students = new Map<string, Set<string>>()
  const retakes = new Map<string, RetakeLink[]>()
  for (const [studentId, courseIds] of coursesByStudent) {
    const sorted = [...courseIds].sort()
    for (let i = 0; i < sorted.length; i += 1) {
      for (let j = i + 1; j < sorted.length; j += 1) {
        const first = sorted[i] as string
        const second = sorted[j] as string
        const key = edgeKey(first, second)
        const set = students.get(key) ?? new Set<string>()
        set.add(studentId)
        students.set(key, set)
        const links = retakes.get(key) ?? []
        for (const courseId of [first, second]) {
          if (retakeKeys.has(`${studentId}::${courseId}`)) links.push({ studentId, courseId })
        }
        retakes.set(key, links)
      }
    }
  }

  const edges: ConflictEdge[] = []
  const neighbors = new Map<string, ConflictEdge[]>()
  for (const [key, set] of [...students].sort(([x], [y]) => (x < y ? -1 : 1))) {
    const [a, b] = key.split('::') as [string, string]
    const courseA = coursesById.get(a)
    const courseB = coursesById.get(b)
    const edge: ConflictEdge = {
      a,
      b,
      studentIds: [...set].sort(),
      retakes: retakes.get(key) ?? [],
      crossYear: courseA !== undefined && courseB !== undefined && courseA.year !== courseB.year
    }
    edges.push(edge)
    for (const id of [a, b]) {
      const list = neighbors.get(id) ?? []
      list.push(edge)
      neighbors.set(id, list)
    }
  }
  return { edges, neighbors }
}
