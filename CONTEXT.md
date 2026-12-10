# CONTEXT

## Problem
Build an exam timetable for one session with zero hard-constraint violations, and minimise soft-constraint penalties. Baseline: the published manual schedule had 3 students with two exams on the same day (see `SESSION.md`).

## Hard constraints (H)
- H1 student: no two exams on the same day, nor closer than `MIN_STUDENT_GAP_HOURS` (default 4h, to be confirmed in interview)
- H2 professor: no two exams at the same time
- H3 room: capacity >= enrolled students; lab exams need a lab room with the required equipment
- H4 professor and room unavailability windows respected
- H5 one exam per room per slot

## Soft constraints (S, weighted)
- S1 gap between exams of the same group >= 2 days
- S2 hard exams not on day 1
- S3 room close to the department of the course

## Decisions (require approval before adding)
| # | Decision | Status |
|---|----------|--------|
| D1 | Stack: Node.js + TypeScript + PostgreSQL, React + Vite | approved (project brief) |
| D2 | Solver in worker thread, SSE progress, seeded PRNG | approved (project brief) |
| D3 | Immutable schedule versions + diff | approved (project brief) |

## Stage 1 modelling assumptions (pending review)
- One exam = one room = one slot; a slot must be at least as long as the exam duration
- Time model: `dayNumber` (calendar day) + `startHour`/`endHour`; student gap is measured in absolute hours, same calendar day always conflicts
- Student conflict graph is built per student over all enrollments; edges carry shared students and retake links; hard cost of an edge = number of shared students
- `retake` is inferred when a student's cohort year differs from the course year and the flag is omitted
- No new dependencies: CSV parser and validators are hand-written
- Import is stateless (`POST /import` validates and returns the graph); persistence in PostgreSQL is not decided yet
- Soft weights default: cohortGap 5 per missing day, hardOnFirstDay 10, instructorPreference 3, roomProximity 2 (building equality)

## Open questions
- Exact value of X (student gap in hours)
- Weights for S1–S3
