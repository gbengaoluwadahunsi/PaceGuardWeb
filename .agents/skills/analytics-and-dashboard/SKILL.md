---
name: analytics-and-dashboard
description: Work on Home, Activity, Insights and Trade detail: summaries, charts, daily metrics, trade rows, empty states and formatting. Use when editing web/src/screens/Home.tsx, Activity.tsx, Insights.tsx, TradeDetail.tsx, web/src/components/charts.tsx, TradeRow.tsx, or the apps/api activity/analytics/behaviour read routes.
license: Proprietary
metadata:
  author: paceguard
  version: "1.0"
---

# Analytics and dashboard

These screens read the analysis snapshot and show it. They must not compute behavioural
rules; if a number is wrong, fix the engine or the selector, not the screen.

## Files

- `web/src/screens/Home.tsx` — current state, unread bell, quick actions.
- `web/src/screens/Activity.tsx` — trade history.
- `web/src/screens/Insights.tsx` — trends, patterns, summaries.
- `web/src/screens/TradeDetail.tsx` — one trade and its events.
- `web/src/components/charts.tsx`, `TradeRow.tsx`.
- `web/src/core/store/useStore.ts` — `getSessionTrades`, `getEventsForTrade`,
  `getLatestSessionId`, `getActiveConstitution`, `getActiveCooldown`.
- `web/src/core/lib/format.ts` — `money`, `round2`, date/time, labels and tones.
- `apps/api/src/app.ts` — `GET /activity`, `GET /behaviour/overview`,
  `GET /analytics/summary` (30-day daily metrics).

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
- `daily_metrics` covers 30 days in the API summary; the local snapshot may be fresher.
- The local snapshot is authoritative in the demo; the normalized mirror is backend
  completeness.

## Verify

```bash
npm test
npm run typecheck
```
