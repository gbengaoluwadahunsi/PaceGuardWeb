---
name: evidence-and-reflection
description: Work on behavioural evidence, event detail, calibration transparency and the broker audit export. Use when editing frontend/src/screens/EventDetail.tsx, frontend/src/components/EventCard.tsx, backend/src/sdk/lib/calibration.ts, backend/src/sdk/lib/auditReport.ts, or the backend/research/ exposure.
license: Proprietary
metadata:
  author: paceguard
  version: "1.0"
---

# Evidence and reflection

Every signal must trace to observable events, a named rule, a versioned threshold and a
comparison window. The demo shows evidence and calibration; it never blocks, places or
recommends a trade.

## Files

- `frontend/src/screens/EventDetail.tsx` - evidence, comparison window, calibration note,
  suggested reflection, related trades.
- `frontend/src/components/EventCard.tsx` - event summary card.
- `backend/src/sdk/lib/calibration.ts` - per-rule calibration from the SIMULATED benchmark.
- `backend/src/sdk/lib/auditReport.ts` - versioned broker/regulator JSON + evidence CSV with a
  SHA-256 integrity digest.
- `backend/src/sdk/lib/auditPdf.ts` - readable PDF rendering of the sealed audit report
  (pure ASCII PDF writer, no external dependency).
- `frontend/src/core/store/useStore.ts` - local event merge (`dedupeKey` anchored per breach
  episode) and snapshot selectors.

## Evidence contract

An `EvidenceItem` has `metric`, `observedValue`, `comparisonValue`, `unit`, `explanation`
and optional `sampleCount`. Every triggered rule emits at least one item; never show a
flag without its numbers.

## Changing the flow

1. Preserve `relatedTradeIds` so the detail view can show the exact trades.
2. Keep rule/engine versions on every evaluation, event and audit report.
3. Calibration numbers are simulated-benchmark context; label them SIMULATED and never
   present them as predictions for a user's account.
4. The broker audit export must stay deterministic for the same state and generatedAt
   (canonical JSON + SHA-256), and must keep simulated/Demo labels explicit.
5. Re-armed alerting is pinned by `backend/tests/rearming.test.ts`; do not change expected replay
   numbers in `backend/tests/replay.test.ts`.

## Tone rules

- Describe observable behaviour; never infer emotion, diagnose, shame, or predict.
- No urgency, streaks for engagement, or loss-aversion framing.
- Colour never carries status alone; pair it with a label.

## Verify

```bash
cd backend && npm test
cd backend && npm run typecheck
```

