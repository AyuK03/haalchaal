-- Tokens measured, not guessed: the model's own counts for each reply, added to the
-- parent's day next to the AI budget (elder_usage). prompt includes cached, the part
-- of the prompt the provider served from its cache (cheaper and faster). Counts only,
-- never text. Written by llm-proxy through record_ai_tokens(); the family reads it.
alter table public.elder_usage
  add column prompt_tokens bigint not null default 0 check (prompt_tokens >= 0),
  add column completion_tokens bigint not null default 0 check (completion_tokens >= 0),
  add column cached_tokens bigint not null default 0 check (cached_tokens >= 0),
  add column replies int not null default 0 check (replies >= 0);

-- One reply's counts, for the caller's own parent. The family's app and the demo have
-- no parent, so nothing is counted for them. A phone could only misreport its own
-- parent's numbers; the limits keep one report to what one reply can be.
create function public.record_ai_tokens(prompt int, completion int, cached int) returns void
language plpgsql security definer set search_path = '' as $$
declare eld uuid;
begin
  select d.elder_id into eld from public.devices d where d.user_id = auth.uid();
  if eld is null then
    return;
  end if;
  if prompt is null or completion is null or cached is null
     or least(prompt, completion, cached) < 0 or prompt > 200000 or completion > 50000 or cached > prompt then
    raise exception 'not a token count' using errcode = '22023';
  end if;
  insert into public.elder_usage as u (elder_id, day, prompt_tokens, completion_tokens, cached_tokens, replies)
  values (eld, current_date, prompt, completion, cached, 1)
  on conflict (elder_id, day) do update
  set prompt_tokens = u.prompt_tokens + excluded.prompt_tokens,
      completion_tokens = u.completion_tokens + excluded.completion_tokens,
      cached_tokens = u.cached_tokens + excluded.cached_tokens,
      replies = u.replies + 1;
end $$;
revoke execute on function public.record_ai_tokens(int, int, int) from public, anon;
grant execute on function public.record_ai_tokens(int, int, int) to authenticated;

-- The family (admin and members) sees what their parent's calls cost; nobody else,
-- not even the parent's phone, which has no use for it.
grant select on public.elder_usage to authenticated;
create policy "family reads its parent's AI usage" on public.elder_usage for select to authenticated
  using (public.elder_role(elder_id) in ('admin', 'member'));
