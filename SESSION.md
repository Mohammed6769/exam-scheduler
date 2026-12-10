# SESSION — sesiune de iarnă, Facultatea de Inginerie ULBS Sibiu (Calculatoare / TI)

## Status legend
- **CONFIRMED**: stated in the project brief by the requester.
- **ASSUMED**: invented to make the demo run. It matches the shape of a real session but is **not** real ULBS data. Replace before submission.
- **TO CONFIRM**: a real-world value that only the secretariat, the prodecan or a student can supply (see `INTERVIEW.md`).

No real ULBS data has been received yet. The dataset below is the one built into the app (`apps/api/src/sample/session.ts`, loaded with "Load demo session") and every number in it is ASSUMED.

## What is confirmed
| Item | Status |
|------|--------|
| Faculty and programme: Facultatea de Inginerie, ULBS Sibiu, Calculatoare / TI | CONFIRMED |
| The published manual schedule had 3 students with two exams on the same day | CONFIRMED (count only; which students and which exams is TO CONFIRM) |
| Hard rules: no student with 2 exams the same day or closer than X hours; no professor with 2 exams at the same time; room capacity and lab needs; professor and room unavailability | CONFIRMED as rule types; the value of X is TO CONFIRM |
| Soft preferences: gap between a group's exams ideally >= 2 days; hard exams not on day 1; rooms close to the department | CONFIRMED as rule types; weights are ASSUMED |
| Retake students take exams across years and collide with their current-year exams | CONFIRMED |

## Schema (TypeScript)
```ts
type Slot = { id: string; date: string; startHour: number; endHour: number }
type Room = { id: string; capacity: number; building: string; isLab: boolean; equipment: string[]; unavailableSlotIds: string[] }
type Instructor = { id: string; name: string; unavailableSlotIds: string[]; avoidSlotIds: string[] }
type Cohort = { id: string; name: string; year: number }
type Course = { id: string; name: string; year: number; semester: number; instructorId: string; durationMin: number; requiresLab: boolean; requiredEquipment: string[]; hard: boolean; department: string; cohortIds: string[] }
type Student = { id: string; cohortId: string | null }
type Enrollment = { studentId: string; courseId: string; retake: boolean }
```
Import accepts the same shape as JSON (`POST /import`) or one CSV per entity (`slots, rooms, instructors, cohorts, courses, students, enrollments, departments`). `studentCount` is derived from the enrollments. A missing `retake` (or `isRetake`) flag is inferred when the student's cohort year differs from the course year.

## Days and slots (ASSUMED)
10 weekdays, 2027-01-18 to 2027-01-29, five 2-hour slots per day: 08:00, 10:00, 12:00, 14:00, 16:00. Slot ids are `d<day>s<slot>`, for example `d1s1` is 2027-01-18 08:00.

## Rooms (ASSUMED)
| Room | Capacity | Building | Lab | Equipment | Unavailable |
|------|----------|----------|-----|-----------|-------------|
| C101 | 120 | Corp C | no | projector | 2027-01-22 08:00 and 10:00 |
| C102 | 60 | Corp C | no | projector | none |
| L201 | 30 | Corp L | yes | pc | none |
| L202 | 30 | Corp L | yes | pc | all of 2027-01-27 |
| L301 | 24 | Corp L | yes | electronics | none |

## Courses (ASSUMED)
| Id | Course | Year | Instructor | Students | Lab | Hard |
|----|--------|------|------------|----------|-----|------|
| MAT | Matematici speciale | 1 | P7 | 29 | no | yes |
| PCLP | Programarea calculatoarelor | 1 | P8 | 30 | pc | no |
| ALG | Algoritmi si structuri de date | 2 | P1 | 29 | no | yes |
| POO | Programare orientata pe obiecte | 2 | P2 | 29 | pc | no |
| CE | Circuite electronice | 2 | P6 | 22 | electronics | yes |
| BD | Baze de date | 3 | P3 | 28 | pc | no |
| SO | Sisteme de operare | 3 | P4 | 28 | no | yes |
| RC | Retele de calculatoare | 3 | P5 | 28 | no | no |

Instructor constraints (ASSUMED): P2 is unavailable on 2027-01-18; P1 prefers not to examine in slot `d2s5`. Real names and availability are TO CONFIRM.

## Cohorts and students (ASSUMED)
84 students: 28 in each of CTI anul 1, 2 and 3. Students take every exam of their year (CE only 21 of the 28 in year 2). 223 enrollments in total.

## Retake students across years (ASSUMED personas)
| Student | Home year | Retakes | Collides with (current-year exams) |
|---------|-----------|---------|------------------------------------|
| S001 | 2 | MAT (year 1) | ALG, POO, CE |
| S002 | 3 | ALG (year 2) | BD, SO, RC |
| S003 | 3 | POO (year 2), PCLP (year 1) | BD, SO, RC |
| S004 | 2 | PCLP (year 1) | ALG, POO |
| S005 | 3 | CE (year 2) | BD, SO, RC |
A cohort-level conflict check misses all of these; the student-level conflict graph catches them. Real retake students and their real collisions are TO CONFIRM (`INTERVIEW.md`, section B).

## Baseline comparison against the published manual schedule
| Measure | Published manual schedule | This tool |
|---------|---------------------------|-----------|
| Students with two exams the same day | **3** (CONFIRMED count) | **0** by construction (hard rule) |
| Which students, which exams, which day | TO CONFIRM | not applicable |
| Hard violations on the real session | TO CONFIRM (at least the 3 above) | TO CONFIRM (run on real data) |
| Soft penalty | TO CONFIRM | TO CONFIRM |
| Time to produce | TO CONFIRM (ask the secretariat) | TO CONFIRM on real data |

What has been measured: on the ASSUMED demo session above, the solver (seed 1, 20,000 iterations) finds a schedule with 0 hard violations and soft penalty 6 in about 0.1 s. This says nothing about the manual schedule, because the manual schedule is not available to the tool yet.

How to complete the comparison once the real files arrive:
1. Import the real courses, enrollments (with retakes) and rooms.
2. Import the published manual schedule as a version (`POST /projects/:id/versions`) and read its violated constraints in the planner.
3. Confirm that it reports exactly 3 students with two exams on one day, then run the solver and save the result as a second version.
4. Use the version diff and both scores for the write-up.
