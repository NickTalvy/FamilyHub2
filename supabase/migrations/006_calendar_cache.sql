-- Family Hub v2 · cache parsed calendar feeds so the Edge Function
-- does not re-parse years of Google history on every refresh.
-- Only the service role (the Edge Function) reads or writes this table.

create table if not exists public.calendar_feed_cache (
  feed_id uuid primary key references public.calendar_feeds(id) on delete cascade,
  household_id uuid not null references public.households(id) on delete cascade,
  fetched_at timestamptz not null default now(),
  ok boolean not null default true,
  error text,
  events jsonb not null default '[]'::jsonb
);

alter table public.calendar_feed_cache enable row level security;

revoke all on public.calendar_feed_cache from anon, authenticated;
