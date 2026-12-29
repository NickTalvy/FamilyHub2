-- Family Hub v2 · seed data
-- Run this third, AFTER you create the four family logins in Authentication.
-- Replace the four emails below with the real addresses you used.

-- 1) Household
insert into public.households (id, name, countdown_title, countdown_date, countdown_emoji)
values (
  '11111111-1111-1111-1111-111111111111',
  'Talvy family',
  'Collin''s 9th birthday',
  '2027-01-30',
  '🎂'
)
on conflict (id) do nothing;

-- 2) Family members.
-- Replace nick@example.com and sarah@example.com with the real parent emails
-- in the SQL editor only. Do not commit real emails to GitHub.
-- Kid logins are optional. If Charlotte or Collin have no login, leave their
-- example emails as they are. Their rows stay unlinked and the kids still
-- appear on the iPad.
insert into public.members
  (id, household_id, email, display_name, role, color_key, color_hex, initial, is_kid, star_balance, sort_order)
values
  ('21111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111', 'nick@example.com',      'Nick',      'parent', 'nick',      '#3B7FC4', 'N', false, 0, 1),
  ('21111111-1111-1111-1111-111111111112', '11111111-1111-1111-1111-111111111111', 'sarah@example.com',     'Sarah',     'parent', 'sarah',     '#DE6A5E', 'S', false, 0, 2),
  ('21111111-1111-1111-1111-111111111113', '11111111-1111-1111-1111-111111111111', 'charlotte@example.com', 'Charlotte', 'child',  'charlotte', '#8A66CC', 'C', true,  0, 3),
  ('21111111-1111-1111-1111-111111111114', '11111111-1111-1111-1111-111111111111', 'collin@example.com',    'Collin',    'child',  'collin',    '#1E9A8C', 'C', true,  0, 4)
on conflict (id) do update
  set email = excluded.email,
      display_name = excluded.display_name,
      role = excluded.role,
      color_key = excluded.color_key,
      color_hex = excluded.color_hex;

-- Family is a color used on shared events, not a login.
-- (No fifth auth user.)

-- 3) Link each member row to the Auth user with the same email.
update public.members m
set user_id = u.id
from auth.users u
where m.household_id = '11111111-1111-1111-1111-111111111111'
  and m.email is not null
  and lower(m.email) = lower(u.email);

-- 4) Chores from Family Hub v1
insert into public.chores (household_id, name, points, emoji, sort_order)
select '11111111-1111-1111-1111-111111111111', v.name, v.points, v.emoji, v.sort_order
from (values
  ('Make Bed', 5, '🛏️', 1),
  ('Change Trash', 5, '🗑️', 2),
  ('Pick up Living Room', 5, '🧸', 3),
  ('Do the Dishes', 5, '🍽️', 4),
  ('Homework', 10, '📚', 5),
  ('Clean Room', 10, '🧹', 6),
  ('Vacuum a Room', 10, '🧽', 7),
  ('Clean Your Bathroom', 10, '🛁', 8),
  ('Practice Karate 15m', 10, '🥋', 9),
  ('Read 15m', 10, '📖', 10),
  ('Clean Litterbox', 15, '🐱', 11)
) as v(name, points, emoji, sort_order)
where not exists (
  select 1 from public.chores c
  where c.household_id = '11111111-1111-1111-1111-111111111111' and c.name = v.name
);

-- 5) Prizes from Family Hub v1
insert into public.prizes (household_id, name, cost, emoji, sort_order)
select '11111111-1111-1111-1111-111111111111', v.name, v.cost, v.emoji, v.sort_order
from (values
  ('30m Tablet', 50, '📱', 1),
  ('Dessert', 50, '🍨', 2),
  ('Stay up Late', 150, '🌙', 3),
  ('Money', 250, '💵', 4)
) as v(name, cost, emoji, sort_order)
where not exists (
  select 1 from public.prizes p
  where p.household_id = '11111111-1111-1111-1111-111111111111' and p.name = v.name
);

-- Default savings goals: Charlotte → Money, Collin → Stay up Late
update public.members
set savings_prize_id = (select id from public.prizes where household_id = '11111111-1111-1111-1111-111111111111' and name = 'Money' limit 1)
where id = '21111111-1111-1111-1111-111111111113' and savings_prize_id is null;

update public.members
set savings_prize_id = (select id from public.prizes where household_id = '11111111-1111-1111-1111-111111111111' and name = 'Stay up Late' limit 1)
where id = '21111111-1111-1111-1111-111111111114' and savings_prize_id is null;
