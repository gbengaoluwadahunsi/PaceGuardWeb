---
name: trusted-api
description: Work on the Fastify trusted API: auth, routes, Zod validation, error handling, rate limits, config and crypto helpers. Use when editing apps/api/src/app.ts, server.ts, auth.ts, config.ts, crypto.ts, supabase.ts, rules.ts, .env.example, or the API tests.
license: Proprietary
metadata:
  author: paceguard
  version: "1.0"
---

# Trusted API (`apps/api`)

The API holds server secrets and the service-role Supabase client. It must never leak a
token, a service-role key, or internal error details to the browser.

## Files

- `apps/api/src/server.ts` — boot and graceful shutdown.
- `apps/api/src/app.ts` — `buildApp`, plugins, routes, schemas, error handler.
- `apps/api/src/auth.ts` — `requireUser` verifies a Supabase Bearer token.
- `apps/api/src/config.ts` — env parsing; required vars fail fast.
- `apps/api/src/supabase.ts` — service-role admin client.
- `apps/api/src/crypto.ts` — AES-256-GCM `encryptSecret`/`decryptSecret`.
- `apps/api/src/rules.ts` — server-side commitments and `buildRules`.
- `apps/api/src/*.test.ts` — health and crypto tests.

## Route pattern

1. Every user route uses `{ preHandler: requireUser }` and scopes queries by
   `request.userId`.
2. Validate `request.body`/`request.query` with Zod before touching the database.
3. Return `{ error }` with an appropriate status; use `dbFail` for database errors so the
   raw error is logged, not returned.
4. Write an `audit_logs` row for state-changing actions (activate, connect, revoke,
   acknowledge, reflect, cooldown, delete).
5. Keep the global rate limit (120/minute) and body limit in place unless the task
   justifies changing them.

## Invariants

- Service-role key and Deriv tokens never leave the server.
- `deriv_oauth_states` and `deriv_connections` writes happen here, not in the browser.
- CORS is currently `origin: true` for the demo; do not widen it silently.
- A 500 response says "Internal server error"; details go to the log.

## Commands

`apps/api` is excluded from the root Vitest config. Run its own suite:

```bash
cd apps/api
npm test
npm run typecheck
npm run build
npm run dev
```

## Gotchas

- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` are required at boot; a missing var throws.
- `TOKEN_ENCRYPTION_KEY` must be 32 bytes of hex or crypto throws.
- The root `.env` is for the web app; the API reads `apps/api/.env`.
- Do not add a route that returns Deriv tokens to the client.
