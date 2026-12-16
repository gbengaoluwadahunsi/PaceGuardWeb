# PaceGuard — agent instructions

Source of truth for every coding agent in this repo (Codex, Claude Code, Copilot).
`CLAUDE.md` points here; keep the rules in this file only, so they cannot drift apart.

PaceGuard compares a trader's own trading activity against limits they wrote down
themselves, and shows the evidence. It is read-only: it never places, blocks, delays or
recommends a trade.

## Non-negotiable rules

These come from `backend/docs/constitution.md` (v3.2.0). Read that file for the full
set and the governance process. The five below are the ones that must never be broken in
a change, so they are repeated here:

1. **The engine is deterministic and pure.** The same ordered trades, the same
   Constitution and the same engine version MUST produce identical features, evaluations,
   evidence and fingerprint. Engine code MUST NOT touch the DOM, timers, randomness or the
   network. Never introduce a model, a heuristic or a probabilistic classifier into the
   risk path — every rule is an exact comparison.
2. **Money is never raw float arithmetic.** Financial values are handled as decimal-safe
   numbers or strings. Watch aggregation, rounding and currency display especially.
3. **Evidence before interpretation.** Every signal traces to observable events, a named
   rule, a versioned threshold and a comparison window. Never infer emotion, diagnose a
   condition, or predict a market or a loss.
4. **Read-only, always.** Never place, block, delay or recommend a trade. The demo uses
   labelled synthetic data only; no real-money account ingestion is accepted. Simulated
   data MUST be labelled as simulated everywhere it appears.
5. **No secrets client-side.** `frontend/vite.config.ts` sets `envDir: '.'` and
   `envPrefix: ['VITE_', 'EXPO_PUBLIC_']`, so browser env files live in `frontend/.env`
   and **both** prefixes are bundled into the browser. Anything named `VITE_*` or
   `EXPO_PUBLIC_*` is public. Never put a service-role key, a real-money credential or any
   server secret behind either prefix. Deriv tokens for production are exchanged
   encrypted at rest, never returned to the client or written to logs. No server secret
   is ever bundled into the browser; server secrets live in `backend/.env`.

## Where things actually are

Use these paths. Do not guess — an agent pointed at a path that does not exist will
confidently work somewhere else.

| What | Path |
|---|---|
| Rules engine (deterministic core) | `backend/src/sdk/engine/index.ts` |
| Shared types | `backend/src/sdk/types.ts` |
| Default commitments / Constitution | `backend/src/sdk/data/` |
| Replay + simulator fixtures | `backend/src/sdk/replay.ts`, `backend/src/sdk/simulator.ts` |
| Zustand stores | `frontend/src/core/store/` |
| Screens (routes) | `frontend/src/screens/` |
| Route table | `frontend/src/App.tsx` |
| Tests (all of them) | `backend/tests/` (engine/API/research), `backend/src/*.test.ts` (API modules) |
| SDK (deterministic core) + Fastify API (`/v1/assess`, parser) | `backend/src/sdk/`, `backend/src/` |
| Agent Skills (one per feature) | `backend/.agents/skills/` |
| Docs, demo script | `backend/docs/` |
| Research benchmark (offline ML, SIMULATED data; never in the app) | `backend/research/` |
| LLM commitment parser (proposal only) + its eval | `backend/src/commitmentParser.ts`, `backend/research/llm/` |

The frontend is **React + Vite + react-router-dom + TypeScript**, deployed to Vercel; it imports the shared SDK from `backend/src/sdk` via `@sdk/*`.
State is Zustand with local persistence in the browser (local-only demo build).

## Agent skills

Every feature area has an Agent Skill in `backend/.agents/skills/<feature>/SKILL.md` (the open
[Agent Skills](https://agentskills.io) format). Start with
`backend/.agents/skills/spec-driven-feature/SKILL.md` — it holds the specify → plan → tasks →
implement loop and routes to the feature skills. Load the matching feature skill before
editing engine rules, a screen or the API. Skills are part of
the source of truth: if one contradicts this file or the constitution, fix the skill.

## Commands

There is no root package; run each package from its folder.

```
cd backend
npm test            # vitest - 65 tests across 15 files, must stay green
npm run test:watch  # vitest in watch mode
npm run typecheck   # tsc over the backend SDK + API
npm run dev         # start the Fastify backend (port 4000)
npm run build       # bundle src/server.ts -> dist/server.js
node scripts/validate-skills.mjs  # validate .agents/skills/*/SKILL.md

cd frontend
npm run dev         # start the UI (Vite)
npm run build       # typecheck + production build
npm run typecheck   # tsc over the frontend
```

The frontend has no unit tests; all tests run through the backend's vitest config (`backend/vitest.config.ts`).

## How to work here

- **Every rule has a boundary, so every rule gets a boundary test.** Pin both sides: a
  value exactly at the limit must hold, one step past it must trip. Put tests in `backend/tests/`.
- **Do not change the numbers in `backend/tests/replay.test.ts`** to make a test pass. It pins the
  live demo — trades 9, 11, 12 and 21 and their exact P/L. If it goes red, the engine
  changed and that is the finding, not the obstacle.
- Prefer changing the engine over changing a screen when a rule is wrong; the engine is
  the single place behaviour is decided.
- Keep commits small and descriptive.
- A change is complete when `cd backend && npm test && npm run typecheck` and
  `cd frontend && npm run typecheck` all pass and the affected flow has no console errors.
- WCAG 2.1 AA contrast on both themes, and status is never conveyed by colour alone.
