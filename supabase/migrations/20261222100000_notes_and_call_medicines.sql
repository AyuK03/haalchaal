-- Family voice notes ("Beta ka sandesh") and medicines confirmed during a call.

-- Who the note is from, as the parent knows them ("Rohit", "Chhoti"). The phone
-- cannot read family_members, so the name travels with the note.
alter table public.notes add column from_name text check (char_length(from_name) between 1 and 40);

-- Voice notes live in a private bucket, one folder per elder: "<elder id>/<file>".
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('notes', 'notes', false, 2097152, array['audio/mp4', 'audio/m4a', 'audio/x-m4a', 'audio/aac', 'audio/webm', 'audio/ogg', 'audio/mpeg'])
on conflict (id) do nothing;

-- The elder a stored object (or a note's audio_path) belongs to; null for any other shape.
create function public.note_object_elder(object_name text) returns uuid
language sql immutable set search_path = '' as $$
  select case
    when split_part(object_name, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then split_part(object_name, '/', 1)::uuid
  end
$$;
revoke execute on function public.note_object_elder(text) from public, anon;
grant execute on function public.note_object_elder(text) to authenticated;

create policy "family uploads voice notes" on storage.objects for insert to authenticated
  with check (bucket_id = 'notes' and public.elder_role(public.note_object_elder(name)) in ('admin', 'member'));
create policy "family and the paired phone hear voice notes" on storage.objects for select to authenticated
  using (
    bucket_id = 'notes'
    and (public.elder_role(public.note_object_elder(name)) in ('admin', 'member') or public.is_elder_device(public.note_object_elder(name)))
  );

-- A note may point only at audio in its own elder's folder.
drop policy "family writes notes" on public.notes;
create policy "family writes notes" on public.notes for insert to authenticated
  with check (
    public.elder_role(elder_id) in ('admin', 'member') and author_id = auth.uid()
    and (audio_path is null or public.note_object_elder(audio_path) = elder_id)
  );

-- Delivery is marked only through mark_note_delivered, so the time is always the server's.
drop policy "the phone marks notes delivered" on public.notes;
revoke update on public.notes from authenticated;

create function public.mark_note_delivered(note_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare eld uuid;
begin
  select n.elder_id into eld from public.notes n where n.id = note_id;
  if eld is null or not public.is_elder_device(eld) then
    raise exception 'only the parent''s phone marks a note as played' using errcode = '42501';
  end if;
  update public.notes set delivered_at = now() where id = note_id and delivered_at is null;
  return found;
end $$;
revoke execute on function public.mark_note_delivered(uuid) from public, anon;
grant execute on function public.mark_note_delivered(uuid) to authenticated;

-- The parent said in the call that a dose not confirmed on the reminder was taken.
-- Kept apart from 'taken' (the button), because it is the parent's word, not a tap.
alter table public.medicine_logs drop constraint medicine_logs_outcome_check;
alter table public.medicine_logs add constraint medicine_logs_outcome_check check (outcome in ('taken', 'later', 'missed', 'taken_in_call'));
