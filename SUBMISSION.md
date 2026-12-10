# SUBMISSION — P45 Planificator de sesiune

## Live deployment
URL: _TODO (Render, see `render.yaml`)_

## Demo credentials
| Role | Email | Password |
|------|-------|----------|
| Planner (secretariat, prodecan) | planner@p45.test | planner-demo-1 |
| Admin | admin@p45.test | admin-demo-1 |
| Instructor (P1) | instructor@p45.test | instructor-demo-1 |
| Student (S002, has a retake) | student@p45.test | student-demo-1 |

## Test instructions
```
npm install
npm run test:unit
npm run test:api
npm run test:e2e
docker compose up --build
```

## Self-check
### Functional
- [ ] Import/enter session data (days, slots, rooms, courses, enrollments)
- [ ] Generate a schedule with 0 hard-constraint violations
- [ ] Live solver progress via SSE; cancel a run
- [ ] Manual edit with instant conflict feedback
- [ ] Per-student and per-professor view (including retake students)
- [ ] Export (PDF/CSV/iCal)
- [ ] Soft-constraint score breakdown

### Technical
- [ ] TypeScript strict mode, no `any`
- [ ] Pure incremental constraint functions, verified against full re-evaluation
- [ ] Solver in worker thread, deterministic by seed
- [ ] PostgreSQL persistence and migrations
- [ ] Zero `//` comments in `apps/api/` and `apps/web/`

### Twist
- [ ] Immutable schedule versions
- [ ] Diff between any two versions
- [ ] Baseline comparison vs the manual schedule (3 same-day collisions)

### Definition of Done
- [ ] Docker Compose runs the full stack
- [ ] CI green: unit, API, E2E
- [ ] Deployed and reachable at the URL above
- [ ] `AI_LOG.md` up to date
- [ ] Feedback after demo recorded in `INTERVIEW.md`
