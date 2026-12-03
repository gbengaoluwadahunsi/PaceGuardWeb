-- PaceGuard initial schema
-- Run this in the Supabase SQL editor (or via `supabase db push`).
-- Auth is handled by Supabase Auth; the app writes a single JSON snapshot per user.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  timezone text not null default 'UTC',
  consent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is
  'Optional account profile. The behavioural snapshot lives in paceguard_state.';

-- ---------------------------------------------------------------------------
-- Snapshot state
-- ---------------------------------------------------------------------------

create table if not exists public.paceguard_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

comment on table public.paceguard_state is
  'Versioned JSON snapshot of the local PaceGuard state. One row per user.';

create index if not exists paceguard_state_updated_at_idx
  on public.paceguard_state (updated_at desc);

-- ---------------------------------------------------------------------------
-- updated_at helper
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

drop trigger if exists profiles_touch_updated_at on public.profiles;
create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function public.touch_updated_at();

drop trigger if exists paceguard_state_touch_updated_at on public.paceguard_state;
create trigger paceguard_state_touch_updated_at
  before update on public.paceguard_state
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.paceguard_state enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "profiles_delete_own" on public.profiles;
create policy "profiles_delete_own"
  on public.profiles for delete
  using (auth.uid() = id);

drop policy if exists "paceguard_state_select_own" on public.paceguard_state;
create policy "paceguard_state_select_own"
  on public.paceguard_state for select
  using (auth.uid() = user_id);

drop policy if exists "paceguard_state_insert_own" on public.paceguard_state;
create policy "paceguard_state_insert_own"
  on public.paceguard_state for insert
  with check (auth.uid() = user_id);

drop policy if exists "paceguard_state_update_own" on public.paceguard_state;
create policy "paceguard_state_update_own"
  on public.paceguard_state for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "paceguard_state_delete_own" on public.paceguard_state;
create policy "paceguard_state_delete_own"
  on public.paceguard_state for delete
  using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- Auto-create a profile on sign-up
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name, timezone, consent_at)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data ->> 'display_name', ''),
      split_part(coalesce(new.email, 'you@example.com'), '@', 1)
    ),
    coalesce(nullif(new.raw_user_meta_data ->> 'timezone', ''), 'UTC'),
    now()
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
