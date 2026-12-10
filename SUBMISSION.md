# SUBMISSION — P45 Planificator de sesiune

Facultatea de Inginerie, ULBS Sibiu (Calculatoare / TI). Status as of 2026-12-10.

## Live deployment
- **Status: not deployed.** Nothing has been pushed to Render yet.
- URL: _TODO after deploy_
- How to deploy: in Render choose New, then Blueprint, and pick the GitHub repo `p45-exam-scheduler`. `render.yaml` creates the `p45-db` PostgreSQL database, the `p45-api` web service (`/health` check, `DATABASE_URL` from the database, generated `AUTH_SECRET`) and the `p45-web` web service (`API_ORIGIN` from the API service).
- Known limits of that blueprint: the web service runs the Vite dev server (no production static build), and the free database plan expires. Both are fine for a demo, not for real use.
- After deploy: open the web URL, sign in as the planner, click "Load demo session", run the solver, save and publish a version, then open `/public/<projectId>`.

## Demo credentials
| Role | Email | Password |
|------|-------|----------|
| Planner (secretariat, prodecan) | planner@p45.test | planner-demo-1 |
| Admin | admin@p45.test | admin-demo-1 |
| Instructor (P1) | instructor@p45.test | instructor-demo-1 |
| Student (S002, has a retake in ALG) | student@p45.test | student-demo-1 |

These are fixed demo accounts in `apps/api/src/auth/users.ts`. Replace them before any real use.

## Data status
The only data in the app is an **assumed** demo session. No real ULBS enrollment, room or schedule data has been received, and no interview has been held. See `SESSION.md` and `INTERVIEW.md` for what is confirmed and what is still open. The "3 students with two exams on the same day" baseline is a confirmed count only.

## Run and test
```
npm install
npm run typecheck
npm run test:unit
npm run test:api
npm run lint:comments
npm run build -w apps/web
npm run test:e2e
docker compose up --build
```
`test:api` also runs the PostgreSQL store tests when `DATABASE_URL` is set.

## Test counts (last local run)
| Suite | Tests | Result |
|-------|-------|--------|
| Unit (`test:unit`) | 75 | pass |
| API (`test:api`, in-memory store; PostgreSQL contract skipped) | 25 | pass |
| Playwright E2E (`test:e2e`) | 3 specs written | not run |

## Endpoints
| Method and path | Who |
|-----------------|-----|
| `GET /health` | anyone |
| `POST /auth/login`, `GET /auth/me` | anyone, signed in |
| `POST /import` (JSON or `{csv: {...}}`) | planner, admin |
| `POST /solve`, `GET /solve/:id`, `GET /solve/:id/events` (SSE), `POST /solve/:id/cancel` | planner, admin |
| `POST /projects`, `POST /projects/demo`, `GET /projects`, `GET /projects/:id` | planner, admin |
| `POST /projects/:id/evaluate` (live move evaluation, views, conflict map) | planner, admin |
| `POST /projects/:id/versions`, `GET /projects/:id/versions`, `GET /projects/:id/versions/:v` | planner, admin |
| `GET /projects/:id/diff?from=&to=` | planner, admin |
| `POST /projects/:id/publish` | planner, admin |
| `GET /projects/:id/versions/:v/export/(cohort or instructor)/:id.(ics or pdf)` | planner, admin |
| `PUT /projects/:id/preferences/instructor/:id`, `GET /projects/:id/preferences` | instructor (own), planner, admin |
| `GET /me/schedule`, `GET /me/schedule.ics` | student, instructor, planner, admin |
| `GET /public/projects`, `GET /public/projects/:id`, `GET /public/projects/:id/export/...` | anyone |
Web routes: `/` (sign in, planner, my schedule) and `/public/<projectId>`.

## Self-check
Legend: [x] done and tested locally, [~] done but not verified in its real environment, [ ] not done.

### Functional
- [x] Import session data as JSON or CSV with precise validation errors
- [x] Student-level conflict graph including cross-year retakes, with explanations
- [x] Generate a schedule with 0 hard violations (demo, 300-exam benchmark)
- [x] Solver progress over SSE, cancel returns best so far
- [x] Minimal infeasibility explanation with verified relaxations
- [~] Drag-and-drop and keyboard move controls with live violated-constraints list (UI built, never opened in a browser)
- [x] Lock exams and re-run the solver on the rest
- [x] Views by day, room, cohort, instructor; conflict map
- [x] PDF and iCal export per cohort and per instructor
- [x] Public read-only timetable
- [x] Student personal schedule with retakes; instructor view and preferences
- [ ] Real ULBS session data imported

### Technical
- [x] TypeScript strict, no `any` in `src`
- [x] Pure incremental constraint evaluation, checked against full re-evaluation
- [x] Worker-thread solver, deterministic by seed
- [x] Zero `//` comments in `apps/api/` and `apps/web/` (`lint:comments`)
- [~] PostgreSQL persistence with immutable versions (written, tests run only with `DATABASE_URL`)
- [~] Docker Compose (written, never started)
- [~] GitHub Actions CI (see AI_LOG.md for its status)

### Twist
- [x] Immutable schedule versions and diff
- [ ] Baseline comparison with the real manual schedule (needs the real files, see `SESSION.md`)

### Definition of Done
- [ ] Live URL on Render
- [ ] CI green on GitHub
- [ ] Playwright E2E passing
- [ ] Docker Compose verified
- [ ] PostgreSQL store tests passing
- [ ] Interviews held and feedback recorded in `INTERVIEW.md`
- [x] `AI_LOG.md` up to date

## To verify next
1. `sudo npx playwright install-deps chromium`, then `npm run test:e2e`.
2. Start Docker Desktop, then `docker compose up --build` and open port 5173.
3. Run `test:api` with `DATABASE_URL` set (CI does this once Actions runs).
4. Deploy with the Render blueprint and fill in the URL above.
5. Hold the interviews, import the real session, and complete the baseline comparison.
