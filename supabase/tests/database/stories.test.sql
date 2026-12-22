-- Stories ("Ask Papa") and family photos: who may ask, answer, read and remove them.
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

-- Admin, member, neighbour (family 1), an outsider (admin of family 2), each family's paired phone.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000020a', 'admin@stories.local'),
  ('00000000-0000-0000-0000-00000000020b', 'member@stories.local'),
  ('00000000-0000-0000-0000-00000000020c', 'neighbour@stories.local'),
  ('00000000-0000-0000-0000-00000000020e', 'outsider@stories.local'),
  ('00000000-0000-0000-0000-00000000020f', 'phone@stories.local'),
  ('00000000-0000-0000-0000-000000000210', 'otherphone@stories.local');
insert into public.families (id, name, created_by) values
  ('00000000-0000-0000-0000-0000000002f1', 'Sharma', '00000000-0000-0000-0000-00000000020a'),
  ('00000000-0000-0000-0000-0000000002f2', 'Verma', '00000000-0000-0000-0000-00000000020e');
insert into public.family_members (family_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000002f1', '00000000-0000-0000-0000-00000000020a', 'admin'),
  ('00000000-0000-0000-0000-0000000002f1', '00000000-0000-0000-0000-00000000020b', 'member'),
  ('00000000-0000-0000-0000-0000000002f1', '00000000-0000-0000-0000-00000000020c', 'neighbour'),
  ('00000000-0000-0000-0000-0000000002f2', '00000000-0000-0000-0000-00000000020e', 'admin');
insert into public.elders (id, family_id, profile) values
  ('00000000-0000-0000-0000-0000000002e1', '00000000-0000-0000-0000-0000000002f1', '{}'),
  ('00000000-0000-0000-0000-0000000002e2', '00000000-0000-0000-0000-0000000002f2', '{}');
insert into public.devices (user_id, elder_id) values
  ('00000000-0000-0000-0000-00000000020f', '00000000-0000-0000-0000-0000000002e1'),
  ('00000000-0000-0000-0000-000000000210', '00000000-0000-0000-0000-0000000002e2');
-- Family 2's own question, to test that no phone reaches another parent's stories.
insert into public.stories (id, elder_id, author_id, question)
values ('00000000-0000-0000-0000-0000000002b2', '00000000-0000-0000-0000-0000000002e2', '00000000-0000-0000-0000-00000000020e', 'Aapka pehla ghar kaisa tha?');

-- The family asks
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000020b", "role": "authenticated"}';
select lives_ok(
  $$ insert into public.stories (id, elder_id, author_id, from_name, question)
     values ('00000000-0000-0000-0000-0000000002b1', '00000000-0000-0000-0000-0000000002e1', '00000000-0000-0000-0000-00000000020b', 'Rohit', 'Amma, aapki shaadi kaise hui thi?') $$,
  'a family member asks the parent a question'
);
select throws_ok(
  $$ insert into public.stories (elder_id, author_id, question, answer)
     values ('00000000-0000-0000-0000-0000000002e1', '00000000-0000-0000-0000-00000000020b', 'Kaisi ho?', 'Made up answer') $$,
  '42501', null, 'the family cannot write the answer themselves'
);
select throws_ok(
  $$ insert into public.stories (elder_id, author_id, question) values ('00000000-0000-0000-0000-0000000002e2', '00000000-0000-0000-0000-00000000020b', 'Hello?') $$,
  '42501', null, 'nobody asks another family''s parent'
);
select throws_ok(
  $$ update public.stories set answer = 'changed' where id = '00000000-0000-0000-0000-0000000002b1' $$,
  '42501', null, 'the family cannot edit a story'
);
select lives_ok(
  $$ insert into storage.objects (bucket_id, name) values ('photos', '00000000-0000-0000-0000-0000000002e1/rohit.jpg') $$,
  'a family member adds a photo to their parent''s folder'
);

set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000020c", "role": "authenticated"}';
select throws_ok(
  $$ insert into public.stories (elder_id, author_id, question) values ('00000000-0000-0000-0000-0000000002e1', '00000000-0000-0000-0000-00000000020c', 'Kya haal hai?') $$,
  '42501', null, 'a neighbour does not ask story questions'
);
select is((select count(*)::int from public.stories), 0, 'a neighbour does not read the stories');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('photos', '00000000-0000-0000-0000-0000000002e1/x.jpg') $$,
  '42501', null, 'a neighbour does not add photos'
);

set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000020e", "role": "authenticated"}';
select is((select count(*)::int from public.stories where elder_id = '00000000-0000-0000-0000-0000000002e1'), 0, 'an outsider reads none of the stories');
select is((select count(*)::int from storage.objects where bucket_id = 'photos' and name like '00000000-0000-0000-0000-0000000002e1/%'), 0, 'an outsider sees none of the photos');

-- The paired phone asks and hears the answer
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000020f", "role": "authenticated"}';
select is((select count(*)::int from public.stories), 1, 'the paired phone reads its own parent''s questions only');
select is((select count(*)::int from storage.objects where bucket_id = 'photos'), 1, 'the paired phone sees the family''s photos');
select lives_ok(
  $$ insert into public.story_answers (id, story_id, elder_id, answer)
     values ('00000000-0000-0000-0000-0000000002c1', '00000000-0000-0000-0000-0000000002b1', '00000000-0000-0000-0000-0000000002e1', 'Hamari shaadi Almora mein hui thi, baarish ho rahi thi.') $$,
  'the paired phone sends the answer it heard'
);
select lives_ok(
  $$ insert into public.story_answers (id, story_id, elder_id, answer)
     values ('00000000-0000-0000-0000-0000000002c2', '00000000-0000-0000-0000-0000000002b1', '00000000-0000-0000-0000-0000000002e1', 'Kuch aur') $$,
  'a second call''s answer is accepted too'
);
select throws_ok(
  $$ insert into public.story_answers (id, story_id, elder_id, answer)
     values ('00000000-0000-0000-0000-0000000002c3', '00000000-0000-0000-0000-0000000002b2', '00000000-0000-0000-0000-0000000002e1', 'x') $$,
  '42501', null, 'a phone cannot answer another parent''s question'
);

set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-000000000210", "role": "authenticated"}';
select throws_ok(
  $$ insert into public.story_answers (id, story_id, elder_id, answer)
     values ('00000000-0000-0000-0000-0000000002c4', '00000000-0000-0000-0000-0000000002b1', '00000000-0000-0000-0000-0000000002e1', 'x') $$,
  '42501', null, 'another parent''s phone cannot answer'
);

-- The family reads the story; the first answer stays
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000020a", "role": "authenticated"}';
select is(
  (select answer || ' | ' || tries from public.stories where id = '00000000-0000-0000-0000-0000000002b1'),
  'Hamari shaadi Almora mein hui thi, baarish ho rahi thi. | 2',
  'the family reads the first answer, and how many calls asked'
);
select ok((public.export_elder_data('00000000-0000-0000-0000-0000000002e1') -> 'stories') ->> 0 is not null, 'the download includes the stories');

-- Deleting the last admin's account names the parents whose folders must be emptied
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000020e", "role": "authenticated"}';
select is(
  public.prepare_account_deletion() -> 'elders',
  '["00000000-0000-0000-0000-0000000002e2"]'::jsonb,
  'account deletion returns the parents whose photos and notes go'
);

select * from finish();
rollback;
