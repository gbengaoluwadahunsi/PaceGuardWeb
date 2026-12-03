-- PaceGuard backend v3: Deriv OAuth state, notification local keys, realtime.
-- Run after 0001_init.sql and 0002_backend.sql.

-- ---------------------------------------------------------------------------
-- Short-lived OAuth state + PKCE verifier. Server-only: no client policies.
-- ---------------------------------------------------------------------------

create table if not exists public.deriv_oauth_states (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  state text not null unique,
  code_verifier text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  consumed_at timestamptz
);

create index if not exists deriv_oauth_states_user_idx
  on public.deriv_oauth_states (user_id);

create index if not exists deriv_oauth_states_expiry_idx
  on public.deriv_oauth_states (expires_at);

alter table public.deriv_oauth_states enable row level security;

comment on table public.deriv_oauth_states is
  'Server-only OAuth state and PKCE verifier for the Deriv authorization-code flow.';

-- ---------------------------------------------------------------------------
-- Notification local IDs for incremental mirroring
-- ---------------------------------------------------------------------------

alter table public.notifications
  add column if not exists local_id text;

create unique index if not exists notifications_user_local_idx
  on public.notifications (user_id, local_id)
  where local_id is not null;

-- ---------------------------------------------------------------------------
-- Realtime publication
-- ---------------------------------------------------------------------------

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.paceguard_state;
    exception when duplicate_object then null;
    end;

    begin
      alter publication supabase_realtime add table public.behavioural_events;
    exception when duplicate_object then null;
    end;

    begin
      alter publication supabase_realtime add table public.interventions;
    exception when duplicate_object then null;
    end;

    begin
      alter publication supabase_realtime add table public.cooldowns;
    exception when duplicate_object then null;
    end;

    begin
      alter publication supabase_realtime add table public.notifications;
    exception when duplicate_object then null;
    end;
  end if;
end $$;
