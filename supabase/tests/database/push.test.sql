-- Push endpoints, the parent phone's report, who an alert is pushed to, and which
-- daily call slots the server backup ring picks.
begin;
create extension if not exists pgtap with schema extensions;
select plan(31);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'admin@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'member@test.local'),
  ('00000000-0000-0000-0000-00000000000c', 'neighbour@test.local'),
  ('00000000-0000-0000-0000-00000000000d', 'safety@test.local'),
  ('00000000-0000-0000-0000-00000000000e', 'outsider@test.local'),
  ('00000000-0000-0000-0000-00000000000f', 'phone@test.local'),
  ('00000000-0000-0000-0000-000000000010', 'otherphone@test.local');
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
  ('00000000-0000-0000-0000-00000000000f', '00000000-0000-0000-0000-0000000000e1'),
  ('00000000-0000-0000-0000-000000000010', '00000000-0000-0000-0000-0000000000e2');

-- Family members save their own endpoints, and see only their own.
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000000a", "role": "authenticated"}';
select lives_ok($$ select public.save_push_endpoint('fcm', 'fcm-token-admin-phone-0001') $$, 'admin saves a phone token');
select lives_ok(
  $$ select public.save_push_endpoint('web', 'https://fcm.googleapis.com/fcm/send/admin-browser', 'BPkey', 'authkey') $$,
  'admin saves a browser subscription'
);
select lives_ok($$ select public.save_push_endpoint('fcm', 'fcm-token-admin-phone-0001') $$, 'saving the same token again is fine');
select is((select count(*)::int from public.push_endpoints), 2, 'admin sees their two endpoints');
select throws_ok(
  $$ select public.save_push_endpoint('web', 'https://push.example/no-keys') $$,
  '23514', null, 'a browser subscription needs its keys'
);
select throws_ok($$ insert into public.push_endpoints (user_id, kind, token) values (auth.uid(), 'fcm', 'fcm-token-direct-insert-01') $$, '42501', null, 'endpoints are saved only through the function');

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000000b", "role": "authenticated"}';
select is((select count(*)::int from public.push_endpoints), 0, 'a member does not see the admin''s endpoints');
select lives_ok($$ select public.save_push_endpoint('fcm', 'fcm-token-member-phone-001') $$, 'member saves a phone token');

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000000c", "role": "authenticated"}';
select lives_ok($$ select public.save_push_endpoint('fcm', 'fcm-token-neighbour-phone') $$, 'neighbour saves a phone token');

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000000d", "role": "authenticated"}';
select lives_ok($$ select public.save_push_endpoint('fcm', 'fcm-token-safety-phone-01') $$, 'safety contact saves a phone token');

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000000e", "role": "authenticated"}';
select lives_ok($$ select public.save_push_endpoint('fcm', 'fcm-token-member-phone-001') $$, 'someone else signs in on the member''s phone');
select is((select count(*)::int from public.push_endpoints), 1, 'the token now belongs to whoever signed in last');
with d as (delete from public.push_endpoints returning 1) select is(count(*)::int, 1, 'a person removes their own endpoint') from d;
select lives_ok($$ select public.save_push_endpoint('fcm', 'fcm-token-member-phone-001') $$, 'and can save it again');

-- The parent's phone (anonymous) reports for its own row only, and is not a family endpoint.
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000000f", "role": "authenticated", "is_anonymous": true}';
select throws_ok($$ select public.save_push_endpoint('fcm', 'fcm-token-parent-phone-01') $$, '42501', null, 'the parent''s anonymous phone gets no family alerts');
select is(public.report_device('fcm-token-parent-phone-01', 'Asia/Kolkata', '{10:30,19:00}'), true, 'the phone reports its token, time zone and call times');
select throws_ok($$ select public.report_device('x', 'Mars/Olympus', '{10:30}') $$, '22023', null, 'an unknown time zone is refused');
select throws_ok($$ select public.report_device('x', 'Asia/Kolkata', '{25:00}') $$, '23514', null, 'a bad call time is refused');
select throws_ok($$ select public.claim_due_rings() $$, '42501', null, 'the app cannot trigger backup rings');
select throws_ok($$ select public.claim_alert_push('00000000-0000-0000-0000-0000000000a1') $$, '42501', null, 'the app cannot claim alert pushes');

reset role;
select is(
  (select call_times from public.devices where user_id = '00000000-0000-0000-0000-000000000010'), '{}'::text[],
  'the report changed no other phone'
);

-- Who an alert is pushed to (the notify function runs these with the service role).
insert into public.alerts (id, elder_id, rule, severity, audience) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000e1', 'missed_calls', 'high', 'family'),
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000e1', 'help_button', 'critical', 'circle'),
  ('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000e1', 'abuse', 'high', 'safety_contact');
select is(
  (select array_agg(e ->> 'token' order by e ->> 'token') from jsonb_array_elements(public.claim_alert_push('00000000-0000-0000-0000-0000000000a1') -> 'endpoints') e),
  '{fcm-token-admin-phone-0001,https://fcm.googleapis.com/fcm/send/admin-browser}'::text[],
  'a family alert goes to admins and members (the member''s phone now belongs to an outsider)'
);
select is(public.claim_alert_push('00000000-0000-0000-0000-0000000000a1'), null, 'an alert is pushed only once');
select is(
  jsonb_array_length(public.claim_alert_push('00000000-0000-0000-0000-0000000000a2') -> 'endpoints'), 4,
  'a circle alert goes to everyone in the circle'
);
select is(
  (select array_agg(e ->> 'token') from jsonb_array_elements(public.claim_alert_push('00000000-0000-0000-0000-0000000000a3') -> 'endpoints') e),
  '{fcm-token-safety-phone-01}'::text[],
  'an abuse report goes to safety contacts only'
);

-- Backup ring: which slots are due. The phone is in India (UTC+5:30), calls at 10:30 and 19:00.
select is(
  (select count(*)::int from public.due_ring_slots('2026-12-21 05:01:00+00')), 0,
  'not yet: the phone''s own alarm gets two minutes to ring first'
);
select is(
  (select array_agg(slot) from public.due_ring_slots('2026-12-21 05:03:00+00')), '{2026-12-21T10:30}'::text[],
  '10:33 in India: the 10:30 slot is due, named in the phone''s local time'
);
select is(
  (select count(*)::int from public.due_ring_slots('2026-12-21 05:41:00+00')), 0,
  'after ten minutes a late ring is no longer sent'
);
update public.devices set call_times = '{23:58}' where user_id = '00000000-0000-0000-0000-00000000000f';
select is(
  (select array_agg(slot) from public.due_ring_slots('2026-12-21 18:33:00+00')), '{2026-12-21T23:58}'::text[],
  'just after midnight, yesterday''s 23:58 call is still found'
);
select is(jsonb_array_length(public.claim_due_rings('2026-12-21 18:33:00+00')), 1, 'the due slot is claimed for sending');
select is(jsonb_array_length(public.claim_due_rings('2026-12-21 18:34:00+00')), 0, 'and never sent twice');

select * from finish();
rollback;
