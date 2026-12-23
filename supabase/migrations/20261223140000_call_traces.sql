-- One trace per call from the parent's phone (src/call/trace.ts), so the pilot can
-- measure speed, who answered each turn, the model path and cost. Metadata only:
--   at          when the call started
--   provider    the models that answered, e.g. 'gpt-oss-120b>gpt-oss-20b'
--   stage_ms    {first_audio_p50, first_audio_p90, reply_p50, reply_p90, timed_turns}
--               (ms from the end of the parent's speech; reply = the whole checked reply)
--   guard       {turns, model_calls, by_code, by_model, by_fallback}
-- The table, its insert policy (the paired phone, own parent only) and grants exist
-- since the core migration; this keeps what the phone sends small and shaped, and
-- lets family members read it as admins could. Every value is a number or null: the
-- view below casts them, and one bad row from any phone would break it for the team.
alter table public.traces
  add constraint traces_stage_ms_shape check (stage_ms is null or (jsonb_typeof(stage_ms) = 'object' and pg_column_size(stage_ms) <= 1000
    and not jsonb_path_exists(stage_ms, 'strict $.* ? (@.type() != "number" && @.type() != "null")', '{}', true))),
  add constraint traces_guard_shape check (guard is null or (jsonb_typeof(guard) = 'object' and pg_column_size(guard) <= 1000
    and not jsonb_path_exists(guard, 'strict $.* ? (@.type() != "number" && @.type() != "null")', '{}', true)));

drop policy "admins and the phone see traces" on public.traces;
create policy "family sees traces" on public.traces for select to authenticated
  using (public.elder_role(elder_id) in ('admin', 'member'));

-- The pilot's numbers per parent per week (weeks start Monday, India time). Runs
-- with the reader's rights: a family sees its own parent, the team (SQL editor) all.
--   answer_rate            answered / all call rows (missed and declined included)
--   avg_minutes            over answered calls
--   median_first_audio_ms  median of each call's median
--   model_calls_per_call   model requests per traced call (repairs included)
--   share_by_code          turns answered by code (safety scripts, the medicine answer)
--   tokens_per_call        measured tokens (prompt + completion, the summary included) per answered call
--   cached_share           part of the prompt tokens the provider served from its cache
create view public.pilot_weekly with (security_invoker = true) as
with calls as (
  select s.elder_id, date_trunc('week', s.slot at time zone 'Asia/Kolkata')::date as week,
         count(*) as calls, count(*) filter (where s.status = 'answered') as answered,
         avg(s.minutes) filter (where s.status = 'answered') as avg_minutes
  from public.daily_summaries s
  group by 1, 2
),
traced as (
  select tr.elder_id, date_trunc('week', tr.at at time zone 'Asia/Kolkata')::date as week,
         percentile_cont(0.5) within group (order by (tr.stage_ms ->> 'first_audio_p50')::numeric) as median_first_audio_ms,
         avg((tr.guard ->> 'model_calls')::numeric) as model_calls_per_call,
         sum((tr.guard ->> 'by_code')::numeric) / nullif(sum((tr.guard ->> 'turns')::numeric), 0) as share_by_code
  from public.traces tr
  group by 1, 2
),
used as (
  select eu.elder_id, date_trunc('week', eu.day::timestamp)::date as week,
         sum(eu.prompt_tokens + eu.completion_tokens) as tokens, sum(eu.cached_tokens) as cached, sum(eu.prompt_tokens) as prompt
  from public.elder_usage eu
  group by 1, 2
)
select c.elder_id, c.week, c.calls, c.answered,
       round(c.answered::numeric / nullif(c.calls, 0), 2) as answer_rate,
       round(c.avg_minutes, 1) as avg_minutes,
       round(t.median_first_audio_ms) as median_first_audio_ms,
       round(t.model_calls_per_call, 2) as model_calls_per_call,
       round(t.share_by_code, 2) as share_by_code,
       round(u.tokens / nullif(c.answered, 0)) as tokens_per_call,
       round(u.cached / nullif(u.prompt, 0), 2) as cached_share
from calls c
left join traced t on t.elder_id = c.elder_id and t.week = c.week
left join used u on u.elder_id = c.elder_id and u.week = c.week;

revoke all on public.pilot_weekly from anon, authenticated;
grant select on public.pilot_weekly to authenticated;
