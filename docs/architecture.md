# Architecture

A reference for what is built today. Planned work is marked **planned**. For the reasoning behind each choice, and how to explain it, see [study-guide.md](study-guide.md).

## Principles

These are true of the code as it is now.

1. **Code decides, the model phrases.** Crisis, emergency, fall, abuse, scam and medicine-change turns get fixed scripts chosen by a state machine before any model runs (`src/safety/router.ts`, `src/safety/templates.ts`). The medicine log answer, the games' lines and scores, the greeting, consent and "Where am I?" are code. The model writes only ordinary conversation, and every reply is checked before it is spoken (`src/safety/output.ts`).
2. **Provider keys never reach a phone.** Every model and speech-to-text request goes through a Supabase Edge Function (`llm-proxy`, `stt`, `call-coach`), which checks the caller's sign-in and daily budget in the database first.
3. **The database enforces who sees what.** Row Level Security is on all 22 tables. Anything with a rule beyond "is this row mine" goes through a security-definer function. 281 pgTAP assertions prove the rules.
4. **The parent's phone queues, then syncs.** Summaries, alerts, medicine outcomes, story answers and traces go into an on-phone outbox (`src/sync/outbox.ts`) with ids made on the phone, so a retry never duplicates a row. The ring, medicine reminders, Help, "Where am I?" and the faces work offline. The conversation itself needs the network (speech-to-text and the model are cloud services).
5. **Untrusted text is data.** Family notes, family answers, memories and story questions are fenced inside the prompt and never obeyed (`src/agent/prompt.ts`).
6. **Measured, not guessed.** One trace row per call (timings and who answered each turn, never words) and the provider's own token counts per parent per day (`traces`, `elder_usage`, view `pilot_weekly`).
7. **Zero running cost.** Free tiers (Supabase, Groq, GitHub Actions and Pages), with a keep-alive so nothing sleeps.

## System

```mermaid
flowchart LR
  subgraph Phone["Parent's Android phone: Expo app + Kotlin module"]
    Alarm["setAlarmClock alarm"] --> Ring["Full-screen incoming-call ring"]
    PushIn["FCM data push: ring"] --> Ring
    Ring --> Talk["Call loop: src/app/talk.tsx"]
    Talk --> Engine["converse + runTurn: plan, L1, L2, prompt, L4"]
    Engine --> Voice["Phone's own Hindi TTS"]
    Store[("AsyncStorage: memory book, outbox, consent")]
    Engine --> Store
    Widget["Home-screen widget"] --> Talk
  end

  subgraph Supabase["Supabase, Singapore region"]
    STT["stt"]
    Proxy["llm-proxy"]
    Coach["call-coach"]
    Notify["notify"]
    Email["alert-email"]
    Delete["delete-account"]
    Health["health"]
    PG[("Postgres + RLS: 22 tables")]
    Cron["pg_cron: backup-ring every minute, silent-phones every 15 min"]
    Files[("Storage: notes, photos")]
  end

  Groq["Groq: whisper-large-v3-turbo, gpt-oss-120b, gpt-oss-20b"]
  Second["Optional second OpenAI-compatible provider"]
  FCM["Firebase Cloud Messaging and Web Push"]
  Family["Family app: Android and web"]
  GH["GitHub Actions keep-alive"]

  Talk -- "one spoken turn (audio)" --> STT --> Groq
  Engine -- "redacted messages" --> Proxy --> Groq
  Proxy -.-> Second
  STT -- "use_ai" --> PG
  Proxy -- "use_ai, record_ai_tokens" --> PG
  Store -- "outbox via PostgREST" --> PG
  PG -- "Realtime: elders row" --> Talk
  PG -- "trigger + pg_net" --> Email
  PG -- "trigger + pg_net" --> Notify
  Cron --> Notify
  Cron --> PG
  Notify --> FCM
  FCM --> PushIn
  FCM --> Family
  Family --> PG
  Family --> Files
  Talk --> Files
  Family --> Coach --> Groq
  Family --> Delete
  GH --> Health --> PG
```

There is no SQLite, no Drizzle, no on-phone model, and no `tts`, `alert-fanout` or `ring` function. Saathi speaks with the phone's own Hindi voice (`src/voice/hindi.ts`). Models on the phone are **planned**.

## One spoken turn, step by step

| # | Step | Where |
|---|---|---|
| 1 | The microphone records mono 16 kHz AAC at 32 kbps with level metering. | `VOICE_REC` in `src/app/talk.tsx` |
| 2 | Every 100 ms the level goes to the turn detector. It learns the room's noise floor, counts speech after 200 ms at 10 dB above it, and ends the turn after 1.4 s of quiet (2.0 s if the parent spoke under 1.5 s). Under 400 ms of sound is a cough; 30 s is the cap; 8 s of nothing is "silence". | `turnDetector`, `TURN_TIMING` in `src/voice/turnTaking.ts` |
| 3 | The audio goes to `stt`: size check (4 MB), `use_ai('stt')`, then Whisper with `language=hi`, `temperature=0`. Audio is passed through, never stored or logged. | `src/backend/stt.ts`, `supabase/functions/stt/index.ts` |
| 4 | If no safety rule fired and the parent asks "did I take my medicine?", code answers from the phone's reminder log. No model call. | `converse` in `src/call/conversation.ts`, `src/call/medicine-check.ts` |
| 5 | The call plan decides this turn's steps: a follow-up on a memory, the word or naming game, the family's question, one question about the past. | `planTurn` in `src/call/plan.ts` |
| 6 | L1: the lexicon reads Hindi, Hinglish and English (14 signal kinds). | `classify` in `src/safety/classify.ts`, `src/safety/lexicon.ts` |
| 7 | L2: the state machine (`normal`, `watch`, `crisis`) picks a fixed script and its alerts, or allows generation. `crisis` is sticky for the rest of the call. | `route` in `src/safety/router.ts` |
| 8 | For generation: the system prompt (fixed rules, then profile and call data), the last 24 messages at most, and a per-turn app note on the newest message. Names and numbers are redacted. | `buildSystemPrompt`, `buildTurnNote` in `src/agent/prompt.ts`; `recentHistory` in `src/agent/turn.ts`; `makeRedactor` in `src/agent/pii.ts` |
| 9 | `llm-proxy` validates the request (60 messages, 60,000 characters), runs `use_ai('llm')`, then tries gpt-oss-120b, gpt-oss-20b and the optional second provider in turn. A spoken turn streams. | `supabase/functions/llm-proxy/index.ts`, `supabase/functions/_shared/ai.ts` |
| 10 | While it streams, the first sentence is spoken early only if the risk tag is `none` or `low_mood` and the sentence passes the output checks on its own. | `earlyStart` in `src/voice/stream.ts` |
| 11 | The whole reply is parsed against a strict schema. A risk tag of crisis, emergency, fall, abuse, scam or a medicine question discards the reply and plays the fixed script. | `parseModelOutput` in `src/agent/schema.ts`; `RISK_SIGNAL` in `src/agent/turn.ts` |
| 12 | L4 checks, plus Devanagari, feminine self-reference and (in a game) harsh words. One repair, then the fixed safe line. Tool calls are filtered. | `checkOutput` in `src/safety/output.ts`; `runTurn` in `src/agent/turn.ts` |
| 13 | A fixed game line may be added after the reply. The turn's alerts go to the outbox at once. The rest of the reply is spoken. | `converse`; `raiseAlerts` in `src/sync/device.ts`; `continuation` in `src/voice/stream.ts` |

After hang-up: the memory book is updated on the phone, a facts-only summary is queued at once, then one model call writes the family's note and queues it as a `summary_updates` row. A trace row and the story answer are queued too (`useFocusEffect` cleanup in `src/app/talk.tsx`; `saveCall`, `saveTrace`, `saveStoryOutcome` in `src/sync/device.ts`).

## Data model

Roles: `admin`, `member`, `neighbour`, `safety_contact` (enum `member_role`), and the **paired phone**, an anonymous sign-in linked to one parent in `devices`. Helpers `family_role`, `elder_role` and `is_elder_device` (`supabase/migrations/20261220120000_core.sql`) are security definer with an empty `search_path`.

| Table | Read | Write | Notes |
|---|---|---|---|
| `families` | members | admin updates or deletes | created only by `create_family()` |
| `family_members` | members of that family | admin adds and changes roles; admin removes, anyone leaves | trigger `keep_an_admin`; join through `redeem_invite()` |
| `elders` | admin, member, paired phone | admin | consent only through `record_consent()` (trigger `guard_consent`); home pin only through `device_set_home()`; Realtime publishes it to the phone |
| `devices` | the phone itself, admin, member | phone updates `push_token`, `model_tier`, `last_seen`; phone or admin deletes | created only by `redeem_pairing()`; `report_device()` sets time zone and call times |
| `pairing_codes`, `pairing_attempts` | nobody directly | `create_pairing_code()`, `redeem_pairing()`, `redeem_invite()` | 6 digits, 15 minutes, 10 tries an hour |
| `daily_summaries` | admin, member, phone | phone inserts | trigger `raise_trend_alerts`; changed only through `summary_updates` |
| `summary_updates` | nobody | phone inserts, for its own answered summary | trigger applies the note, then deletes the row |
| `alerts` | by audience: `circle` everyone, `family` admin and member, `safety_contact` safety contacts only; the phone | phone inserts; recipients update `acked_by`, `acked_at`, `feedback` only | triggers `email_alert`, `push_alert`; trend and silent-phone alerts inserted by SQL with fixed ids |
| `medicine_logs` | admin, member, phone | phone inserts | outcomes `taken`, `later`, `missed`, `taken_in_call` |
| `notes` | admin, member, phone | admin and member insert as themselves; author deletes | audio must sit in the parent's folder; `mark_note_delivered()` sets the time |
| `stories` | admin, member, phone | admin and member ask; admin or the asking member deletes | answers arrive only through `story_answers` |
| `story_answers` | nobody | phone inserts, for its own parent's story | trigger: first answer wins, `tries` counted |
| `consent_log` | admin, member, phone | `record_consent()` only | given, declined, withdrawn, with wording version |
| `family_invites` | admin | `create_invite()`; admin cancels | 8 characters, 3 days, never the admin role |
| `traces` | admin, member | phone inserts | numbers or nulls only (check constraints) |
| `elder_usage` | admin, member | `use_ai()`, `record_ai_tokens()` | requests and tokens per parent per day |
| `usage_counters` | nobody | `bump_usage()` | per account per day: phone 400, family 150, anonymous 20 |
| `push_endpoints` | owner | `save_push_endpoint()`; owner deletes | at most 10 per person |
| `ring_pushes` | nobody (server log) | `claim_due_rings()` | one backup ring per slot |
| `remote_config` | global rows, and own parent's (family, phone) | admin for their parent | only `ai_daily_budget` is read today, by `use_ai()` |
| `call_coach` | admin, member | nothing writes it | unused: hooks are cached on the family's device instead |

Storage buckets `notes` (2 MB, audio) and `photos` (1 MB, images) are private, one folder per parent, checked by `note_object_elder()`. The view `pilot_weekly` runs with the reader's rights (`security_invoker`).

Server jobs: `cron.schedule('backup-ring', '* * * * *')` and `cron.schedule('silent-phones', '*/15 * * * *')`. Database triggers call `alert-email` and `notify` through `pg_net`.

## Code map

| Folder | Responsibility | Status |
|---|---|---|
| `src/app/` | Screens (Expo Router): parent home, call, talk, consent, medicine, where, people, play, calm; family Today, coach, notes, stories, trends, profile, settings, pairing | built |
| `src/agent/` | Versioned prompt, output schema, turn engine with repair and fallback, PII redaction | built |
| `src/safety/` | L1 lexicon and classifier, L2 router, 16 fixed scripts (all `draft`), L4 output checks, review pack | built; scripts await clinical review |
| `src/call/` | Call plan (follow-ups, word and naming games, family question, reminiscence), medicine answer from the log, call record, end-of-call summary, trace row | built |
| `src/voice/` | End-of-speech detection, streamed first sentence, Hindi voice choice | built; phone test pending |
| `src/backend/` | Supabase client, `llm-proxy` and `stt` clients, pairing, profile cache | built |
| `src/memory/` | Memory book on the phone (follow-ups, recaps, game words) | built |
| `src/notes/`, `src/stories/`, `src/people/` | Family notes and their checks, Ask Papa and the story book, family faces | built |
| `src/medicine/`, `src/whereami/`, `src/help/` | Reminder plan and sync, "Where am I?", Help button | built; phone test pending |
| `src/insights/`, `src/family/` | Trends, rule-written takeaways, doctor report, Today data | built |
| `src/sync/` | Outbox with back-off, and what the phone queues | built |
| `src/trust/`, `src/circle/` | Consent, privacy text, wipe this phone; invites, roles, export | built |
| `src/push/`, `src/update/` | Push registration, update notice | built; push needs Firebase secrets |
| `src/ui/`, `src/games/` | Aangan tokens and contrast maths, components, calm music, opening scene; matching game | built |
| `src/profile/` | Care profile schema and the compiler that limits health topics | built |
| `src/inference/` | Provider chain with circuit breakers and an OpenAI-compatible adapter | used only by the real-model eval; the app's chain is in `llm-proxy` |
| `src/alerts/`, `src/ring/dedupe.ts` | Early TypeScript versions of the day rules and ring de-duplication | tests only; live versions are SQL triggers and `BackupRing.kt` |
| `modules/haalchaal-ring/` | Kotlin: daily alarms, full-screen call, reboot and clock-change rescheduling, medicine reminders, backup push ring, widget, location, place names | built; 5-day ring test running |
| `supabase/migrations/` | Schema, RLS, RPCs, triggers, cron jobs | live, deployed by CI |
| `supabase/functions/` | `llm-proxy`, `stt`, `call-coach`, `notify`, `alert-email`, `delete-account`, `health` | live |
| `supabase/tests/database/` | pgTAP: 12 files, 281 assertions | in CI |
| `evals/` | Safety eval set (218 cases), rule-based gate, real-model eval | rule gate on every push; model eval by hand |
| `scripts/` | Token budget, README results sync, icon build and check | built |
| `.github/workflows/` | CI, Backend (pgTAP and deploy), Model safety eval, Android APK, Pages, Keep-alive | live |

Decisions and their reasons: [adr/](adr/). Two ADRs describe an earlier plan: ADR-0002 (an on-phone model and a phone-side provider chain) and ADR-0003 (SQLite and transactions). What is built is described above.
