# PaceGuard

**Read [`AGENTS.md`](AGENTS.md) first — it is the source of truth for this repo.**

It holds the non-negotiable rules (deterministic engine, no float arithmetic for money,
evidence before interpretation, read-only, no client-side secrets), the real paths, the
commands and the working conventions.

The full project constitution is `../backend/docs/constitution.md`; `AGENTS.md`
repeats the five rules that must never be broken in a change.

## Quick orientation

- Deterministic rules engine + SDK: `../backend/src/sdk/engine/index.ts`
- Fastify API: `../backend/src/` (`/health`, `POST /v1/assess`, commitment parser)
- Tests: `../backend/tests/` + `../backend/src/*.test.ts` (65 tests, 15 files)
- UI: `frontend/src/` (React + Vite + TypeScript), imports SDK via `@sdk/*`
- Agent Skills: `../backend/.agents/skills/` — start with `spec-driven-feature`

## Notes for Claude Code specifically

- Run tests from `backend/`: `npm test`
- `backend/tests/replay.test.ts` pins the live stage demo. Never edit its expected
  values to make a change pass — a red replay test means the engine's behaviour moved.
