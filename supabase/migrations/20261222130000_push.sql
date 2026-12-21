-- Push: alerts reach the family's phones and browsers without opening the app, and a
-- server backup ring for parents' phones whose maker kills the app's alarms. Both are
-- sent by the notify function; without its secrets nothing is sent and nothing breaks.

-- Where a family member gets alerts: an Android phone (FCM token) or a browser
-- (web push subscription: the endpoint URL and its two keys).
create table public.push_endpoints (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('fcm', 'web')),
  token text not null unique check (char_length(token) between 20 and 1000),
  p256dh text check (char_length(p256dh) <= 200),
  auth text check (char_length(auth) <= 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (kind = 'fcm' or (token like 'https://%' and p256dh is not null and auth is not null))
);
create index push_endpoints_user_idx on public.push_endpoints (user_id);

alter table public.push_endpoints enable row level security;
create policy "own push endpoints" on public.push_endpoints for select to authenticated
  using (user_id = auth.uid());
create policy "remove own push endpoints" on public.push_endpoints for delete to authenticated
  using (user_id = auth.uid());
revoke all on public.push_endpoints from anon, authenticated;
grant select, delete on public.push_endpoints to authenticated; -- saved only by save_push_endpoint()

-- Saves this phone's or browser's endpoint for the signed-in family member. A token
-- belongs to one device: whoever signed in there last gets its alerts. Each person
-- keeps at most 10 (the newest), so old browsers do not pile up.
create function public.save_push_endpoint(p_kind text, p_token text, p_p256dh text default null, p_auth text default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null or public.is_anonymous() then
    raise exception 'sign in with your email first' using errcode = '42501';
  end if;
  delete from public.push_endpoints where token = p_token and user_id <> me;
  insert into public.push_endpoints (user_id, kind, token, p256dh, auth) values (me, p_kind, p_token, p_p256dh, p_auth)
  on conflict (token) do update set kind = excluded.kind, p256dh = excluded.p256dh, auth = excluded.auth, updated_at = now();
  delete from public.push_endpoints where user_id = me and id not in (
    select id from public.push_endpoints where user_id = me order by updated_at desc limit 10
  );
end $$;
revoke execute on function public.save_push_endpoint(text, text, text, text) from public, anon;
grant execute on function public.save_push_endpoint(text, text, text, text) to authenticated;

-- The parent's phone reports its push token, its time zone and the call times its
-- alarms are armed for, so the server can ring as a backup.
alter table public.devices
  add column time_zone text check (char_length(time_zone) <= 60),
  add column call_times text[] not null default '{}' check (
    cardinality(call_times) <= 3 and array_to_string(call_times, ',') ~ '^(([01][0-9]|2[0-3]):[0-5][0-9](,|$))*$'
  );

-- Own row only: a phone can never report for another phone.
create function public.report_device(p_token text, p_time_zone text, p_call_times text[]) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  if p_time_zone is not null and not exists (select 1 from pg_catalog.pg_timezone_names where name = p_time_zone) then
    raise exception 'unknown time zone' using errcode = '22023';
  end if;
  update public.devices
  set push_token = nullif(p_token, ''), time_zone = p_time_zone, call_times = coalesce(p_call_times, '{}'), last_seen = now()
  where user_id = auth.uid();
  return found;
end $$;
revoke execute on function public.report_device(text, text, text[]) from public, anon;
grant execute on function public.report_device(text, text, text[]) to authenticated;

-- Alerts: pushed once, by the notify function, to the people the alert's audience
-- allows (the same rule as the alerts select policy).
alter table public.alerts add column pushed_at timestamptz;

create function public.claim_alert_push(alert uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.alerts; e public.elders; endpoints jsonb;
begin
  update public.alerts set pushed_at = now() where id = alert and pushed_at is null returning * into a;
  if a.id is null then
    return null;
  end if;
  select * into e from public.elders where id = a.elder_id;
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'kind', p.kind, 'token', p.token, 'p256dh', p.p256dh, 'auth', p.auth)), '[]'::jsonb)
  into endpoints
  from public.push_endpoints p
  join public.family_members fm on fm.user_id = p.user_id and fm.family_id = e.family_id
  where case a.audience
    when 'safety_contact' then fm.role = 'safety_contact'
    when 'circle' then true
    else fm.role in ('admin', 'member')
  end;
  return jsonb_build_object(
    'id', a.id, 'rule', a.rule, 'severity', a.severity, 'detail', a.detail, 'created_at', a.created_at,
    'name', coalesce(e.profile -> 'elder' ->> 'name', 'Your parent'), 'endpoints', endpoints
  );
end $$;

-- Endpoints the push services say are gone (app uninstalled, browser unsubscribed).
create function public.drop_push_endpoints(ids uuid[]) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_endpoints where id = any(ids);
$$;

create function public.push_alert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  begin
    perform net.http_post(
      url := 'https://tlrdnbkcwahemdsldnld.supabase.co/functions/v1/notify',
      body := jsonb_build_object('alert_id', new.id),
      headers := '{"content-type": "application/json"}'::jsonb
    );
  exception when others then
    raise warning 'alert push not queued: %', sqlerrm;
  end;
  return new;
end $$;

create trigger push_alert after insert on public.alerts for each row execute function public.push_alert();

-- Backup ring: one push per call slot, never two.
create table public.ring_pushes (
  user_id uuid not null references public.devices (user_id) on delete cascade,
  slot text not null check (slot ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$'), -- the phone's local clock
  sent_at timestamptz not null default now(),
  primary key (user_id, slot)
);
alter table public.ring_pushes enable row level security;
revoke all on public.ring_pushes from anon, authenticated; -- the server's own log: no policies

-- Call slots due for a backup ring at `now_at`: the phone's own alarm gets two
-- minutes to ring first, and after ten a ring is too late to be the daily call.
-- Yesterday's slots are looked at too, so 23:58 is still found at 00:03.
create function public.due_ring_slots(now_at timestamptz default now())
returns table (user_id uuid, push_token text, slot text, call_time text)
language sql stable security definer set search_path = '' as $$
  select d.user_id, d.push_token, to_char(s.local_slot, 'YYYY-MM-DD"T"HH24:MI'), t.hhmm
  from public.devices d
  cross join lateral unnest(d.call_times) as t (hhmm)
  cross join lateral (values (0), (1)) as back (days)
  cross join lateral (select (now_at at time zone d.time_zone) as local_now) n
  cross join lateral (select (n.local_now::date - back.days) + t.hhmm::time as local_slot) s
  where d.push_token is not null
    and d.time_zone is not null
    and n.local_now - s.local_slot >= interval '2 minutes'
    and n.local_now - s.local_slot < interval '10 minutes'
    and not exists (
      select 1 from public.ring_pushes r where r.user_id = d.user_id and r.slot = to_char(s.local_slot, 'YYYY-MM-DD"T"HH24:MI')
    )
$$;

-- Takes the due slots for sending: each is logged first, so a slot is sent at most once.
create function public.claim_due_rings(now_at timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare claimed jsonb;
begin
  with due as (select * from public.due_ring_slots(now_at)),
  ins as (
    insert into public.ring_pushes (user_id, slot) select due.user_id, due.slot from due
    on conflict do nothing returning ring_pushes.user_id, ring_pushes.slot
  )
  select coalesce(jsonb_agg(jsonb_build_object('user_id', ins.user_id, 'token', due.push_token, 'slot', ins.slot, 'time', due.call_time)), '[]'::jsonb)
  into claimed
  from ins join due on due.user_id = ins.user_id and due.slot = ins.slot;
  return claimed;
end $$;

-- A send that failed for a passing reason: the next minute's run tries again.
create function public.release_ring(p_user uuid, p_slot text) returns void
language sql security definer set search_path = '' as $$
  delete from public.ring_pushes where user_id = p_user and slot = p_slot;
$$;

-- FCM says this phone's token is gone (app reinstalled or removed): stop ringing it
-- until the app reports a new one.
create function public.clear_device_token(p_user uuid) returns void
language sql security definer set search_path = '' as $$
  update public.devices set push_token = null where user_id = p_user;
$$;

-- Every minute: asks notify to send only when something is due, and forgets old slots.
create function public.queue_due_rings() returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.ring_pushes where sent_at < now() - interval '3 days';
  if exists (select 1 from public.due_ring_slots(now())) then
    perform net.http_post(
      url := 'https://tlrdnbkcwahemdsldnld.supabase.co/functions/v1/notify',
      body := '{"ring": true}'::jsonb,
      headers := '{"content-type": "application/json"}'::jsonb
    );
  end if;
end $$;

revoke execute on function public.claim_alert_push(uuid), public.drop_push_endpoints(uuid[]), public.due_ring_slots(timestamptz),
  public.claim_due_rings(timestamptz), public.release_ring(uuid, text), public.clear_device_token(uuid), public.queue_due_rings()
  from public, anon, authenticated;
grant execute on function public.claim_alert_push(uuid), public.drop_push_endpoints(uuid[]), public.due_ring_slots(timestamptz),
  public.claim_due_rings(timestamptz), public.release_ring(uuid, text), public.clear_device_token(uuid)
  to service_role;

create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('backup-ring', '* * * * *', 'select public.queue_due_rings()');
