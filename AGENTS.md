# AGENTS.md — P45 Planificator de sesiune

Exam timetable planner without conflicts (Facultatea de Inginerie, ULBS Sibiu — Calculatoare / TI). Monorepo: `apps/api` (Node.js, TypeScript, PostgreSQL), `apps/web` (React, TypeScript, Vite).

## Non-negotiable rules
1. TypeScript `strict: true` everywhere. No `any`, no `@ts-ignore`.
2. Constraint evaluation = pure, incremental functions: `(state, move) => delta`. No I/O, no clock, no randomness, no mutation of inputs. Full re-evaluation is only used in tests to verify the incremental result.
3. The solver runs in a worker thread (`worker_threads`), never on the HTTP event loop. Progress streams to the client over SSE. Runs take an explicit `seed`; same input + same seed = same schedule.
4. Schedules are immutable versions. Edits create a new version; a diff endpoint compares any two versions (added, removed, moved exams).
5. Zero `//` inline comments in `apps/api/` and `apps/web/` (CI greps for it). Use clear names and types instead. Do not put `//` in string literals either; build URLs from parts.
6. Docker Compose runs the full stack. GitHub Actions CI runs unit, API and E2E tests; all must pass before merge.
7. Approval first: do not add or change architecture decisions (new dependency, storage model, protocol, solver algorithm) without the user's explicit approval. Propose, wait, then record it in `CONTEXT.md`.
8. Log every AI-assisted session in `AI_LOG.md`.

## Layout
- `apps/api/src/constraints/` pure evaluators; `apps/api/src/solver/` worker; `apps/api/src/http/` routes + SSE
- `apps/web/src/` UI
- `INTERVIEW.md`, `SESSION.md` domain inputs; `SUBMISSION.md` deliverable checklist

## Commands
`npm run typecheck` · `npm run test:unit` · `npm run test:api` · `npm run test:e2e` · `npm run lint:comments` · `docker compose up --build`
