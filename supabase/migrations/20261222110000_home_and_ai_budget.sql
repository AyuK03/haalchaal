-- "Where am I?": the parent's home pin, saved from the parent's own phone and
-- read by the family. And a daily AI budget per parent, so one family can never
-- use up the free model quota for everyone.

-- Home: set only through device_set_home(); the family reads it with the elder row.
alter table public.elders
  add column home_lat double precision check (home_lat between -90 and 90),
  add column home_lng double precision check (home_lng between -180 and 180),
  add column home_set_at timestamptz;

-- The paired phone stands at the front door and says "this is home".
create function public.device_set_home(lat double precision, lng double precision) returns void
language plpgsql security definer set search_path = '' as $$
declare eld uuid;
begin
  select d.elder_id into eld from public.devices d where d.user_id = auth.uid();
  if eld is null then
    raise exception 'only the parent''s paired phone can set home' using errcode = '42501';
  end if;
  if lat is null or lng is null or lat not between -90 and 90 or lng not between -180 and 180 then
    raise exception 'not a place on earth' using errcode = '22023';
  end if;
  update public.elders set home_lat = lat, home_lng = lng, home_set_at = now() where id = eld;
end $$;
revoke execute on function public.device_set_home(double precision, double precision) from public, anon;
grant execute on function public.device_set_home(double precision, double precision) to authenticated;

-- Model and speech requests per parent per day (the per-account caps in
-- bump_usage still apply on top). Reached only through use_ai().
create table public.elder_usage (
  elder_id uuid not null references public.elders (id) on delete cascade,
  day date not null default current_date,
  count int not null default 0,
  primary key (elder_id, day)
);
alter table public.elder_usage enable row level security;
revoke all on public.elder_usage from anon, authenticated;

-- One AI request (kind 'llm' or 'stt'): 'ok', 'daily_limit' (this account's cap)
-- or 'ai_budget' (the parent's daily budget: remote_config 'ai_daily_budget',
-- per parent or global, default 200, about three long calls).
create function public.use_ai(kind text) returns text
language plpgsql security definer set search_path = '' as $$
declare eld uuid; budget int; used int;
begin
  if not public.bump_usage(kind) then
    return 'daily_limit';
  end if;
  select d.elder_id into eld from public.devices d where d.user_id = auth.uid();
  if eld is null then
    return 'ok'; -- the family's own app and the demo: the account cap is enough
  end if;
  select coalesce(
    (select rc.value::text::numeric::int from public.remote_config rc
      where rc.elder_id = eld and rc.key = 'ai_daily_budget' and jsonb_typeof(rc.value) = 'number'),
    (select rc.value::text::numeric::int from public.remote_config rc
      where rc.elder_id is null and rc.key = 'ai_daily_budget' and jsonb_typeof(rc.value) = 'number'),
    200
  ) into budget;
  insert into public.elder_usage as u (elder_id, day, count) values (eld, current_date, 1)
  on conflict (elder_id, day) do update set count = u.count + 1
  returning u.count into used;
  return case when used <= budget then 'ok' else 'ai_budget' end;
end $$;
revoke execute on function public.use_ai(text) from public, anon;
grant execute on function public.use_ai(text) to authenticated;
