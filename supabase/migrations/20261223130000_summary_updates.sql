-- Never lose a call's summary. The phone queues the facts-only summary the moment a
-- call ends (Android may kill the app while the summariser is still writing), and
-- sends the summariser's note afterwards as a row here. The phone's queue only
-- inserts and drops duplicates, so this is insert-only; the trigger writes the note
-- onto the call's summary and keeps no copy, so a re-sent row simply applies again.
create table public.summary_updates (
  id uuid primary key,
  summary_id uuid not null references public.daily_summaries (id) on delete cascade,
  elder_id uuid not null references public.elders (id) on delete cascade,
  summary text not null check (char_length(summary) between 1 and 1200),
  mood text check (mood in ('good', 'okay', 'low')),
  outing text check (char_length(outing) <= 120),
  people_met text[] not null default '{}' check (cardinality(people_met) <= 15),
  concerns text[] not null default '{}' check (cardinality(concerns) <= 20),
  created_at timestamptz not null default now()
);
alter table public.summary_updates enable row level security;
revoke all on public.summary_updates from anon, authenticated;
grant insert on public.summary_updates to authenticated;

-- Only the parent's own phone, and only for an answered call it already uploaded.
-- A summary not there yet is refused (403), so the phone's queue tries again later.
create policy "the paired phone improves its own parent's call summary" on public.summary_updates for insert to authenticated
  with check (
    public.is_elder_device(elder_id)
    and exists (
      select 1 from public.daily_summaries s
      where s.id = summary_id and s.elder_id = summary_updates.elder_id and s.status = 'answered'
    )
  );

-- The update re-runs the trend alerts (their trigger fires on update), with the note's mood.
create function public.apply_summary_update() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.daily_summaries s
  set summary = new.summary, mood = new.mood, outing = new.outing, people_met = new.people_met, concerns = new.concerns
  where s.id = new.summary_id and s.elder_id = new.elder_id and s.status = 'answered';
  delete from public.summary_updates u where u.id = new.id;
  return null;
end $$;
revoke execute on function public.apply_summary_update() from public, anon, authenticated;
create trigger summary_update_applied after insert on public.summary_updates
  for each row execute function public.apply_summary_update();
