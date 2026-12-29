-- Family Hub v2 · Phase 1 schema
-- Run this first in the Supabase SQL editor.

create extension if not exists pgcrypto;

-- One household for this family hub.
create table if not exists public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Talvy family',
  parent_pin_hash text,
  photo_path text,
  countdown_title text default 'Collin''s 9th birthday',
  countdown_date date default '2027-01-30',
  countdown_emoji text default '🎂',
  created_at timestamptz not null default now()
);

create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid unique references auth.users(id) on delete set null,
  email text,
  display_name text not null,
  role text not null check (role in ('parent', 'child')),
  color_key text not null,
  color_hex text not null,
  initial text not null,
  is_kid boolean not null default false,
  star_balance integer not null default 0,
  savings_prize_id uuid,
  sort_order integer not null default 0,
  unique (household_id, display_name)
);

create table if not exists public.chores (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null,
  points integer not null check (points >= 0),
  emoji text not null default '⭐',
  sort_order integer not null default 0,
  active boolean not null default true
);

create table if not exists public.prizes (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null,
  cost integer not null check (cost >= 0),
  emoji text not null default '🎁',
  sort_order integer not null default 0,
  active boolean not null default true
);

alter table public.members
  drop constraint if exists members_savings_prize_id_fkey;
alter table public.members
  add constraint members_savings_prize_id_fkey
  foreign key (savings_prize_id) references public.prizes(id) on delete set null;

-- One row per kid, chore, and calendar day (America/New_York). Resets by date, no cron.
create table if not exists public.chore_completions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  chore_id uuid not null references public.chores(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete cascade,
  for_date date not null,
  status text not null check (status in ('waiting', 'approved', 'denied')),
  points integer not null,
  requested_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.members(id),
  unique (chore_id, member_id, for_date)
);

create table if not exists public.prize_redemptions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  prize_id uuid not null references public.prizes(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete cascade,
  cost integer not null,
  status text not null check (status in ('waiting', 'approved', 'denied')),
  requested_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.members(id)
);

-- History log: date, chore/prize, who approved, status.
create table if not exists public.star_events (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete cascade,
  kind text not null check (kind in ('chore', 'prize', 'adjust')),
  title text not null,
  points integer not null,
  status text not null check (status in ('waiting', 'approved', 'denied')),
  approved_by_name text,
  completion_id uuid,
  redemption_id uuid,
  created_at timestamptz not null default now()
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  title text not null default '',
  notes text not null default '',
  assignee_id uuid references public.members(id) on delete set null,
  due_at timestamptz,
  tag text,
  done boolean not null default false,
  done_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.school_menus (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  menu_date date not null,
  breakfast_main text not null default '',
  breakfast_sides text not null default '',
  lunch_main text not null default '',
  lunch_sides text not null default '',
  unique (household_id, menu_date)
);

create table if not exists public.dinners (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  dinner_date date not null,
  title text not null default '',
  emoji text not null default '🍽️',
  cook_member_id uuid references public.members(id) on delete set null,
  unique (household_id, dinner_date)
);

create table if not exists public.grocery_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null,
  category text not null default 'Other',
  checked boolean not null default false,
  added_by uuid references public.members(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists chore_completions_day_idx
  on public.chore_completions (household_id, for_date);
create index if not exists star_events_member_idx
  on public.star_events (member_id, created_at desc);
create index if not exists tasks_household_idx
  on public.tasks (household_id, done, due_at);
create index if not exists school_menus_date_idx
  on public.school_menus (household_id, menu_date);

-- Who is signed in?
create or replace function public.my_member()
returns public.members
language sql
stable
security definer
set search_path = public
as $$
  select * from public.members where user_id = auth.uid() limit 1;
$$;

create or replace function public.my_household_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select household_id from public.members where user_id = auth.uid() limit 1;
$$;

create or replace function public.is_parent()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.members
    where user_id = auth.uid() and role = 'parent'
  );
$$;

create or replace function public.pin_ok(p_pin text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  stored text;
begin
  select parent_pin_hash into stored
  from public.households
  where id = public.my_household_id();
  if stored is null or p_pin is null or length(p_pin) <> 4 then
    return false;
  end if;
  return stored = crypt(p_pin, stored);
end;
$$;

create or replace function public.set_parent_pin(p_pin text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_parent() then
    raise exception 'Only a parent can set the PIN';
  end if;
  if p_pin is null or p_pin !~ '^[0-9]{4}$' then
    raise exception 'PIN must be 4 digits';
  end if;
  update public.households
    set parent_pin_hash = crypt(p_pin, gen_salt('bf'))
    where id = public.my_household_id();
end;
$$;

create or replace function public.parent_or_pin(p_pin text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if public.is_parent() and (p_pin is null or p_pin = '') then
    -- Phone signed in as a parent can approve without the PIN.
    -- The iPad still sends the PIN from the app when Family iPad mode is on.
    return true;
  end if;
  return public.pin_ok(p_pin);
end;
$$;

-- Kid taps a chore: waiting, no stars yet.
create or replace function public.request_chore(p_chore_id uuid, p_member_id uuid, p_for_date date)
returns public.chore_completions
language plpgsql
security definer
set search_path = public
as $$
declare
  hid uuid := public.my_household_id();
  chore public.chores;
  kid public.members;
  row public.chore_completions;
begin
  if hid is null then raise exception 'Not signed in'; end if;
  select * into chore from public.chores where id = p_chore_id and household_id = hid and active;
  if chore.id is null then raise exception 'Unknown chore'; end if;
  select * into kid from public.members where id = p_member_id and household_id = hid and is_kid;
  if kid.id is null then raise exception 'Unknown kid'; end if;

  insert into public.chore_completions (household_id, chore_id, member_id, for_date, status, points)
  values (hid, chore.id, kid.id, p_for_date, 'waiting', chore.points)
  on conflict (chore_id, member_id, for_date) do update
    set status = 'waiting',
        requested_at = now(),
        reviewed_at = null,
        reviewed_by = null,
        points = excluded.points
    where public.chore_completions.status = 'denied'
  returning * into row;

  if row.id is null then
    select * into row from public.chore_completions
      where chore_id = p_chore_id and member_id = p_member_id and for_date = p_for_date;
  else
    insert into public.star_events (household_id, member_id, kind, title, points, status, completion_id)
    values (hid, kid.id, 'chore', chore.name, chore.points, 'waiting', row.id);
  end if;
  return row;
end;
$$;

create or replace function public.review_chore(p_completion_id uuid, p_approve boolean, p_pin text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  hid uuid := public.my_household_id();
  rec public.chore_completions;
  reviewer public.members;
  chore_name text;
begin
  if hid is null then raise exception 'Not signed in'; end if;
  if not public.parent_or_pin(p_pin) then raise exception 'Parent approval required'; end if;

  select * into rec from public.chore_completions
    where id = p_completion_id and household_id = hid and status = 'waiting';
  if rec.id is null then raise exception 'Nothing to review'; end if;

  select * into reviewer from public.members where user_id = auth.uid();
  -- iPad PIN path: credit the signed-in parent if there is one, else "Parent PIN"
  select name into chore_name from public.chores where id = rec.chore_id;

  if p_approve then
    update public.chore_completions
      set status = 'approved', reviewed_at = now(), reviewed_by = reviewer.id
      where id = rec.id;
    update public.members set star_balance = star_balance + rec.points where id = rec.member_id;
    update public.star_events
      set status = 'approved',
          approved_by_name = coalesce(reviewer.display_name, 'Parent PIN')
      where completion_id = rec.id and status = 'waiting';
  else
    update public.chore_completions
      set status = 'denied', reviewed_at = now(), reviewed_by = reviewer.id
      where id = rec.id;
    update public.star_events
      set status = 'denied',
          approved_by_name = coalesce(reviewer.display_name, 'Parent PIN')
      where completion_id = rec.id and status = 'waiting';
  end if;
end;
$$;

create or replace function public.request_prize(p_prize_id uuid, p_member_id uuid)
returns public.prize_redemptions
language plpgsql
security definer
set search_path = public
as $$
declare
  hid uuid := public.my_household_id();
  prize public.prizes;
  kid public.members;
  row public.prize_redemptions;
begin
  if hid is null then raise exception 'Not signed in'; end if;
  select * into prize from public.prizes where id = p_prize_id and household_id = hid and active;
  if prize.id is null then raise exception 'Unknown prize'; end if;
  select * into kid from public.members where id = p_member_id and household_id = hid and is_kid;
  if kid.id is null then raise exception 'Unknown kid'; end if;
  if kid.star_balance < prize.cost then raise exception 'Not enough stars'; end if;

  insert into public.prize_redemptions (household_id, prize_id, member_id, cost, status)
  values (hid, prize.id, kid.id, prize.cost, 'waiting')
  returning * into row;

  insert into public.star_events (household_id, member_id, kind, title, points, status, redemption_id)
  values (hid, kid.id, 'prize', 'Redeem: ' || prize.name, -prize.cost, 'waiting', row.id);
  return row;
end;
$$;

create or replace function public.review_prize(p_redemption_id uuid, p_approve boolean, p_pin text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  hid uuid := public.my_household_id();
  rec public.prize_redemptions;
  reviewer public.members;
  kid public.members;
begin
  if hid is null then raise exception 'Not signed in'; end if;
  if not public.parent_or_pin(p_pin) then raise exception 'Parent approval required'; end if;

  select * into rec from public.prize_redemptions
    where id = p_redemption_id and household_id = hid and status = 'waiting';
  if rec.id is null then raise exception 'Nothing to review'; end if;
  select * into reviewer from public.members where user_id = auth.uid();
  select * into kid from public.members where id = rec.member_id;

  if p_approve then
    if kid.star_balance < rec.cost then raise exception 'Not enough stars'; end if;
    update public.prize_redemptions
      set status = 'approved', reviewed_at = now(), reviewed_by = reviewer.id
      where id = rec.id;
    update public.members set star_balance = star_balance - rec.cost where id = rec.member_id;
    update public.star_events
      set status = 'approved',
          approved_by_name = coalesce(reviewer.display_name, 'Parent PIN')
      where redemption_id = rec.id and status = 'waiting';
  else
    update public.prize_redemptions
      set status = 'denied', reviewed_at = now(), reviewed_by = reviewer.id
      where id = rec.id;
    update public.star_events
      set status = 'denied',
          approved_by_name = coalesce(reviewer.display_name, 'Parent PIN')
      where redemption_id = rec.id and status = 'waiting';
  end if;
end;
$$;

grant execute on function public.my_household_id() to authenticated;
grant execute on function public.is_parent() to authenticated;
grant execute on function public.pin_ok(text) to authenticated;
grant execute on function public.set_parent_pin(text) to authenticated;
grant execute on function public.request_chore(uuid, uuid, date) to authenticated;
grant execute on function public.review_chore(uuid, boolean, text) to authenticated;
grant execute on function public.request_prize(uuid, uuid) to authenticated;
grant execute on function public.review_prize(uuid, boolean, text) to authenticated;
