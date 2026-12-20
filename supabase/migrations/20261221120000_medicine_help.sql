-- Medicine reminders, the Help button's email, and profile changes reaching the
-- parent's phone while the app is open.

-- What the parent did with each medicine reminder. Written only by the paired
-- phone (ids made on the phone, so a retried upload never duplicates a row).
create table public.medicine_logs (
  id uuid primary key,
  elder_id uuid not null references public.elders (id) on delete cascade,
  slot text not null check (slot ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$'), -- the parent's local clock
  medicines text[] not null default '{}' check (cardinality(medicines) <= 15),
  outcome text not null check (outcome in ('taken', 'later', 'missed')),
  created_at timestamptz not null default now()
);
create index medicine_logs_elder_idx on public.medicine_logs (elder_id, created_at desc);

alter table public.medicine_logs enable row level security;
create policy "family and the phone see medicine logs" on public.medicine_logs for select to authenticated
  using (public.elder_role(elder_id) in ('admin', 'member') or public.is_elder_device(elder_id));
create policy "the paired phone writes medicine logs" on public.medicine_logs for insert to authenticated
  with check (public.is_elder_device(elder_id));
revoke all on public.medicine_logs from anon, authenticated;
grant select, insert on public.medicine_logs to authenticated;

-- Email for urgent alerts: sent once, by the alert-email function.
alter table public.alerts add column emailed_at timestamptz;

-- Marks the alert emailed and returns what the email needs, or null if it was
-- already sent. Recipients follow the alert's audience: an abuse report goes to
-- safety contacts only, never to the family's emergency contacts.
create function public.claim_alert_email(alert uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.alerts; e public.elders; recipients text[];
begin
  update public.alerts set emailed_at = now() where id = alert and emailed_at is null returning * into a;
  if a.id is null then
    return null;
  end if;
  select * into e from public.elders where id = a.elder_id;
  select coalesce(array_agg(distinct r.email), '{}') into recipients from (
    select u.email::text as email
    from public.family_members fm join auth.users u on u.id = fm.user_id
    where fm.family_id = e.family_id and u.email is not null
      and case a.audience
        when 'safety_contact' then fm.role = 'safety_contact'
        when 'circle' then true
        else fm.role in ('admin', 'member')
      end
    union
    select c ->> 'email'
    from jsonb_array_elements(case when jsonb_typeof(e.profile -> 'emergencyContacts') = 'array' then e.profile -> 'emergencyContacts' else '[]'::jsonb end) c
    where a.audience <> 'safety_contact' and coalesce(c ->> 'email', '') <> ''
  ) r;
  return jsonb_build_object(
    'rule', a.rule, 'severity', a.severity, 'detail', a.detail, 'created_at', a.created_at,
    'name', coalesce(e.profile -> 'elder' ->> 'name', 'Your parent'), 'recipients', to_jsonb(recipients)
  );
end $$;
revoke execute on function public.claim_alert_email(uuid) from public, anon, authenticated;
grant execute on function public.claim_alert_email(uuid) to service_role;

-- A send that failed gives the claim back, so the next call for the alert can try again.
create function public.release_alert_email(alert uuid) returns void
language sql security definer set search_path = '' as $$
  update public.alerts set emailed_at = null where id = alert;
$$;
revoke execute on function public.release_alert_email(uuid) from public, anon, authenticated;
grant execute on function public.release_alert_email(uuid) to service_role;

-- Each urgent alert asks the alert-email function to send it. Only the id
-- travels; the function reads the rest itself. An alert is never held up or
-- lost because of email.
create extension if not exists pg_net with schema extensions;

create function public.email_alert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.severity in ('critical', 'high') or new.rule in ('help_button', 'callback_request') then
    begin
      perform net.http_post(
        url := 'https://tlrdnbkcwahemdsldnld.supabase.co/functions/v1/alert-email',
        body := jsonb_build_object('alert_id', new.id),
        headers := '{"content-type": "application/json"}'::jsonb
      );
    exception when others then
      raise warning 'alert email not queued: %', sqlerrm;
    end;
  end if;
  return new;
end $$;

create trigger email_alert after insert on public.alerts for each row execute function public.email_alert();

-- The parent's phone listens for profile changes (new medicine times) while the
-- app is open; Realtime still applies the elders select policy.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'elders') then
    alter publication supabase_realtime add table public.elders;
  end if;
end $$;
