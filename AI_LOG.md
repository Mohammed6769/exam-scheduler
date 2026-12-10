# AI_LOG

| Date | Tool | Task | Outcome |
|------|------|------|---------|
| 2026-12-10 | Claude Code (Sonnet 5.5) | Monorepo bootstrap: docs, `apps/api`, `apps/web`, Docker Compose, Render blueprint, CI | Files created and committed on `main`. Dependencies not installed; nothing built or run yet. |

Verification: `npm install`, `typecheck`, `test:unit` (2 passed), `test:api` (1 passed) and `lint:comments` all pass locally. E2E and Docker Compose not run yet.

| 2026-12-10 | Claude Code (Sonnet 5.5) | Stage 1: domain model, student-level conflict graph with explanations, JSON/CSV import, pure incremental hard/soft evaluation, tests | 53 API/unit tests pass; typecheck and `lint:comments` pass. Playwright E2E blocked: chromium missing system libs (libnspr4) in WSL, needs `sudo npx playwright install-deps chromium`. Docker Compose not verified: Docker Desktop daemon not running. |

| 2026-12-10 | Human review | Stage 1 decisions D4-D8 in `CONTEXT.md` (one room and slot per exam, same-day or min-gap student conflict, retake inference, stateless import, default soft weights) | Human review: approved. Import now also accepts `isRetake` as an alias of `retake`. |

| 2026-12-10 | Claude Code (Sonnet 5.5) | GitHub: private repo `p45-exam-scheduler` created, PR #1 (Stage 1) merged to `main` | No CI runs appeared for PR #1 (no workflow run was ever triggered), so it was merged on local results only. |
| 2026-12-10 | Claude Code (Sonnet 5.5) | Stage 2: seeded solver in a worker thread, SSE progress, cancel, minimal infeasibility core and relaxations, tests | 74 API/unit tests pass (incl. 300 exams / 4800 enrollments feasible in about 27 s, worker, SSE, cancel, infeasibility). Playwright E2E and Docker Compose still not run: Chromium lacks system libs (libnspr4) and the Docker daemon is not reachable. |

| 2026-12-10 | Claude Code (Sonnet 5.5) | Stage 3: views and conflict map, locking, immutable versions with diff, PostgreSQL store, PDF and iCal export, public page, roles, React planner UI, Playwright specs | 100 API and unit tests pass (75 unit, 25 API); typecheck, `lint:comments` and `vite build` pass; API reached through the Vite proxy by curl. Not verified: Playwright specs (Chromium system libs missing), Docker Compose (daemon not reachable), PostgreSQL store (no local Postgres; its tests run only when `DATABASE_URL` is set, so first in CI), UI behaviour in a real browser. Decisions D9-D14 in `CONTEXT.md` await human approval. |

| 2026-12-10 | Human review | Stage 3 decisions D9-D14 in `CONTEXT.md` (in-memory default with PostgreSQL via `DATABASE_URL`, signed-token auth with documented demo credentials, hand-written PDF and iCal, public view, instructor preferences, locking) | Human review: approved. |
| 2026-12-10 | Claude Code (Sonnet 5.5) | PR #2 merged into `main`, PR #3 retargeted to `main`; CI triggers broadened (`push`, `pull_request`, `workflow_dispatch`); Stage 4 preparation: `SESSION.md`, `INTERVIEW.md`, `SUBMISSION.md` rewritten with confirmed, assumed and to-confirm items marked; Vite proxy accepts a host without scheme and allows any host (for the Render blueprint) | No real ULBS data or interview answers exist; none were invented. Local: typecheck, `lint:comments`, `vite build` pass, 75 unit and 25 API tests pass. Still blocked: Playwright (libnspr4 missing), Docker daemon not reachable, PostgreSQL store tests (need `DATABASE_URL`), Render deploy not done. |

| 2026-12-10 | Claude Code (Sonnet 5.5) | Ran the `ci` workflow manually (`workflow_dispatch`) on `stage-3-views-versions` | Run 48584909011: checks, unit, api (29 tests incl. PostgreSQL store, 4 files) and e2e (3 Playwright tests) all green. Push and pull-request events still created no runs; Actions is enabled and the workflow is registered, cause not found. Local Docker and local Chromium libs remain unavailable. |
