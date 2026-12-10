export function validPayload(): Record<string, unknown> {
  return {
    session: {
      days: ['2027-01-18', '2027-01-19'],
      slots: [
        { id: 's1', day: '2027-01-18', start: '08:00', end: '10:00' },
        { id: 's2', day: '2027-01-19', start: '10:30', end: '12:30' }
      ]
    },
    rooms: [{ id: 'R1', capacity: 50, building: 'A', isLab: true, equipment: ['pc'], unavailableSlotIds: ['s2'] }],
    cohorts: [
      { id: 'C2', name: 'CTI-2', year: 2 },
      { id: 'C3', name: 'CTI-3', year: 3 }
    ],
    courses: [
      { id: 'ALG', name: 'Algoritmi', year: 2, semester: 1, instructorId: 'P1', durationMin: 120, department: 'CS', cohortIds: ['C2'], hard: true },
      { id: 'BD', name: 'Baze de date', year: 3, semester: 1, instructorId: 'P2', durationMin: 120, department: 'CS', cohortIds: ['C3'], requiresLab: true, requiredEquipment: ['pc'] }
    ],
    students: [
      { id: 'S1', cohortId: 'C2' },
      { id: 'S2', cohortId: 'C3' }
    ],
    enrollments: [
      { studentId: 'S1', courseId: 'ALG' },
      { studentId: 'S2', courseId: 'BD' },
      { studentId: 'S2', courseId: 'ALG' }
    ],
    departmentBuildings: { CS: 'A' }
  }
}

export const validCsv: Record<string, string> = {
  slots: 'id,day,start,end\ns1,2027-01-18,08:00,10:00\ns2,2027-01-19,10:30,12:30\n',
  rooms: 'id,capacity,building,isLab,equipment,unavailableSlotIds\nR1,50,A,yes,pc,s2\n',
  cohorts: 'id,name,year\nC2,CTI-2,2\nC3,CTI-3,3\n',
  courses: 'id,name,year,semester,instructorId,durationMin,department,cohortIds,hard,requiresLab,requiredEquipment\nALG,Algoritmi,2,1,P1,120,CS,C2,true,,\nBD,"Baze de date, avansat",3,1,P2,120,CS,C3,,yes,pc\n',
  students: 'id,cohortId\nS1,C2\nS2,C3\n',
  enrollments: 'studentId,courseId,retake\nS1,ALG,\nS2,BD,\nS2,ALG,\n',
  departments: 'department,building\nCS,A\n'
}
