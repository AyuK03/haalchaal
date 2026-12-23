-- A silent phone. A missed call reached the family only when the parent's app next
-- opened (the phone writes the "missed" summary), so a phone that was off, out of
-- charge or had the app killed told them nothing. Now the server looks: a daily call
-- time passed over two hours ago, the parent's phone has not been seen since before it,
-- and no summary arrived for it. Then one alert for that day, audience family. Only for
-- parents who gave consent and whose phone reported call times and a time zone.
--
-- "Seen" is what the phone itself sent: last_seen (report_device, at least daily) or a
-- summary for that call or uploaded after it.

-- Call slots, at `now_at`, whose phone has gone quiet; at most one per parent per local day.
create function public.silent_phones(now_at timestamptz default now())
returns table (elder_id uuid, call_day date, call_at timestamptz, last_seen timestamptz, time_zone text)
language sql stable security definer set search_path = '' as $$
  with phone as (
    -- The parent's most recently seen phone speaks for them, not one they stopped using.
    select distinct on (d.elder_id) d.elder_id, d.time_zone, d.call_times, d.last_seen
    from public.devices d
    join public.elders e on e.id = d.elder_id
    where e.consent_at is not null
    order by d.elder_id, d.last_seen desc
  ),
  slots as (
    -- Today's and yesterday's call times, so a late call is still checked after midnight.
    select p.elder_id, p.last_seen, p.time_zone, l.day, (l.day + t.hhmm::time) at time zone p.time_zone as call_at
    from phone p
    cross join lateral unnest(p.call_times) as t (hhmm)
    cross join lateral (values (0), (1)) as back (days)
    cross join lateral (select (now_at at time zone p.time_zone)::date - back.days as day) l
    where p.time_zone is not null
  )
  select distinct on (s.elder_id, s.day) s.elder_id, s.day, s.call_at, s.last_seen, s.time_zone
  from slots s
  where now_at - s.call_at > interval '2 hours'
    and now_at - s.call_at < interval '1 day'
    and s.last_seen < s.call_at
    and not exists (
      select 1 from public.daily_summaries ds
      where ds.elder_id = s.elder_id
        and (
          ds.slot >= s.call_at - interval '30 minutes'
          or ds.created_at >= s.call_at
          -- They talked to Saathi earlier that day: the phone works, an ignored ring is not a silent phone.
          or (ds.status = 'answered' and ds.slot >= s.day::timestamp at time zone s.time_zone)
        )
    )
  order by s.elder_id, s.day, s.call_at
$$;

-- The id is fixed by parent and day, so however often this runs, a day alerts once.
create function public.raise_silent_phone_alerts(now_at timestamptz default now()) returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  insert into public.alerts (id, elder_id, rule, severity, audience, detail)
  select public.trend_alert_id(s.elder_id, 'phone_silent', s.call_day::text), s.elder_id, 'phone_silent', 'high', 'family',
         'Call time ' || to_char(s.call_at at time zone s.time_zone, 'HH24:MI') || '; last heard from the phone '
           || to_char(s.last_seen at time zone s.time_zone, 'DD Mon HH24:MI')
  from public.silent_phones(now_at) s
  on conflict (id) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

revoke execute on function public.silent_phones(timestamptz), public.raise_silent_phone_alerts(timestamptz) from public, anon, authenticated;

select cron.schedule('silent-phones', '*/15 * * * *', 'select public.raise_silent_phone_alerts()');
