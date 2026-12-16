# PaceGuard

PaceGuard is a behavioural-intelligence demo for self-directed trading. It helps a user
write a **Trading Constitution**, observe their own trading activity, compare that
activity with personal commitments, and reflect on evidence — without placing, blocking,
or recommending trades.

The UI lives in `frontend/` (React + Vite + TypeScript). The SDK, deterministic rules
engine and Fastify API live in `backend/`. The engine - the part that decides behaviour -
is `backend/src/sdk/engine/index.ts` and is deliberately pure: same ordered trades, same
Constitution, same engine version, identical output.

Built for the **Codex Malaysia** demo at Deriv HQ on **18 December 2026**.

## What this build does

- **Trading Constitution** — versioned pre-session commitments (max stake, daily loss
  limit, trade frequency, loss-streak pause, post-loss stake escalation, rapid re-entry,
  session duration).
- **Live session replay** — the seeded session streams in trade by trade through the real
  engine; gauges fill toward the trader's limits and each commitment flips at the trade
  that crosses it (`frontend/src/screens/Demo.tsx`, `backend/src/sdk/replay.ts`).
- **Simulated Deriv activity** — seeded escalation and calm scenarios that run through the
  same ingestion, normalisation and engine path (`backend/src/sdk/simulator.ts`).
- **Deterministic behavioural engine** — same ordered input + engine version => same
  features, evaluations, evidence and fingerprint.
- **Broker audit report** - Profile exports a versioned JSON audit trail (commitments, flags, evidence, trades) sealed with a SHA-256 digest, plus a readable PDF report and an evidence CSV; simulated data is labelled.
- **Plain-language commitments** - a parser module in `backend` translates a trader's words into a proposed Constitution (never auto-activated, bounds-checked).
- **Evidence-first insights** — every event shows metric, observed value, comparison value,
  confidence, data quality and comparison window.
- **Trends and win patterns** — pace/stake trends, post-win stake escalation, and a
  positive "steady after wins" consistency pattern. Trends and positives never count as
  breaches.
- **Local-first persistence** — Zustand + `localStorage` by default.
- **SDK + Fastify API** — deterministic engine shared by the UI, POST /v1/assess for read-only assessments, health check and the commitment parser module (ackend).
- **Runtime validation** — Zod validation in the UI and API.

## What this build does not do

- It does **not** place, block, or recommend trades.
- It does **not** infer emotion, diagnose a condition, or predict outcomes.
- It does **not** present simulated data as real; simulated trades are labelled.
- The stage walkthrough uses a labelled synthetic simulation only; no live broker account, token or MT5 terminal is connected by the demo app.

## Quick start

```bash
# UI
cd frontend
npm install
npm run dev

# API (optional, separate terminal)
cd ../backend
npm install
npm run dev
```

Then open <http://localhost:5173>. The demo runs fully in local mode; the API is optional.

## Scripts

Run each package from its folder.

| Folder | Command | Purpose |
|---|---|---|
| `frontend/` | `npm run dev` | Start the Vite UI |
| `frontend/` | `npm run build` | Type-check and build the UI |
| `frontend/` | `npm run preview` | Preview the production build |
| `frontend/` | `npm run typecheck` | TypeScript check over the UI |
| `backend/` | `npm test` | Backend Vitest (66 tests across 15 files) |
| `backend/` | `npm run test:watch` | Vitest in watch mode |
| `backend/` | `npm run typecheck` | TypeScript check over the SDK + API |
| `backend/` | `npm run dev` | Start the Fastify backend (port 4000) |
| `backend/` | `npm run build` | Bundle the backend to `backend/dist/server.js` |
| `backend/` | `node scripts/validate-skills.mjs` | Validate `backend/.agents/skills/*/SKILL.md` metadata |

## Deploying to Vercel

Use **`frontend/`** as the Vercel project root; `frontend/vercel.json` sets the install,
build and output paths, and rewrites all routes to the SPA.

Do **not** set these in Vercel:

- Anything named `VITE_*` or `EXPO_PUBLIC_*` is bundled into the public browser build; never put a secret there.

The seeded replay, evidence screens and broker audit export work on Vercel with no
environment variables.

API (its own package):

```bash
cd backend
npm install
npm run typecheck
npm test
npm run dev
```

## Agent skills (spec-driven development)

Every feature has a matching Agent Skill under `backend/.agents/skills/<feature>/SKILL.md` —
the open [Agent Skills](https://agentskills.io) format read by Codex, Claude Code and
GitHub Copilot. The skills carry the project-specific context an agent would otherwise
guess: the real file paths, the invariants from the constitution, the boundary tests and
the verification commands.

- Start with `backend/.agents/skills/spec-driven-feature/SKILL.md` for the specify → plan → tasks
  → implement loop and the feature routing table.
- In Codex, run `/skills` or type `$` to invoke one; in VS Code Copilot, run `/skills`.
- `backend/docs/constitution.md` holds the project constitution.
- Validate after editing a skill: `cd backend && node scripts/validate-skills.mjs`.

## Fastify API

`backend` contains the SDK (deterministic engine, replay, audit export) plus the Fastify
API: `GET /health`, `POST /v1/assess`, and the deterministic commitment parser module
(`backend/src/commitmentParser.ts`). The parser eval lives in `backend/research/llm/`.

```bash
cd backend
npm install
npm run dev
```

## Project structure

```text
frontend/                 React + Vite + TypeScript UI (imports SDK via `@sdk/*`)
  src/
    App.tsx               Route table
    screens/              Route screens
    components/           Shared UI, charts, toast
    core/
      store/              Zustand store + persistence + selectors
      lib/                theme + browser storage
backend/                  SDK + Fastify API + tests + research
  src/
    sdk/
      engine/             Deterministic behavioural engine
      data/               Constitution defaults and rule metadata
      lib/                validation, formatting, calibration, audit report/PDF
      replay.ts           Seeded replay fixtures
      simulator.ts        Seeded escalation/calm scenarios
      types.ts            Domain types
    app.ts                Fastify routes (`/health`, `/v1/assess`)
    assess.ts             Validated read-only assessment endpoint
    commitmentParser.ts   Plain-language commitment parser proposal
  tests/                  Engine, replay, validation, audit-report and research tests
  research/               Offline simulated benchmark + parser eval
  docs/                   Architecture, behavioural model, demo notes
  .agents/skills/         Agent Skills, one per feature area
  scripts/                Skill validation
```

## Demo scenarios

- **Baseline session** — calm pacing; no commitments triggered.
- **Post-loss escalation** — 26 baseline trades + 21 session trades; triggers all 7
  commitments. Seed: `20261218`.

Both are labelled **Simulated data** in the UI.

## Safety & product boundaries

PaceGuard is behavioural observation, not financial or medical advice. It describes
observable behaviour and uncertainty. It does not infer emotion, diagnose conditions,
predict outcomes, or control trading. It is read-only, and every signal traces to
observable events, a named rule, a versioned threshold and a comparison window.

## Author

Gbenga Oluwadahunsi — [github.com/thebaggieboy](https://github.com/thebaggieboy)
