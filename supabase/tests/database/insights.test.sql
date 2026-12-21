-- Trend alerts raised from call summaries, and the family's "Seen" / "Useful" /
-- "Wrong" on alerts. One parent per rule, so the rules never mix.
begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000010a', 'admin@insights.test'),
  ('00000000-0000-0000-0000-00000000010b', 'member@insights.test'),
  ('00000000-0000-0000-0000-00000000010e', 'outsider@insights.test'),
  ('00000000-0000-0000-0000-00000000010f', 'phone@insights.test');
insert into public.families (id, name, created_by) values
  ('00000000-0000-0000-0000-0000000001f1', 'Sharma', '00000000-0000-0000-0000-00000000010a'),
  ('00000000-0000-0000-0000-0000000001f2', 'Verma', '00000000-0000-0000-0000-00000000010e');
insert into public.family_members (family_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000001f1', '00000000-0000-0000-0000-00000000010a', 'admin'),
  ('00000000-0000-0000-0000-0000000001f1', '00000000-0000-0000-0000-00000000010b', 'member'),
  ('00000000-0000-0000-0000-0000000001f2', '00000000-0000-0000-0000-00000000010e', 'admin');
-- e1 missed calls, e3 low mood, e4 outings, e5 memory game, e6 too few games
insert into public.elders (id, family_id) values
  ('00000000-0000-0000-0000-0000000001e1', '00000000-0000-0000-0000-0000000001f1'),
  ('00000000-0000-0000-0000-0000000001e3', '00000000-0000-0000-0000-0000000001f1'),
  ('00000000-0000-0000-0000-0000000001e4', '00000000-0000-0000-0000-0000000001f1'),
  ('00000000-0000-0000-0000-0000000001e5', '00000000-0000-0000-0000-0000000001f1'),
  ('00000000-0000-0000-0000-0000000001e6', '00000000-0000-0000-0000-0000000001f1');
insert into public.devices (user_id, elder_id) values
  ('00000000-0000-0000-0000-00000000010f', '00000000-0000-0000-0000-0000000001e1');

create function pg_temp.day(n int) returns timestamptz language sql as $$ select '2026-12-01 10:30+05:30'::timestamptz + (n - 1) * interval '1 day' $$;
create function pg_temp.alerts(eld text, r text) returns int language sql as $$
  select count(*)::int from public.alerts where elder_id = ('00000000-0000-0000-0000-0000000001' || eld)::uuid and rule = r
$$;
-- One call's summary, as the phone uploads it (one statement each, like the outbox).
create procedure pg_temp.summary(eld text, n int, st text, md text default null, place text default null, rc int default null) language sql as $$
  insert into public.daily_summaries (id, elder_id, slot, status, mood, outing, recall)
  values (gen_random_uuid(), ('00000000-0000-0000-0000-0000000001' || eld)::uuid, pg_temp.day(n), st, md, place, rc)
$$;

-- Two missed calls in a row, uploaded by the paired phone itself.
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000010f", "role": "authenticated", "is_anonymous": true}';
insert into public.daily_summaries (id, elder_id, slot, status) values
  ('00000000-0000-0000-0000-0000000005d1', '00000000-0000-0000-0000-0000000001e1', '2026-12-01 10:30+05:30', 'answered'),
  ('00000000-0000-0000-0000-0000000005d2', '00000000-0000-0000-0000-0000000001e1', '2026-12-02 10:30+05:30', 'missed');
reset role;
select is(pg_temp.alerts('e1', 'missed_twice'), 0, 'one missed call raises nothing');
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000010f", "role": "authenticated", "is_anonymous": true}';
insert into public.daily_summaries (id, elder_id, slot, status) values
  ('00000000-0000-0000-0000-0000000005d3', '00000000-0000-0000-0000-0000000001e1', '2026-12-03 10:30+05:30', 'declined');
reset role;
select is(pg_temp.alerts('e1', 'missed_twice'), 1, 'a missed then a declined call raise missed_twice');
select is((select severity || '/' || audience from public.alerts where rule = 'missed_twice'), 'high/family', 'missed_twice is high, for the family');
call pg_temp.summary('e1', 4, 'missed');
select is(pg_temp.alerts('e1', 'missed_twice'), 1, 'a third missed call in the same run adds no second alert');
update public.daily_summaries set status = status where elder_id = '00000000-0000-0000-0000-0000000001e1';
select is(pg_temp.alerts('e1', 'missed_twice'), 1, 're-uploading the same summaries never duplicates the alert');
call pg_temp.summary('e1', 5, 'answered');
call pg_temp.summary('e1', 6, 'missed');
call pg_temp.summary('e1', 7, 'missed');
select is(pg_temp.alerts('e1', 'missed_twice'), 2, 'a new run of missed calls after an answered one alerts again');

-- Three low-mood calls in a row.
call pg_temp.summary('e3', 1, 'answered', 'low');
call pg_temp.summary('e3', 2, 'answered', 'okay');
call pg_temp.summary('e3', 3, 'answered', 'low');
call pg_temp.summary('e3', 4, 'missed');
call pg_temp.summary('e3', 5, 'answered', 'low');
select is(pg_temp.alerts('e3', 'low_mood_3'), 0, 'two low calls after an okay one raise nothing');
call pg_temp.summary('e3', 6, 'answered', 'low');
select is(pg_temp.alerts('e3', 'low_mood_3'), 1, 'the third low call in a row (a missed call between) raises low_mood_3');
call pg_temp.summary('e3', 7, 'answered', 'low');
select is(pg_temp.alerts('e3', 'low_mood_3'), 1, 'a fourth low call adds no second alert');
select is((select severity from public.alerts where rule = 'low_mood_3'), 'info', 'low_mood_3 is info');

-- A week without going out.
call pg_temp.summary('e4', 1, 'answered', null, 'park walk');
call pg_temp.summary('e4', 2, 'answered');
call pg_temp.summary('e4', 3, 'answered');
call pg_temp.summary('e4', 4, 'answered');
select is(pg_temp.alerts('e4', 'no_outing_week'), 0, 'an outing within the 7 days means no alert');
call pg_temp.summary('e4', 9, 'answered');
call pg_temp.summary('e4', 10, 'missed');
call pg_temp.summary('e4', 11, 'answered');
call pg_temp.summary('e4', 12, 'answered');
select is(pg_temp.alerts('e4', 'no_outing_week'), 0, 'fewer than 4 answered calls in the week is too little to say');
call pg_temp.summary('e4', 13, 'answered');
select is(pg_temp.alerts('e4', 'no_outing_week'), 1, '4 answered calls in 7 days and no outing raise no_outing_week');
call pg_temp.summary('e4', 14, 'answered');
select is(pg_temp.alerts('e4', 'no_outing_week'), 1, 'the same stretch at home alerts once');
call pg_temp.summary('e4', 15, 'answered', null, 'temple');
call pg_temp.summary('e4', 23, 'answered');
call pg_temp.summary('e4', 24, 'answered');
call pg_temp.summary('e4', 25, 'answered');
call pg_temp.summary('e4', 26, 'answered');
select is(pg_temp.alerts('e4', 'no_outing_week'), 2, 'a new stretch at home after an outing alerts again');

-- The memory game: 21 games at 3 words, then 1 word.
do $$ begin for n in 1..21 loop call pg_temp.summary('e5', n, 'answered', null, null, 3); end loop; end $$;
call pg_temp.summary('e5', 22, 'missed');
do $$ begin for n in 23..25 loop call pg_temp.summary('e5', n, 'answered', null, null, 1); end loop; end $$;
select is(pg_temp.alerts('e5', 'memory_trend'), 0, 'a drop of less than a word (3 low games) raises nothing');
call pg_temp.summary('e5', 26, 'answered', null, null, 1);
select is(pg_temp.alerts('e5', 'memory_trend'), 1, 'the last 7 games a word or more below the 21 before raise memory_trend');
select ok((select detail like '%mentioning to the doctor; not a diagnosis.' from public.alerts where rule = 'memory_trend'), 'memory_trend is worded for the doctor, not as a diagnosis');
do $$ begin for n in 27..28 loop call pg_temp.summary('e5', n, 'answered', null, null, 1); end loop; end $$;
select is(pg_temp.alerts('e5', 'memory_trend'), 1, 'memory_trend alerts at most once a month');
do $$ begin for n in 1..7 loop call pg_temp.summary('e6', n, 'answered', null, null, 3); end loop; end $$;
do $$ begin for n in 8..13 loop call pg_temp.summary('e6', n, 'answered', null, null, 0); end loop; end $$;
select is(pg_temp.alerts('e6', 'memory_trend'), 0, 'fewer than 14 games is too few to read a trend');

-- "Seen", "Useful" and "Wrong" from the family.
select ok(set_config('test.alert', (select id::text from public.alerts where rule = 'low_mood_3'), true) is not null, 'the low-mood alert is there to mark');
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000010b", "role": "authenticated"}';
with u as (update public.alerts set acked_by = auth.uid(), acked_at = now() where id = current_setting('test.alert')::uuid returning 1)
select is(count(*)::int, 1, 'a member marks an alert seen') from u;
with u as (update public.alerts set feedback = 'useful' where id = current_setting('test.alert')::uuid returning 1)
select is(count(*)::int, 1, 'a member marks an alert useful') from u;
select throws_ok($$ update public.alerts set rule = 'fall' where id = current_setting('test.alert')::uuid $$, '42501', null, 'a member cannot change the rule');
select throws_ok($$ update public.alerts set severity = 'critical' where id = current_setting('test.alert')::uuid $$, '42501', null, 'a member cannot change the severity');
select throws_ok($$ update public.alerts set detail = 'x' where id = current_setting('test.alert')::uuid $$, '42501', null, 'a member cannot change the detail');
select throws_ok(
  $$ update public.alerts set acked_by = '00000000-0000-0000-0000-00000000010a' where id = current_setting('test.alert')::uuid $$,
  '42501', null, 'a member cannot mark it seen in someone else''s name'
);

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000010e", "role": "authenticated"}';
with u as (update public.alerts set acked_by = auth.uid(), acked_at = now(), feedback = 'wrong' where id = current_setting('test.alert')::uuid returning 1)
select is(count(*)::int, 0, 'an outsider cannot mark another family''s alert') from u;

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000010f", "role": "authenticated", "is_anonymous": true}';
with u as (update public.alerts set acked_at = now() where id = current_setting('test.alert')::uuid returning 1)
select is(count(*)::int, 0, 'the parent''s phone does not mark the family''s alerts') from u;

reset role;
select is(
  (select acked_by::text || '/' || feedback || '/' || rule || '/' || severity from public.alerts where id = current_setting('test.alert')::uuid),
  '00000000-0000-0000-0000-00000000010b/useful/low_mood_3/info',
  'the alert keeps the member''s seen and feedback, and its own rule and severity'
);

select * from finish();
rollback;
