-- circle_elders(): a neighbour learns which parent their alerts are about, and no more; others learn nothing.
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000030a', 'admin@circle.local'),
  ('00000000-0000-0000-0000-00000000030c', 'neighbour@circle.local'),
  ('00000000-0000-0000-0000-00000000030e', 'outsider@circle.local');
insert into public.families (id, name, created_by) values ('00000000-0000-0000-0000-0000000003f1', 'Sharma', '00000000-0000-0000-0000-00000000030a');
insert into public.family_members (family_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000003f1', '00000000-0000-0000-0000-00000000030a', 'admin'),
  ('00000000-0000-0000-0000-0000000003f1', '00000000-0000-0000-0000-00000000030c', 'neighbour');
insert into public.elders (id, family_id, profile)
values ('00000000-0000-0000-0000-0000000003e1', '00000000-0000-0000-0000-0000000003f1', '{"elder": {"name": "Kamla Devi", "addressAs": "Amma"}}');

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000030c", "role": "authenticated"}';
select is((select count(*)::int from public.elders), 0, 'a neighbour still cannot read the parent''s profile');
select is(
  (select address_as || ' ' || role from public.circle_elders()),
  'Amma neighbour',
  'but learns which parent their alerts are about, and their own role'
);
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-00000000030e", "role": "authenticated"}';
select is((select count(*)::int from public.circle_elders()), 0, 'someone outside the family learns nothing');

select * from finish();
rollback;
