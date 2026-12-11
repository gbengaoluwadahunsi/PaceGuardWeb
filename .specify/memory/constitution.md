<!--
Sync Impact Report
- Version change: 2.1.0 → 3.0.0
- Modified principles: I. Mobile-First, Local-First → I. Browser-First, Local-First.
  The shipped demonstrator is now a React + Vite web app under `web/`; the original
  React Native + Expo plan is superseded. Local-first, optional backend, and read-only
  integrations are unchanged.
- Modified sections: Technical Constraints (stack, state/storage, environment prefixes,
  removed the Maestro E2E claim; the current repo has no Maestro flows).
- Added sections: Agent Skills (`.agents/skills/`) as the spec-driven delivery surface.
- Removed sections: none
- Templates requiring updates: none (plan/spec/tasks templates remain compatible)
- Follow-up TODOs: confirm current Deriv API schemas before live trade ingestion
-->

# PaceGuard Constitution

## Core Principles

### I. Browser-First, Local-First
The demonstrator MUST be a React + Vite + TypeScript web app under `web/`. The core
behavioural loop MUST work without a backend: local persistence is the default and the
simulator must run entirely in the browser. Supabase is permitted as an optional auth,
snapshot-sync, normalized-data and realtime layer. A trusted Fastify API is permitted for
server-side routes and provider OAuth/token exchange; it MUST NOT be required for the demo
flow. Live broker integrations MUST be optional, read-only where possible, and clearly
separated from the core behavioural loop. The original React Native + Expo plan is
superseded by this principle.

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

- Stack: React 19 + Vite 6 + TypeScript. Navigation via react-router-dom.
- State: Zustand with `localStorage` persistence; Supabase snapshot sync is optional.
- Trusted API: Fastify + TypeScript under `apps/api`, using the Supabase service-role key
  only server-side.
- No secrets or service-role keys in source or client bundles; only public Supabase anon
  key and project URL via `VITE_*` (or legacy `EXPO_PUBLIC_*`) env vars.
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

## Agent Skills

- `.agents/skills/<feature>/SKILL.md` is the delivery surface for every feature. Each
  skill MUST name its real paths, its boundary tests and its verification commands.
- `spec-driven-feature` is the entry point: specify → plan → tasks → implement, with a
  review gate at each transition and a constitution check before implementation.
- Skills MUST NOT weaken these principles. If a skill and this constitution disagree, the
  constitution wins and the skill is wrong.
- Validate skill metadata with `npm run skills:validate` before committing.

## Development Workflow

- Each feature starts with a spec, then a plan, then tasks. Use `.specify/` and the
  `spec-driven-feature` skill.
- Keep commits small and descriptive.
- A change is complete only when it satisfies the principles above, `npm test` and
  `npm run typecheck` pass, and the affected flow has no console errors in the browser.

## Governance

This constitution supersedes other project practices. Amendments require updating this
file, bumping the version (MAJOR for removed/redefined principles, MINOR for additions,
PATCH for clarifications), and noting the change in the Sync Impact Report. All specs and
plans MUST be checked against these principles; any added complexity MUST be justified.

**Version**: 3.0.0 | **Ratified**: 2026-11-26 | **Last Amended**: 2026-12-11
