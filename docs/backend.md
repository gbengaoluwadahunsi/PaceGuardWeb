# PaceGuard Backend

PaceGuard now has three backend layers:

1. **Supabase Auth + Postgres** — accounts, RLS, normalized data, snapshot sync.
2. **Fastify API (`apps/api`)** — trusted server for verified user routes, Constitution/activity/intervention APIs, and Deriv OAuth token exchange.
3. **Browser engine** — deterministic behavioural analysis and local-first persistence.

The web app still works without any backend configured (local mode). Supabase and the Fastify API are optional for the demo.

## Fastify API

Run locally:

```bash
cd apps/api
cp .env.example .env
npm install
npm run dev
```

Required env:

```text
SUPABASE_URL
SUPABASE_SERVICE_ROLE_KEY
TOKEN_ENCRYPTION_KEY   # 32-byte hex, e.g. openssl rand -hex 32
```

See `apps/api/.env.example` for Deriv OAuth settings.

### Routes

| Method + route | Purpose |
|---|---|
| `GET /health` | Liveness check |
| `GET /users/me` | Current profile |
| `PATCH /users/me` | Update display name/timezone |
| `GET /constitution/current` | Active Constitution + rules |
| `POST /constitution` | Create a draft Constitution |
| `POST /constitution/:id/activate` | Archive old active, activate target |
| `GET /activity` | Paginated normalized trades |
| `GET /behaviour/overview` | Latest baseline + recent events |
| `GET /behaviour/events` | Paginated events |
| `GET /behaviour/events/:id` | Event + related trades |
| `GET /interventions` | Paginated interventions |
| `POST /interventions/:id/acknowledge` | Record acknowledgement |
| `POST /interventions/:id/reflect` | Record reflection |
| `POST /interventions/cooldown` | Start voluntary cooldown |
| `GET /analytics/summary` | Last 30 days of daily metrics |
| `GET /integrations/deriv/status` | Connection status without secrets |
| `POST /integrations/deriv/connect` | Start Deriv OAuth (PKCE) |
| `GET /integrations/deriv/callback` | Exchange code server-side |
| `DELETE /integrations/deriv/connection` | Revoke/disconnect |

All user routes require `Authorization: Bearer <supabase-access-token>`. The API verifies the token with Supabase Auth and scopes queries by the verified user ID.

## Deriv OAuth/token exchange

Implemented:

- Authorization Code + PKCE.
- Short-lived OAuth state + verifier stored in `deriv_oauth_states` (server-only table).
- Token exchange performed server-side.
- Access/refresh tokens encrypted with AES-256-GCM using `TOKEN_ENCRYPTION_KEY`; tokens never returned to the app.
- `deriv_connections` stores encrypted token reference, expiry and status; clients can only read status via RLS.
- Disconnect clears the encrypted token and marks the connection revoked.

Deriv’s current OAuth endpoints, scopes and payload schemas must be verified in the official Deriv developer docs and set via env. The browser app has a read-only client-side live sync for a Deriv Demo Options account; server-side normalised ingestion remains a follow-up.

## Incremental sync

- The app upserts rows by stable local keys (`local_id`, `local_key`, or provider account key) instead of deleting/reinserting.
- Activity history is retained rather than replaced.
- Constitutions archive the prior active row before activating a new one.
- `daily_metrics` upserts by `(user_id, account_id, metric_date)`.
- Notifications upsert by `(user_id, local_id)`.
- Full deletion is explicit via `clearBackend` / “Delete all data”.

## Realtime + polling

- Signed-in clients subscribe to `paceguard_state` changes via Supabase Realtime (`0003_oauth_realtime.sql` adds it to the publication).
- A 30-second polling fallback covers environments where Realtime is unavailable.
- Remote snapshots are only applied when their `updated_at` is newer than the local snapshot.

## Notifications UI

- Behavioural events create local notifications.
- Home shows an unread bell with count.
- `/notifications` lists prompts, marks read, and links to the evidence screen.
- Notifications sync to the `notifications` table.

## Verification

The root Vitest suite (32 tests across 8 files) covers the engine, replay, Deriv merge and
stream parsing, MT5 parsing, patterns and validation. The API has its own Vitest suite.
There is no Maestro/E2E suite in the current web repo; verify the affected screen manually
in the browser with no console errors before calling a change complete.

## Still deferred

| Item | Reason |
|---|---|
| Deriv WebSocket trade ingestion | Production follow-up; not required because the organizer-approved demo uses labelled simulated Deriv-style activity |
| Durable queue/outbox | Demo volume does not justify it |
| Analytics UI beyond daily metrics | API returns summaries; charts not yet added |
| Production incremental event processor | Current mirror is client-driven |

## Apply migrations

```text
supabase/migrations/0001_init.sql
supabase/migrations/0002_backend.sql
supabase/migrations/0003_oauth_realtime.sql
supabase/migrations/0004_patterns.sql
```

## Security

- Anon key in the web client; service-role key only in the API.
- RLS on every user-owned table.
- Deriv tokens encrypted at rest; no tokens in logs, responses or client storage.
- `deriv_oauth_states` is server-only.
- Audit logs record connection, Constitution, acknowledgement, cooldown and export/delete actions.
