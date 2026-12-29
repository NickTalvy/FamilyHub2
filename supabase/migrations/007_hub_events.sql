-- Family Hub · hub events that write into Google Calendar.
-- Parents can add, edit, and delete. Any signed-in family member can read.
-- Google refresh tokens stay in a table the browser cannot read.

create table if not exists public.hub_events (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  title text not null,
  notes text not null default '',
  starts_at timestamptz,
  ends_at timestamptz,
  start_date date,
  end_date date,
  all_day boolean not null default false,
  repeat_rule text check (repeat_rule is null or repeat_rule in ('weekly', 'monthly', 'yearly')),
  assignee text not null default 'family',
  google_event_id text,
  google_calendar_id text,
  sync_status text not null default 'pending' check (sync_status in ('pending', 'synced', 'error')),
  sync_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists hub_events_household_idx on public.hub_events (household_id, starts_at);

alter table public.hub_events enable row level security;

drop policy if exists hub_events_select on public.hub_events;
create policy hub_events_select on public.hub_events
  for select to authenticated
  using (household_id = public.my_household_id());

drop policy if exists hub_events_parent_write on public.hub_events;
create policy hub_events_parent_write on public.hub_events
  for all to authenticated
  using (household_id = public.my_household_id() and public.is_parent())
  with check (household_id = public.my_household_id() and public.is_parent());

grant select, insert, update, delete on public.hub_events to authenticated;

-- Server-only Google connection. No grants to anon or authenticated.
create table if not exists public.google_oauth (
  household_id uuid primary key references public.households(id) on delete cascade,
  refresh_token text not null,
  calendar_id text,
  calendar_summary text,
  connected_at timestamptz not null default now()
);

create table if not exists public.google_oauth_states (
  state text primary key,
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null,
  return_to text not null,
  expires_at timestamptz not null
);

alter table public.google_oauth enable row level security;
alter table public.google_oauth_states enable row level security;

revoke all on public.google_oauth from anon, authenticated;
revoke all on public.google_oauth_states from anon, authenticated;

-- Parents can see whether Google is connected, never the token.
create or replace function public.google_connection_status()
returns table (connected boolean, calendar_id text, calendar_summary text)
language sql
stable
security definer
set search_path = public
as $$
  select
    exists(select 1 from public.google_oauth g where g.household_id = public.my_household_id()),
    (select g.calendar_id from public.google_oauth g where g.household_id = public.my_household_id()),
    (select g.calendar_summary from public.google_oauth g where g.household_id = public.my_household_id())
  where public.is_parent();
$$;

grant execute on function public.google_connection_status() to authenticated;
