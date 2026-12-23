-- The home pin ("Where am I?") and the per-parent daily AI budget.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

-- Admin, member, neighbour (family 1), an outsider, the paired phone, a second
-- phone paired to another parent.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'admin@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'member@test.local'),
  ('00000000-0000-0000-0000-00000000000c', 'neighbour@test.local'),
  ('00000000-0000-0000-0000-00000000000e', 'outsider@test.local'),
  ('00000000-0000-0000-0000-00000000000f', 'phone@test.local'),
  ('00000000-0000-0000-0000-000000000012', 'phone2@test.local');
insert into public.families (id, name, created_by) values
  ('00000000-0000-0000-0000-0000000000f1', 'Sharma', '00000000-0000-0000-0000-00000000000a'),
  ('00000000-0000-0000-0000-0000000000f2', 'Verma', '00000000-0000-0000-0000-00000000000e');
insert into public.family_members (family_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-00000000000a', 'admin'),
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-00000000000b', 'member'),
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-00000000000c', 'neighbour'),
  ('00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-00000000000e', 'admin');
insert into public.elders (id, family_id, profile) values
  ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000f1', '{"elder": {"name": "Kamla Devi"}}'),
  ('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000f2', '{}');
insert into public.devices (user_id, elder_id) values
  ('00000000-0000-0000-0000-00000000000f', '00000000-0000-0000-0000-0000000000e1'),
  ('00000000-0000-0000-0000-000000000012', '00000000-0000-0000-0000-0000000000e2');
-- A small budget for the first parent; the second has the default.
insert into public.remote_config (elder_id, key, value) values ('00000000-0000-0000-0000-0000000000e1', 'ai_daily_budget', '3');

-- The paired phone
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000000f", "role": "authenticated", "is_anonymous": true}';
select lives_ok($$ select public.device_set_home(26.84669, 80.94617) $$, 'the paired phone saves the home pin');
select is((select home_lat from public.elders where id = '00000000-0000-0000-0000-0000000000e1'), 26.84669::double precision, 'the pin is stored on its own parent');
select throws_ok($$ select public.device_set_home(91, 80) $$, '22023', null, 'a latitude off the earth is refused');
select throws_ok($$ select public.device_set_home(null, 80) $$, '22023', null, 'a missing coordinate is refused');
select is(public.use_ai('llm'), 'ok', 'a turn within the budget is allowed');
select is(public.use_ai('stt'), 'ok', 'speech counts toward the same budget');
select is(public.use_ai('llm'), 'ok', 'the last request within the budget is allowed');
select is(public.use_ai('llm'), 'ai_budget', 'past the family''s daily budget, the phone is told so');
-- The family reads the day's usage since 20261223110000_token_usage.sql; the phone still sees none.
select is((select count(*)::int from public.elder_usage), 0, 'the budget counter is not readable from the phone');

-- Another parent's phone is untouched by that budget, and cannot move the first pin.
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-000000000012", "role": "authenticated", "is_anonymous": true}';
select is(public.use_ai('llm'), 'ok', 'another parent has their own budget');
select lives_ok($$ select public.device_set_home(28.6139, 77.2090) $$, 'a phone sets only its own parent''s home');

-- The family
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000000b", "role": "authenticated"}';
select is(
  (select array[home_lat, home_lng] from public.elders where id = '00000000-0000-0000-0000-0000000000e1'),
  array[26.84669, 80.94617]::double precision[],
  'the family sees the pin the phone saved, unchanged by the other phone'
);
select ok((select home_set_at is not null from public.elders where id = '00000000-0000-0000-0000-0000000000e1'), 'the family sees when it was saved');
select throws_ok($$ select public.device_set_home(26.8, 80.9) $$, '42501', null, 'a family member''s phone cannot set the pin');
select is(public.use_ai('llm'), 'ok', 'the family app is not counted against the parent''s budget');

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000000c", "role": "authenticated"}';
select is((select count(*)::int from public.elders where home_lat is not null), 0, 'a neighbour never sees where home is');

reset role;
set local role anon;
set local request.jwt.claims to '{"role": "anon"}';
select throws_ok($$ select public.use_ai('llm') $$, '42501', null, 'signed-out visitors cannot use the AI');

select * from finish();
rollback;
