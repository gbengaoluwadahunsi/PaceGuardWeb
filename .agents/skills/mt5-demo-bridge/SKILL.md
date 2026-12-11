---
name: mt5-demo-bridge
description: Work on the read-only MT5 demo monitor: history parsing, loopback bridge, MQL5 EA and browser polling. Use when editing web/src/core/lib/mt5.ts, mt5Bridge.ts, Connect.tsx, scripts/mt5-bridge.mjs, mt5/PaceGuardMonitor.mq5, docs/mt5-live.md, or tests/mt5.test.ts.
license: Proprietary
metadata:
  author: paceguard
  version: "1.0"
---

# MT5 demo bridge

An MQL5 EA on a Deriv MT5 **Demo** terminal posts snapshots and closed positions to a
loopback-only Node bridge; the browser polls the bridge through the Vite dev proxy. The
engine evaluates closed positions only, through the same normalised trade path.

## Files

- `web/src/core/lib/mt5.ts` — `parseMt5History` (history report import).
- `web/src/core/lib/mt5Bridge.ts` — `readMt5Bridge`, `startMt5BridgeStream`,
  `stopMt5BridgeStream`, `isMt5BridgeStreamActive`.
- `web/src/screens/Connect.tsx` — live status, equity and open positions.
- `scripts/mt5-bridge.mjs` — `127.0.0.1:4017` by default, bearer token, demo-only
  validation, 256 KB body cap, allowed dev origins.
- `mt5/PaceGuardMonitor.mq5` — read-only EA.
- `docs/mt5-live.md` — setup.
- `tests/mt5.test.ts` — parsing and unit conversion.

## Invariants

1. Bind to `127.0.0.1` only. Never expose the bridge on a network interface.
2. Require the bearer token printed at start; compare in constant time.
3. Demo accounts only: reject `is_demo !== true` and invalid account/currency metadata.
4. Read-only: no order placement, modification or closing from PaceGuard.
5. Convert volume to stake consistently (`contractSize`) and pin the conversion in
   `tests/mt5.test.ts`. Do not mix lots and currency amounts.

## Changing the bridge

1. Update the EA and the bridge together; they share the payload shape.
2. Validate every new field at the bridge boundary before it reaches the browser.
3. Keep the polling proxy in `web/vite.config.ts` working for `localhost:5173` only.
4. Add a parser/unit test for any new column, sign convention or contract size.
5. Update `docs/mt5-live.md` with any setup change.

## Gotchas

- MT5 reports volume in lots; the engine compares stake. The conversion is the common bug.
- Closed positions are the evaluated unit; open positions are informational only.
- History-report import is a separate path from the live bridge; keep both working.
- Never treat an MT5 demo snapshot as a real-money account.

## Verify

```bash
npm test
npm run typecheck
npm run mt5:bridge
```

With the EA running in a Deriv MT5 Demo terminal, confirm Connect shows status and closed
trades appear without console errors.
