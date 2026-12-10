# AI_LOG

| Date | Tool | Task | Outcome |
|------|------|------|---------|
| 2026-12-10 | Claude Code (Sonnet 5.5) | Monorepo bootstrap: docs, `apps/api`, `apps/web`, Docker Compose, Render blueprint, CI | Files created and committed on `main`. Dependencies not installed; nothing built or run yet. |

Verification: `npm install`, `typecheck`, `test:unit` (2 passed), `test:api` (1 passed) and `lint:comments` all pass locally. E2E and Docker Compose not run yet.

| 2026-12-10 | Claude Code (Sonnet 5.5) | Stage 1: domain model, student-level conflict graph with explanations, JSON/CSV import, pure incremental hard/soft evaluation, tests | 53 API/unit tests pass; typecheck and `lint:comments` pass. Playwright E2E blocked: chromium missing system libs (libnspr4) in WSL, needs `sudo npx playwright install-deps chromium`. Docker Compose not verified: Docker Desktop daemon not running. |

| 2026-12-10 | Human review | Stage 1 decisions D4-D8 in `CONTEXT.md` (one room and slot per exam, same-day or min-gap student conflict, retake inference, stateless import, default soft weights) | Human review: approved. Import now also accepts `isRetake` as an alias of `retake`. |
