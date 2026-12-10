import { buildContext, type Context } from '../../src/domain/context.js'
import type { Dataset } from '../../src/domain/types.js'
import { defaultConfig, type EvaluationConfig } from '../../src/constraints/config.js'

export const fixtureDataset: Dataset = {
  days: ['2027-01-18', '2027-01-19', '2027-01-20', '2027-01-22'],
  slots: [
    { id: 'd1a', date: '2027-01-18', dayIndex: 0, dayNumber: 20741, startHour: 8, endHour: 10 },
    { id: 'd1b', date: '2027-01-18', dayIndex: 0, dayNumber: 20741, startHour: 10, endHour: 12 },
    { id: 'd1c', date: '2027-01-18', dayIndex: 0, dayNumber: 20741, startHour: 14, endHour: 16 },
    { id: 'd1late', date: '2027-01-18', dayIndex: 0, dayNumber: 20741, startHour: 20, endHour: 22 },
    { id: 'd2early', date: '2027-01-19', dayIndex: 1, dayNumber: 20742, startHour: 6, endHour: 8 },
    { id: 'd2a', date: '2027-01-19', dayIndex: 1, dayNumber: 20742, startHour: 8, endHour: 10 },
    { id: 'd3a', date: '2027-01-20', dayIndex: 2, dayNumber: 20743, startHour: 8, endHour: 10 },
    { id: 'd3short', date: '2027-01-20', dayIndex: 2, dayNumber: 20743, startHour: 12, endHour: 13 },
    { id: 'd4a', date: '2027-01-22', dayIndex: 3, dayNumber: 20745, startHour: 8, endHour: 10 }
  ],
  rooms: [
    { id: 'R1', capacity: 100, building: 'A', isLab: false, equipment: ['projector'], unavailableSlotIds: ['d4a'] },
    { id: 'R2', capacity: 30, building: 'B', isLab: true, equipment: ['pc'], unavailableSlotIds: [] },
    { id: 'R3', capacity: 2, building: 'A', isLab: false, equipment: [], unavailableSlotIds: [] },
    { id: 'R4', capacity: 100, building: 'A', isLab: false, equipment: [], unavailableSlotIds: [] }
  ],
  instructors: [
    { id: 'P1', name: 'P1', unavailableSlotIds: [], avoidSlotIds: ['d3a'] },
    { id: 'P2', name: 'P2', unavailableSlotIds: ['d3a'], avoidSlotIds: [] },
    { id: 'P3', name: 'P3', unavailableSlotIds: [], avoidSlotIds: [] }
  ],
  cohorts: [
    { id: 'C2', name: 'CTI-2', year: 2 },
    { id: 'C3', name: 'CTI-3', year: 3 }
  ],
  courses: [
    { id: 'ALG', name: 'Algoritmi', year: 2, semester: 1, instructorId: 'P1', durationMin: 120, studentCount: 3, requiresLab: false, requiredEquipment: [], hard: true, department: 'CS', cohortIds: ['C2'] },
    { id: 'POO', name: 'POO', year: 2, semester: 1, instructorId: 'P2', durationMin: 120, studentCount: 2, requiresLab: true, requiredEquipment: ['pc'], hard: false, department: 'CS', cohortIds: ['C2'] },
    { id: 'BD', name: 'Baze de date', year: 3, semester: 1, instructorId: 'P3', durationMin: 120, studentCount: 2, requiresLab: false, requiredEquipment: [], hard: false, department: 'CS', cohortIds: ['C3'] },
    { id: 'NET', name: 'Retele', year: 3, semester: 1, instructorId: 'P1', durationMin: 120, studentCount: 1, requiresLab: false, requiredEquipment: [], hard: false, department: 'CS', cohortIds: ['C3'] }
  ],
  students: [
    { id: 'a1', cohortId: 'C2' },
    { id: 'a2', cohortId: 'C2' },
    { id: 'b1', cohortId: 'C3' },
    { id: 'b2', cohortId: 'C3' },
    { id: 'r1', cohortId: 'C3' }
  ],
  enrollments: [
    { studentId: 'a1', courseId: 'ALG', retake: false },
    { studentId: 'a2', courseId: 'ALG', retake: false },
    { studentId: 'r1', courseId: 'ALG', retake: true },
    { studentId: 'a1', courseId: 'POO', retake: false },
    { studentId: 'a2', courseId: 'POO', retake: false },
    { studentId: 'b1', courseId: 'BD', retake: false },
    { studentId: 'r1', courseId: 'BD', retake: false },
    { studentId: 'b2', courseId: 'NET', retake: false }
  ],
  departmentBuildings: { CS: 'A' }
}

export function fixtureContext(overrides: Partial<EvaluationConfig> = {}): Context {
  return buildContext(fixtureDataset, { ...defaultConfig, ...overrides })
}
