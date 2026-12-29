-- Family Hub · Rideout Elementary breakfast and lunch.
-- Parents can add and edit. Any signed-in family member, including the iPad, can read.
-- Run this in the Supabase SQL editor.

create table if not exists public.school_menu (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  menu_date date not null,
  breakfast text not null default '',
  lunch text not null default '',
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (household_id, menu_date)
);

create index if not exists school_menu_date_idx on public.school_menu (household_id, menu_date);

alter table public.school_menu enable row level security;

drop policy if exists school_menu_select on public.school_menu;
create policy school_menu_select on public.school_menu
  for select to authenticated
  using (household_id = public.my_household_id());

drop policy if exists school_menu_parent_write on public.school_menu;
create policy school_menu_parent_write on public.school_menu
  for all to authenticated
  using (household_id = public.my_household_id() and public.is_parent())
  with check (household_id = public.my_household_id() and public.is_parent());

grant select, insert, update, delete on public.school_menu to authenticated;

alter table public.school_menu replica identity full;

do $$
begin
  begin
    alter publication supabase_realtime add table public.school_menu;
  exception when duplicate_object then null;
  end;
end $$;

-- Keep any menus already entered in the older school_menus table.
insert into public.school_menu (household_id, menu_date, breakfast, lunch, note)
select
  household_id,
  menu_date,
  trim(both ' ·' from concat_ws(' · ', nullif(breakfast_main, ''), nullif(breakfast_sides, ''))),
  trim(both ' ·' from concat_ws(' · ', nullif(lunch_main, ''), nullif(lunch_sides, ''))),
  ''
from public.school_menus
on conflict (household_id, menu_date) do nothing;
