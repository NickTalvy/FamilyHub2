-- Family Hub · multiple countdowns.
-- Parents can add, edit, and delete. Any signed-in family member can read.
-- Run this in the Supabase SQL editor.

create table if not exists public.countdowns (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  title text not null,
  target_date date not null,
  target_time time,
  emoji text not null default '🎉',
  created_at timestamptz not null default now()
);

create index if not exists countdowns_household_idx on public.countdowns (household_id, target_date, target_time);

alter table public.countdowns enable row level security;

drop policy if exists countdowns_select on public.countdowns;
create policy countdowns_select on public.countdowns
  for select to authenticated
  using (household_id = public.my_household_id());

drop policy if exists countdowns_parent_write on public.countdowns;
create policy countdowns_parent_write on public.countdowns
  for all to authenticated
  using (household_id = public.my_household_id() and public.is_parent())
  with check (household_id = public.my_household_id() and public.is_parent());

grant select, insert, update, delete on public.countdowns to authenticated;

alter table public.countdowns replica identity full;

do $$
begin
  begin
    alter publication supabase_realtime add table public.countdowns;
  exception when duplicate_object then null;
  end;
end $$;

-- Keep the countdown already saved on the household, including Collin's birthday.
insert into public.countdowns (household_id, title, target_date, emoji)
select
  h.id,
  coalesce(nullif(h.countdown_title, ''), 'Countdown'),
  h.countdown_date,
  coalesce(nullif(h.countdown_emoji, ''), '🎉')
from public.households h
where h.countdown_date is not null
  and not exists (
    select 1 from public.countdowns c where c.household_id = h.id
  );

-- If a household still has no countdown, start with New Year's 2027.
insert into public.countdowns (household_id, title, target_date, target_time, emoji)
select h.id, 'New Year''s 2027', date '2027-01-01', time '00:00', '🎆'
from public.households h
where not exists (
  select 1 from public.countdowns c where c.household_id = h.id
);
