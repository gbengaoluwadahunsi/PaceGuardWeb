---
name: trading-constitution
description: Work on the Trading Constitution feature: authoring commitments, versioning, draft-to-active activation, rule metadata and validation. Use when editing frontend/src/screens/Constitution.tsx, ConstitutionBuild.tsx, backend/src/sdk/data/constitution.ts, backend/src/sdk/lib/validation.ts or the activateConstitution store action.
license: Proprietary
metadata:
  author: paceguard
  version: "1.0"
---

# Trading Constitution

A Constitution is the trader's own written limit set, versioned over time. It is a record,
not a control: PaceGuard never enforces it on a broker.

## Files

- `frontend/src/screens/Constitution.tsx` — list/current Constitution.
- `frontend/src/screens/ConstitutionBuild.tsx` — author a draft.
- `backend/src/sdk/data/constitution.ts` — `DEFAULT_COMMITMENTS`, `buildRules`,
  `ruleMeta`, `TIMEZONES`, `CURRENCIES`, commitment/pattern type lists.
- `backend/src/sdk/lib/validation.ts` — Zod schemas at the form boundary.
- `frontend/src/core/store/useStore.ts` — `activateConstitution`, `getActiveConstitution`.

## The seven commitments

`maxStake`, `dailyLossLimit`, `maxTradesPerHour`, `lossStreak`, `stakeRatio`,
`minReentrySeconds`, `maxSessionMinutes`. Each rule stores a config object keyed by the
commitment it reads. The four automatic checks (`pace_trend`, `stake_trend`,
`post_win_stake_escalation`, `steady_after_wins`) are not commitments.

## Changing the authoring flow

1. Update `commitmentsSchema` and `constitutionDraftSchema` in `validation.ts` together
   with the form fields. Bound every number; reject nonsense before it reaches the store.
2. Keep `DEFAULT_COMMITMENTS` and `buildRules` in `backend/src/sdk/data/constitution.ts` as the single source.
3. On activation, archive the previously active Constitution and activate exactly one.
   Never mutate an activated version; create a new version instead.
4. Every rule keeps the values the engine expects; do not rename a config key without
   updating the rule function and its tests.
5. Add a Zod boundary test to `backend/tests/validation.test.ts` for new fields.

## Gotchas

- One active Constitution per user; activating a new one archives the previous version.
- A draft is not evidence: the engine evaluates against the active Constitution only.
- The UI copy is a prompt, not advice. Do not promise that a limit will be enforced.
- Persist version numbers; do not overwrite history to "fix" a value.

## Verify

```bash
cd backend && npm test
cd backend && npm run typecheck
```

For API route changes also run `cd backend && npm test && npm run typecheck`.
