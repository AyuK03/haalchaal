-- Trend alerts: patterns across calls that no single call shows. Raised by the
-- database when a call summary arrives, so they work with the parent's phone
-- offline afterwards and need no server job. Each has a deterministic id (elder,
-- rule, and the streak or month it belongs to; instants as epoch seconds so the
-- session's time zone never changes an id), so a re-uploaded or updated
-- summary never raises the same alert twice.
--
--   missed_twice    2 missed or declined calls in a row          high (also emailed)
--   low_mood_3      3 answered calls in a row with a low mood     info
--   no_outing_week  no outing in 7 days, with >= 4 answered calls info
--   memory_trend    memory-game average of the last 7 games at least 1 word below
--                   the 21 before, with >= 14 games              info, at most monthly

create function public.trend_alert_id(elder uuid, rule text, period text) returns uuid
language sql immutable set search_path = '' as $$
  select md5(elder::text || ':' || rule || ':' || period)::uuid
$$;

create function public.raise_trend_alerts() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  since timestamptz;
  streak_start timestamptz;
  n int;
  outings int;
  scores smallint[];
  recent numeric;
  earlier numeric;
begin
  -- An alert must never cost the family the summary itself.
  begin
    -- Missed calls since the last answered one, up to this call.
    if new.status in ('missed', 'declined') then
      select max(slot) into since from public.daily_summaries
      where elder_id = new.elder_id and slot <= new.slot and status = 'answered';
      select count(*), min(slot) into n, streak_start from public.daily_summaries
      where elder_id = new.elder_id and slot <= new.slot and status in ('missed', 'declined') and slot > coalesce(since, '-infinity');
      if n >= 2 then
        insert into public.alerts (id, elder_id, rule, severity, audience, detail)
        values (public.trend_alert_id(new.elder_id, 'missed_twice', extract(epoch from streak_start)::bigint::text), new.elder_id, 'missed_twice', 'high', 'family',
                'Missed calls in a row since ' || to_char(streak_start at time zone 'Asia/Kolkata', 'DD Mon HH24:MI'))
        on conflict (id) do nothing;
      end if;
    end if;

    -- Low-mood calls since the last answered call with a better mood.
    if new.status = 'answered' and new.mood = 'low' then
      select max(slot) into since from public.daily_summaries
      where elder_id = new.elder_id and slot <= new.slot and status = 'answered' and mood in ('good', 'okay');
      select count(*), min(slot) into n, streak_start from public.daily_summaries
      where elder_id = new.elder_id and slot <= new.slot and status = 'answered' and mood = 'low' and slot > coalesce(since, '-infinity');
      if n >= 3 then
        insert into public.alerts (id, elder_id, rule, severity, audience, detail)
        values (public.trend_alert_id(new.elder_id, 'low_mood_3', extract(epoch from streak_start)::bigint::text), new.elder_id, 'low_mood_3', 'info', 'family',
                n || ' low-mood calls in a row')
        on conflict (id) do nothing;
      end if;
    end if;

    -- A week indoors: keyed on the last outing, so one alert per stretch at home.
    if new.status = 'answered' then
      select count(*) filter (where status = 'answered'), count(*) filter (where coalesce(btrim(outing), '') <> '')
      into n, outings from public.daily_summaries
      where elder_id = new.elder_id and slot > new.slot - interval '7 days' and slot <= new.slot;
      if n >= 4 and outings = 0 then
        select max(slot) into since from public.daily_summaries
        where elder_id = new.elder_id and slot <= new.slot and coalesce(btrim(outing), '') <> '';
        insert into public.alerts (id, elder_id, rule, severity, audience, detail)
        values (public.trend_alert_id(new.elder_id, 'no_outing_week', coalesce(extract(epoch from since)::bigint::text, 'never')), new.elder_id, 'no_outing_week', 'info', 'family',
                'No outing mentioned in ' || n || ' calls over 7 days')
        on conflict (id) do nothing;
      end if;
    end if;

    -- Memory game: the last 7 games against the 21 before them; at most once a month.
    if new.status = 'answered' and new.recall is not null then
      select array_agg(recall order by slot desc) into scores from (
        select recall, slot from public.daily_summaries
        where elder_id = new.elder_id and status = 'answered' and recall is not null and slot <= new.slot
        order by slot desc limit 28
      ) g;
      if cardinality(scores) >= 14 then
        select avg(x) into recent from unnest(scores[1:7]) x;
        select avg(x) into earlier from unnest(scores[8:28]) x;
        if earlier - recent >= 1 then
          insert into public.alerts (id, elder_id, rule, severity, audience, detail)
          values (public.trend_alert_id(new.elder_id, 'memory_trend', to_char(new.slot at time zone 'Asia/Kolkata', 'YYYY-MM')), new.elder_id, 'memory_trend', 'info', 'family',
                  'Words recalled: ' || round(recent, 1) || ' of 3 in the last 7 games, ' || round(earlier, 1) || ' before. Worth mentioning to the doctor; not a diagnosis.')
          on conflict (id) do nothing;
        end if;
      end if;
    end if;
  exception when others then
    raise warning 'trend alerts skipped: %', sqlerrm;
  end;
  return new;
end $$;

revoke execute on function public.raise_trend_alerts(), public.trend_alert_id(uuid, text, text) from public, anon, authenticated;

create trigger raise_trend_alerts after insert or update on public.daily_summaries
for each row execute function public.raise_trend_alerts();

-- "Seen" and "useful / wrong" from the family use the existing column grant
-- (acked_by, acked_at, feedback only) and the "recipients acknowledge alerts"
-- policy; insights.test.sql proves both.
