-- Two more signals per call for the family's trends: how they slept, and the gentle
-- word-recall game in the call (how many of 3 words they recalled; null when not played).
alter table public.daily_summaries
  add column sleep text check (sleep in ('good', 'okay', 'poor')),
  add column recall smallint check (recall between 0 and 3);
