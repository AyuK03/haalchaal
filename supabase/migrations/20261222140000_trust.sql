-- Trust and the family circle: the parent's spoken consent, invites with roles,
-- "a family always has an admin", and deleting or exporting a parent's data.
-- Proven in supabase/tests/database/trust.test.sql.

-- 1. Consent. Only the parent's own paired phone records it (record_consent);
-- every answer is kept in consent_log, so the family and an auditor can see
-- when it was given, declined or withdrawn, and for which wording.

alter table public.elders add column consent_version text check (char_length(consent_version) <= 20);

create table public.consent_log (
  id bigint generated always as identity primary key,
  elder_id uuid not null references public.elders (id) on delete cascade,
  event text not null check (event in ('given', 'declined', 'withdrawn')),
  version text check (char_length(version) <= 20),
  at timestamptz not null default now()
);
create index consent_log_elder_idx on public.consent_log (elder_id, at desc);

alter table public.consent_log enable row level security;
create policy "family and the phone see consent" on public.consent_log for select to authenticated
  using (public.elder_role(elder_id) in ('admin', 'member') or public.is_elder_device(elder_id));
revoke all on public.consent_log from anon, authenticated;
grant select on public.consent_log to authenticated; -- written only by record_consent()

-- The family admin may edit the elder row (the profile), but never the consent:
-- only record_consent() changes it, by setting this flag for its own update.
create function public.guard_consent() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_setting('haalchaal.consent_rpc', true) is distinct from 'on'
     and (tg_op = 'INSERT' and (new.consent_at is not null or new.consent_version is not null)
          or tg_op = 'UPDATE' and (new.consent_at, new.consent_version) is distinct from (old.consent_at, old.consent_version)) then
    raise exception 'only the parent''s phone records consent' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger guard_consent before insert or update on public.elders for each row execute function public.guard_consent();

-- agreed = true: consent given for this wording. false: declined, or withdrawn if it had been given.
create function public.record_consent(elder uuid, agreed boolean, consent_version text) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare prev timestamptz; result timestamptz;
begin
  if not public.is_elder_device(elder) then
    raise exception 'only the parent''s paired phone records consent' using errcode = '42501';
  end if;
  if agreed and coalesce(char_length(consent_version), 0) not between 1 and 20 then
    raise exception 'consent needs the version of the wording' using errcode = '22023';
  end if;
  select e.consent_at into prev from public.elders e where e.id = elder;
  perform set_config('haalchaal.consent_rpc', 'on', true);
  update public.elders e
  set consent_at = case when agreed then now() end,
      consent_version = case when agreed then record_consent.consent_version end
  where e.id = elder
  returning e.consent_at into result;
  perform set_config('haalchaal.consent_rpc', 'off', true);
  insert into public.consent_log (elder_id, event, version)
  values (elder, case when agreed then 'given' when prev is not null then 'withdrawn' else 'declined' end,
          case when agreed then record_consent.consent_version end);
  return result;
end $$;

-- 2. A family always keeps at least one admin: no demoting or removing the last
-- one (directly, or by deleting their account). Deleting the whole family is fine.
create function public.keep_an_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'admin'
     and (tg_op = 'DELETE' or new.role is distinct from 'admin')
     and exists (select 1 from public.families f where f.id = old.family_id)
     and not exists (
       select 1 from public.family_members m
       where m.family_id = old.family_id and m.role = 'admin' and m.user_id <> old.user_id
     ) then
    raise exception 'a family needs at least one admin' using errcode = '23514';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger keep_an_admin before update or delete on public.family_members
  for each row execute function public.keep_an_admin();

-- 3. Invites: an admin makes a short code (and link) for one role; a signed-in
-- family member redeems it once, before it expires. Wrong codes count towards
-- the same 10-an-hour limit as pairing.
create table public.family_invites (
  code text primary key check (code ~ '^[A-HJ-NP-Z2-9]{8}$'),
  family_id uuid not null references public.families (id) on delete cascade,
  role public.member_role not null check (role <> 'admin'),
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '3 days',
  used_at timestamptz,
  used_by uuid references auth.users (id) on delete set null
);
create index family_invites_family_idx on public.family_invites (family_id, created_at desc);

alter table public.family_invites enable row level security;
create policy "admins see their invites" on public.family_invites for select to authenticated
  using (public.family_role(family_id) = 'admin');
create policy "admins cancel their invites" on public.family_invites for delete to authenticated
  using (public.family_role(family_id) = 'admin');
revoke all on public.family_invites from anon, authenticated;
grant select, delete on public.family_invites to authenticated; -- created only by create_invite()

create function public.create_invite(fam uuid, invite_role public.member_role) returns text
language plpgsql security definer set search_path = '' as $$
declare alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; new_code text; b bytea;
begin
  if public.family_role(fam) is distinct from 'admin' then
    raise exception 'only a family admin can invite' using errcode = '42501';
  end if;
  if invite_role = 'admin' then
    raise exception 'invite as member, neighbour or safety contact; make them admin after they join' using errcode = '22023';
  end if;
  delete from public.family_invites where expires_at < now() - interval '30 days';
  loop
    b := extensions.gen_random_bytes(8);
    new_code := '';
    for i in 0..7 loop
      new_code := new_code || substr(alphabet, get_byte(b, i) % 32 + 1, 1);
    end loop;
    begin
      insert into public.family_invites (code, family_id, role, created_by) values (new_code, fam, invite_role, auth.uid());
      exit;
    exception when unique_violation then
      -- try another code
    end;
  end loop;
  return new_code;
end $$;

-- Returns {family_id, role}, or null for a wrong, used or expired code (never
-- raises on a bad code, so the attempt is recorded and the limit holds).
-- Someone already in the family keeps the role they have.
create function public.redeem_invite(invite_code text, display_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare inv public.family_invites; clean text; kept public.member_role;
begin
  if auth.uid() is null or public.is_anonymous() then
    raise exception 'sign in with your email to join a family' using errcode = '42501';
  end if;
  if (select count(*) from public.pairing_attempts a where a.user_id = auth.uid() and a.at > now() - interval '1 hour') >= 10 then
    return null;
  end if;
  insert into public.pairing_attempts (user_id) values (auth.uid());
  clean := upper(regexp_replace(coalesce(invite_code, ''), '[^A-Za-z0-9]', '', 'g'));
  update public.family_invites i set used_at = now(), used_by = auth.uid()
  where i.code = clean and i.used_at is null and i.expires_at > now()
  returning * into inv;
  if inv.code is null then
    return null;
  end if;
  insert into public.family_members (family_id, user_id, role, display_name)
  values (inv.family_id, auth.uid(), inv.role, nullif(left(btrim(coalesce(redeem_invite.display_name, '')), 80), ''))
  on conflict (family_id, user_id) do nothing;
  select m.role into kept from public.family_members m where m.family_id = inv.family_id and m.user_id = auth.uid();
  return jsonb_build_object('family_id', inv.family_id, 'role', kept);
end $$;

-- 4. Delete and export.

-- Deletes the parent and, by cascade, everything about them (summaries, alerts,
-- medicine logs, notes, consent, the paired phone's link). Returns the voice-note
-- paths so the caller (the delete-account function) can remove the files too.
create function public.delete_elder_data(elder uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
declare paths text[];
begin
  if public.elder_role(elder) is distinct from 'admin' then
    raise exception 'only a family admin can delete a parent''s data' using errcode = '42501';
  end if;
  select coalesce(array_agg(n.audio_path) filter (where n.audio_path is not null), '{}') into paths
  from public.notes n where n.elder_id = elder;
  delete from public.elders e where e.id = elder;
  return paths;
end $$;

-- Everything the family holds about the parent, for the admin to download.
-- Abuse reports (audience safety_contact) are left out: the admin may be the
-- person reported. Notes: when and whether delivered, not their content.
create function public.export_elder_data(elder uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare e public.elders;
begin
  if public.elder_role(elder) is distinct from 'admin' then
    raise exception 'only a family admin can download a parent''s data' using errcode = '42501';
  end if;
  select * into e from public.elders where id = elder;
  return jsonb_build_object(
    'exported_at', now(),
    'elder', jsonb_build_object('id', e.id, 'profile', e.profile, 'profile_version', e.profile_version,
                                'consent_at', e.consent_at, 'consent_version', e.consent_version, 'updated_at', e.updated_at),
    'consent_log', coalesce((select jsonb_agg(to_jsonb(c) - 'elder_id' order by c.at) from public.consent_log c where c.elder_id = elder), '[]'),
    'daily_summaries', coalesce((select jsonb_agg(to_jsonb(s) - 'elder_id' order by s.slot) from public.daily_summaries s where s.elder_id = elder), '[]'),
    'alerts', coalesce((select jsonb_agg(to_jsonb(a) - 'elder_id' - 'acked_by' order by a.created_at) from public.alerts a
                        where a.elder_id = elder and a.audience <> 'safety_contact'), '[]'),
    'medicine_logs', coalesce((select jsonb_agg(to_jsonb(m) - 'elder_id' order by m.created_at) from public.medicine_logs m where m.elder_id = elder), '[]'),
    'notes', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'created_at', n.created_at, 'delivered_at', n.delivered_at,
                                                           'has_text', n.text is not null, 'has_voice', n.audio_path is not null) order by n.created_at)
                       from public.notes n where n.elder_id = elder), '[]'),
    'call_coach', coalesce((select jsonb_agg(to_jsonb(k) - 'elder_id' order by k.day) from public.call_coach k where k.elder_id = elder), '[]')
  );
end $$;

-- The database half of "Delete my account", run with the caller's own sign-in
-- by the delete-account function just before it removes the sign-in itself:
--  * families where the caller is the last admin are deleted, with their parents;
--  * families they started but others still run are handed to another admin;
--  * their notes, counters and attempts go.
-- Returns the voice-note paths to remove from Storage.
create function public.prepare_account_deletion() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); paths text[]; doomed uuid[];
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  select coalesce(array_agg(m.family_id), '{}') into doomed
  from public.family_members m
  where m.user_id = me and m.role = 'admin'
    and not exists (select 1 from public.family_members o where o.family_id = m.family_id and o.role = 'admin' and o.user_id <> me);
  select coalesce(array_agg(n.audio_path) filter (where n.audio_path is not null), '{}') into paths
  from public.notes n
  where n.author_id = me or n.elder_id in (select e.id from public.elders e where e.family_id = any (doomed));
  delete from public.families f where f.id = any (doomed);
  update public.families f
  set created_by = (select o.user_id from public.family_members o where o.family_id = f.id and o.user_id <> me
                    order by (o.role = 'admin') desc, o.created_at limit 1)
  where f.created_by = me
    and exists (select 1 from public.family_members o where o.family_id = f.id and o.user_id <> me);
  delete from public.families f where f.created_by = me; -- started by them, nobody else left in it
  delete from public.notes n where n.author_id = me;
  delete from public.usage_counters u where u.user_id = me;
  delete from public.pairing_attempts a where a.user_id = me;
  return jsonb_build_object('families_deleted', cardinality(doomed), 'paths', to_jsonb(paths));
end $$;

revoke execute on function public.record_consent(uuid, boolean, text), public.create_invite(uuid, public.member_role),
  public.redeem_invite(text, text), public.delete_elder_data(uuid), public.export_elder_data(uuid),
  public.prepare_account_deletion() from public, anon;
grant execute on function public.record_consent(uuid, boolean, text), public.create_invite(uuid, public.member_role),
  public.redeem_invite(text, text), public.delete_elder_data(uuid), public.export_elder_data(uuid),
  public.prepare_account_deletion() to authenticated;
revoke execute on function public.guard_consent(), public.keep_an_admin() from public, anon, authenticated;
