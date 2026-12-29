-- Family Hub · live hub events, and hide deleted Google copies during the iCal cache window.
-- Run this in the Supabase SQL editor after 007_hub_events.sql.

alter table public.hub_events replica identity full;

do $$
begin
  begin
    alter publication supabase_realtime add table public.hub_events;
  exception when duplicate_object then null;
  end;
end $$;

-- Google event ids that should stay hidden until the Family iCal cache refreshes.
-- The browser can read these. Only the Edge Function writes them.
create table if not exists public.hub_google_tombstones (
  household_id uuid not null references public.households(id) on delete cascade,
  google_event_id text not null,
  hidden_until timestamptz not null default (now() + interval '20 minutes'),
  primary key (household_id, google_event_id)
);

alter table public.hub_google_tombstones enable row level security;

drop policy if exists hub_google_tombstones_select on public.hub_google_tombstones;
create policy hub_google_tombstones_select on public.hub_google_tombstones
  for select to authenticated
  using (household_id = public.my_household_id());

grant select on public.hub_google_tombstones to authenticated;
revoke insert, update, delete on public.hub_google_tombstones from anon, authenticated;
