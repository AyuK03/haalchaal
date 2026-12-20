-- How long the parent talked with Saathi, for the family's Today view.
alter table public.daily_summaries add column minutes smallint check (minutes between 0 and 60);
