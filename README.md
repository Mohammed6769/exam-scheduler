# P45 — Planificator de sesiune

Orarul examenelor fără conflicte — Facultatea de Inginerie, ULBS Sibiu (Calculatoare / TI).

## Run
```
docker compose up --build
```
Web: port 5173 · API: port 3000 (`/health`) · Postgres: 5432.

## Develop
```
npm install
npm run dev:api
npm run dev:web
npm run typecheck
npm run test:unit
npm run test:api
npm run test:e2e
```

## Docs
`AGENTS.md` rules · `CONTEXT.md` domain and decisions · `INTERVIEW.md` stakeholder questions · `SESSION.md` data schema and sample session · `SUBMISSION.md` checklist · `AI_LOG.md` AI usage log.

## API (stage 1)
`POST /import` accepts the dataset as JSON, or `{"csv": {"slots": "...", "rooms": "...", "cohorts": "...", "courses": "...", "students": "...", "enrollments": "...", "departments": "..."}}`. Returns 200 with a summary, the normalized dataset and the student conflict graph with explanations, or 422 with `issues: [{path, message}]`.

## Solver (stage 2)
`POST /solve` with `{"data": <import payload>, "seed": 1, "maxIterations": 100000, "timeLimitMs": 240000}` returns `202 {jobId}`. Follow `GET /solve/:id/events` (SSE: `progress` events, then `done` with the result) or poll `GET /solve/:id`. `POST /solve/:id/cancel` stops the run and returns the best schedule so far. An infeasible instance returns `infeasibility` with a minimal core of exams, the retake enrollments involved, and verified relaxations.

## Planner, versions and roles (stage 3)
Sign in at the web app with a demo account (see `SUBMISSION.md`). Planners load the demo session, run the solver, drag exams (or use the move controls), lock exams, save immutable versions, compare two versions, publish one, and export PDF or iCal per cohort or instructor. The published timetable is public at `/public/<projectId>`; students and instructors see their own exams, retakes included.

API additions: `POST /auth/login`, `POST /projects`, `POST /projects/demo`, `POST /projects/:id/evaluate`, `POST|GET /projects/:id/versions`, `GET /projects/:id/diff?from=&to=`, `POST /projects/:id/publish`, `GET /projects/:id/versions/:v/export/(cohort|instructor)/:id.(ics|pdf)`, `PUT /projects/:id/preferences/instructor/:id`, `GET /me/schedule`, `GET /public/projects/:id`. `POST /solve` also takes `projectId` and `locked`. Set `DATABASE_URL` to persist in PostgreSQL, otherwise data lives in memory.
