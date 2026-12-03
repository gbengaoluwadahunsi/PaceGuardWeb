-- PaceGuard normalized backend schema (v2)
-- Run after 0001_init.sql. The app keeps a local-first JSON snapshot for offline
-- use and mirrors normalized rows here when a user is signed in.
--
-- Demo scope: the client materialises this mirror from the authoritative local
-- snapshot. Production should switch to incremental, append-only writes plus a
-- trusted server for Deriv OAuth/token exchange.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Shared updated_at helper (also created in 0001; safe to replace)
-- ---------------------------------------------------------------------------

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Accounts, Constitutions and rules
-- ---------------------------------------------------------------------------

create table if not exists public.trading_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  provider text not null default 'simulator',
  provider_account_id text not null,
  account_type text not null default 'demo',
  currency text not null default 'USD',
  is_simulated boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, provider, provider_account_id)
);

create table if not exists public.constitutions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  local_id text not null,
  name text not null,
  intent text not null default '',
  version integer not null default 1,
  status text not null default 'active',
  commitments jsonb not null default '{}'::jsonb,
  activated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, local_id)
);

-- One active Constitution per user, matching the app's activation model.
create unique index if not exists constitutions_one_active_idx
  on public.constitutions (user_id)
  where status = 'active';

create table if not exists public.constitution_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  local_id text not null,
  constitution_id uuid not null references public.constitutions (id) on delete cascade,
  rule_type text not null,
  config jsonb not null default '{}'::jsonb,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  unique (user_id, local_id)
);

-- ---------------------------------------------------------------------------
-- Activity
-- ---------------------------------------------------------------------------

create table if not exists public.trading_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  local_id text not null,
  account_id uuid references public.trading_accounts (id) on delete cascade,
  source text not null default 'simulator',
  started_at timestamptz not null,
  ended_at timestamptz not null,
  session_status text not null default 'closed',
  created_at timestamptz not null default now(),
  unique (user_id, local_id)
);

create table if not exists public.trades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  local_id text not null,
  account_id uuid references public.trading_accounts (id) on delete cascade,
  session_id uuid references public.trading_sessions (id) on delete set null,
  provider_contract_id text not null default '',
  stake numeric(18, 4) not null default 0,
  payout numeric(18, 4) not null default 0,
  profit numeric(18, 4) not null default 0,
  outcome text not null default 'unknown',
  currency text not null default 'USD',
  opened_at timestamptz not null,
  closed_at timestamptz,
  source text not null default 'simulator',
  simulated boolean not null default true,
  raw_event_id text,
  created_at timestamptz not null default now(),
  unique (user_id, local_id)
);

-- Live activity dedupes by provider contract; simulator scenarios may be rerun
-- with fresh local IDs, so they are excluded from the unique constraint.
create unique index if not exists trades_provider_contract_unique_idx
  on public.trades (account_id, provider_contract_id)
  where source <> 'simulator'
    and provider_contract_id is not null
    and provider_contract_id <> '';

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  local_id text not null,
  account_id uuid references public.trading_accounts (id) on delete cascade,
  provider_transaction_id text,
  transaction_type text not null default 'unknown',
  amount numeric(18, 4) not null default 0,
  currency text not null default 'USD',
  occurred_at timestamptz not null,
  raw_payload_hash text,
  created_at timestamptz not null default now(),
  unique (user_id, local_id)
);

create unique index if not exists transactions_provider_unique_idx
  on public.transactions (account_id, provider_transaction_id)
  where provider_transaction_id is not null;

-- ---------------------------------------------------------------------------
-- Behavioural intelligence
-- ---------------------------------------------------------------------------

create table if not exists public.behavioural_baselines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  account_id uuid references public.trading_accounts (id) on delete cascade,
  local_key text not null,
  window_start timestamptz,
  window_end timestamptz,
  sample_count integer not null default 0,
  feature_values jsonb not null default '{}'::jsonb,
  quality text not null default 'poor',
  feature_version text not null,
  computed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, local_key)
);

create table if not exists public.behavioural_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  local_id text not null,
  account_id uuid references public.trading_accounts (id) on delete set null,
  session_id uuid references public.trading_sessions (id) on delete set null,
  baseline_id uuid references public.behavioural_baselines (id) on delete set null,
  constitution_id uuid references public.constitutions (id) on delete set null,
  event_type text not null,
  rule_id text not null,
  severity text not null default 'info',
  evidence jsonb not null default '[]'::jsonb,
  related_trade_ids jsonb not null default '[]'::jsonb,
  confidence text not null default 'not_assessed',
  data_quality text not null default 'poor',
  intervention_level text,
  message text,
  reflection text,
  reflection_response text,
  engine_version text not null,
  rule_version text not null,
  constitution_version integer,
  cooldown_local_id text,
  detected_at timestamptz,
  acknowledged_at timestamptz,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, local_id)
);

create table if not exists public.interventions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  local_id text not null,
  behavioural_event_id uuid references public.behavioural_events (id) on delete cascade,
  intervention_type text not null default 'awareness',
  status text not null default 'acknowledged',
  message_key text not null default '',
  reflection text not null default '',
  created_at timestamptz not null,
  acknowledged_at timestamptz,
  completed_at timestamptz,
  unique (user_id, local_id)
);

create table if not exists public.cooldowns (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  local_id text not null,
  session_id uuid references public.trading_sessions (id) on delete set null,
  event_id uuid references public.behavioural_events (id) on delete set null,
  started_at timestamptz not null,
  ends_at timestamptz not null,
  minutes integer not null default 10,
  reason text not null default 'Voluntary pause',
  status text not null default 'active',
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, local_id)
);

create table if not exists public.daily_metrics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  account_id uuid references public.trading_accounts (id) on delete cascade,
  metric_date date not null,
  pnl numeric(18, 4) not null default 0,
  trade_count integer not null default 0,
  adherence_summary jsonb,
  created_at timestamptz not null default now(),
  unique (user_id, account_id, metric_date)
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  body text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Provider connections and audit
-- ---------------------------------------------------------------------------

-- Token exchange/encryption belongs on a trusted server. This table exists for
-- the planned Deriv integration and is intentionally not writable by clients.
create table if not exists public.deriv_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  provider_account_id text not null,
  encrypted_token_reference text,
  token_expiry timestamptz,
  status text not null default 'pending',
  connected_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, provider_account_id)
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  action text not null,
  entity text,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------

drop trigger if exists trading_accounts_touch_updated_at on public.trading_accounts;
create trigger trading_accounts_touch_updated_at
  before update on public.trading_accounts
  for each row execute function public.touch_updated_at();

drop trigger if exists constitutions_touch_updated_at on public.constitutions;
create trigger constitutions_touch_updated_at
  before update on public.constitutions
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------

create index if not exists trading_accounts_user_idx
  on public.trading_accounts (user_id);

create index if not exists constitutions_user_status_idx
  on public.constitutions (user_id, status);

create index if not exists constitution_rules_constitution_idx
  on public.constitution_rules (constitution_id);

create index if not exists trading_sessions_user_started_idx
  on public.trading_sessions (user_id, started_at desc);

create index if not exists trades_user_opened_idx
  on public.trades (user_id, opened_at desc);

create index if not exists trades_account_opened_idx
  on public.trades (account_id, opened_at desc);

create index if not exists trades_session_idx
  on public.trades (session_id);

create index if not exists transactions_account_occurred_idx
  on public.transactions (account_id, occurred_at desc);

create index if not exists baselines_user_computed_idx
  on public.behavioural_baselines (user_id, computed_at desc);

create index if not exists events_user_detected_idx
  on public.behavioural_events (user_id, detected_at desc);

create index if not exists events_session_detected_idx
  on public.behavioural_events (session_id, detected_at desc);

create index if not exists events_baseline_idx
  on public.behavioural_events (baseline_id);

create index if not exists interventions_user_created_idx
  on public.interventions (user_id, created_at desc);

create index if not exists interventions_event_idx
  on public.interventions (behavioural_event_id);

create index if not exists cooldowns_user_started_idx
  on public.cooldowns (user_id, started_at desc);

create index if not exists daily_metrics_user_date_idx
  on public.daily_metrics (user_id, metric_date desc);

create index if not exists notifications_user_created_idx
  on public.notifications (user_id, created_at desc);

create index if not exists audit_logs_user_created_idx
  on public.audit_logs (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Row Level Security: user-owned tables
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
  owned_tables text[] := array[
    'trading_accounts',
    'constitutions',
    'constitution_rules',
    'trading_sessions',
    'trades',
    'transactions',
    'behavioural_baselines',
    'behavioural_events',
    'interventions',
    'cooldowns',
    'daily_metrics',
    'notifications'
  ];
begin
  foreach t in array owned_tables loop
    execute format('alter table public.%I enable row level security', t);

    execute format('drop policy if exists %I on public.%I', t || '_select_own', t);
    execute format(
      'create policy %I on public.%I for select using (auth.uid() = user_id)',
      t || '_select_own', t
    );

    execute format('drop policy if exists %I on public.%I', t || '_insert_own', t);
    execute format(
      'create policy %I on public.%I for insert with check (auth.uid() = user_id)',
      t || '_insert_own', t
    );

    execute format('drop policy if exists %I on public.%I', t || '_update_own', t);
    execute format(
      'create policy %I on public.%I for update using (auth.uid() = user_id) with check (auth.uid() = user_id)',
      t || '_update_own', t
    );

    execute format('drop policy if exists %I on public.%I', t || '_delete_own', t);
    execute format(
      'create policy %I on public.%I for delete using (auth.uid() = user_id)',
      t || '_delete_own', t
    );
  end loop;
end $$;

-- Deriv connection tokens are server-managed: clients may only read their status.
alter table public.deriv_connections enable row level security;
drop policy if exists deriv_connections_select_own on public.deriv_connections;
create policy deriv_connections_select_own
  on public.deriv_connections for select
  using (auth.uid() = user_id);

-- Audit logs are append-only from the client (no update/delete policies).
alter table public.audit_logs enable row level security;
drop policy if exists audit_logs_select_own on public.audit_logs;
create policy audit_logs_select_own
  on public.audit_logs for select
  using (auth.uid() = user_id);

drop policy if exists audit_logs_insert_own on public.audit_logs;
create policy audit_logs_insert_own
  on public.audit_logs for insert
  with check (auth.uid() = user_id);

comment on table public.behavioural_events is
  'Evidence-backed behavioural events with engine/rule versions. The client mirror is derived from the local snapshot.';
comment on table public.behavioural_baselines is
  'The user''s own baseline features; never a comparison against other users.';
comment on table public.deriv_connections is
  'Planned Deriv connection metadata. Token exchange/encryption must happen on a trusted server.';
comment on table public.audit_logs is
  'Append-only audit trail for key actions such as Constitution activation, acknowledgements and data export/deletion.';
