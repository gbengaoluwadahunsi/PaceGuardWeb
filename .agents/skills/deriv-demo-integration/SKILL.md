---
name: deriv-demo-integration
description: Work on Deriv Demo integration: browser read-only sync, closed-trade merge, OAuth PKCE, token encryption and connection status. Use when editing web/src/core/lib/deriv.ts, derivMerge.ts, Connect.tsx, Auth.tsx, apps/api/src/deriv.ts, crypto.ts, config.ts, or the deriv migrations and routes.
license: Proprietary
metadata:
  author: paceguard
  version: "1.0"
---

# Deriv Demo integration

Deriv integration is read-only and demo-only. The product never places, blocks, delays or
recommends a trade, and real-money accounts are rejected. Simulated activity stays
labelled.

## Files

- `web/src/core/lib/deriv.ts` — `saveDerivToken`, `loadDerivToken`,
  `loadDerivCredentials`, `clearDerivToken`, `fetchDerivDemoTrades`,
  `startDerivDemoStream`.
- `web/src/core/lib/derivMerge.ts` — `mergeDerivTrades`, `DERIV_SESSION_GAP_MS` (30 min).
- `web/src/screens/Connect.tsx`, `Auth.tsx` — connect/disconnect UI and status.
- `web/src/core/store/useStore.ts` — `loadDerivTrades`, `ingestDerivTrades`,
  `startDerivLive`, `stopDerivLive`, `disconnectDeriv`.
- `apps/api/src/deriv.ts` — `createDerivAuth` (PKCE), `consumeDerivState`,
  `exchangeDerivCode`, `encryptDerivTokens`, `revokeDerivToken`.
- `apps/api/src/crypto.ts` — AES-256-GCM `encryptSecret`/`decryptSecret`.
- `apps/api/src/config.ts` — `SUPABASE_*`, `TOKEN_ENCRYPTION_KEY`, `DERIV_*`.
- `apps/api/src/app.ts` — `/integrations/deriv/status|connect|callback|connection`.
- `supabase/migrations/0003_oauth_realtime.sql` — `deriv_connections`,
  `deriv_oauth_states`.
- `tests/deriv-merge.test.ts`, `tests/deriv-stream.test.ts`.

## Invariants

1. Demo only. Reject any account that is not a demo; never accept real-money credentials.
2. Tokens are exchanged and encrypted server-side (`apps/api`). Never return a token to
   the browser, never log it, never store plaintext.
3. OAuth state is single-use and expires (10 minutes); consume it before exchanging code.
4. Poll only **closed** trades and merge them; never simulate execution.
5. Keep the session boundary at 30 minutes without a trade so one long day is not treated
   as one session.

## Changing the integration

1. Keep the browser path and the API path separate. The stage demo can run without the
   API; server-side OAuth is the production path.
2. If the Deriv payload changes, update `fetchDerivDemoTrades`/merge parsing and the
   fixtures in `tests/deriv-merge.test.ts` and `tests/deriv-stream.test.ts`.
3. Preserve dedupe by provider contract id; a re-poll must not duplicate trades.
4. Add a test for any new field or rejection rule (especially demo-only checks).
5. Update `docs/backend.md` and `docs/architecture.md` when the flow changes.

## Gotchas

- `TOKEN_ENCRYPTION_KEY` is a 32-byte hex string; the app fails closed if it is missing.
- `deriv_oauth_states` has no client policies; service-role only.
- `deriv_connections` is read-only to clients.
- Never describe a synced demo trade as live trading.

## Verify

```bash
npm test
npm run typecheck
cd apps/api; npm test; npm run typecheck
```
