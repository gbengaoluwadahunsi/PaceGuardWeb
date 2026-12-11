# PaceGuard

**Read [`AGENTS.md`](AGENTS.md) first — it is the source of truth for this repo.**

It holds the non-negotiable rules (deterministic engine, no float arithmetic for money,
evidence before interpretation, read-only, no client-side secrets), the real paths, the
commands and the working conventions. They live in one file so the two cannot drift apart.

The full project constitution is `.specify/memory/constitution.md` (v3.0.0); `AGENTS.md`
repeats the five rules that must never be broken in a change.

## Quick orientation

- Deterministic rules engine: `web/src/core/engine/index.ts`
- Tests: `tests/` at the repo root — `npm test` (32 tests, 8 files)
- Web app: React + Vite + TypeScript in `web/`, deployed to Vercel
- Trusted API: `apps/api/` (Fastify), excluded from the root vitest config
- Agent Skills: `.agents/skills/` — start with `spec-driven-feature`

## Notes for Claude Code specifically

- Run `npm test` from the repo root, not from `web/`.
- `tests/replay.test.ts` pins the live stage demo. Never edit its expected values to make
  a change pass — a red replay test means the engine's behaviour moved.
- This is a Windows machine; the Spec Kit scripts under `.specify/scripts/powershell/` are
  PowerShell.
