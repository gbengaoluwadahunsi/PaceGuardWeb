<!--
Sync Impact Report
- Version change: 2.0.0 → 2.1.0
- Modified principles: I. Mobile-First, Local-First now permits an optional trusted API
- Added sections: Fastify API, Deriv OAuth token handling, realtime sync, Maestro E2E
- Removed sections: none
- Templates requiring updates: none (plan/spec/tasks templates remain compatible)
- Follow-up TODOs: confirm current Deriv API schemas before live trade ingestion
-->

# PaceGuard Constitution

## Core Principles

### I. Mobile-First, Local-First
The demonstrator MUST be a React Native + Expo (TypeScript) mobile app. The core
behavioural loop MUST work without a backend: local persistence is the default and the
simulator must run entirely on-device. Supabase is permitted as an optional auth,
snapshot-sync, normalized-data and realtime layer. A trusted Fastify API is permitted for
server-side routes and provider OAuth/token exchange; it MUST NOT be required for the demo
flow. Live broker integrations MUST be optional, read-only where possible, and clearly
separated from the core behavioural loop.

### II. Determinism and Testability
The behavioural engine MUST be deterministic and pure: the same ordered input events and
engine version MUST produce the same features, evaluations and evidence. Engine code MUST
NOT depend on the UI, the DOM, timers or network access, so it can be unit tested in
isolation.

### III. Evidence Before Interpretation
Every behavioural signal MUST be traceable to observable events, a named rule, a versioned
threshold and a comparison window. The product describes observable behaviour and its
uncertainty. It MUST NOT infer emotion, diagnose a clinical condition, predict a loss, or
claim to measure brain activity.

### IV. User Agency
PaceGuard surfaces evidence and offers reflection and voluntary pauses. It MUST NOT place,
block, or recommend trades, and MUST NOT use shame, urgency, loss aversion or manipulative
streak mechanics to drive engagement.

### V. Accessibility and Performance
Screens MUST use accessible labels/roles where needed, provide sufficient touch targets, be
usable with screen readers, and meet WCAG 2.1 AA colour contrast (including on the dark
theme). The app MUST remain responsive at common mobile widths and avoid unnecessary
rendering or large bundle bloat.

## Technical Constraints

- Stack: Expo + React Native + TypeScript. Navigation via Expo Router.
- State: Zustand with local AsyncStorage persistence; Supabase snapshot sync is optional.
- Trusted API: Fastify + TypeScript under `apps/api`, using the Supabase service-role key
  only server-side.
- No secrets or service-role keys in source or client bundles; only public Supabase anon
  key and project URL via `EXPO_PUBLIC_*` env vars.
- Deriv tokens MUST be exchanged server-side and encrypted at rest with a dedicated key;
  tokens MUST NOT be returned to the client or written to logs.
- Supabase RLS MUST cover every user-owned table; audit logs MUST be append-only.
- Financial values are handled as decimal-safe numbers/strings; never rely on raw float
  arithmetic for money display.
- Simulated data MUST be labelled as simulated everywhere it appears.
- Live Deriv trade ingestion is planned, not claimed, until verified against current API
  schemas.

## Design Tooling

- The visual direction is a calm, editorial dark forest-green system with olive and gold
  accents. Status is never conveyed by colour alone.

## Development Workflow

- Each feature starts with a spec, then a plan, then tasks.
- Keep commits small and descriptive.
- A change is complete only when it satisfies the principles above and has been checked on
  iOS/Android simulator or device where possible, with no console/runtime errors in the
  affected flow.

## Governance

This constitution supersedes other project practices. Amendments require updating this
file, bumping the version (MAJOR for removed/redefined principles, MINOR for additions,
PATCH for clarifications), and noting the change in the Sync Impact Report. All specs and
plans MUST be checked against these principles; any added complexity MUST be justified.

**Version**: 2.1.0 | **Ratified**: 2026-11-26 | **Last Amended**: 2026-11-26
