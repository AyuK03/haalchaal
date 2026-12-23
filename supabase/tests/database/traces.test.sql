-- One trace per call (times and counts, no words): only the paired phone writes it, for
-- its own parent; the family admin and members read it; and the weekly pilot numbers.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000070a', 'admin@traces.local'),
  ('00000000-0000-0000-0000-00000000070b', 'member@traces.local'),
  ('00000000-0000-0000-0000-00000000070c', 'neighbour@traces.local'),
  ('00000000-0000-0000-0000-00000000070e', 'outsider@traces.local'),
  ('00000000-0000-0000-0000-00000000070f', 'phone@traces.local');
insert into public.families (id, name, created_by) values
  ('00000000-0000-0000-0000-0000000007f1', 'Sharma', '00000000-0000-0000-0000-00000000070a'),
  ('00000000-0000-0000-0000-0000000007f2', 'Verma', '00000000-0000-0000-0000-00000000070e');
insert into public.family_members (family_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000007f1', '00000000-0000-0000-0000-00000000070a', 'admin'),
  ('00000000-0000-0000-0000-0000000007f1', '00000000-0000-0000-0000-00000000070b', 'member'),
  ('00000000-0000-0000-0000-0000000007f1', '00000000-0000-0000-0000-00000000070c', 'neighbour'),
  ('00000000-0000-0000-0000-0000000007f2', '00000000-0000-0000-0000-00000000070e', 'admin');
insert into public.elders (id, family_id) values
  ('00000000-0000-0000-0000-0000000007e1', '00000000-0000-0000-0000-0000000007f1'),
  ('00000000-0000-0000-0000-0000000007e2', '00000000-0000-0000-0000-0000000007f2');
insert into public.devices (user_id, elder_id) values
  ('00000000-0000-0000-0000-00000000070f', '00000000-0000-0000-0000-0000000007e1');
-- A week of calls (Mon 21 Dec, India time): two answered, one missed, and the measured tokens.
insert into public.daily_summaries (id, elder_id, slot, status, minutes) values
  ('00000000-0000-0000-0000-0000000007d1', '00000000-0000-0000-0000-0000000007e1', '2026-12-21 04:30+00', 'answered', 5),
  ('00000000-0000-0000-0000-0000000007d2', '00000000-0000-0000-0000-0000000007e1', '2026-12-22 04:30+00', 'answered', 7),
  ('00000000-0000-0000-0000-0000000007d3', '00000000-0000-0000-0000-0000000007e1', '2026-12-23 04:30+00', 'missed', null);
insert into public.elder_usage (elder_id, day, count, prompt_tokens, completion_tokens, cached_tokens, replies) values
  ('00000000-0000-0000-0000-0000000007e1', '2026-12-21', 12, 20000, 1800, 15000, 11),
  ('00000000-0000-0000-0000-0000000007e1', '2026-12-22', 12, 22000, 2200, 17000, 12);

-- The phone writes one trace per call, for its own parent only.
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000070f", "role": "authenticated", "is_anonymous": true}';
select lives_ok(
  $$ insert into public.traces (id, elder_id, at, prompt_version, provider, stage_ms, guard) values
     ('00000000-0000-0000-0000-0000000007c1', '00000000-0000-0000-0000-0000000007e1', '2026-12-21 04:30+00', 'saathi-2026-12-23.2', 'gpt-oss-120b',
      '{"first_audio_p50": 1200, "first_audio_p90": 2100, "reply_p50": 2300, "reply_p90": 3400, "timed_turns": 9}',
      '{"turns": 10, "model_calls": 11, "by_code": 1, "by_model": 9, "by_fallback": 0}'),
     ('00000000-0000-0000-0000-0000000007c2', '00000000-0000-0000-0000-0000000007e1', '2026-12-22 04:30+00', 'saathi-2026-12-23.2', 'gpt-oss-120b>gpt-oss-20b',
      '{"first_audio_p50": 1400, "first_audio_p90": 2600, "reply_p50": 2500, "reply_p90": 3900, "timed_turns": 9}',
      '{"turns": 10, "model_calls": 9, "by_code": 3, "by_model": 7, "by_fallback": 0}') $$,
  'the paired phone writes its calls'' traces'
);
select throws_ok(
  $$ insert into public.traces (id, elder_id, guard) values (gen_random_uuid(), '00000000-0000-0000-0000-0000000007e2', '{"turns": 1}') $$,
  '42501', null, 'but never for another parent'
);
select throws_ok(
  $$ insert into public.traces (id, elder_id, guard) values (gen_random_uuid(), '00000000-0000-0000-0000-0000000007e1', '["words"]') $$,
  '23514', null, 'a trace is counts in a small object, nothing else'
);
select throws_ok(
  $$ insert into public.traces (id, elder_id, stage_ms) values (gen_random_uuid(), '00000000-0000-0000-0000-0000000007e1', '{"first_audio_p50": "soon"}') $$,
  '23514', null, 'every value is a number, so one bad row cannot break the pilot numbers'
);
select throws_ok(
  $$ insert into public.traces (id, elder_id, at) values ('00000000-0000-0000-0000-0000000007c1', '00000000-0000-0000-0000-0000000007e1', now()) $$,
  '23505', null, 'the same call''s trace is never written twice (the queue drops the duplicate)'
);
select is((select count(*)::int from public.traces), 0, 'the phone does not read traces back');

-- Who reads them.
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000070a", "role": "authenticated"}';
select is((select count(*)::int from public.traces), 2, 'the admin reads the parent''s traces');
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000070b", "role": "authenticated"}';
select is((select count(*)::int from public.traces), 2, 'a member reads them too');
select results_eq(
  $$ select calls, answered, answer_rate, avg_minutes, median_first_audio_ms, model_calls_per_call, share_by_code, tokens_per_call, cached_share
     from public.pilot_weekly where week = '2026-12-21' $$,
  $$ values (3::bigint, 2::bigint, 0.67, 6.0, 1300::double precision, 10.00, 0.20, 23000::numeric, 0.76) $$,
  'the week''s pilot numbers: answer rate, minutes, first audio, model calls, share by code, tokens per call'
);
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000070c", "role": "authenticated"}';
select is((select count(*)::int from public.traces), 0, 'a neighbour reads no traces');
select is((select count(*)::int from public.pilot_weekly), 0, 'nor the pilot numbers');
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000070e", "role": "authenticated"}';
select is((select count(*)::int from public.traces), 0, 'another family reads no traces');
select is((select count(*)::int from public.pilot_weekly), 0, 'nor this parent''s pilot numbers');

reset role;
set local role anon;
set local request.jwt.claims to '{"role": "anon"}';
select throws_ok('select count(*) from public.pilot_weekly', '42501', null, 'signed-out visitors are refused outright');

select * from finish();
rollback;
