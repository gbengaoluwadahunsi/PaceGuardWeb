---
name: supabase-sync
description: Work on Supabase auth, snapshot sync, normalized mirror, realtime and RLS. Use when editing web/src/core/lib/supabase.ts, backend.ts, realtime.ts, storage.ts, Auth.tsx, the store sync/apply actions, apps/api/src/supabase.ts, apps/api/src/auth.ts, or supabase/migrations/*.
license: Proprietary
metadata:
  author: paceguard
  version: "1.0"
---

# Supabase sync

Sync is optional. The app must work fully in local mode with no env vars. The local
snapshot is authoritative for the demo; Supabase mirrors it for accounts, cross-device and
analytics.

## Files

- `web/src/core/lib/supabase.ts` — `isSupabaseConfigured`, client (public anon key).
- `web/src/core/lib/storage.ts` — `localStorage` wrapper, key `paceguard:v1`.
- `web/src/core/lib/backend.ts` — `scheduleBackendSync`, `syncBackend`, `clearBackend`,
  `logAudit`.
- `web/src/core/lib/realtime.ts` — `startRealtime`, `stopRealtime`, polling fallback.
- `web/src/core/store/useStore.ts` — `setUser`, `applyRemoteSnapshot`, `signOut`,
  `deleteAll`, local persistence.
- `web/src/screens/Auth.tsx` — email/password auth.
- `apps/api/src/supabase.ts` — service-role admin client.
- `apps/api/src/auth.ts` — `requireUser` (Bearer token -> Supabase user).
- `supabase/migrations/0001_init.sql`, `0002_backend.sql`, `0003_oauth_realtime.sql`,
  `0004_patterns.sql`.

## Invariants

1. Local-first: missing env vars must leave the app fully usable.
2. Only the public anon key in the browser. The service-role key is server-only
   (`apps/api`).
3. RLS on every user-owned table; policies use `auth.uid() = user_id`.
4. Audit logs are append-only; never update or delete them.
5. Realtime applies a remote snapshot only when its `updated_at` is newer than the local
   one; polling is the fallback.
6. Env lives at the repo root; `VITE_*` and `EXPO_PUBLIC_*` are both public.

## Changing sync

1. Add columns to the matching migration; never edit an applied migration in place.
2. Update the normalized mapper in `backend.ts` and the API route together.
3. Add RLS policies for any new user-owned table in the same migration.
4. Keep stable local keys so upserts stay idempotent.
5. Test the local-only path (no env) and the signed-in path separately.

## Gotchas

- `deriv_connections` is read-only to clients; writes happen in `apps/api`.
- `deriv_oauth_states` has no client policies (service-role only).
- Snapshot writes and normalized-row writes can race; debounce and upsert by stable keys.
- Never log tokens or full snapshots containing sensitive data.

## Verify

```bash
npm test
npm run typecheck
cd apps/api; npm test; npm run typecheck
```

Manually: run with no `.env` (local mode), then with Supabase configured (sign in, sync,
refresh, sign out).
