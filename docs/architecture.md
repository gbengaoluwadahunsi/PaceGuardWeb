# PaceGuard Architecture

## Stack

- **Expo SDK 54 + React Native 0.81 + TypeScript**
- **Expo Router** for file-based navigation
- **Zustand** for app state
- **AsyncStorage** for local persistence
- **Supabase JS** for optional auth + snapshot sync + realtime
- **Fastify + TypeScript** for the trusted API and Deriv OAuth (`apps/api`)
- **react-native-svg** for charts

## Layers

1. **UI (`app/`, `src/components/`)** — renders state, collects user intent, never computes behavioural logic.
2. **Store (`src/store/useStore.ts`)** — single source of truth; persists snapshot; coordinates actions.
3. **Engine (`src/engine/index.ts`)** — pure deterministic functions: normalise inputs, compute features, evaluate rules, emit evidence/events.
4. **Simulator (`src/simulator.ts`)** — seeded trade generation for demo scenarios.
5. **Sync (`src/lib/supabase.ts`, `src/lib/backend.ts`)** — optional. If env vars are missing, the app stays local-only. When signed in, the store upserts a snapshot and incrementally mirrors normalized rows into Supabase.
6. **Realtime (`src/lib/realtime.ts`)** — subscribes to `paceguard_state` changes and falls back to 30-second polling.
7. **API (`apps/api`)** — Fastify service for verified server routes and Deriv OAuth/token exchange; service-role Supabase access stays server-side.
8. **Validation (`src/lib/validation.ts`, API Zod schemas)** — runtime validation at app and API boundaries.

## Data flow

```text
Simulator / future Deriv adapter
        ↓
  normalised Trade[]
        ↓
  Zustand store (persist AsyncStorage [+ Supabase snapshot + normalized mirror])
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
- No DOM/timers/network in engine.
- Seeded simulator (`20261218`) produces stable scenarios.
- Events dedupe by `dedupeKey`.

## Persistence model

- Local key: `paceguard:v1`.
- Snapshot contains profile, constitutions, trades, sessions, events, interventions, cooldowns, simulator metadata, analysis.
- When signed in and Supabase configured, store upserts snapshot to `paceguard_state` and mirrors locally.
- A debounced backend sync upserts normalized rows by stable local keys (accounts, constitutions/rules, sessions, trades, baselines, events, interventions, cooldowns, daily metrics, notifications) and writes append-only audit logs. Activity history is retained.
- Realtime applies remote snapshots only when their `updated_at` is newer; polling is the fallback.
- The local snapshot remains authoritative for the demo; normalized tables are a mirror for backend completeness and analytics. See `docs/backend.md`.

## Security / privacy

- Public anon key only in client.
- RLS policies restrict `profiles`, `paceguard_state` and all normalized user-owned tables to `auth.uid()`.
- `deriv_connections` is read-only to clients; Deriv token exchange happens in `apps/api` with encrypted tokens.
- No trade placement, no service-role key in the app, no hidden broker control.
- Simulated data labelled everywhere.

## Demo scope

The organizer walkthrough uses a labelled simulation of a Deriv-style demo, which Siow explicitly approved. The web app also supports a read-only live sync for a Deriv **Demo** Options account: it keeps the OTP WebSocket open and polls the closed-trade `profit_table` window, merging new closed trades. Server-side OAuth and normalised ingestion in `apps/api` remain the production path. No live account is required for the demo.