-- Consent, the family circle (invites, roles, always an admin), export and delete.
-- Each block signs in as one person and checks what they can and cannot do.
begin;
create extension if not exists pgtap with schema extensions;
select plan(56);

-- People: admin, member, neighbour, safety contact (family 1), an outsider
-- (admin of family 2), the paired phone, an invitee, a second invitee.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'admin@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'member@test.local'),
  ('00000000-0000-0000-0000-00000000000c', 'neighbour@test.local'),
  ('00000000-0000-0000-0000-00000000000d', 'safety@test.local'),
  ('00000000-0000-0000-0000-00000000000e', 'outsider@test.local'),
  ('00000000-0000-0000-0000-00000000000f', 'phone@test.local'),
  ('00000000-0000-0000-0000-000000000012', 'invitee@test.local'),
  ('00000000-0000-0000-0000-000000000013', 'late@test.local');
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
  ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000f1', '{"elder": {"name": "Kamla Devi", "addressAs": "Amma"}}'),
  ('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000f2', '{}');
insert into public.devices (user_id, elder_id) values
  ('00000000-0000-0000-0000-00000000000f', '00000000-0000-0000-0000-0000000000e1');
insert into public.alerts (id, elder_id, rule, severity, audience) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000e1', 'missed_calls', 'high', 'family'),
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000e1', 'emergency', 'critical', 'circle'),
  ('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000e1', 'abuse', 'high', 'safety_contact');
insert into public.daily_summaries (id, elder_id, slot, status, mood) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000e1', now(), 'answered', 'good');
insert into public.notes (elder_id, author_id, text, audio_path) values
  ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-00000000000a', 'Call you tonight', 'e1/note-1.m4a');

-- Consent: only the parent's own phone records it
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000000a", "role": "authenticated"}';
select throws_ok(
  $$ update public.elders set consent_at = now() where id = '00000000-0000-0000-0000-0000000000e1' $$,
  '42501', null, 'the family admin cannot mark consent themselves'
);
select throws_ok(
  $$ select public.record_consent('00000000-0000-0000-0000-0000000000e1', true, 'hi-1') $$,
  '42501', null, 'the family admin cannot record consent through the function'
);
select lives_ok(
  $$ update public.elders set profile = '{"elder": {"name": "Kamla Devi", "addressAs": "Amma"}}' where id = '00000000-0000-0000-0000-0000000000e1' $$,
  'the admin still edits the care profile'
);

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000000f", "role": "authenticated", "is_anonymous": true}';
select ok(public.record_consent('00000000-0000-0000-0000-0000000000e1', true, 'hi-1') is not null, 'the paired phone records the parent''s yes');
select is((select consent_version from public.elders where id = '00000000-0000-0000-0000-0000000000e1'), 'hi-1', 'with the version of the wording they heard');
select throws_ok(
  $$ select public.record_consent('00000000-0000-0000-0000-0000000000e1', true, null) $$,
  '22023', null, 'a yes without the wording''s version is refused'
);
select throws_ok(
  $$ select public.record_consent('00000000-0000-0000-0000-0000000000e2', true, 'hi-1') $$,
  '42501', null, 'the phone cannot record consent for another parent'
);
select is(public.record_consent('00000000-0000-0000-0000-0000000000e1', false, null), null, 'the parent can withdraw: consent is cleared');

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000000b", "role": "authenticated"}';
select is(
  (select array_agg(event order by id) from public.consent_log),
  '{given,withdrawn}'::text[], 'the family sees when consent was given and withdrawn'
);
select is((select consent_at from public.elders where id = '00000000-0000-0000-0000-0000000000e1'), null, 'the family sees consent is off');

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000000c", "role": "authenticated"}';
select is((select count(*)::int from public.consent_log), 0, 'a neighbour does not see the consent record');

-- Who sees abuse reports: safety contacts only
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000000a", "role": "authenticated"}';
select is((select count(*)::int from public.alerts where audience = 'safety_contact'), 0, 'the admin never sees an abuse report');
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000000b", "role": "authenticated"}';
select is((select count(*)::int from public.alerts where audience = 'safety_contact'), 0, 'a member never sees an abuse report');
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000000c", "role": "authenticated"}';
select is((select count(*)::int from public.alerts where audience = 'safety_contact'), 0, 'a neighbour never sees an abuse report');
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000000d", "role": "authenticated"}';
select is((select count(*)::int from public.alerts where audience = 'safety_contact'), 1, 'the safety contact sees the abuse report');

-- Invites
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000000b", "role": "authenticated"}';
select throws_ok(
  $$ select public.create_invite('00000000-0000-0000-0000-0000000000f1', 'member') $$,
  '42501', null, 'a member cannot invite'
);
select is((select count(*)::int from public.family_invites), 0, 'a member does not see invites');

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000000a", "role": "authenticated"}';
select ok(
  set_config('test.invite', public.create_invite('00000000-0000-0000-0000-0000000000f1', 'safety_contact'), true) ~ '^[A-HJ-NP-Z2-9]{8}$',
  'the admin gets an 8-letter invite code'
);
select throws_ok(
  $$ select public.create_invite('00000000-0000-0000-0000-0000000000f1', 'admin') $$,
  '22023', null, 'nobody is invited straight in as admin'
);
select throws_ok(
  $$ select public.create_invite('00000000-0000-0000-0000-0000000000f2', 'member') $$,
  '42501', null, 'nobody invites into another family'
);
select is((select count(*)::int from public.family_invites), 1, 'the admin sees their invite');

reset role;
insert into public.family_invites (code, family_id, role, created_by, expires_at) values
  ('EXPRED22', '00000000-0000-0000-0000-0000000000f1', 'member', '00000000-0000-0000-0000-00000000000a', now() - interval '1 minute');
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-000000000012", "role": "authenticated"}';
select is(public.redeem_invite('ZZZZZZZZ', 'Neha'), null, 'a wrong invite code joins nothing');
select is(public.redeem_invite('EXPRED22', 'Neha'), null, 'an expired invite joins nothing');
select is(
  public.redeem_invite(lower(substr(current_setting('test.invite'), 1, 4)) || '-' || substr(current_setting('test.invite'), 5), 'Neha') ->> 'role',
  'safety_contact', 'the invitee joins with the role chosen (code typed in lower case, with a dash)'
);
select is(public.redeem_invite(current_setting('test.invite'), 'Neha'), null, 'an invite works only once');
select is((select display_name from public.family_members where user_id = '00000000-0000-0000-0000-000000000012'), 'Neha', 'the circle shows the name they gave');
select is((select count(*)::int from public.alerts where rule = 'abuse'), 1, 'the new safety contact sees abuse reports');
select is((select count(*)::int from public.alerts where audience = 'family'), 0, 'but not family-only alerts');
select is((select count(*)::int from public.elders), 0, 'and never the care profile');

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000000f", "role": "authenticated", "is_anonymous": true}';
select throws_ok($$ select public.redeem_invite('ABCDEFGH', 'Phone') $$, '42501', null, 'the parent''s anonymous phone cannot join as family');

-- Ten wrong tries in an hour lock invites, as with pairing.
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000000a", "role": "authenticated"}';
select ok(set_config('test.invite2', public.create_invite('00000000-0000-0000-0000-0000000000f1', 'member'), true) is not null, 'the admin makes another invite');
reset role;
insert into public.pairing_attempts (user_id) select '00000000-0000-0000-0000-000000000013' from generate_series(1, 10);
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-000000000013", "role": "authenticated"}';
select is(public.redeem_invite(current_setting('test.invite2'), 'Guess'), null, 'after ten tries in an hour even a right code waits');

-- Download everything (admin only, without abuse reports)
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000000a", "role": "authenticated"}';
select is(public.export_elder_data('00000000-0000-0000-0000-0000000000e1') -> 'elder' ->> 'id', '00000000-0000-0000-0000-0000000000e1', 'the admin downloads the parent''s data');
select is(jsonb_array_length(public.export_elder_data('00000000-0000-0000-0000-0000000000e1') -> 'daily_summaries'), 1, 'with the call summaries');
select ok(
  not exists (select 1 from jsonb_array_elements(public.export_elder_data('00000000-0000-0000-0000-0000000000e1') -> 'alerts') a where a ->> 'audience' = 'safety_contact'),
  'the download leaves out abuse reports (the admin may be the one reported)'
);
select is(
  public.export_elder_data('00000000-0000-0000-0000-0000000000e1') -> 'notes' -> 0 ->> 'has_voice', 'true',
  'notes are listed as metadata'
);
select ok(not (public.export_elder_data('00000000-0000-0000-0000-0000000000e1') -> 'notes' -> 0 ? 'text'), 'without their content');

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000000b", "role": "authenticated"}';
select throws_ok($$ select public.export_elder_data('00000000-0000-0000-0000-0000000000e1') $$, '42501', null, 'a member cannot download everything');
select throws_ok($$ select public.delete_elder_data('00000000-0000-0000-0000-0000000000e1') $$, '42501', null, 'a member cannot delete the parent''s data');

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000000e", "role": "authenticated"}';
select throws_ok($$ select public.export_elder_data('00000000-0000-0000-0000-0000000000e1') $$, '42501', null, 'another family cannot download it');
select throws_ok($$ select public.delete_elder_data('00000000-0000-0000-0000-0000000000e1') $$, '42501', null, 'another family cannot delete it');

-- Delete all of the parent's data
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000000a", "role": "authenticated"}';
select is(public.delete_elder_data('00000000-0000-0000-0000-0000000000e1'), '{e1/note-1.m4a}'::text[], 'the admin deletes the parent and gets the voice files to remove');
reset role;
select is(
  (select count(*)::int from public.daily_summaries where elder_id = '00000000-0000-0000-0000-0000000000e1')
  + (select count(*)::int from public.alerts where elder_id = '00000000-0000-0000-0000-0000000000e1')
  + (select count(*)::int from public.notes where elder_id = '00000000-0000-0000-0000-0000000000e1')
  + (select count(*)::int from public.consent_log where elder_id = '00000000-0000-0000-0000-0000000000e1')
  + (select count(*)::int from public.devices where elder_id = '00000000-0000-0000-0000-0000000000e1'),
  0, 'summaries, alerts, notes, consent and the phone link all go with it'
);
select is((select count(*)::int from public.family_members where family_id = '00000000-0000-0000-0000-0000000000f1'), 5, 'the family circle itself stays');

-- A family always keeps an admin
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000000a", "role": "authenticated"}';
select throws_ok(
  $$ update public.family_members set role = 'member' where user_id = '00000000-0000-0000-0000-00000000000a' $$,
  '23514', null, 'the last admin cannot step down'
);
select throws_ok(
  $$ delete from public.family_members where user_id = '00000000-0000-0000-0000-00000000000a' $$,
  '23514', null, 'the last admin cannot leave'
);
select lives_ok(
  $$ update public.family_members set role = 'admin' where user_id = '00000000-0000-0000-0000-00000000000b' $$,
  'the admin makes a member a second admin'
);
select lives_ok(
  $$ delete from public.family_members where user_id = '00000000-0000-0000-0000-00000000000a' $$,
  'with another admin, they can leave'
);

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000000b", "role": "authenticated"}';
with u as (update public.family_members set role = 'admin' where user_id = '00000000-0000-0000-0000-00000000000c' returning 1)
select is(count(*)::int, 1, 'the new admin changes roles') from u;
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000000d", "role": "authenticated"}';
with u as (update public.family_members set role = 'admin' where user_id = '00000000-0000-0000-0000-00000000000d' returning 1)
select is(count(*)::int, 0, 'a safety contact cannot make themselves admin') from u;

-- Delete my account (the database half)
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000000a", "role": "authenticated"}';
select is((public.prepare_account_deletion() ->> 'families_deleted')::int, 0, 'someone who is not the last admin deletes no family');
reset role;
select is(
  (select fm.role from public.families f join public.family_members fm on fm.family_id = f.id and fm.user_id = f.created_by
   where f.id = '00000000-0000-0000-0000-0000000000f1'),
  'admin'::public.member_role, 'the family they started passes to an admin, so their sign-in can go'
);

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000000e", "role": "authenticated"}';
select is((public.prepare_account_deletion() ->> 'families_deleted')::int, 1, 'the last admin''s family is deleted with their account');
reset role;
select is((select count(*)::int from public.elders where id = '00000000-0000-0000-0000-0000000000e2'), 0, 'and so is that family''s parent');

-- Table privileges: these rows are written only through the functions above.
select ok(not has_table_privilege('authenticated', 'public.consent_log', 'insert'), 'nobody writes the consent record directly');
select ok(not has_table_privilege('authenticated', 'public.family_invites', 'insert'), 'invites are made only by create_invite');

select * from finish();
rollback;
