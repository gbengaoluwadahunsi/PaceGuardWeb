# PaceGuard

PaceGuard is a behavioural-intelligence demo for self-directed trading. The current browser app lives in `web/` (Vite + React); the older React Native + Expo app lives at the repo root. It helps a user write a **Trading Constitution**, observe their own trading activity, compare that activity with personal commitments, and reflect on evidence — without placing, blocking, or recommending trades.

Built for the **Codex Malaysia** demo at Deriv HQ on **18 December 2026**.

## What this build does

- **Trading Constitution** — versioned pre-session commitments (max stake, daily loss limit, trade frequency, loss-streak pause, post-loss stake escalation, rapid re-entry, session duration).
- **Live session replay** — the seeded session streams in trade by trade through the real engine; gauges fill toward the trader's limits and each commitment flips at the trade that crosses it (`app/demo.tsx`, `src/replay.ts`).
- **Simulated Deriv activity** — seeded escalation and calm scenarios that run through the same ingestion, normalisation and engine path.
- **Deterministic behavioural engine** — same ordered input + engine version => same features, evaluations, evidence.
- **Evidence-first insights** — every event shows metric, observed value, comparison value, confidence, data quality and comparison window.
- **Trends and win patterns** — pace/stake trends, post-win stake escalation, and a positive “steady after wins” consistency pattern. Trends and positives never count as breaches.
- **Voluntary pause** — optional cooldown; never a trading block.
- **Local-first persistence** — Zustand + AsyncStorage by default.
- **Optional Supabase sync** — email/password auth, `paceguard_state` snapshot, and a normalized backend mirror (accounts, constitutions/rules, sessions, trades, baselines, events, interventions, cooldowns, daily metrics, audit logs) when env vars are configured.
- **Fastify API** — trusted server for verified user routes, Constitution/activity/intervention APIs, and Deriv OAuth token exchange (`apps/api`).
- **Realtime + polling** — signed-in snapshots update across devices; a 30-second polling fallback covers Realtime gaps.
- **Notifications** — behavioural-event notifications, unread bell, and a notifications screen.
- **Runtime validation** — Zod validation in the app and API.
- **Maestro E2E** — onboarding, Constitution, escalation/evidence, notifications and cooldown flows.

## What this build does not do

- It does **not** place, block, or recommend trades.
- It does **not** infer emotion, diagnose a condition, or predict outcomes.
- The stage walkthrough uses a labelled simulation. When a Deriv **Demo** Options account is connected, the browser holds a read-only WebSocket open and refreshes the **closed-trade window** every 20 seconds (and on new transactions), merging newly closed trades into the session. Real-money accounts are rejected; MT5 demo accounts use the history-report import. It still never places, blocks, or recommends trades.
- It does **not** present simulated data as real; simulated trades are labelled.

## Quick start

```bash
npm install
npx expo start
```

Then open in Expo Go, iOS Simulator, or Android Emulator.

> The project includes `.npmrc` pointing at `https://registry.npmjs.org/`. If install fails, confirm `npm config get registry` is not set to `https://npmjs.org`.

## Preview build (Android APK)

Built with EAS Build (`preview` profile):

- Install on Android: https://expo.dev/accounts/pollecode/projects/paceguard/builds/64b2fd07-7de0-4799-ab77-e7eb684f5102
- Local artifact: `dist/PaceGuard-preview.apk` (71 MB, gitignored)
- Walkthrough video: `dist/PaceGuard-walkthrough.mp4` (25s, silent web capture)
- Screenshots: `dist/PaceGuard-walkthrough-title.png`, `dist/PaceGuard-walkthrough-demo.png`, `dist/PaceGuard-walkthrough-breach.png`
- Includes Supabase sync, realtime, notifications and normalized backend mirror (local mode when no env vars are set); the Fastify API runs separately

Rebuild:

```bash
npx eas-cli build -p android --profile preview
```

The preview APK is self-contained: it ships with a labelled simulation of a Deriv-style demo session (not connected to a Deriv account), so the risk-limit walkthrough needs no live account, Supabase project, or deployed API. Supabase sync and the Fastify API are optional production layers. iOS has not been built yet; that requires Apple credentials.

## Scripts

| Command | Purpose |
|---|---|
| `npm start` | Start Expo dev server |
| `npm run android` | Start on Android |
| `npm run ios` | Start on iOS |
| `npm run web` | Start Expo web target |
| `npm run typecheck` | TypeScript check |
| `npm test` | Vitest (engine, validation, API crypto/routes) |
| `npm run e2e` | Maestro flows (requires Maestro + emulator/device) |

API:

```bash
cd apps/api
npm install
npm run typecheck
npm test
npm run dev
```

## Environment / Supabase (optional)

PaceGuard works fully in local mode without Supabase. To enable accounts and snapshot sync:

1. Create a Supabase project.
2. Copy `.env.example` to `.env` and fill:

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

4. Restart Expo.

The app uses only the public anon key. Do **not** put a service-role key in the mobile client. The normalized tables use RLS; `deriv_connections` is read-only to clients because Deriv token exchange belongs on the trusted API.

## Fastify API

`apps/api` provides the trusted server for Deriv OAuth and server-side routes.

```bash
cd apps/api
cp .env.example .env
npm install
npm run dev
```

Required: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `TOKEN_ENCRYPTION_KEY` (32-byte hex). Deriv OAuth settings are optional until you connect a real Deriv application. Tokens are encrypted with AES-256-GCM and never returned to the app. See `docs/backend.md` and `apps/api/.env.example`.

## Project structure

```text
app/                      Expo Router screens
  (tabs)/                 Home, Constitution, Activity, Insights, Profile
  constitution/build.tsx  Constitution builder
  event/[id].tsx          Behavioural event evidence
  trade/[id].tsx          Trade detail
  onboarding.tsx          Consent + setup
  auth.tsx                Optional Supabase auth
  connect.tsx             Demo scenario / planned Deriv connection
  cooldown.tsx            Voluntary pause
  notifications.tsx       Behavioural notifications
apps/api/               Fastify API (auth, routes, Deriv OAuth)
.maestro/               Maestro E2E flows
src/
  components/             Shared UI, charts, sheets
  data/                   Constitution defaults and rule metadata
  engine/                 Deterministic behavioural engine
  lib/                    Supabase client, backend sync, validation, formatting
  store/                  Zustand store + persistence + selectors
  simulator.ts            Seeded escalation/calm scenarios
  theme.ts                Design tokens
  types.ts                Domain types
supabase/migrations/      SQL schema (snapshot + normalized backend + OAuth/realtime)
docs/                     Architecture, backend, data model, demo notes
tests/                    Engine and validation tests
assets/                   App icons/splash
```

## Demo scenarios

- **Baseline session** — calm pacing; no commitments triggered.
- **Post-loss escalation** — 26 baseline trades + 21 session trades; triggers all 7 commitments. Seed: `20261218`.

Both are labelled **Simulated data** in the UI.

## Safety & product boundaries

PaceGuard is behavioural observation, not financial or medical advice. It describes observable behaviour and uncertainty. It does not infer emotion, diagnose conditions, predict outcomes, or control trading.

## Author

Gbenga Oluwadahunsi — [github.com/thebaggieboy](https://github.com/thebaggieboy)
