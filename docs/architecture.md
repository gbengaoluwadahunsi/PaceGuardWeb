# PaceGuard Architecture

## Stack

- **React 19 + Vite 6 + TypeScript**
- **react-router-dom 7** for routes
- **Tailwind CSS 4** for styling
- **Zustand 5** for app state
- **localStorage** for local persistence (`web/src/core/lib/storage.ts`)
- **Supabase JS** for optional auth + snapshot sync + realtime
- **Fastify 5 + TypeScript** for the trusted API and Deriv OAuth (`apps/api`)
- **Node loopback bridge** for the read-only MT5 demo monitor (`scripts/mt5-bridge.mjs`)

## Layers

1. **UI (`web/src/screens/`, `web/src/components/`)** — renders state, collects user
   intent, never computes behavioural logic.
2. **Store (`web/src/core/store/useStore.ts`)** — single source of truth; persists the
   snapshot; coordinates actions and selectors.
3. **Engine (`web/src/core/engine/index.ts`)** — pure deterministic functions: normalise
   inputs, compute features and baselines, evaluate rules, emit evidence/events.
4. **Simulator / replay (`web/src/core/simulator.ts`, `web/src/core/replay.ts`)** — seeded
   trade generation and step-by-step replay for the demo scenarios.
5. **Sync (`web/src/core/lib/supabase.ts`, `backend.ts`, `storage.ts`)** — optional. If env
   vars are missing, the app stays local-only. When signed in, the store upserts a
   snapshot and incrementally mirrors normalized rows into Supabase.
6. **Realtime (`web/src/core/lib/realtime.ts`)** — subscribes to `paceguard_state` changes
   and falls back to 30-second polling.
7. **API (`apps/api`)** — Fastify service for verified server routes and Deriv OAuth/token
   exchange; service-role Supabase access stays server-side.
8. **MT5 bridge (`scripts/mt5-bridge.mjs`, `mt5/PaceGuardMonitor.mq5`)** — loopback-only
   Node service accepts authenticated demo snapshots and closed deals from a read-only
   MQL5 EA. The Vite dev server proxies browser polling to this bridge.
9. **Local alert service (`scripts/alert-service.ts`)** — optional loopback-only monitor
   and Web Push sender. It reads `DERIV_DEMO_TOKEN` from the server-side `.env`, polls the
   Deriv demo `profit_table` every 15s, normalises with the same helper as the app, runs
   the same deterministic engine, and pushes new risk events to the service worker. State
   (VAPID keys, subscriptions, delivered dedupe keys) lives in `.data/`. No hosted backend
   is required for the demo; production would add auth and per-user encrypted tokens in
   `apps/api`.
10. **Validation (`web/src/core/lib/validation.ts`, API Zod schemas)** — runtime validation
    at app and API boundaries.

## Data flow

```text
Simulator / Deriv Demo / MT5 local bridge
        ↓
  normalised Trade[]
        ↓
  Zustand store (localStorage [+ Supabase snapshot + normalized mirror])
        ↓
  deterministic engine.analyze()
        ↓
  baseline + features + evaluations + events
        ↓
  UI (Home, Activity, Event detail, Insights)
        ↓
  reflection / acknowledgement / voluntary pause
```

## Determinism

- Engine versions: `pg-engine-1.0.0`, `feat-1.0.0`, `rule-1.0.0`.
- No DOM/timers/network/randomness in engine code.
- Seeded simulator (`20261218`) produces stable scenarios.
- Events dedupe by `dedupeKey`.
- `fingerprint(result)` in `web/src/core/replay.ts` pins the analysis identity.

## Persistence model

- Local key: `paceguard:v1`.
- Snapshot contains profile, constitutions, trades, sessions, events, interventions,
  cooldowns, simulator metadata and analysis.
- When signed in and Supabase configured, the store upserts the snapshot to
  `paceguard_state` and mirrors locally.
- A debounced backend sync upserts normalized rows by stable local keys (accounts,
  constitutions/rules, sessions, trades, baselines, events, interventions, cooldowns,
  daily metrics, notifications) and writes append-only audit logs.
- Realtime applies remote snapshots only when their `updated_at` is newer; polling is the
  fallback.
- The local snapshot remains authoritative for the demo; normalized tables are a mirror for
  backend completeness and analytics. See `docs/backend.md`.

## Security / privacy

- Public anon key only in the browser; service-role key only in `apps/api`.
- `web/vite.config.ts` uses root `.env` via `envDir: '..'` and bundles both `VITE_*` and
  `EXPO_PUBLIC_*` prefixes, so anything with either prefix is public.
- RLS policies restrict `profiles`, `paceguard_state` and all normalized user-owned tables
  to `auth.uid()`.
- `deriv_connections` is read-only to clients; Deriv token exchange happens in `apps/api`
  with encrypted tokens (AES-256-GCM).
- No trade placement, no service-role key in the app, no hidden broker control.
- Simulated data labelled everywhere.

## Demo scope

The organizer walkthrough uses a labelled simulation of a Deriv-style demo, which Siow
explicitly approved. The web app also supports a read-only live sync for a Deriv **Demo**
Options account: it keeps a read-only connection open and polls the closed-trade
`profit_table` window, merging new closed trades. Server-side OAuth and normalised
ingestion in `apps/api` remain the production path. No live account is required for the
demo.
