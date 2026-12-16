---
name: behavioural-engine
description: Change PaceGuard's deterministic rules engine, rule thresholds, features, baselines, evidence, events or fingerprint. Use when editing backend/src/sdk/engine/index.ts or backend/src/sdk/types.ts, adding or fixing a rule, changing engine/feature/rule versions, or writing engine boundary tests in backend/tests/.
license: Proprietary
metadata:
  author: paceguard
  version: "1.0"
---

# Behavioural engine

The engine is the single place behaviour is decided. It is pure and deterministic: same
ordered trades + same Constitution + same engine version => identical features,
evaluations, evidence and fingerprint. No DOM, timers, randomness or network.

## Files

- `backend/src/sdk/engine/index.ts` — versions, `dayKey`, `computeBaseline`,
  `computeFeatures`, rule functions, `evaluateRules`, `summarize`, `analyze`, `helpers`.
- `backend/src/sdk/types.ts` — `Trade`, `Commitments`, `Rule`, `Evaluation`,
  `EvidenceItem`, `BehaviouralEvent`, `AnalysisResult`, `RuleType`, `RuleKind`.
- `backend/src/sdk/data/constitution.ts` — `CORE_COMMITMENT_TYPES`, `PATTERN_RULE_TYPES`,
  `DEFAULT_COMMITMENTS`, `buildRules`, `ruleMeta`.
- `backend/src/sdk/replay.ts` — `fingerprint`, replay fixtures.
- `backend/tests/engine.test.ts`, `backend/tests/patterns.test.ts`, `backend/tests/daily-loss.test.ts`,
  `backend/tests/rearming.test.ts`, `backend/tests/replay.test.ts`.
- `backend/src/sdk/lib/auditReport.ts` - broker audit report; `backend/src/sdk/lib/calibration.ts` -
  per-rule simulated-benchmark calibration shown on event detail.

## Versions (do not change without a reason)

- `ENGINE_VERSION = 'pg-engine-1.0.0'`
- `FEATURE_VERSION = 'feat-1.0.0'`
- `RULE_VERSION = 'rule-1.1.0'` (re-armed alerting: one event per clear-to-breached crossing)
- `DEFAULT_MIN_SAMPLE = 20`

Changing a rule's comparison is a behaviour change: bump the version that identifies it
and say so in the change description.

## The eleven rules

Seven commitments (kind `risk`, authored by the trader):

| Rule | Triggers when |
|---|---|
| `max_stake` | stake (or MT5 volume in lots) > `maxStake` |
| `daily_loss_limit` | day net (profile timezone) <= `-dailyLossLimit` |
| `trade_frequency` | trades last hour > `maxTradesPerHour` |
| `loss_streak_pause` | session loss streak >= `lossStreak` |
| `post_loss_stake_escalation` | post-loss stake ratio >= `stakeRatio` |
| `rapid_re_entry` | post-loss re-entry < `minReentrySeconds` |
| `extended_session` | session duration >= `maxSessionMinutes` |

Four automatic checks (never breaches): `pace_trend`, `stake_trend`,
`post_win_stake_escalation` (kind `trend`) and `steady_after_wins` (kind `positive`).
Only the seven commitments move `summary.behaviouralState`
(`stable | watch | elevated`).

## Adding or changing a rule

1. Write the test first in `backend/tests/` with both sides of the boundary: exactly at the limit
   holds, one step past trips. Pin the evidence values (observed, limit, window).
2. Implement the rule function beside the others; return the same evaluation shape
   (`status`, `severity`, `confidence`, `dataQuality`, `evidence[]`, `relatedTradeIds`).
3. Register it in `RULES` and `RULE_KIND`. Add its type to `RuleType` and its label to
   `RULE_LABEL` in `backend/src/sdk/lib/format.ts`.
4. Add it to `CORE_COMMITMENT_TYPES` or `PATTERN_RULE_TYPES` in
   `backend/src/sdk/data/constitution.ts` and to `buildRules`.
5. If it is a risk rule, confirm `summarize` counts it in `breachCount` and not in
   `trendCount`/`positiveCount`.

## Gotchas

- **A daily limit needs a day, and whose day is it.** Use `dayKey(iso, profile.timezone)`;
  never group by UTC date. 23:30 UTC is already the next morning in Kuala Lumpur. This is
  the case pinned in `backend/tests/daily-loss.test.ts`.
- **Eligible trades only.** Sort by `openedAt` and skip invalid/void outcomes before
  computing features.
- **Money stays decimal-safe.** Round for display with `round2`/`money` in
  `backend/src/sdk/lib/format.ts`; do not let raw floats decide a breach.
- **Trends are descriptive, not predictions.** Never phrase a trend as advice, emotion or
  a likely outcome.
- **Do not edit `backend/tests/replay.test.ts` expected values.** Trades 9, 11, 12 and 21 pin the
  stage demo.

## Verify

```bash
cd backend && npm test
cd backend && npm run typecheck
```

If the replay numbers moved, stop and explain what changed in the engine.
