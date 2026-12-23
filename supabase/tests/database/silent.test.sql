-- The server notices a silent phone: a call time passed over two hours ago with no
-- word from the parent's phone since before it. One alert per parent per day, only
-- with consent and call times.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000050a', 'admin@silent.local'),
  ('00000000-0000-0000-0000-00000000050f', 'phone1@silent.local'),
  ('00000000-0000-0000-0000-000000000510', 'phone2@silent.local'),
  ('00000000-0000-0000-0000-000000000511', 'phone3@silent.local'),
  ('00000000-0000-0000-0000-000000000512', 'phone4@silent.local'),
  ('00000000-0000-0000-0000-000000000513', 'phone5@silent.local'),
  ('00000000-0000-0000-0000-000000000514', 'phone6@silent.local');
insert into public.families (id, name, created_by) values
  ('00000000-0000-0000-0000-0000000005f1', 'Sharma', '00000000-0000-0000-0000-00000000050a');
insert into public.family_members (family_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000005f1', '00000000-0000-0000-0000-00000000050a', 'admin');
-- e1 silent; e2 no consent; e3 no call times; e4 seen after the call; e5 its missed call already synced;
-- e6 talked to Saathi at 08:00 that morning, then let the 10:00 ring go.
select set_config('haalchaal.consent_rpc', 'on', true);
insert into public.elders (id, family_id, consent_at) values
  ('00000000-0000-0000-0000-0000000005e1', '00000000-0000-0000-0000-0000000005f1', '2026-12-01'),
  ('00000000-0000-0000-0000-0000000005e2', '00000000-0000-0000-0000-0000000005f1', null),
  ('00000000-0000-0000-0000-0000000005e3', '00000000-0000-0000-0000-0000000005f1', '2026-12-01'),
  ('00000000-0000-0000-0000-0000000005e4', '00000000-0000-0000-0000-0000000005f1', '2026-12-01'),
  ('00000000-0000-0000-0000-0000000005e5', '00000000-0000-0000-0000-0000000005f1', '2026-12-01'),
  ('00000000-0000-0000-0000-0000000005e6', '00000000-0000-0000-0000-0000000005f1', '2026-12-01');
select set_config('haalchaal.consent_rpc', 'off', true);
-- India (UTC+5:30), daily call at 10:00 = 04:30 UTC. 04:00 UTC is 09:30 there, before the call.
insert into public.devices (user_id, elder_id, time_zone, call_times, last_seen) values
  ('00000000-0000-0000-0000-00000000050f', '00000000-0000-0000-0000-0000000005e1', 'Asia/Kolkata', '{10:00}', '2026-12-21 04:00+00'),
  ('00000000-0000-0000-0000-000000000510', '00000000-0000-0000-0000-0000000005e2', 'Asia/Kolkata', '{10:00}', '2026-12-21 04:00+00'),
  ('00000000-0000-0000-0000-000000000511', '00000000-0000-0000-0000-0000000005e3', 'Asia/Kolkata', '{}', '2026-12-21 04:00+00'),
  ('00000000-0000-0000-0000-000000000512', '00000000-0000-0000-0000-0000000005e4', 'Asia/Kolkata', '{10:00}', '2026-12-21 05:00+00'),
  ('00000000-0000-0000-0000-000000000513', '00000000-0000-0000-0000-0000000005e5', 'Asia/Kolkata', '{10:00}', '2026-12-21 04:00+00'),
  ('00000000-0000-0000-0000-000000000514', '00000000-0000-0000-0000-0000000005e6', 'Asia/Kolkata', '{10:00}', '2026-12-21 04:00+00');
insert into public.daily_summaries (id, elder_id, slot, status, created_at) values
  ('00000000-0000-0000-0000-0000000005d5', '00000000-0000-0000-0000-0000000005e5', '2026-12-21 04:30+00', 'missed', '2026-12-21 04:00+00'),
  ('00000000-0000-0000-0000-0000000005d6', '00000000-0000-0000-0000-0000000005e6', '2026-12-21 02:30+00', 'answered', '2026-12-21 02:40+00');

create function pg_temp.silent(elder text) returns int language sql as $$
  select count(*)::int from public.alerts where rule = 'phone_silent' and elder_id = ('00000000-0000-0000-0000-0000000005' || elder)::uuid
$$;

select is(public.raise_silent_phone_alerts('2026-12-21 06:00+00'), 0, 'an hour and a half after the call: too early to worry');
select is(public.raise_silent_phone_alerts('2026-12-21 07:00+00'), 1, 'two and a half hours after the call with no word: one alert');
select is(pg_temp.silent('e1'), 1, 'it is for the silent phone''s parent');
select is(
  (select severity || '/' || audience from public.alerts where rule = 'phone_silent'), 'high/family',
  'phone_silent is high, for the family'
);
select is(public.raise_silent_phone_alerts('2026-12-21 07:15+00'), 0, 'the next run adds nothing');
select is(pg_temp.silent('e1'), 1, 'so a day alerts once, never twice');
select is(pg_temp.silent('e4'), 0, 'a phone seen after the call time raises nothing');
select is(pg_temp.silent('e3'), 0, 'a parent with no call times raises nothing');
select is(pg_temp.silent('e2'), 0, 'a parent who has not given consent raises nothing');
select is(pg_temp.silent('e5'), 0, 'a call whose summary arrived raises nothing');
select is(pg_temp.silent('e6'), 0, 'a parent who talked to Saathi earlier that day and let the ring go raises nothing');
select is(public.raise_silent_phone_alerts('2026-12-22 07:00+00'), 4, 'the next day, every phone quiet since before that call alerts once (e1, e4, e5, e6)');
select is(pg_temp.silent('e1'), 2, 'so a phone that stays silent alerts once a day');

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000050a", "role": "authenticated"}';
select throws_ok($$ select public.raise_silent_phone_alerts() $$, '42501', null, 'the app cannot raise these alerts');

select * from finish();
rollback;
