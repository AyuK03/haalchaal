# Architecture

## Principles

1. **Local-first data.** The parent's phone is the source of truth. If the cloud is down, the daily call still happens.
2. **Voice with fallbacks.** Speech-to-text and the language model go through our own Edge Functions (`stt`, `llm-proxy`), which try Groq first (gpt-oss-120b, then gpt-oss-20b) and an optional second provider next, each with a timeout. If all fail, Saathi says a fixed, safe line. Saathi speaks with the phone's own Hindi voice. Models on the phone, for calls with no network, are planned, not built.
3. **Ports and adapters.** Agent logic is plain TypeScript. The model is a function passed in (`Llm`), so the same turn engine runs against the proxy in the app and against a stub in tests and evals.
4. **Safety outside the model.** Routing, crisis replies, topic limits and alerts are deterministic code (see [safety-policy.md](safety-policy.md)).
5. **Privacy by design.** Each spoken turn is sent to the speech-to-text service to be written out and is not stored. Names and numbers are replaced with placeholders before text reaches the language model. Only structured data (summaries, readings, alerts) syncs to the family. Row Level Security on every table.

## System

```mermaid
flowchart LR
  subgraph Parent phone
    Ring[Local alarm / server push] --> CallUI[Full-screen call]
    Mic --> VAD[Voice activity + turn detection] --> Orchestrator
    Orchestrator --> L1[L1 input checks] --> L2{L2 risk router}
    L2 -- crisis / scam / abuse --> Tpl[Pre-recorded scripts] --> Player
    L2 -- normal --> Gen[Generate via inference router]
    Gen --> L4[L4 output checks] --> TTS[Voice via router] --> Player[Speaker]
    Profile[Compiled care profile + memory] --> Gen
    LDB[(SQLite + Drizzle)] <--> Orchestrator
    LDB --> Outbox
  end
  subgraph Supabase
    EF[Edge Functions: stt, llm-proxy, tts, alert-fanout, call-coach, ring, health]
    PG[(Postgres + RLS)]
    RT[Realtime]
    Cron[pg_cron]
  end
  Orchestrator <--> EF
  EF --> Providers[Free inference providers]
  Outbox <--> PG
  PG --> RT --> Family[Family app + web dashboard]
  PG -- webhook --> EF -- push --> Family
  Cron --> EF -- ring push --> Ring
  GH[GitHub Actions keep-alive] -.-> EF
```

## Code map

| Folder | Responsibility | Status |
|---|---|---|
| `src/ui/` | Aangan design tokens, contrast maths, components | tokens done |
| `src/profile/` | Care profile schema and the compiler that limits health topics | done |
| `src/safety/` | L1 lexicon and classifier, L2 router, fixed scripts, L4 output checks | done |
| `src/agent/` | Prompt building, tools, memory grounding, PII redaction | redaction done |
| `src/inference/` | Provider chain with timeouts and circuit breakers | done |
| `src/ring/` | Ring de-duplication and the reliability report | done |
| `modules/haalchaal-ring/` | Native Android daily call: `setAlarmClock`, full-screen call notification, reboot/clock-change rescheduling, ring log | built, on-device test running |
| `src/alerts/` | Day-level rules (missed calls, low mood, missed medicine) | done |
| `evals/` | Safety eval set and runner (CI gate) | done |
| `assets/brand/`, `scripts/build-icons.mjs`, `plugins/` | App identity: SVG sources, the icon build, and the config plugin that installs the notification icon | done |
| `supabase/` | Schema and Row Level Security (migrations), pgTAP tests, RPCs (create family, pairing, usage caps, health), edge functions `health` and `llm-proxy` | live, deployed by CI |

## A call, end to end

1. The local alarm or the server push fires; whichever comes first rings, the other is ignored (`src/ring/dedupe.ts`).
2. Greeting by name, then the family's voice note if there is one, then a follow-up from earlier calls.
3. Each turn: listen → detect end of turn → transcribe → L1 → L2 → (generate → L4) or fixed script → speak. Latency is logged per stage.
4. After hang-up: summarise, save grounded memories, run the day rules, write to the outbox, sync when online.

Decisions and their reasons are recorded in [adr/](adr/).
