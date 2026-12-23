# 3. Local-first data with an outbox to Supabase

**Status:** accepted, partly superseded (2026-12-23). The outbox to Supabase is built as described (src/sync/outbox.ts). The phone keeps its data in app storage (AsyncStorage), not SQLite, and each spoken turn is sent to speech-to-text (not stored). See docs/architecture.md.

## Context
The parent's phone may be offline for hours. The family needs live updates. Health and family data are sensitive.

## Decision
The parent's phone keeps everything in SQLite. Writes also go to an outbox table in the same transaction; a worker upserts to Supabase when online, keyed by client-made UUIDs so retries are safe. Device-owned tables (summaries, alerts) and family-owned tables (profile, notes) never overlap, so there are no write conflicts. Raw audio and transcripts stay on the phone.

## Consequences
- Calls work with no network, and nothing is lost when the network returns.
- The family app sees structured data only, protected by Row Level Security that is tested with pgTAP.
