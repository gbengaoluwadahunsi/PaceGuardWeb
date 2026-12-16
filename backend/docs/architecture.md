# PaceGuard Architecture

## Stack

- **React 19 + Vite 6 + TypeScript**
- **react-router-dom 7** for routes
- **Tailwind CSS 4** for styling
- **Zustand 5** for app state
- **localStorage** for local persistence (`frontend/src/core/lib/storage.ts`)
- **Fastify 5 + TypeScript** for the minimal health API and commitment parser module (`backend`)

## Layers

1. **UI (`frontend/src/screens/`, `frontend/src/components/`)** — renders state, collects user
   intent, never computes behavioural logic.
2. **Store (`frontend/src/core/store/useStore.ts`)** — single source of truth; persists the
   snapshot; coordinates actions and selectors.
3. **Engine (`backend/src/sdk/engine/index.ts`)** — pure deterministic functions: normalise
   inputs, compute features and baselines, evaluate rules, emit evidence/events.
4. **Simulator / replay (`backend/src/sdk/simulator.ts`, `backend/src/sdk/replay.ts`)** — seeded
   trade generation and step-by-step replay for the demo scenarios.
5. **Storage (`frontend/src/core/lib/storage.ts`)** - browser localStorage snapshot (key `paceguard:v1`); the web demo is local-only.
6. **API (`backend`)** - minimal Fastify health server plus the pure commitment parser module.
8. **Validation (`backend/src/sdk/lib/validation.ts`, API Zod schemas)** — runtime validation
    at app and API boundaries.

## Data flow

```text
Seeded simulator (synthetic data only)
        ↓
  normalised Trade[]
        ↓
  Zustand store (localStorage only)
        ↓
  deterministic engine.analyze()
        ↓
  baseline + features + evaluations + events
        ↓
  UI (Home, Demo replay, Constitution, Event detail, Why, Profile)
        ↓
  evidence calibration / broker audit export (JSON + CSV)
```

## Determinism

- Engine versions: `pg-engine-1.0.0`, `feat-1.0.0`, `rule-1.1.0`.
- Alerting re-arms: `dedupeKey` anchors each event to the trade that began its current breach episode.
- No DOM/timers/network/randomness in engine code.
- Seeded simulator (`20261218`) produces stable scenarios.
- Events dedupe by `dedupeKey`; a commitment that clears and crosses again gets a new anchor and a new event.
- Broker audit report (`backend/src/sdk/lib/auditReport.ts`) exports versioned JSON + evidence CSV sealed with SHA-256.
- `fingerprint(result)` in `backend/src/sdk/replay.ts` pins the analysis identity.

## Persistence model

- Local key: `paceguard:v1`.
- Snapshot contains profile, constitutions, trades, sessions, events, interventions,
  cooldowns, simulator metadata and analysis.

## Security / privacy

- `frontend/vite.config.ts` uses root `.env` via `envDir: '..'` and bundles both `VITE_*` and
  `EXPO_PUBLIC_*` prefixes, so anything with either prefix is public.
- No trade placement, no service-role key in the app, no hidden broker control.
- Simulated data labelled everywhere.

## Demo scope

The organizer walkthrough uses a labelled simulation of a Deriv-style demo, which Siow
explicitly approved. The web demo uses synthetic data only and does not connect a live
broker account.
