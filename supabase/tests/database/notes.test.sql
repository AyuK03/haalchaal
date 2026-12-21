-- Family voice notes: who may leave, store, hear and mark them played; and
-- medicines the parent confirms during a call.
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

-- Admin and member (family 1), a neighbour, an outsider (family 2), the paired phone, an unpaired phone.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000010a', 'admin@notes.local'),
  ('00000000-0000-0000-0000-00000000010b', 'member@notes.local'),
  ('00000000-0000-0000-0000-00000000010c', 'neighbour@notes.local'),
  ('00000000-0000-0000-0000-00000000010e', 'outsider@notes.local'),
  ('00000000-0000-0000-0000-00000000010f', 'phone@notes.local'),
  ('00000000-0000-0000-0000-000000000110', 'otherphone@notes.local');
insert into public.families (id, name, created_by) values
  ('00000000-0000-0000-0000-0000000001f1', 'Sharma', '00000000-0000-0000-0000-00000000010a'),
  ('00000000-0000-0000-0000-0000000001f2', 'Verma', '00000000-0000-0000-0000-00000000010e');
insert into public.family_members (family_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000001f1', '00000000-0000-0000-0000-00000000010a', 'admin'),
  ('00000000-0000-0000-0000-0000000001f1', '00000000-0000-0000-0000-00000000010b', 'member'),
  ('00000000-0000-0000-0000-0000000001f1', '00000000-0000-0000-0000-00000000010c', 'neighbour'),
  ('00000000-0000-0000-0000-0000000001f2', '00000000-0000-0000-0000-00000000010e', 'admin');
insert into public.elders (id, family_id, profile) values
  ('00000000-0000-0000-0000-0000000001e1', '00000000-0000-0000-0000-0000000001f1', '{}'),
  ('00000000-0000-0000-0000-0000000001e2', '00000000-0000-0000-0000-0000000001f2', '{}');
insert into public.devices (user_id, elder_id) values
  ('00000000-0000-0000-0000-00000000010f', '00000000-0000-0000-0000-0000000001e1'),
  ('00000000-0000-0000-0000-000000000110', '00000000-0000-0000-0000-0000000001e2');

-- Member leaves a voice note and a text note
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000010b", "role": "authenticated"}';
select lives_ok(
  $$ insert into storage.objects (bucket_id, name) values ('notes', '00000000-0000-0000-0000-0000000001e1/v1.m4a') $$,
  'a family member uploads a voice note to their parent''s folder'
);
select lives_ok(
  $$ insert into public.notes (id, elder_id, author_id, audio_path, from_name)
     values ('00000000-0000-0000-0000-0000000001a1', '00000000-0000-0000-0000-0000000001e1', '00000000-0000-0000-0000-00000000010b', '00000000-0000-0000-0000-0000000001e1/v1.m4a', 'Rohit') $$,
  'a family member leaves a voice note'
);
select lives_ok(
  $$ insert into public.notes (id, elder_id, author_id, text, from_name)
     values ('00000000-0000-0000-0000-0000000001a2', '00000000-0000-0000-0000-0000000001e1', '00000000-0000-0000-0000-00000000010b', 'Kal aaunga, Amma', 'Rohit') $$,
  'a family member leaves a text note'
);
select throws_ok(
  $$ insert into public.notes (elder_id, author_id, audio_path) values ('00000000-0000-0000-0000-0000000001e1', '00000000-0000-0000-0000-00000000010b', '00000000-0000-0000-0000-0000000001e2/x.m4a') $$,
  '42501', null, 'a note cannot point at another parent''s audio'
);
select throws_ok(
  $$ insert into public.notes (elder_id, author_id, text, from_name) values ('00000000-0000-0000-0000-0000000001e1', '00000000-0000-0000-0000-00000000010b', 'hi', repeat('x', 41)) $$,
  '23514', null, 'the sender''s name is at most 40 letters'
);
select throws_ok(
  $$ select public.mark_note_delivered('00000000-0000-0000-0000-0000000001a2') $$,
  '42501', null, 'family cannot mark a note as played'
);
select is((select count(*)::int from storage.objects where bucket_id = 'notes'), 1, 'a family member hears the voice note');

-- Neighbour
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000010c", "role": "authenticated"}';
select is((select count(*)::int from storage.objects where bucket_id = 'notes'), 0, 'a neighbour cannot hear family voice notes');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('notes', '00000000-0000-0000-0000-0000000001e1/n.m4a') $$,
  '42501', null, 'a neighbour cannot upload a voice note'
);

-- Outsider
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000010e", "role": "authenticated"}';
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('notes', '00000000-0000-0000-0000-0000000001e1/o.m4a') $$,
  '42501', null, 'another family cannot upload into this parent''s folder'
);
select is((select count(*)::int from storage.objects where bucket_id = 'notes'), 0, 'another family cannot hear the voice note');

-- The paired phone
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000010f", "role": "authenticated", "is_anonymous": true}';
select is((select count(*)::int from storage.objects where bucket_id = 'notes'), 1, 'the paired phone hears the voice note');
select is(public.mark_note_delivered('00000000-0000-0000-0000-0000000001a1'), true, 'the paired phone marks a note as played');
select is(public.mark_note_delivered('00000000-0000-0000-0000-0000000001a1'), false, 'a note is marked played only once');
select throws_ok(
  $$ update public.notes set delivered_at = now() - interval '1 day' where id = '00000000-0000-0000-0000-0000000001a2' $$,
  '42501', null, 'the played time is set only by the server'
);
select lives_ok(
  $$ insert into public.medicine_logs (id, elder_id, slot, medicines, outcome) values (gen_random_uuid(), '00000000-0000-0000-0000-0000000001e1', '2026-12-22T08:00', '{Metformin}', 'taken_in_call') $$,
  'the phone records a dose the parent confirmed in the call'
);

-- Another parent's phone
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-000000000110", "role": "authenticated", "is_anonymous": true}';
select throws_ok(
  $$ select public.mark_note_delivered('00000000-0000-0000-0000-0000000001a2') $$,
  '42501', null, 'another parent''s phone cannot mark the note'
);
select is((select count(*)::int from storage.objects where bucket_id = 'notes'), 0, 'another parent''s phone cannot hear the voice note');

select * from finish();
rollback;
