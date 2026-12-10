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

## Open questions
- Exact value of X (student gap in hours)
- Weights for S1–S3
