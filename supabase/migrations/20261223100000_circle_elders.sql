-- Neighbours and safety contacts may not read the parent's profile, but they must know
-- which parent their alerts are about: the id and what the family calls them, nothing
-- more. Their alerts are then read through the alerts policy as before.
create function public.circle_elders() returns table (elder_id uuid, address_as text, role public.member_role)
language sql stable security definer set search_path = '' as $$
  select e.id, coalesce(e.profile -> 'elder' ->> 'addressAs', ''), m.role
  from public.family_members m
  join public.elders e on e.family_id = m.family_id
  where m.user_id = auth.uid()
$$;
revoke execute on function public.circle_elders() from public, anon;
grant execute on function public.circle_elders() to authenticated;
