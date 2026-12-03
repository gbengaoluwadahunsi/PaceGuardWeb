-- PaceGuard patterns: distinguish risk, trend and positive insights.

alter table public.behavioural_events
  add column if not exists kind text not null default 'risk';

create index if not exists events_user_kind_idx
  on public.behavioural_events (user_id, kind, detected_at desc);

comment on column public.behavioural_events.kind is
  'risk | trend | positive. Only risk events count toward breachCount and behavioural state.';
