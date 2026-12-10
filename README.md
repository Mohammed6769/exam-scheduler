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
