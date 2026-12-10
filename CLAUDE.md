@AGENTS.md

# Claude-specific notes
- Read `CONTEXT.md` and `SESSION.md` before touching constraints.
- Ask before any architecture decision (see AGENTS.md rule 7).
- Before finishing a change run `npm run typecheck && npm run test:unit && npm run lint:comments`.
- Never add `//` comments in `apps/api/` or `apps/web/`.
- Append an entry to `AI_LOG.md` for each session.
