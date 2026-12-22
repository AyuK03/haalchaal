-- "Ask Papa": the family sends a question, Saathi asks it in a call, and the
-- parent's answer, in their own words, comes back as a story the family keeps.
-- "अपने लोग": family photos on the parent's phone. And the naming game's score.

-- 1. Family photos, one folder per parent ("<elder id>/<file>.jpg"), private.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "family adds photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and public.elder_role(public.note_object_elder(name)) in ('admin', 'member'));
create policy "family removes photos" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and public.elder_role(public.note_object_elder(name)) in ('admin', 'member'));
create policy "family and the paired phone see photos" on storage.objects for select to authenticated
  using (
    bucket_id = 'photos'
    and (public.elder_role(public.note_object_elder(name)) in ('admin', 'member') or public.is_elder_device(public.note_object_elder(name)))
  );

-- 2. Stories. The family writes the question; only the paired phone's answers
-- (through story_answers) fill in the rest.
create table public.stories (
  id uuid primary key default gen_random_uuid(),
  elder_id uuid not null references public.elders (id) on delete cascade,
  author_id uuid references auth.users (id) on delete set null,
  from_name text check (char_length(from_name) between 1 and 40),
  question text not null check (char_length(question) between 3 and 200),
  answer text check (char_length(answer) between 1 and 2000),
  tries smallint not null default 0 check (tries between 0 and 5),
  created_at timestamptz not null default now(),
  asked_at timestamptz,
  answered_at timestamptz
);
create index stories_by_elder on public.stories (elder_id, created_at desc);
alter table public.stories enable row level security;
revoke all on public.stories from anon, authenticated;
grant select, insert, delete on public.stories to authenticated;

create policy "family and the paired phone read stories" on public.stories for select to authenticated
  using (public.elder_role(elder_id) in ('admin', 'member') or public.is_elder_device(elder_id));
create policy "family asks a question" on public.stories for insert to authenticated
  with check (
    public.elder_role(elder_id) in ('admin', 'member')
    and author_id = auth.uid()
    and answer is null and asked_at is null and answered_at is null and tries = 0
  );
create policy "the asker or an admin removes a story" on public.stories for delete to authenticated
  using (public.elder_role(elder_id) = 'admin' or (author_id = auth.uid() and public.elder_role(elder_id) = 'member'));

-- What the phone heard when it asked: one row per call that asked. answer is null
-- when they did not answer this time. Insert-only, so the phone's offline queue
-- can send it again safely; the trigger below writes it onto the story.
create table public.story_answers (
  id uuid primary key,
  story_id uuid not null references public.stories (id) on delete cascade,
  elder_id uuid not null references public.elders (id) on delete cascade,
  answer text check (char_length(answer) between 1 and 2000),
  created_at timestamptz not null default now()
);
alter table public.story_answers enable row level security;
revoke all on public.story_answers from anon, authenticated;
grant insert on public.story_answers to authenticated;

create policy "the paired phone answers its own parent's stories" on public.story_answers for insert to authenticated
  with check (
    public.is_elder_device(elder_id)
    and exists (select 1 from public.stories s where s.id = story_id and s.elder_id = story_answers.elder_id)
  );

-- The first answer stays: a later call cannot overwrite the story the family already read.
create function public.apply_story_answer() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.stories s
  set tries = least(s.tries + 1, 5),
      asked_at = now(),
      answer = coalesce(s.answer, new.answer),
      answered_at = case when s.answer is null and new.answer is not null then now() else s.answered_at end
  where s.id = new.story_id and s.elder_id = new.elder_id;
  return new;
end $$;
revoke execute on function public.apply_story_answer() from public, anon, authenticated;
create trigger story_answer_applied after insert on public.story_answers
  for each row execute function public.apply_story_answer();

-- 3. The naming game ("जितने फल याद आएँ"): how many different ones they named.
alter table public.daily_summaries add column fluency smallint check (fluency between 0 and 60);

-- 4. Download and delete include the new data.
create or replace function public.export_elder_data(elder uuid) returns jsonb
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
    'stories', coalesce((select jsonb_agg(to_jsonb(s) - 'elder_id' - 'author_id' order by s.created_at) from public.stories s where s.elder_id = elder), '[]'),
    'call_coach', coalesce((select jsonb_agg(to_jsonb(k) - 'elder_id' order by k.day) from public.call_coach k where k.elder_id = elder), '[]')
  );
end $$;

-- As before, and also the parents whose folders (voice notes, photos) the caller must empty.
create or replace function public.prepare_account_deletion() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); paths text[]; doomed uuid[]; gone_elders uuid[];
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  -- Families where they are the last admin, and families they started that nobody else is in.
  select coalesce(array_agg(f.id), '{}') into doomed
  from public.families f
  where exists (select 1 from public.family_members m where m.family_id = f.id and m.user_id = me and m.role = 'admin'
                and not exists (select 1 from public.family_members o where o.family_id = f.id and o.role = 'admin' and o.user_id <> me))
     or (f.created_by = me and not exists (select 1 from public.family_members o where o.family_id = f.id and o.user_id <> me));
  select coalesce(array_agg(e.id), '{}') into gone_elders from public.elders e where e.family_id = any (doomed);
  select coalesce(array_agg(n.audio_path) filter (where n.audio_path is not null), '{}') into paths
  from public.notes n
  where n.author_id = me or n.elder_id = any (gone_elders);
  delete from public.families f where f.id = any (doomed);
  update public.families f
  set created_by = (select o.user_id from public.family_members o where o.family_id = f.id and o.user_id <> me
                    order by (o.role = 'admin') desc, o.created_at limit 1)
  where f.created_by = me
    and exists (select 1 from public.family_members o where o.family_id = f.id and o.user_id <> me);
  delete from public.notes n where n.author_id = me;
  delete from public.usage_counters u where u.user_id = me;
  delete from public.pairing_attempts a where a.user_id = me;
  return jsonb_build_object('families_deleted', cardinality(doomed), 'paths', to_jsonb(paths), 'elders', to_jsonb(gone_elders));
end $$;
