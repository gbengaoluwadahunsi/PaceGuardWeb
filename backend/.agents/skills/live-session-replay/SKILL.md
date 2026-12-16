---
name: live-session-replay
description: Work on the seeded live session and Demo screen: replay frames, simulator scenarios, pause what-if, fingerprint and ordinary session replay. Use when editing frontend/src/screens/Demo.tsx, backend/src/sdk/replay.ts, backend/src/sdk/simulator.ts, or backend/tests/replay.test.ts, or when the stage walkthrough behaviour changes.
license: Proprietary
metadata:
  author: paceguard
  version: "1.0"
---

# Live session replay

The Demo screen streams a seeded session, one trade at a time, through the real engine.
The story must be deterministic: same fixture, same frames, same fingerprint.

## Files

- `frontend/src/screens/Demo.tsx` — start, stream, gauges, summary, what-if.
- `backend/src/sdk/replay.ts` — `REPLAY_BASE_TIME` (`2026-12-18T09:00:00Z`),
  `buildReplay`, `buildTradesReplay`, `fingerprint`, `pauseWhatIf`.
- `backend/src/sdk/simulator.ts` — `SEED = 20261218`, `generate`, `SCENARIOS`.
- `frontend/src/core/store/useStore.ts` — `runScenario`, session selectors.
- `backend/tests/replay.test.ts` — 8 assertions pinning the demo.

## Scenarios and pinned trades

- **Escalation** — 26 baseline + 21 session trades; triggers all seven commitments.
- **Calm** — 24 baseline + 14 current trades; 0 breaches.

`backend/tests/replay.test.ts` pins these exact events:

| Trade | Crossed | Session P/L |
|---|---|---|
| 9 | loss-streak pause | -$4.32 |
| 11 | trade frequency + post-loss escalation | -$7.62 |
| 12 | max stake + daily loss + rapid re-entry | -$10.22 |
| 21 | session duration | -$8.91 |

## Changing the replay

1. Change the fixture or frame logic, keep `REPLAY_BASE_TIME` and `SEED` stable unless the
   story intentionally changes.
2. Run `cd backend && npm test`. A failure in `backend/tests/replay.test.ts` means the engine behaviour moved.
   Report it; do not edit the expected numbers to make it pass.
3. Confirm `fingerprint` is stable across two runs (the test already asserts this).
4. If a trade is added or removed, update `backend/docs/demo-script.md` "What the live session
   proves" only after the test confirms the new truth.
5. Keep the "What if you'd paused at the first flag?" arithmetic on trades that happened.
   It is not a prediction.

## Gotchas

- Frames must be produced in opened-at order; sort before evaluating.
- Baseline trades are excluded from the current session but still feed the baseline.
- Sessions are derived from trade timestamps; a gap of `DERIV_SESSION_GAP_MS` (30 min)
  starts a new session in Deriv merge.
- The Demo screen must label simulated data as simulated.

## Verify

```bash
cd backend && npm test
cd backend && npm run typecheck
```
