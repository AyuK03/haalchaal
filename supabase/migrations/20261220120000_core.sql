-- HaalChaal core schema. Row Level Security on every table; the access rules
-- are proven in supabase/tests/database/rls.test.sql. Raw audio and
-- transcripts never reach this database: the parent's phone syncs only
-- structured data (summaries, alerts, traces without content).

create type public.member_role as enum ('admin', 'member', 'neighbour', 'safety_contact');

create table public.families (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  created_by uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default now()
);

create table public.family_members (
  family_id uuid not null references public.families (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.member_role not null,
  display_name text check (char_length(display_name) <= 80),
  created_at timestamptz not null default now(),
  primary key (family_id, user_id)
);
create index family_members_user_idx on public.family_members (user_id);

-- One elder per row; the care profile is validated by the app (Zod) and
-- compiled on the phone, so it is stored whole.
create table public.elders (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  profile jsonb not null default '{}'::jsonb check (jsonb_typeof(profile) = 'object'),
  profile_version int not null default 1,
  consent_at timestamptz,
  updated_at timestamptz not null default now()
);
create index elders_family_idx on public.elders (family_id);

-- The parent's phone: an anonymous sign-in, linked to one elder by pairing.
create table public.devices (
  user_id uuid primary key references auth.users (id) on delete cascade,
  elder_id uuid not null references public.elders (id) on delete cascade,
  push_token text check (char_length(push_token) <= 300),
  model_tier text check (char_length(model_tier) <= 40),
  last_seen timestamptz not null default now()
);
create index devices_elder_idx on public.devices (elder_id);

create table public.pairing_codes (
  code text primary key check (code ~ '^[0-9]{6}$'),
  elder_id uuid not null references public.elders (id) on delete cascade,
  created_by uuid not null references auth.users (id) on delete cascade,
  expires_at timestamptz not null default now() + interval '15 minutes',
  used_at timestamptz
);

create table public.pairing_attempts (
  user_id uuid not null,
  at timestamptz not null default now()
);
create index pairing_attempts_idx on public.pairing_attempts (user_id, at);

-- Written by the parent's phone (ids are made on the phone, so a retried
-- upload never duplicates a row).
create table public.daily_summaries (
  id uuid primary key,
  elder_id uuid not null references public.elders (id) on delete cascade,
  slot timestamptz not null,
  status text not null check (status in ('answered', 'missed', 'declined')),
  mood text check (mood in ('good', 'okay', 'low')),
  outing text check (char_length(outing) <= 120),
  people_met text[] not null default '{}',
  concerns text[] not null default '{}',
  summary text check (char_length(summary) <= 1200),
  created_at timestamptz not null default now()
);
create index daily_summaries_elder_idx on public.daily_summaries (elder_id, slot desc);

create table public.alerts (
  id uuid primary key,
  elder_id uuid not null references public.elders (id) on delete cascade,
  rule text not null check (char_length(rule) <= 40),
  severity text not null check (severity in ('critical', 'high', 'info')),
  audience text not null check (audience in ('circle', 'family', 'safety_contact')),
  detail text check (char_length(detail) <= 300),
  created_at timestamptz not null default now(),
  acked_by uuid references auth.users (id) on delete set null,
  acked_at timestamptz,
  feedback text check (feedback in ('useful', 'wrong'))
);
create index alerts_elder_idx on public.alerts (elder_id, created_at desc);

create table public.notes (
  id uuid primary key default gen_random_uuid(),
  elder_id uuid not null references public.elders (id) on delete cascade,
  author_id uuid not null references auth.users (id) on delete cascade,
  text text check (char_length(text) between 1 and 500),
  audio_path text check (char_length(audio_path) <= 300),
  created_at timestamptz not null default now(),
  delivered_at timestamptz,
  check (text is not null or audio_path is not null)
);
create index notes_elder_idx on public.notes (elder_id, created_at desc);

create table public.call_coach (
  elder_id uuid not null references public.elders (id) on delete cascade,
  day date not null,
  hooks jsonb not null check (jsonb_typeof(hooks) = 'array'),
  created_at timestamptz not null default now(),
  primary key (elder_id, day)
);

-- Flags that change behaviour without an app release (kill switch, call length).
create table public.remote_config (
  id bigint generated always as identity primary key,
  elder_id uuid references public.elders (id) on delete cascade, -- null = everyone
  key text not null check (char_length(key) <= 60),
  value jsonb not null,
  unique nulls not distinct (elder_id, key)
);

-- Per-turn metadata for observability. No conversation text.
create table public.traces (
  id uuid primary key,
  elder_id uuid not null references public.elders (id) on delete cascade,
  at timestamptz not null default now(),
  prompt_version text check (char_length(prompt_version) <= 60),
  provider text check (char_length(provider) <= 40),
  stage_ms jsonb,
  guard jsonb
);
create index traces_elder_idx on public.traces (elder_id, at desc);

create table public.usage_counters (
  user_id uuid not null,
  day date not null default current_date,
  kind text not null check (kind in ('llm', 'stt', 'tts')),
  count int not null default 0,
  primary key (user_id, day, kind)
);

-- Helpers. Security definer so policies can look up membership without
-- recursive RLS; search_path is empty so every name is schema-qualified.

create function public.jwt_claims() returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
$$;

create function public.is_anonymous() returns boolean
language sql stable set search_path = '' as $$
  select coalesce((public.jwt_claims() ->> 'is_anonymous')::boolean, false)
$$;

create function public.family_role(fam uuid) returns public.member_role
language sql stable security definer set search_path = '' as $$
  select fm.role from public.family_members fm where fm.family_id = fam and fm.user_id = auth.uid()
$$;

create function public.elder_role(eld uuid) returns public.member_role
language sql stable security definer set search_path = '' as $$
  select fm.role
  from public.elders e
  join public.family_members fm on fm.family_id = e.family_id
  where e.id = eld and fm.user_id = auth.uid()
$$;

create function public.is_elder_device(eld uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.devices d where d.user_id = auth.uid() and d.elder_id = eld)
$$;

-- RPCs

create function public.create_family(family_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare fid uuid;
begin
  if auth.uid() is null or public.is_anonymous() then
    raise exception 'sign in with an account to create a family' using errcode = '42501';
  end if;
  insert into public.families (name, created_by) values (family_name, auth.uid()) returning id into fid;
  insert into public.family_members (family_id, user_id, role) values (fid, auth.uid(), 'admin');
  return fid;
end $$;

create function public.create_pairing_code(elder uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare new_code text;
begin
  if public.elder_role(elder) is distinct from 'admin' then
    raise exception 'only a family admin can pair a phone' using errcode = '42501';
  end if;
  delete from public.pairing_codes where expires_at < now() - interval '1 day';
  loop
    new_code := lpad((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint % 1000000)::text, 6, '0');
    begin
      insert into public.pairing_codes (code, elder_id, created_by) values (new_code, elder, auth.uid());
      exit;
    exception when unique_violation then
      -- try another code
    end;
  end loop;
  return new_code;
end $$;

-- Returns the elder id, or null for a wrong or expired code. It never raises
-- on a bad code, so the attempt is recorded and the 10-per-hour limit holds.
create function public.redeem_pairing(pairing_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare eld uuid;
begin
  if auth.uid() is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  if (select count(*) from public.pairing_attempts a where a.user_id = auth.uid() and a.at > now() - interval '1 hour') >= 10 then
    return null;
  end if;
  insert into public.pairing_attempts (user_id) values (auth.uid());
  update public.pairing_codes c set used_at = now()
  where c.code = pairing_code and c.used_at is null and c.expires_at > now()
  returning c.elder_id into eld;
  if eld is null then
    return null;
  end if;
  insert into public.devices (user_id, elder_id) values (auth.uid(), eld)
  on conflict (user_id) do update set elder_id = excluded.elder_id, last_seen = now();
  return eld;
end $$;

-- Counts one model request for the caller and says whether it is within
-- today's cap: paired phones 400, signed-in family 150, anonymous demo 20.
create function public.bump_usage(kind text) returns boolean
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare cap int; used int;
begin
  if auth.uid() is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  cap := case
    when exists (select 1 from public.devices d where d.user_id = auth.uid()) then 400
    when public.is_anonymous() then 20
    else 150
  end;
  insert into public.usage_counters as u (user_id, day, kind, count) values (auth.uid(), current_date, bump_usage.kind, 1)
  on conflict (user_id, day, kind) do update set count = u.count + 1
  returning u.count into used;
  return used <= cap;
end $$;

-- The keep-alive ping: a real read, so the free project counts as active.
create function public.health() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('ok', true, 'at', now(), 'config_rows', (select count(*) from public.remote_config))
$$;

revoke execute on function public.create_family(text), public.create_pairing_code(uuid), public.redeem_pairing(text), public.bump_usage(text) from public, anon;
grant execute on function public.create_family(text), public.create_pairing_code(uuid), public.redeem_pairing(text), public.bump_usage(text) to authenticated;
revoke execute on function public.family_role(uuid), public.elder_role(uuid), public.is_elder_device(uuid) from public, anon;
grant execute on function public.family_role(uuid), public.elder_role(uuid), public.is_elder_device(uuid) to authenticated;
grant execute on function public.health() to anon, authenticated;

-- Row Level Security

alter table public.families enable row level security;
alter table public.family_members enable row level security;
alter table public.elders enable row level security;
alter table public.devices enable row level security;
alter table public.pairing_codes enable row level security;
alter table public.pairing_attempts enable row level security;
alter table public.daily_summaries enable row level security;
alter table public.alerts enable row level security;
alter table public.notes enable row level security;
alter table public.call_coach enable row level security;
alter table public.remote_config enable row level security;
alter table public.traces enable row level security;
alter table public.usage_counters enable row level security;

-- Only reachable through the functions above.
revoke all on public.pairing_codes, public.pairing_attempts, public.usage_counters from anon, authenticated;

create policy "members see their family" on public.families for select to authenticated
  using (public.family_role(id) is not null);
create policy "admins rename their family" on public.families for update to authenticated
  using (public.family_role(id) = 'admin') with check (public.family_role(id) = 'admin');
create policy "admins delete their family" on public.families for delete to authenticated
  using (public.family_role(id) = 'admin');

create policy "members see their circle" on public.family_members for select to authenticated
  using (public.family_role(family_id) is not null);
create policy "admins add members" on public.family_members for insert to authenticated
  with check (public.family_role(family_id) = 'admin');
create policy "admins change roles" on public.family_members for update to authenticated
  using (public.family_role(family_id) = 'admin') with check (public.family_role(family_id) = 'admin');
create policy "admins remove members, anyone can leave" on public.family_members for delete to authenticated
  using (public.family_role(family_id) = 'admin' or user_id = auth.uid());

-- Neighbours and safety contacts never see the care profile.
create policy "family and the paired phone see the elder" on public.elders for select to authenticated
  using (public.elder_role(id) in ('admin', 'member') or public.is_elder_device(id));
create policy "admins add an elder" on public.elders for insert to authenticated
  with check (public.family_role(family_id) = 'admin');
create policy "admins edit the profile" on public.elders for update to authenticated
  using (public.elder_role(id) = 'admin') with check (public.family_role(family_id) = 'admin');
create policy "admins remove an elder" on public.elders for delete to authenticated
  using (public.elder_role(id) = 'admin');

create policy "a phone and its family see the pairing" on public.devices for select to authenticated
  using (user_id = auth.uid() or public.elder_role(elder_id) in ('admin', 'member'));
create policy "a phone updates its own row" on public.devices for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "a phone or an admin unpairs" on public.devices for delete to authenticated
  using (user_id = auth.uid() or public.elder_role(elder_id) = 'admin');
-- A phone can update only these columns, never which elder it belongs to.
revoke insert, update on public.devices from authenticated;
grant update (push_token, model_tier, last_seen) on public.devices to authenticated;

create policy "family and the phone see summaries" on public.daily_summaries for select to authenticated
  using (public.elder_role(elder_id) in ('admin', 'member') or public.is_elder_device(elder_id));
create policy "the paired phone writes summaries" on public.daily_summaries for insert to authenticated
  with check (public.is_elder_device(elder_id));

-- family: admin and members; circle: everyone in the circle; safety_contact:
-- only safety contacts (abuse reports, where the abuser may be family).
create policy "alerts by audience" on public.alerts for select to authenticated
  using (
    public.is_elder_device(elder_id)
    or case audience
      when 'safety_contact' then public.elder_role(elder_id) = 'safety_contact'
      when 'circle' then public.elder_role(elder_id) is not null
      else public.elder_role(elder_id) in ('admin', 'member')
    end
  );
create policy "the paired phone raises alerts" on public.alerts for insert to authenticated
  with check (public.is_elder_device(elder_id));
create policy "recipients acknowledge alerts" on public.alerts for update to authenticated
  using (
    case audience
      when 'safety_contact' then public.elder_role(elder_id) = 'safety_contact'
      when 'circle' then public.elder_role(elder_id) is not null
      else public.elder_role(elder_id) in ('admin', 'member')
    end
  )
  with check (acked_by is null or acked_by = auth.uid());
revoke update on public.alerts from authenticated;
grant update (acked_by, acked_at, feedback) on public.alerts to authenticated;

create policy "family and the phone see notes" on public.notes for select to authenticated
  using (public.elder_role(elder_id) in ('admin', 'member') or public.is_elder_device(elder_id));
create policy "family writes notes" on public.notes for insert to authenticated
  with check (public.elder_role(elder_id) in ('admin', 'member') and author_id = auth.uid());
create policy "the phone marks notes delivered" on public.notes for update to authenticated
  using (public.is_elder_device(elder_id)) with check (public.is_elder_device(elder_id));
create policy "authors delete their notes" on public.notes for delete to authenticated
  using (author_id = auth.uid());
revoke update on public.notes from authenticated;
grant update (delivered_at) on public.notes to authenticated;

create policy "family reads the call coach" on public.call_coach for select to authenticated
  using (public.elder_role(elder_id) in ('admin', 'member'));

create policy "everyone reads global and own config" on public.remote_config for select to authenticated
  using (elder_id is null or public.elder_role(elder_id) in ('admin', 'member') or public.is_elder_device(elder_id));
create policy "admins set their elder's config" on public.remote_config for insert to authenticated
  with check (elder_id is not null and public.elder_role(elder_id) = 'admin');
create policy "admins change their elder's config" on public.remote_config for update to authenticated
  using (elder_id is not null and public.elder_role(elder_id) = 'admin')
  with check (elder_id is not null and public.elder_role(elder_id) = 'admin');
create policy "admins remove their elder's config" on public.remote_config for delete to authenticated
  using (elder_id is not null and public.elder_role(elder_id) = 'admin');

create policy "admins and the phone see traces" on public.traces for select to authenticated
  using (public.elder_role(elder_id) = 'admin' or public.is_elder_device(elder_id));
create policy "the paired phone writes traces" on public.traces for insert to authenticated
  with check (public.is_elder_device(elder_id));
