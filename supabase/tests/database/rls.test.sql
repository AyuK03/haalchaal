-- Who can see and do what. Each block signs in as one person and checks it.
begin;
create extension if not exists pgtap with schema extensions;
select plan(52);

-- People: admin, member, neighbour, safety contact (family 1), an outsider
-- (admin of family 2), the paired phone, a new phone, a demo visitor.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'admin@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'member@test.local'),
  ('00000000-0000-0000-0000-00000000000c', 'neighbour@test.local'),
  ('00000000-0000-0000-0000-00000000000d', 'safety@test.local'),
  ('00000000-0000-0000-0000-00000000000e', 'outsider@test.local'),
  ('00000000-0000-0000-0000-00000000000f', 'phone@test.local'),
  ('00000000-0000-0000-0000-000000000010', 'newphone@test.local'),
  ('00000000-0000-0000-0000-000000000011', 'demo@test.local');
insert into public.families (id, name, created_by) values
  ('00000000-0000-0000-0000-0000000000f1', 'Sharma', '00000000-0000-0000-0000-00000000000a'),
  ('00000000-0000-0000-0000-0000000000f2', 'Verma', '00000000-0000-0000-0000-00000000000e');
insert into public.family_members (family_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-00000000000a', 'admin'),
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-00000000000b', 'member'),
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-00000000000c', 'neighbour'),
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-00000000000d', 'safety_contact'),
  ('00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-00000000000e', 'admin');
insert into public.elders (id, family_id, profile) values
  ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000f1', '{"elder": {"name": "Kamla Devi"}}'),
  ('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000f2', '{}');
insert into public.devices (user_id, elder_id) values
  ('00000000-0000-0000-0000-00000000000f', '00000000-0000-0000-0000-0000000000e1');
insert into public.alerts (id, elder_id, rule, severity, audience) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000e1', 'missed_calls', 'high', 'family'),
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000e1', 'emergency', 'critical', 'circle'),
  ('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000e1', 'abuse', 'high', 'safety_contact');
insert into public.medicine_logs (id, elder_id, slot, medicines, outcome) values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000e1', '2026-12-21T08:00', '{Metformin}', 'taken');

-- Admin
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000000a", "role": "authenticated"}';
select is((select count(*)::int from public.elders), 1, 'admin sees their elder and no other');
select is((select count(*)::int from public.alerts), 2, 'admin sees family and circle alerts, not the abuse report');
with u as (update public.elders set profile = '{"elder": {"name": "Kamla"}}' where id = '00000000-0000-0000-0000-0000000000e1' returning 1)
select is(count(*)::int, 1, 'admin can edit the care profile') from u;
select ok(
  set_config('test.code', public.create_pairing_code('00000000-0000-0000-0000-0000000000e1'), true) ~ '^[0-9]{6}$',
  'admin gets a 6-digit pairing code'
);
select is((select count(*)::int from public.medicine_logs), 1, 'admin sees the medicine log');
select throws_ok(
  $$ insert into public.medicine_logs (id, elder_id, slot, outcome) values (gen_random_uuid(), '00000000-0000-0000-0000-0000000000e1', '2026-12-21T20:00', 'taken') $$,
  '42501', null, 'only the paired phone writes medicine logs'
);
select throws_ok($$ update public.alerts set emailed_at = now() $$, '42501', null, 'nobody marks an alert emailed from the app');
select throws_ok($$ select public.claim_alert_email('00000000-0000-0000-0000-0000000000a1') $$, '42501', null, 'the app cannot send alert emails');
select throws_ok($$ select public.release_alert_email('00000000-0000-0000-0000-0000000000a1') $$, '42501', null, 'the app cannot reset an alert email');

-- Member
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000000b", "role": "authenticated"}';
select is((select count(*)::int from public.elders), 1, 'member sees the elder');
select is((select count(*)::int from public.alerts), 2, 'member sees family and circle alerts');
select is((select count(*)::int from public.medicine_logs), 1, 'member sees the medicine log');
with u as (update public.elders set profile = '{}' where id = '00000000-0000-0000-0000-0000000000e1' returning 1)
select is(count(*)::int, 0, 'member cannot edit the care profile') from u;
select throws_ok($$ select public.create_pairing_code('00000000-0000-0000-0000-0000000000e1') $$, '42501', null, 'member cannot pair a phone');

-- Neighbour
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000000c", "role": "authenticated"}';
select is((select count(*)::int from public.elders), 0, 'neighbour never sees the care profile');
select is((select count(*)::int from public.alerts), 1, 'neighbour sees only circle alerts');
select is((select count(*)::int from public.medicine_logs), 0, 'neighbour never sees medicine logs');

-- Safety contact
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000000d", "role": "authenticated"}';
select is((select count(*)::int from public.elders), 0, 'safety contact never sees the care profile');
select is((select count(*)::int from public.alerts where rule = 'abuse'), 1, 'safety contact sees the abuse report');
select is((select count(*)::int from public.alerts where audience = 'family'), 0, 'safety contact does not see family-only alerts');

-- Outsider
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000000e", "role": "authenticated"}';
select is((select count(*)::int from public.elders where id = '00000000-0000-0000-0000-0000000000e1'), 0, 'outsider cannot see another family''s elder');
select is((select count(*)::int from public.alerts), 0, 'outsider sees none of another family''s alerts');
select is((select count(*)::int from public.medicine_logs), 0, 'another family cannot read medicine logs');
select throws_ok(
  $$ insert into public.notes (elder_id, author_id, text) values ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-00000000000e', 'hello') $$,
  '42501', null, 'outsider cannot leave a note for another family'
);

-- The paired phone
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000000f", "role": "authenticated", "is_anonymous": true}';
select is((select count(*)::int from public.elders), 1, 'the paired phone reads its elder''s profile');
select lives_ok(
  $$ insert into public.daily_summaries (id, elder_id, slot, status) values (gen_random_uuid(), '00000000-0000-0000-0000-0000000000e1', now(), 'answered') $$,
  'the paired phone writes a daily summary'
);
select throws_ok(
  $$ insert into public.daily_summaries (id, elder_id, slot, status) values (gen_random_uuid(), '00000000-0000-0000-0000-0000000000e2', now(), 'answered') $$,
  '42501', null, 'the paired phone cannot write for another elder'
);
select lives_ok(
  $$ insert into public.daily_summaries (id, elder_id, slot, status, mood, outing, people_met, concerns, summary, minutes)
     values (gen_random_uuid(), '00000000-0000-0000-0000-0000000000e1', now(), 'answered', 'good', 'park walk',
             '{Sharma ji}', '{knee pain}', 'Amma talked with Saathi for 4 min.', 4) $$,
  'the paired phone saves a full call summary, as the app sends it'
);
select lives_ok(
  $$ insert into public.alerts (id, elder_id, rule, severity, audience) values (gen_random_uuid(), '00000000-0000-0000-0000-0000000000e1', 'fall', 'high', 'circle') $$,
  'the paired phone raises an alert during a call'
);
select lives_ok(
  $$ insert into public.medicine_logs (id, elder_id, slot, medicines, outcome) values (gen_random_uuid(), '00000000-0000-0000-0000-0000000000e1', '2026-12-21T13:00', '{Amlodipine, Vitamin D}', 'later') $$,
  'the paired phone records a medicine reminder'
);
select throws_ok(
  $$ insert into public.medicine_logs (id, elder_id, slot, outcome) values (gen_random_uuid(), '00000000-0000-0000-0000-0000000000e2', '2026-12-21T13:00', 'taken') $$,
  '42501', null, 'the paired phone cannot record medicines for another elder'
);
select lives_ok(
  $$ insert into public.alerts (id, elder_id, rule, severity, audience, detail)
     values (gen_random_uuid(), '00000000-0000-0000-0000-0000000000e1', 'help_button', 'critical', 'circle', 'Location (within 18 m): https://maps.google.com/?q=26.84669,80.94617') $$,
  'the Help button raises a critical alert with the location'
);
select throws_ok(
  $$ update public.devices set elder_id = '00000000-0000-0000-0000-0000000000e2' where user_id = '00000000-0000-0000-0000-00000000000f' $$,
  '42501', null, 'the paired phone cannot move itself to another elder'
);

-- A new phone pairs with the code
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-000000000010", "role": "authenticated", "is_anonymous": true}';
select is(
  public.redeem_pairing(case when current_setting('test.code') = '999999' then '999998' else '999999' end),
  null, 'a wrong code pairs nothing'
);
select is(public.redeem_pairing(current_setting('test.code')), '00000000-0000-0000-0000-0000000000e1'::uuid, 'the right code pairs the phone');
select is(public.redeem_pairing(current_setting('test.code')), null, 'a code works only once');
select is((select count(*)::int from public.elders), 1, 'the newly paired phone reads its elder');
select throws_ok($$ select public.create_family('Mine') $$, '42501', null, 'an anonymous phone cannot create a family');

-- A demo visitor
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-000000000011", "role": "authenticated", "is_anonymous": true}';
select is((select bool_and(public.bump_usage('llm')) from generate_series(1, 20)), true, 'a demo visitor gets 20 model requests a day');
select is(public.bump_usage('llm'), false, 'the 21st is refused');

-- Signed out
reset role;
set local role anon;
set local request.jwt.claims to '{"role": "anon"}';
select throws_ok('select count(*) from public.elders', '42501', null, 'signed-out visitors are refused outright');
select ok((public.health() ->> 'ok')::boolean, 'the health check reads the database');

-- The family app adds a parent with "insert ... returning id".
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000000a", "role": "authenticated"}';
select lives_ok(
  $$insert into public.elders (family_id, profile) values ('00000000-0000-0000-0000-0000000000f1', '{}') returning id$$,
  'admin adds a parent and gets its id back'
);
select throws_ok(
  $$insert into public.elders (family_id, profile) values ('00000000-0000-0000-0000-0000000000f2', '{}') returning id$$,
  '42501', null, 'nobody adds a parent to another family'
);

-- Table privileges match the live project (which grants nothing by default).
reset role;
select ok(has_table_privilege('authenticated', 'public.elders', 'select'), 'signed-in users can reach elders (RLS then filters rows)');
select ok(has_table_privilege('authenticated', 'public.families', 'select'), 'signed-in users can reach families');
select ok(not has_table_privilege('authenticated', 'public.pairing_codes', 'select'), 'pairing codes are reachable only through functions');
select ok(not has_table_privilege('anon', 'public.elders', 'select'), 'no access without signing in');
select ok(has_table_privilege('authenticated', 'public.medicine_logs', 'insert'), 'the phone can reach medicine logs (RLS then checks the elder)');

-- Alert email (run by the alert-email function with the service role).
update public.elders set profile = '{"elder": {"name": "Kamla Devi"}, "emergencyContacts": [{"name": "Rohit", "relation": "beta", "phone": "+447700900123", "email": "rohit@example.com"}]}'
where id = '00000000-0000-0000-0000-0000000000e1';
select ok(
  (public.claim_alert_email('00000000-0000-0000-0000-0000000000a2') -> 'recipients') @> '["admin@test.local", "member@test.local", "neighbour@test.local", "rohit@example.com"]'::jsonb,
  'a circle alert emails the whole circle and the emergency contacts'
);
select is(public.claim_alert_email('00000000-0000-0000-0000-0000000000a2'), null, 'an alert is emailed only once');
select is(public.claim_alert_email('00000000-0000-0000-0000-0000000000a3') -> 'recipients', '["safety@test.local"]'::jsonb, 'an abuse report is emailed to safety contacts only');

select * from finish();
rollback;
