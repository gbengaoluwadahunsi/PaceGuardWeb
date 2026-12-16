---
name: analytics-and-dashboard
description: Work on Home and the demo evidence UI: summaries, event cards, trade rows, empty states and formatting. Use when editing frontend/src/screens/Home.tsx, frontend/src/components/EventCard.tsx, TradeRow.tsx, charts.tsx, or backend/src/sdk/lib/format.ts.
license: Proprietary
metadata:
  author: paceguard
  version: "1.0"
---

# Analytics and dashboard

These screens read the analysis snapshot and show it. They must not compute behavioural
rules; if a number is wrong, fix the engine or the selector, not the screen.

## Files

- `frontend/src/screens/Home.tsx` - current state, quick actions, recent events, replay entry.
- `frontend/src/components/EventCard.tsx` - event summary card linking to `/event/:id`.
- `frontend/src/components/TradeRow.tsx` - read-only trade row.
- `frontend/src/components/charts.tsx` - `PausePath` counterfactual chart only.
- `frontend/src/core/store/useStore.ts` - `getSessionTrades`, `getLatestSessionId`,
  `getActiveConstitution`, derived sessions and analysis snapshot.
- `backend/src/sdk/lib/format.ts` - `money`, `round2`, date/time, labels and tones.

## Rules

1. Format money with `money`/`round2`; never hand-roll float display.
2. Distinguish risk breaches, trends and positives. Trends and positives are not breaches
   and must not change the behavioural state.
3. Empty states are normal, not errors: no trades, no baseline, poor data quality.
4. Charts are descriptive. No projection lines, no "likely next" framing, no advice.
5. Keep simulated data labelled wherever it appears.
6. Status uses a label plus colour, never colour alone.

## Changing a view

1. Check the data already exists in `AnalysisResult`/store selectors before adding a new
   query.
2. For API-backed views, validate query params with the existing `paginationSchema`
   (`limit` 1-100, `offset` >= 0).
3. Add an API test if you add or change a route; add a store/selector test if you change
   derived data.
4. Verify the screen at a narrow width and with an empty dataset.

## Gotchas

- Daily values are grouped by the profile timezone, not UTC.
- The local snapshot is authoritative in the demo (localStorage only).

## Verify

```bash
cd backend && npm test
cd backend && npm run typecheck
```
