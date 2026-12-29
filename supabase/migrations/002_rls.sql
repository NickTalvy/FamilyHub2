-- Family Hub v2 · row level security
-- Run this second. Only signed-in members of the household can read or write.

alter table public.households enable row level security;
alter table public.members enable row level security;
alter table public.chores enable row level security;
alter table public.prizes enable row level security;
alter table public.chore_completions enable row level security;
alter table public.prize_redemptions enable row level security;
alter table public.star_events enable row level security;
alter table public.tasks enable row level security;
alter table public.school_menus enable row level security;
alter table public.dinners enable row level security;
alter table public.grocery_items enable row level security;

-- Household
drop policy if exists households_select on public.households;
create policy households_select on public.households
  for select to authenticated
  using (id = public.my_household_id());

drop policy if exists households_update on public.households;
create policy households_update on public.households
  for update to authenticated
  using (id = public.my_household_id() and public.is_parent())
  with check (id = public.my_household_id() and public.is_parent());

-- Members
drop policy if exists members_select on public.members;
create policy members_select on public.members
  for select to authenticated
  using (household_id = public.my_household_id());

drop policy if exists members_update on public.members;
create policy members_update on public.members
  for update to authenticated
  using (household_id = public.my_household_id() and public.is_parent())
  with check (household_id = public.my_household_id());

-- Kids may update their own savings goal.
drop policy if exists members_kid_goal on public.members;
create policy members_kid_goal on public.members
  for update to authenticated
  using (household_id = public.my_household_id() and user_id = auth.uid())
  with check (household_id = public.my_household_id() and user_id = auth.uid());

-- Chores and prizes: everyone in the family can read; parents manage.
drop policy if exists chores_select on public.chores;
create policy chores_select on public.chores
  for select to authenticated using (household_id = public.my_household_id());
drop policy if exists chores_write on public.chores;
create policy chores_write on public.chores
  for all to authenticated
  using (household_id = public.my_household_id() and public.is_parent())
  with check (household_id = public.my_household_id() and public.is_parent());

drop policy if exists prizes_select on public.prizes;
create policy prizes_select on public.prizes
  for select to authenticated using (household_id = public.my_household_id());
drop policy if exists prizes_write on public.prizes;
create policy prizes_write on public.prizes
  for all to authenticated
  using (household_id = public.my_household_id() and public.is_parent())
  with check (household_id = public.my_household_id() and public.is_parent());

-- Completions and redemptions: family can read. Writes go through RPCs.
drop policy if exists completions_select on public.chore_completions;
create policy completions_select on public.chore_completions
  for select to authenticated using (household_id = public.my_household_id());

drop policy if exists redemptions_select on public.prize_redemptions;
create policy redemptions_select on public.prize_redemptions
  for select to authenticated using (household_id = public.my_household_id());

drop policy if exists star_events_select on public.star_events;
create policy star_events_select on public.star_events
  for select to authenticated using (household_id = public.my_household_id());

-- Shared family lists: any signed-in member can edit.
drop policy if exists tasks_all on public.tasks;
create policy tasks_all on public.tasks
  for all to authenticated
  using (household_id = public.my_household_id())
  with check (household_id = public.my_household_id());

drop policy if exists menus_select on public.school_menus;
create policy menus_select on public.school_menus
  for select to authenticated using (household_id = public.my_household_id());
drop policy if exists menus_write on public.school_menus;
create policy menus_write on public.school_menus
  for all to authenticated
  using (household_id = public.my_household_id() and public.is_parent())
  with check (household_id = public.my_household_id() and public.is_parent());

drop policy if exists dinners_all on public.dinners;
create policy dinners_all on public.dinners
  for all to authenticated
  using (household_id = public.my_household_id())
  with check (household_id = public.my_household_id());

drop policy if exists grocery_all on public.grocery_items;
create policy grocery_all on public.grocery_items
  for all to authenticated
  using (household_id = public.my_household_id())
  with check (household_id = public.my_household_id());

-- Hide the PIN hash from the browser. The app never needs to read it.
revoke all on public.households from anon, authenticated;
grant select (id, name, photo_path, countdown_title, countdown_date, countdown_emoji, created_at)
  on public.households to authenticated;
grant update (name, photo_path, countdown_title, countdown_date, countdown_emoji)
  on public.households to authenticated;

grant select, insert, update, delete on public.members to authenticated;
grant select, insert, update, delete on public.chores to authenticated;
grant select, insert, update, delete on public.prizes to authenticated;
grant select on public.chore_completions to authenticated;
grant select on public.prize_redemptions to authenticated;
grant select on public.star_events to authenticated;
grant select, insert, update, delete on public.tasks to authenticated;
grant select, insert, update, delete on public.school_menus to authenticated;
grant select, insert, update, delete on public.dinners to authenticated;
grant select, insert, update, delete on public.grocery_items to authenticated;

-- Realtime: phone changes show up on the iPad within seconds.
alter table public.households replica identity full;
alter table public.members replica identity full;
alter table public.chores replica identity full;
alter table public.prizes replica identity full;
alter table public.chore_completions replica identity full;
alter table public.prize_redemptions replica identity full;
alter table public.star_events replica identity full;
alter table public.tasks replica identity full;
alter table public.school_menus replica identity full;
alter table public.dinners replica identity full;
alter table public.grocery_items replica identity full;

do $$
begin
  begin alter publication supabase_realtime add table public.households; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.members; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.chores; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.prizes; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.chore_completions; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.prize_redemptions; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.star_events; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.tasks; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.school_menus; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.dinners; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.grocery_items; exception when duplicate_object then null; end;
end $$;

-- Family photo bucket. Photos stay private to signed-in members.
insert into storage.buckets (id, name, public)
values ('family-photos', 'family-photos', false)
on conflict (id) do nothing;

drop policy if exists family_photos_read on storage.objects;
create policy family_photos_read on storage.objects
  for select to authenticated
  using (bucket_id = 'family-photos' and public.my_household_id() is not null);

drop policy if exists family_photos_write on storage.objects;
create policy family_photos_write on storage.objects
  for insert to authenticated
  with check (bucket_id = 'family-photos' and public.is_parent());

drop policy if exists family_photos_update on storage.objects;
create policy family_photos_update on storage.objects
  for update to authenticated
  using (bucket_id = 'family-photos' and public.is_parent())
  with check (bucket_id = 'family-photos' and public.is_parent());

drop policy if exists family_photos_delete on storage.objects;
create policy family_photos_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'family-photos' and public.is_parent());
