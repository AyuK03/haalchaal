-- The summariser's note improves a call summary the phone already uploaded: only the
-- parent's own phone, only for its own answered calls, and nothing is kept twice.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000060a', 'admin@summary.local'),
  ('00000000-0000-0000-0000-00000000060f', 'phone@summary.local'),
  ('00000000-0000-0000-0000-000000000610', 'otherphone@summary.local');
insert into public.families (id, name, created_by) values
  ('00000000-0000-0000-0000-0000000006f1', 'Sharma', '00000000-0000-0000-0000-00000000060a'),
  ('00000000-0000-0000-0000-0000000006f2', 'Verma', '00000000-0000-0000-0000-00000000060a');
insert into public.family_members (family_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000006f1', '00000000-0000-0000-0000-00000000060a', 'admin');
insert into public.elders (id, family_id) values
  ('00000000-0000-0000-0000-0000000006e1', '00000000-0000-0000-0000-0000000006f1'),
  ('00000000-0000-0000-0000-0000000006e2', '00000000-0000-0000-0000-0000000006f2');
insert into public.devices (user_id, elder_id) values
  ('00000000-0000-0000-0000-00000000060f', '00000000-0000-0000-0000-0000000006e1'),
  ('00000000-0000-0000-0000-000000000610', '00000000-0000-0000-0000-0000000006e2');

-- The phone uploads the facts the moment the call ends.
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000060f", "role": "authenticated", "is_anonymous": true}';
insert into public.daily_summaries (id, elder_id, slot, status, mood, summary) values
  ('00000000-0000-0000-0000-0000000006d1', '00000000-0000-0000-0000-0000000006e1', '2026-12-21 04:30+00', 'answered', 'okay', 'Amma talked with Saathi for 5 min.'),
  ('00000000-0000-0000-0000-0000000006d2', '00000000-0000-0000-0000-0000000006e1', '2026-12-20 04:30+00', 'missed', null, null);

select lives_ok(
  $$ insert into public.summary_updates (id, summary_id, elder_id, summary, mood, outing, people_met, concerns)
     values ('00000000-0000-0000-0000-0000000006a1', '00000000-0000-0000-0000-0000000006d1', '00000000-0000-0000-0000-0000000006e1',
             'Amma talked with Saathi for 5 min. They went to the temple and slept badly.', 'low', 'temple', '{Rohit}', '{Not sleeping well}') $$,
  'the phone sends the summariser''s note for its call'
);
select lives_ok(
  $$ insert into public.summary_updates (id, summary_id, elder_id, summary, mood, outing, people_met, concerns)
     values ('00000000-0000-0000-0000-0000000006a1', '00000000-0000-0000-0000-0000000006d1', '00000000-0000-0000-0000-0000000006e1',
             'Amma talked with Saathi for 5 min. They went to the temple and slept badly.', 'low', 'temple', '{Rohit}', '{Not sleeping well}') $$,
  'a re-sent note is fine (the queue may send it twice)'
);
select throws_ok(
  $$ insert into public.summary_updates (id, summary_id, elder_id, summary)
     values (gen_random_uuid(), '00000000-0000-0000-0000-0000000006d2', '00000000-0000-0000-0000-0000000006e1', 'Made up') $$,
  '42501', null, 'a missed call gets no note'
);
select throws_ok(
  $$ insert into public.summary_updates (id, summary_id, elder_id, summary)
     values (gen_random_uuid(), gen_random_uuid(), '00000000-0000-0000-0000-0000000006e1', 'Too early') $$,
  '42501', null, 'a note for a summary not uploaded yet is refused, so the queue retries it'
);
select throws_ok($$ select count(*) from public.summary_updates $$, '42501', null, 'the notes cannot be read back');

-- Another parent's phone, and the family, cannot change the summary.
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-000000000610", "role": "authenticated", "is_anonymous": true}';
select throws_ok(
  $$ insert into public.summary_updates (id, summary_id, elder_id, summary)
     values (gen_random_uuid(), '00000000-0000-0000-0000-0000000006d1', '00000000-0000-0000-0000-0000000006e1', 'Hijacked') $$,
  '42501', null, 'another parent''s phone cannot improve this summary'
);
select throws_ok(
  $$ insert into public.summary_updates (id, summary_id, elder_id, summary)
     values (gen_random_uuid(), '00000000-0000-0000-0000-0000000006d1', '00000000-0000-0000-0000-0000000006e2', 'Hijacked') $$,
  '42501', null, 'nor by naming its own parent on someone else''s summary'
);
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000060a", "role": "authenticated"}';
select throws_ok(
  $$ insert into public.summary_updates (id, summary_id, elder_id, summary)
     values (gen_random_uuid(), '00000000-0000-0000-0000-0000000006d1', '00000000-0000-0000-0000-0000000006e1', 'Edited by family') $$,
  '42501', null, 'the family cannot rewrite what the call said'
);

select results_eq(
  $$ select summary, mood, outing, people_met, concerns from public.daily_summaries where id = '00000000-0000-0000-0000-0000000006d1' $$,
  $$ values ('Amma talked with Saathi for 5 min. They went to the temple and slept badly.'::text, 'low'::text, 'temple'::text, '{Rohit}'::text[], '{Not sleeping well}'::text[]) $$,
  'the family reads the improved summary'
);

reset role;
select is((select count(*)::int from public.summary_updates), 0, 'no copy of the note is kept');
select is((select slot from public.daily_summaries where id = '00000000-0000-0000-0000-0000000006d1'), '2026-12-21 04:30+00'::timestamptz, 'the call keeps its time');

select * from finish();
rollback;
