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
| D4 | One exam is assigned one room and one time slot | approved (human review, 2026-12-10) |
| D5 | Student conflict when two exams share a day or are closer than the minimum gap (4h placeholder until confirmed) | approved (human review, 2026-12-10) |
| D6 | Retake inferred when student cohort year differs from course year and the retake flag (`retake` or `isRetake`) is omitted | approved (human review, 2026-12-10) |
| D7 | Import endpoint stays stateless until persistence/versions are wired in | approved (human review, 2026-12-10) |
| D8 | Default soft weights: cohort gap 5 per missing day (target 2 days), hard exam on day 1 = 10, instructor preference = 3, room near department = 2 | approved (human review, 2026-12-10) |

## Stage 2 solver design (approved in the Stage 2 brief)
- `worker_threads` Worker per job, stop via a SharedArrayBuffer flag, progress over SSE (`GET /solve/:id/events`), `POST /solve`, `POST /solve/:id/cancel`, `GET /solve/:id`
- Deterministic by seed: the iteration budget bounds the run, so results repeat exactly unless `timeLimitMs` (default 240 s) cuts a run short
- Constrained-first greedy construction (smallest domain, then highest student degree) with depth-2 ejection chains when blocked, then tabu min-conflicts repair, then simulated annealing (relocate and swap moves) on `hard * 10000 + soft`
- Infeasibility: empty-domain explanation per exam, otherwise an exact minimal unsatisfiable core of exams (deletion filter over a forward-checking CSP search, node and 20 s limits) with relaxations that are each re-verified as satisfiable
- Jobs are kept in memory for one hour; at most 2 run at once

## Stage 3 proposals (implemented per the Stage 3 brief; formal approval pending)
- D9 Storage: `Store` interface with an in-memory implementation (tests, local dev) and PostgreSQL (`DATABASE_URL`); tables `projects`, `schedule_versions`, `instructor_preferences`; versions are immutable (insert only, DB trigger blocks update and delete); `/import` stays stateless
- D10 Auth: demo users with HMAC-SHA256 signed bearer tokens (8 h), roles admin, planner, instructor, student; no external identity provider; `AUTH_SECRET` env sets the key
- D11 Exports: hand-written iCalendar and PDF generators, no new dependencies
- D12 Public view: one published version per project, served without login, no student data
- D13 Preferences: an instructor's avoided slots are stored per project and applied as the `instructorPreference` soft term
- D14 Locking: locked exams are sent with the solve request, fixed in the solver, and stored in the saved version

## Stage 1 modelling assumptions (D4-D8 above approved; the rest pending review)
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
