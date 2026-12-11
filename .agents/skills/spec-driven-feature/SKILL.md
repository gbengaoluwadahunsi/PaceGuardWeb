---
name: spec-driven-feature
description: Run PaceGuard's spec-driven loop (specify -> plan -> tasks -> implement) for any feature, and route to the right feature skill. Use when adding or changing a screen, engine rule, API route, Deriv or MT5 integration, Supabase sync, notification, or test. Also use when the user says "build a feature", "add a rule", "plan this change", or asks how the agent should work in this repo.
license: Proprietary
metadata:
  author: paceguard
  version: "1.0"
---

# Spec-driven feature work

PaceGuard is a read-only behavioural-intelligence app. The engine is deterministic and
pure; the UI never decides behaviour. Read `AGENTS.md` and
`.specify/memory/constitution.md` before planning anything.

## 1. Load context, then pick the feature skill

Read `AGENTS.md` for the non-negotiables and real paths. Then open the skill that matches
the change. Do not edit a feature without its skill loaded.

| If the change touches... | Load skill |
|---|---|
| Engine rules, features, baselines, evidence, fingerprint | `behavioural-engine` |
| Constitution authoring/versioning/activation | `trading-constitution` |
| Seeded replay, Demo screen, simulator | `live-session-replay` |
| Event detail, reflection, intervention, cooldown | `evidence-and-reflection` |
| Home, Activity, Insights, Trade detail | `analytics-and-dashboard` |
| Deriv Demo sync, OAuth, tokens | `deriv-demo-integration` |
| MT5 bridge, MQL5 EA, history import | `mt5-demo-bridge` |
| Supabase auth, snapshot, mirror, realtime, RLS | `supabase-sync` |
| Notifications and desktop alerts | `notifications-and-alerts` |
| Contrast, themes, labels, status colour | `accessibility-and-theme` |
| Fastify auth/routes/config/error handling | `trusted-api` |
| The Codex/Deriv stage demo | `demo-walkthrough` |

## 2. Specify

Use the Spec Kit templates in `.specify/templates/` (`spec-template.md`,
`plan-template.md`, `tasks-template.md`) or the `speckit-*` workflow in
`.specify/workflows/speckit/workflow.yml`. Write down:

- the observable behaviour, not the implementation;
- the rule/threshold or data shape involved, with exact numbers;
- the boundary cases (at the limit and one step past it);
- what must NOT change (read-only, no emotion inference, no real-money, no secrets).

Stop for review before planning if the spec is ambiguous or violates the constitution.

## 3. Plan

Name the files you will touch from `AGENTS.md`, the tests you will add, and the
verification commands. Prefer changing the engine over a screen when a rule is wrong.
If the change adds complexity, state which principle justifies it.

## 4. Tasks

Create a short checklist. Put the boundary test in the same task as the rule, not a
separate "later" task. Keep tasks small enough to review as one diff.

## 5. Implement

- Add or update the boundary test first or with the rule.
- Follow existing patterns in the neighbouring files; do not introduce a new library
  without checking `web/package.json` or `apps/api/package.json` first.
- Do not add comments unless they explain a non-obvious invariant.
- Never edit `tests/replay.test.ts` expected values to make a change pass.

## 6. Verify and report

Run from the repo root:

```bash
npm test
npm run typecheck
npm run build
npm run skills:validate
```

For `apps/api` changes, also run `npm test` and `npm run typecheck` inside `apps/api`.
If a screen changed, open the affected flow and confirm no console errors.

Report: what changed, the boundary test that pins it, the commands you ran, and anything
you deliberately did not touch.

## Gotchas

- `npm test` at the root does not cover `apps/api`.
- `tests/replay.test.ts` pins the live stage demo. A red replay is a finding, not an
  obstacle.
- Money is decimal-safe; never use raw float arithmetic for aggregation or display.
- Simulated data must stay labelled as simulated.
