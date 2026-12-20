-- Newer Supabase projects grant nothing on new tables to the API roles, so RLS
-- policies alone let no one in (the local stack still grants everything, which
-- hid this). Start from nothing everywhere and grant exactly what the policies
-- cover, so local tests and the live project behave the same.
revoke all on public.families, public.family_members, public.elders, public.devices, public.daily_summaries,
  public.alerts, public.notes, public.call_coach, public.remote_config, public.traces,
  public.pairing_codes, public.pairing_attempts, public.usage_counters
  from anon, authenticated;

grant select, update, delete on public.families to authenticated;          -- created only by create_family()
grant select, insert, update, delete on public.family_members to authenticated;
grant select, insert, update, delete on public.elders to authenticated;
grant select, delete on public.devices to authenticated;                    -- created only by redeem_pairing()
grant update (push_token, model_tier, last_seen) on public.devices to authenticated;
grant select, insert on public.daily_summaries to authenticated;
grant select, insert on public.alerts to authenticated;
grant update (acked_by, acked_at, feedback) on public.alerts to authenticated;
grant select, insert, delete on public.notes to authenticated;
grant update (delivered_at) on public.notes to authenticated;
grant select on public.call_coach to authenticated;
grant select, insert, update, delete on public.remote_config to authenticated;
grant select, insert on public.traces to authenticated;
-- pairing_codes, pairing_attempts, usage_counters: reached only through security-definer functions.
