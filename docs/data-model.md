# PaceGuard Data Model

## Core entities

### Profile
- `name`, `timezone`, `currency`
- `onboarded`, `consentAt`

### Constitution
- `id`, `name`, `version`, `status` (`active|archived`)
- `intent`
- `commitments`: `maxStake`, `dailyLossLimit`, `maxTradesPerHour`, `lossStreak`, `stakeRatio`, `minReentrySeconds`, `maxSessionMinutes`
- `rules[]`: `{id, type, enabled, config}`

### Trade
- Identity: `id`, `providerContractId`, `sessionId`
- Money: `stake`, `payout`, `profit`, `currency` (decimal-safe numbers in demo)
- Time: `openedAt`, `closedAt`, `receivedAt`
- Provenance: `source`, `provider`, `simulated`

### Session
- `id`, `startedAt`, `endedAt`, `source`, `count`

### BehaviouralEvent
- `id`, `dedupeKey`, `ruleId`, `eventType`
- `severity`, `confidence`, `dataQuality`, `interventionLevel`
- `message`, `reflection`, `evidence[]`, `relatedTradeIds[]`
- Versions: `engineVersion`, `ruleVersion`, `constitutionId`, `constitutionVersion`
- User response: `acknowledgedAt`, `reflectionResponse`, `cooldownId`

### EvidenceItem
- `metric`, `observedValue`, `comparisonValue`, `unit`, `explanation`, `sampleCount?`

### Intervention
- `behaviouralEventId`, `interventionType`, `status`, `reflection`, timestamps

### Cooldown
- `startedAt`, `endsAt`, `minutes`, `reason`, `status`, optional `eventId`

## Supabase tables (optional sync)

### `profiles`
- `id uuid pk -> auth.users`
- `display_name`, `timezone`, `consent_at`, timestamps
- RLS: owner only

### `paceguard_state`
- `user_id uuid pk -> auth.users`
- `state jsonb` — full app snapshot
- `updated_at`
- RLS: owner only

### Normalized backend mirror (0002)

| Table | Purpose |
|---|---|
| `trading_accounts` | Simulated/live account identity, provider, currency, source |
| `constitutions` | Versioned user agreements; one active row per user |
| `constitution_rules` | Rule type, JSONB config, enabled flag, linked version |
| `trading_sessions` | Normalized sessions derived from trade timestamps |
| `trades` | Stakes, payouts, profit, outcome, timestamps, source, simulation flag |
| `transactions` | Account transactions (separate from trades; schema ready) |
| `behavioural_baselines` | Window, sample count, feature JSON, quality, feature version |
| `behavioural_events` | Rule, kind (risk/trend/positive), severity, evidence, confidence, quality, versions, acknowledgement |
| `interventions` | Prompt type, status, reflection, acknowledgement |
| `cooldowns` | Voluntary pause window and status |
| `daily_metrics` | Daily P&L, trade count, adherence summary |
| `notifications` | In-app notification records; unread/read state and local keys |
| `deriv_connections` | Provider connection metadata; encrypted token reference, status, expiry |
| `deriv_oauth_states` | Server-only OAuth state + PKCE verifier (0003) |
| `audit_logs` | Append-only audit trail for key user actions |

All user-owned tables use RLS with `auth.uid() = user_id`. `deriv_connections` is read-only to clients; token writes happen in `apps/api`. `deriv_oauth_states` has no client policies and is accessed only with the service-role key.

The `paceguard_state` snapshot remains the local-first fallback and cross-device snapshot. The normalized mirror is materialised from that snapshot for the demo; production should move to incremental append-only writes. See `docs/backend.md` for coverage and deferred items.