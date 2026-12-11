# PaceGuard — agent instructions

Source of truth for every coding agent in this repo (Codex, Claude Code, Copilot).
`CLAUDE.md` points here; keep the rules in this file only, so they cannot drift apart.

PaceGuard compares a trader's own trading activity against limits they wrote down
themselves, and shows the evidence. It is read-only: it never places, blocks, delays or
recommends a trade.

## Non-negotiable rules

These come from `.specify/memory/constitution.md` (v3.0.0). Read that file for the full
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
4. **Read-only, always.** Never place, block, delay or recommend a trade. Real-money
   accounts are rejected; only Deriv **Demo** and MT5 demo history are accepted. Simulated
   data MUST be labelled as simulated everywhere it appears.
5. **No secrets client-side.** `web/vite.config.ts` sets `envDir: '..'` and
   `envPrefix: ['VITE_', 'EXPO_PUBLIC_']`, so env files live at the **repo root** and
   **both** prefixes are bundled into the browser. Anything named `VITE_*` or
   `EXPO_PUBLIC_*` is public. Never put a service-role key, a real-money credential or any
   server secret behind either prefix. Deriv tokens for production are exchanged
   server-side in `apps/api` and encrypted at rest, never returned to the client or
   written to logs. Supabase RLS covers every user-owned table; audit logs are
   append-only.

## Where things actually are

Use these paths. Do not guess — an agent pointed at a path that does not exist will
confidently work somewhere else.

| What | Path |
|---|---|
| Rules engine (deterministic core) | `web/src/core/engine/index.ts` |
| Shared types | `web/src/core/types.ts` |
| Default commitments / Constitution | `web/src/core/data/` |
| Replay + simulator fixtures | `web/src/core/replay.ts`, `web/src/core/simulator.ts` |
| Zustand stores | `web/src/core/store/` |
| Screens (routes) | `web/src/screens/` |
| Route table | `web/src/App.tsx` |
| Tests (all of them) | `tests/` at the repo root |
| Trusted API (Fastify) | `apps/api/` |
| Agent Skills (one per feature) | `.agents/skills/` |
| Spec Kit templates + scripts | `.specify/` |
| Database migrations | `supabase/migrations/` |
| Docs, demo script | `docs/` |

The web app is **React + Vite + react-router-dom + TypeScript**, deployed to Vercel.
State is Zustand with local persistence; Supabase sync is optional.

## Agent skills

Every feature area has an Agent Skill in `.agents/skills/<feature>/SKILL.md` (the open
[Agent Skills](https://agentskills.io) format). Start with
`.agents/skills/spec-driven-feature/SKILL.md` — it holds the specify → plan → tasks →
implement loop and routes to the feature skills. Load the matching feature skill before
editing engine rules, a screen, the API, Deriv, MT5 or Supabase code. Skills are part of
the source of truth: if one contradicts this file or the constitution, fix the skill.

## Commands

Run from the repo root.

```
npm test            # vitest run — 32 tests across 8 files, must stay green
npm run test:watch  # vitest in watch mode
npm run typecheck   # tsc over the web app
npm run dev         # start the web app
npm run build       # production build
npm run skills:validate  # validate .agents/skills/*/SKILL.md
npm run alerts      # local read-only monitor + Web Push (background alerts)
npm run alerts:test # dry-run the monitor against the seeded fixture
```

`apps/api` is excluded from the root vitest config and has its own.

## How to work here

- **Every rule has a boundary, so every rule gets a boundary test.** Pin both sides: a
  value exactly at the limit must hold, one step past it must trip. Put tests in `tests/`.
- **Do not change the numbers in `tests/replay.test.ts`** to make a test pass. It pins the
  live demo — trades 9, 11, 12 and 21 and their exact P/L. If it goes red, the engine
  changed and that is the finding, not the obstacle.
- Prefer changing the engine over changing a screen when a rule is wrong; the engine is
  the single place behaviour is decided.
- Keep commits small and descriptive.
- A change is complete when `npm test` and `npm run typecheck` both pass and the affected
  flow has no console errors.
- WCAG 2.1 AA contrast on both themes, and status is never conveyed by colour alone.
