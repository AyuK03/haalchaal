-- The elder policies looked the row up by its own id (elder_role(id)), which a
-- row being inserted is not yet visible to: "insert ... returning" then failed
-- RLS for the admin. Check the row's family instead; who gets access is unchanged.
drop policy "family and the paired phone see the elder" on public.elders;
drop policy "admins edit the profile" on public.elders;
drop policy "admins remove an elder" on public.elders;

create policy "family and the paired phone see the elder" on public.elders for select to authenticated
  using (public.family_role(family_id) in ('admin', 'member') or public.is_elder_device(id));
create policy "admins edit the profile" on public.elders for update to authenticated
  using (public.family_role(family_id) = 'admin') with check (public.family_role(family_id) = 'admin');
create policy "admins remove an elder" on public.elders for delete to authenticated
  using (public.family_role(family_id) = 'admin');
