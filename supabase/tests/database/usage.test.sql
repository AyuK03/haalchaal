-- Measured token use per parent per day: only the parent's phone (through llm-proxy)
-- adds to it, and only that parent's family admin and members can read it.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000040a', 'admin@usage.local'),
  ('00000000-0000-0000-0000-00000000040b', 'member@usage.local'),
  ('00000000-0000-0000-0000-00000000040c', 'neighbour@usage.local'),
  ('00000000-0000-0000-0000-00000000040d', 'safety@usage.local'),
  ('00000000-0000-0000-0000-00000000040e', 'outsider@usage.local'),
  ('00000000-0000-0000-0000-00000000040f', 'phone@usage.local');
insert into public.families (id, name, created_by) values
  ('00000000-0000-0000-0000-0000000004f1', 'Sharma', '00000000-0000-0000-0000-00000000040a'),
  ('00000000-0000-0000-0000-0000000004f2', 'Verma', '00000000-0000-0000-0000-00000000040e');
insert into public.family_members (family_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000004f1', '00000000-0000-0000-0000-00000000040a', 'admin'),
  ('00000000-0000-0000-0000-0000000004f1', '00000000-0000-0000-0000-00000000040b', 'member'),
  ('00000000-0000-0000-0000-0000000004f1', '00000000-0000-0000-0000-00000000040c', 'neighbour'),
  ('00000000-0000-0000-0000-0000000004f1', '00000000-0000-0000-0000-00000000040d', 'safety_contact'),
  ('00000000-0000-0000-0000-0000000004f2', '00000000-0000-0000-0000-00000000040e', 'admin');
insert into public.elders (id, family_id, profile) values
  ('00000000-0000-0000-0000-0000000004e1', '00000000-0000-0000-0000-0000000004f1', '{}'),
  ('00000000-0000-0000-0000-0000000004e2', '00000000-0000-0000-0000-0000000004f2', '{}');
insert into public.devices (user_id, elder_id) values
  ('00000000-0000-0000-0000-00000000040f', '00000000-0000-0000-0000-0000000004e1');

select has_column('public', 'elder_usage', 'prompt_tokens', 'prompt tokens are counted');
select has_column('public', 'elder_usage', 'cached_tokens', 'cached prompt tokens are counted');

-- The parent's phone: each reply adds to the day; nonsense is refused.
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000040f", "role": "authenticated", "is_anonymous": true}';
select is(public.use_ai('llm'), 'ok', 'the phone asks for a reply');
select lives_ok($$ select public.record_ai_tokens(1800, 90, 1500) $$, 'the phone records one reply''s tokens');
select lives_ok($$ select public.record_ai_tokens(1900, 70, 0) $$, 'and the next reply''s');
select throws_ok($$ select public.record_ai_tokens(100, 10, 200) $$, '22023', null, 'more cached than prompt tokens is refused');
select throws_ok($$ select public.record_ai_tokens(-5, 10, 0) $$, '22023', null, 'a negative count is refused');
select is((select count(*)::int from public.elder_usage), 0, 'the phone itself cannot read the usage');
select throws_ok(
  $$ update public.elder_usage set prompt_tokens = 0 $$, '42501', null, 'nobody changes the counts directly'
);

-- The family reads the day's totals.
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000040a", "role": "authenticated"}';
select results_eq(
  $$ select prompt_tokens, completion_tokens, cached_tokens, replies, count from public.elder_usage $$,
  $$ values (3700::bigint, 160::bigint, 1500::bigint, 2, 1) $$,
  'the admin sees the measured totals next to the request count'
);
select lives_ok($$ select public.record_ai_tokens(500, 50, 0) $$, 'the family''s own app has no parent: nothing is counted');
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000040b", "role": "authenticated"}';
select is((select prompt_tokens from public.elder_usage), 3700::bigint, 'a member sees the same totals, unchanged by the family''s own use');
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000040c", "role": "authenticated"}';
select is((select count(*)::int from public.elder_usage), 0, 'a neighbour sees no usage');
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000040d", "role": "authenticated"}';
select is((select count(*)::int from public.elder_usage), 0, 'a safety contact sees no usage');
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000040e", "role": "authenticated"}';
select is((select count(*)::int from public.elder_usage), 0, 'another family sees no usage');

reset role;
set local role anon;
set local request.jwt.claims to '{"role": "anon"}';
select throws_ok('select count(*) from public.elder_usage', '42501', null, 'signed-out visitors are refused outright');

select * from finish();
rollback;
