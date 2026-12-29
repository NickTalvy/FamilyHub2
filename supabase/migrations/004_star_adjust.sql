-- Family Hub v2 · parent star-balance adjustment
-- Run this after 001–003 if those already ran.
-- Lets a parent set or change a kid's star total and records it in history.

alter table public.star_events drop constraint if exists star_events_kind_check;
alter table public.star_events
  add constraint star_events_kind_check
  check (kind in ('chore', 'prize', 'adjust'));

create or replace function public.adjust_stars(p_member_id uuid, p_new_balance integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  hid uuid := public.my_household_id();
  kid public.members;
  reviewer public.members;
  delta integer;
begin
  if hid is null then raise exception 'Not signed in'; end if;
  if not public.is_parent() then raise exception 'Only a parent can adjust stars'; end if;
  if p_new_balance is null or p_new_balance < 0 then
    raise exception 'Star balance must be 0 or more';
  end if;

  select * into kid from public.members
    where id = p_member_id and household_id = hid and is_kid;
  if kid.id is null then raise exception 'Unknown kid'; end if;

  delta := p_new_balance - kid.star_balance;
  if delta = 0 then return; end if;

  select * into reviewer from public.members where user_id = auth.uid();

  update public.members set star_balance = p_new_balance where id = kid.id;

  insert into public.star_events
    (household_id, member_id, kind, title, points, status, approved_by_name)
  values
    (hid, kid.id, 'adjust', 'Parent adjustment', delta, 'approved',
     coalesce(reviewer.display_name, 'Parent'));
end;
$$;

grant execute on function public.adjust_stars(uuid, integer) to authenticated;
