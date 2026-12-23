-- The functions address lives in one private row: the triggers read it, the app cannot.
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

select is(public.functions_url(), 'https://tlrdnbkcwahemdsldnld.supabase.co/functions/v1', 'the triggers read the project''s functions address from one row');
set local role authenticated;
select throws_ok($$ select * from public.private_settings $$, '42501', null, 'a signed-in user cannot read the settings');
select throws_ok($$ select public.functions_url() $$, '42501', null, 'or call the function');

select * from finish();
rollback;
