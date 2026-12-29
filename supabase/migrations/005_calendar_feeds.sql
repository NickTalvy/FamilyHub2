-- Family Hub v2 · Phase 2 calendar feeds
-- Parents paste Google secret iCal URLs here. Kids cannot read this table.

create table if not exists public.calendar_feeds (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  label text not null,
  person_key text not null default 'family',
  ics_url text not null,
  sort_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists calendar_feeds_household_idx
  on public.calendar_feeds (household_id, sort_order);

alter table public.calendar_feeds enable row level security;

drop policy if exists calendar_feeds_parent_all on public.calendar_feeds;
create policy calendar_feeds_parent_all on public.calendar_feeds
  for all to authenticated
  using (household_id = public.my_household_id() and public.is_parent())
  with check (household_id = public.my_household_id() and public.is_parent());

revoke all on public.calendar_feeds from anon, authenticated;
grant select, insert, update, delete on public.calendar_feeds to authenticated;
