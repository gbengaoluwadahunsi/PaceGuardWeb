# PaceGuard

PaceGuard is a behavioural-intelligence demo for self-directed trading. It helps a user
write a **Trading Constitution**, observe their own trading activity, compare that
activity with personal commitments, and reflect on evidence — without placing, blocking,
or recommending trades.

The browser app lives in `web/` (React + Vite + TypeScript). The trusted Fastify API lives
in `apps/api/`. The deterministic rules engine — the part that decides behaviour — is
`web/src/core/engine/index.ts` and is deliberately pure: same ordered trades, same
Constitution, same engine version, identical output.

Built for the **Codex Malaysia** demo at Deriv HQ on **18 December 2026**.

## What this build does

- **Trading Constitution** — versioned pre-session commitments (max stake, daily loss
  limit, trade frequency, loss-streak pause, post-loss stake escalation, rapid re-entry,
  session duration).
- **Live session replay** — the seeded session streams in trade by trade through the real
  engine; gauges fill toward the trader's limits and each commitment flips at the trade
  that crosses it (`web/src/screens/Demo.tsx`, `web/src/core/replay.ts`).
- **Simulated Deriv activity** — seeded escalation and calm scenarios that run through the
  same ingestion, normalisation and engine path (`web/src/core/simulator.ts`).
- **Read-only Deriv **Demo** sync** — the browser holds a read-only connection open and
  merges newly closed demo trades into the session. Real-money accounts are rejected.
- **Live Deriv MT5 demo monitor** — a read-only MQL5 EA streams demo-account snapshots and
  closed positions through a loopback-only local bridge into the existing behavioural
  engine (`scripts/mt5-bridge.mjs`, `mt5/PaceGuardMonitor.mq5`).
- **Deterministic behavioural engine** — same ordered input + engine version => same
  features, evaluations, evidence and fingerprint.
- **Evidence-first insights** — every event shows metric, observed value, comparison value,
  confidence, data quality and comparison window.
- **Trends and win patterns** — pace/stake trends, post-win stake escalation, and a
  positive "steady after wins" consistency pattern. Trends and positives never count as
  breaches.
- **Voluntary pause** — optional cooldown; never a trading block.
- **Local-first persistence** — Zustand + `localStorage` by default.
- **Optional Supabase sync** — email/password auth, `paceguard_state` snapshot, and a
  normalized backend mirror when env vars are configured.
- **Fastify API** — trusted server for verified user routes, Constitution/activity/
  intervention APIs, and Deriv OAuth token exchange (`apps/api`).
- **Realtime + polling** — signed-in snapshots update across devices; a 30-second polling
  fallback covers Realtime gaps.
- **Notifications** — behavioural-event notifications, unread bell, and a notifications
  screen.
- **Runtime validation** — Zod validation in the web app and API.

## What this build does not do

- It does **not** place, block, or recommend trades.
- It does **not** infer emotion, diagnose a condition, or predict outcomes.
- It does **not** present simulated data as real; simulated trades are labelled.
- The stage walkthrough uses a labelled simulation. If a Deriv **Demo** Options account is
  connected, the browser holds a read-only connection and refreshes the **closed-trade
  window** every 20 seconds, merging newly closed trades into the session. Real-money
  Options accounts are rejected; Deriv MT5 demo accounts can use the local read-only EA
  bridge or the history-report import. PaceGuard never places, blocks, or recommends
  a trade.
- Live MT5 requires the local web development server, the local bridge, and the EA running
  in a Deriv MT5 Demo terminal on the same computer. See `docs/mt5-live.md`.

## Quick start

```bash
npm install
npm run dev
```

Then open <http://localhost:5173>. The demo runs fully in local mode; Supabase and the API
are optional.

## Scripts

Run from the repo root.

| Command | Purpose |
|---|---|
| `npm run dev` | Start the Vite web app |
| `npm run build` | Type-check and build the web app |
| `npm run preview` | Preview the production build |
| `npm run typecheck` | TypeScript check over the web app |
| `npm test` | Vitest (32 tests across 8 files) |
| `npm run test:watch` | Vitest in watch mode |
| `npm run mt5:bridge` | Start the loopback-only MT5 demo bridge |
| `npm run alerts` | Local read-only monitor + Web Push for background alerts |
| `npm run alerts:test` | Dry-run the monitor against the seeded fixture |
| `npm run deriv:check` | Check Deriv configuration from the root `.env` |
| `npm run skills:validate` | Validate `.agents/skills/*/SKILL.md` metadata |

## Deploying to Vercel

Use the **repo root** as the Vercel project root; `vercel.json` sets the install,
build and output paths, and rewrites all routes to the SPA.

Do **not** set these in Vercel:

- `VITE_DERIV_DEMO_TOKEN` / `VITE_DERIV_DEMO_APP_ID` — anything with `VITE_` is bundled
  into the public browser build. Use the Connect screen on stage, or keep the token
  server-side for the local monitor.
- `VITE_ALERT_API_URL` — the local `scripts/alert-service.ts` monitor is not hosted by
  the web deployment.

The seeded replay, evidence screens and tab-open desktop pop-ups work on Vercel without
either variable. Always-on background push is a local-only feature until the monitor is
hosted with auth and per-user encrypted tokens.

API (its own package, excluded from the root vitest config):

```bash
cd apps/api
npm install
npm run typecheck
npm test
npm run dev
```

## Agent skills (spec-driven development)

Every feature has a matching Agent Skill under `.agents/skills/<feature>/SKILL.md` —
the open [Agent Skills](https://agentskills.io) format read by Codex, Claude Code and
GitHub Copilot. The skills carry the project-specific context an agent would otherwise
guess: the real file paths, the invariants from the constitution, the boundary tests and
the verification commands.

- Start with `.agents/skills/spec-driven-feature/SKILL.md` for the specify → plan → tasks
  → implement loop and the feature routing table.
- In Codex, run `/skills` or type `$` to invoke one; in VS Code Copilot, run `/skills`.
- `.specify/` holds the Spec Kit templates, scripts and constitution.
- Validate after editing a skill: `npm run skills:validate`.

## Environment / Supabase (optional)

PaceGuard works fully in local mode without Supabase. To enable accounts and snapshot sync:

1. Create a Supabase project.
2. Copy `.env.example` to `.env` at the **repo root** and fill:

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

3. Run all migrations in the Supabase SQL editor:

```text
supabase/migrations/0001_init.sql
supabase/migrations/0002_backend.sql
supabase/migrations/0003_oauth_realtime.sql
supabase/migrations/0004_patterns.sql
```

4. Restart the Vite dev server.

The app uses only the public anon key. Do **not** put a service-role key in the browser
bundle. Anything named `VITE_*` or `EXPO_PUBLIC_*` is public. The normalized tables use
RLS; `deriv_connections` is read-only to clients because Deriv token exchange belongs on
the trusted API.

## Fastify API

`apps/api` provides the trusted server for Deriv OAuth and server-side routes.

```bash
cd apps/api
cp .env.example .env
npm install
npm run dev
```

Required: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `TOKEN_ENCRYPTION_KEY` (32-byte hex).
Deriv OAuth settings are optional until you connect a real Deriv application. Tokens are
encrypted with AES-256-GCM and never returned to the app. See `docs/backend.md` and
`apps/api/.env.example`.

## Live MT5 Demo monitor

See [docs/mt5-live.md](docs/mt5-live.md) for the local bridge and MQL5 EA setup. The bridge
binds to `127.0.0.1`, accepts demo accounts only, and requires a random bearer token
printed on startup.

## Project structure

```text
web/                      React + Vite + TypeScript app (the deployed app)
  src/
    App.tsx               Route table
    screens/              Route screens
    components/           Shared UI, charts, toast
    core/
      engine/             Deterministic behavioural engine
      data/               Constitution defaults and rule metadata
      lib/                Supabase, backend sync, Deriv, MT5, validation, formatting
      store/              Zustand store + persistence + selectors
      replay.ts           Seeded replay fixtures
      simulator.ts        Seeded escalation/calm scenarios
      types.ts            Domain types
apps/api/                 Fastify API (auth, routes, Deriv OAuth)
.agents/skills/           Agent Skills, one per feature area
.specify/                 Spec Kit constitution, templates, scripts, workflows
supabase/migrations/      SQL schema (snapshot + normalized backend + OAuth/realtime)
scripts/                  MT5 bridge and Deriv config check
mt5/                      MQL5 read-only demo monitor
tests/                    Engine, replay, Deriv, MT5 and validation tests
docs/                     Architecture, backend, data model, demo notes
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
