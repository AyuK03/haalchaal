-- The address of this project's Edge Functions, kept in one place instead of written
-- into each trigger. Moving the project (for example to the Mumbai region) is then one
-- statement: update private_settings set value = 'https://<new ref>.supabase.co/functions/v1'
-- where key = 'functions_url';  (docs/owner-checklist.md has the steps.)
create table public.private_settings (
  key text primary key,
  value text not null check (char_length(value) between 1 and 500)
);
alter table public.private_settings enable row level security;
revoke all on public.private_settings from anon, authenticated;

insert into public.private_settings (key, value)
values ('functions_url', 'https://tlrdnbkcwahemdsldnld.supabase.co/functions/v1');

create function public.functions_url() returns text
language sql stable security definer set search_path = '' as $$
  select value from public.private_settings where key = 'functions_url'
$$;
revoke execute on function public.functions_url() from public, anon, authenticated;

create or replace function public.email_alert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.severity in ('critical', 'high') or new.rule in ('help_button', 'callback_request') then
    begin
      perform net.http_post(
        url := public.functions_url() || '/alert-email',
        body := jsonb_build_object('alert_id', new.id),
        headers := '{"content-type": "application/json"}'::jsonb
      );
    exception when others then
      raise warning 'alert email not queued: %', sqlerrm;
    end;
  end if;
  return new;
end $$;

create or replace function public.push_alert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  begin
    perform net.http_post(
      url := public.functions_url() || '/notify',
      body := jsonb_build_object('alert_id', new.id),
      headers := '{"content-type": "application/json"}'::jsonb
    );
  exception when others then
    raise warning 'alert push not queued: %', sqlerrm;
  end;
  return new;
end $$;

create or replace function public.queue_due_rings() returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.ring_pushes where sent_at < now() - interval '3 days';
  if exists (select 1 from public.due_ring_slots(now())) then
    perform net.http_post(
      url := public.functions_url() || '/notify',
      body := '{"ring": true}'::jsonb,
      headers := '{"content-type": "application/json"}'::jsonb
    );
  end if;
end $$;
