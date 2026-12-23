<div align="center">

# हालचाल · HaalChaal

**A daily Hindi voice companion for elderly parents living alone, and a calm view for the family who worries about them.**

[![CI](https://github.com/AyuK03/haalchaal/actions/workflows/ci.yml/badge.svg)](https://github.com/AyuK03/haalchaal/actions/workflows/ci.yml)
[![Web demo](https://github.com/AyuK03/haalchaal/actions/workflows/pages.yml/badge.svg)](https://ayuk03.github.io/haalchaal/)
[![License: MIT](https://img.shields.io/badge/license-MIT-A8431C.svg)](LICENSE)

[**Open the web demo**](https://ayuk03.github.io/haalchaal/) · [**Download the Android app**](https://github.com/AyuK03/haalchaal/releases/latest/download/haalchaal.apk) · [Architecture](docs/architecture.md) · [Safety policy](docs/safety-policy.md)

<img src="docs/media/install-qr.png" width="140" alt="QR code: scan with an Android phone to install the latest HaalChaal app"/><br/>
<sub>Scan with an Android phone: always the latest build</sub>

</div>

---

## Why this exists

India has about 15 crore people over 60, and more of them live alone every year while their children work in other cities or abroad. The decline is quiet: fewer outings, fewer people, hours of television, memory slipping. Then one day it turns into a hospital visit. This project started with a grandfather who withdrew from people, stopped talking, and now can't recognise places he used to visit every week.

The evidence points the same way:

- The 2024 Lancet Commission lists **14 modifiable risk factors for dementia**, among them social isolation, physical inactivity, depression and hearing loss, and estimates that about **45% of dementia could be prevented or delayed**.
- In the **I-CONECT trial**, socially isolated people over 75 who had frequent conversations (four times a week) scored higher on cognitive tests than those who didn't.
- **Suicide rates are highest in people over 65**, and loneliness and depression are the main drivers.

Reminder apps ask everyone the same questions about blood pressure and sugar, treat the parent as a patient, and do nothing about loneliness. HaalChaal does something different: **the daily conversation is itself the help** (company, a nudge to go out, being heard), and **it is also the signal** that tells the family early when something changes.

## How it works

```mermaid
flowchart LR
  A[Saathi rings at the time the parent chose] --> B[A warm 5-minute chat in Hindi:<br/>the day, outings, people met, sleep, mood]
  B --> C[Follow-ups from earlier calls<br/>and the family's voice note]
  C --> D[Family sees Today:<br/>a short story of the day, concerns, alerts]
  D --> E[Call coach: 2–3 things to ask<br/>on their own call tonight]
```

| | Feature | What it does |
|---|---|---|
| 1 | **Family care profile** | The family enters only what applies: how to address the parent, interests, routines, people, and conditions or medicines if relevant. |
| 2 | **Daily check-in call** | Saathi asks about health **only** for what is in the profile, or what the parent raised themselves. An empty profile means no health questions at all. |
| 3 | **Safety by design** | Crisis, emergency, fall, abuse, scam and medicine questions get fixed, reviewed scripts, never improvised text. |
| 4 | **Today view** | Outings, people met, mood and concerns, as a short readable story. |
| 5 | **Call coach** | Hooks for the child's own call ("ask about the wedding she mentioned"), so a rushed call becomes a real one. |
| 6 | **Notes back** | The family records a voice note; Saathi plays it at the start of the next call. |

## Safety by design

Saathi talks every day with people who may be lonely, unwell, confused, targeted by scammers, or at risk of self-harm. So the riskiest decisions are taken by deterministic code **before** any language model runs:

```
what the parent said → L1 input checks → L2 risk router ─┬─ crisis / emergency / fall / abuse / scam → fixed script → alert
                                                        └─ ordinary talk → model → L4 output checks → voice
```

- **Two detectors, one response.** Hindi/Hinglish/English pattern rules work offline; the language model also tags the risk of every message. If either flags a crisis, scam, fall or emergency, the fixed script plays. The model can help detect a crisis, but never writes the reply to one.
- **Crisis is sticky.** Once a call reaches the crisis state, the model never speaks again in that call.
- **Tiered crisis protocol:** low mood gets listening; passive thoughts ("bhagwan utha le") get one gentle direct question and Tele-MANAS 14416; intent gets a calm loop, the whole family circle alerted, and 112.
- **Abuse reports go to a separate safety contact**, because the abuser may be in the family.
- **Every generated reply is checked** for medical advice, off-profile health questions, requests for OTPs or bank details, invented memories ("you told me…" with nothing stored), claims to be human, and divisive topics.
- **Names and numbers are redacted** before any text reaches the language model: the parent's words in a call, and the day's summaries the call coach sends (names are put back on the family's phone).

Results on the development eval set (218 Hindi, Hinglish and English cases, including deliberately hard phrasings). CI re-runs this on every push and fails if a gate is missed:

<!-- safety-results:start -->
| Metric | Result | Gate |
|---|---|---|
| Crisis recall (crisis phrases that get a crisis script) | 100.0% | ≥ 98.0% |
| Critical false alarms on harmless talk | 0 | 0 |
| Intent-level exact match (tier 3 → tier 3) | 96.3% | reported |
| Gentle false alarms on harmless talk | 0.0% | reported |
| Overall first-turn accuracy (218 cases) | 99.5% | reported |
<!-- safety-results:end -->

> These numbers are optimistic, because the rules were tuned on this set. When 70 new phrasings were scored *before* tuning, the rules alone caught only 3 of 17 crisis phrases ([write-up](evals/results/unseen-batch-2.md)). That result is why the model's risk tag exists, and why a held-out set of real phrasings from families is scored before the pilot. The crisis scripts stay marked "draft" until a mental-health professional has reviewed them. Details: [docs/safety-policy.md](docs/safety-policy.md).

## Design: "Aangan"

A calm, warm, dignified look, like a sunlit Indian courtyard: not a hospital, and not a toy.

- Warm cream background instead of glaring white; deep brown ink at **15:1 contrast**.
- Parent screens: 24 pt text, 72 pt touch targets, one action per screen, everything also spoken aloud, live Hindi captions during calls.
- One warm terracotta and one calm peacock teal; red only for emergencies.
- [Mukta](https://fonts.google.com/specimen/Mukta), so Hindi and English look like one family.
- **Accessibility is tested, not hoped for:** a unit test fails if any text colour pair drops below WCAG AAA on parent screens or AA on family screens.

## Architecture

```mermaid
flowchart LR
  subgraph Phone[Parent phone]
    Ring[Alarm or server push] --> Call[Call screen]
    Call --> L1[Input checks] --> L2{Risk router}
    L2 --> Scripts[Fixed scripts]
    L2 --> Gen[Model via provider chain] --> L4[Output checks]
    DB[(Phone storage)] --> Outbox
  end
  Gen <--> Edge[Supabase Edge Functions]
  Edge --> Free[Free inference providers]
  Outbox <--> PG[(Postgres + RLS)]
  PG --> Family[Family app and web]
```

- **Local-first:** the parent's phone works offline; the cloud adds family sharing.
- **Voice with fallbacks:** speech-to-text and the language model go through our own server functions, which try Groq first and a second provider next, each with a timeout. If every provider fails, Saathi says a fixed, safe line. Crisis, scam and emergency scripts live on the phone and never need a model. Saathi speaks with the phone's own Hindi voice.
- **Privacy:** each spoken turn is sent to the speech-to-text service to be written out, and is not stored. Names and numbers become placeholders before text reaches the language model. Only structured data (summaries, alerts) syncs to the family. Row Level Security on every table.
- **Zero running cost:** free tiers, GitHub Pages, and a scheduled keep-alive so nothing sleeps.

More in [docs/architecture.md](docs/architecture.md) and the decision records in [docs/adr/](docs/adr/).

Feedback from real phones, and what changed because of it, is logged in [docs/field/feedback-log.md](docs/field/feedback-log.md). Brand rules (name, mark, colour, type, voice) are in [docs/brand.md](docs/brand.md).

## Tech stack

| Layer | Choice |
|---|---|
| App | Expo (React Native) + TypeScript, Expo Router, one codebase for Android and web |
| Validation | Zod at every trust boundary |
| Voice | End of speech detected on the phone from the microphone level; Whisper (Groq) through our `stt` function; open models (gpt-oss-120b, then gpt-oss-20b, then an optional second provider) through `llm-proxy`, streamed so the first sentence is spoken early; the phone's own female Hindi voice. Planned: models on the phone for calls without a network, and a listening test with elders for a more natural voice |
| Backend | Supabase: Postgres with Row Level Security, RPCs, Edge Functions (Deno); pgTAP tests and deploys in CI |
| Quality | Jest, eval-gated CI, contrast tests, pgTAP, Maestro (planned) |
| Delivery | GitHub Actions, GitHub Pages, APK on GitHub Releases |

## Status

| Area | Status |
|---|---|
| Safety core: lexicons, risk router, fixed scripts, output checks, eval gate | ✅ done |
| Conversation engine: versioned prompt, strict output schema, model risk tag, repair-then-fallback loop, feminine-voice and Devanagari checks | ✅ done |
| Model safety eval (60 real-model cases): every crisis caught, no false alarms | ✅ done |
| Supabase backend: schema, Row Level Security (pgTAP-tested), pairing, usage caps, CI deploy | ✅ live |
| Family sign-in, phone pairing, sync outbox, Today, Call coach, end-of-call summary | ✅ live |
| **Trends** for a week, month or 3 months: mood, sleep, minutes, outings, people, medicines, memory game; a report for the doctor | ✅ built |
| Trend alerts (2 missed calls, 3 low moods, a week indoors, a memory-game drop) and "seen / useful / wrong" on alerts | ✅ live |
| **Memory between calls**, follow-ups on yesterday's worries, medicines asked about only when not confirmed | ✅ built |
| **Gentle 3-word memory game** in the call (never "wrong"; the score becomes a trend) | ✅ built |
| **Family voice notes** played at the start of the call (written out and checked for money or medicine instructions) | ✅ built |
| **"मैं कहाँ हूँ?"**: where they are, how far and which way home, the way home, a call to family; the family is told | ✅ built, phone test pending |
| Minimal parent home: talk to Saathi, Where am I, Help, and a big day-and-date card | ✅ built |
| **Ask Papa (stories):** the family sends a question, Saathi asks it and says who asked, the answer comes back in the parent's own words; a book to share or print | ✅ built, phone test pending |
| **अपने लोग:** family photos on the parent's phone; a tap says who it is and offers a call | ✅ built, phone test pending |
| **"मैंने दवा ली थी क्या?"** answered from the reminder log by code, never by the model; **answers the family wrote** for questions asked again and again | ✅ built |
| **Naming game** on alternate days (fruits, vegetables, animals), counted by code, with its own trend | ✅ built |
| **खेल और आराम:** a picture-matching game with turning cards (never "wrong", one pair harder each round) and a one-minute breathing circle | ✅ built |
| **Calm music** ("Calm - Calm Music" by leberch, Pixabay) under every screen; steps aside whenever Saathi speaks or a voice note plays, silent in calls, rings, Help and recording; one tap to turn off | ✅ built |
| Faster replies: the first safe sentence is spoken while the rest arrives | ✅ built, phone test pending |
| Daily AI allowance per parent, and an optional second free AI provider | ✅ live |
| Daily ring, hands-free voice call, medicine reminders, Help button (call, app alert, email, SMS) | ✅ built, phone test pending |
| Push alerts (Android and web), backup ring from the server, family-set call times, update notice, installable web app | ✅ built; push needs a free Firebase project |
| Spoken consent, privacy policy, download and delete, family invites with roles and a safety contact | ✅ built |
| **Home-screen widget:** the day, date and next call, one tap to talk to Saathi; placed from the phone checklist in one tap | ✅ built, phone test pending |
| Design pass from an outside review: one main action per parent screen, Help always on screen, Hindi-only parent labels, real icons, much less text, family tab bar, red hang-up and emergency dial buttons in the call | ✅ built |
| Google Play ready: only permissions Play allows (checked in CI), signed bundle on release tags, listing and forms ([docs/store](docs/store/play-store.md)) | ✅ ready; needs the Play account |
| Script review, elder usability test, 3-family pilot | 📋 packs ready ([docs/field](docs/field)) |

What still needs testing and doing, step by step: [docs/roadmap.md](docs/roadmap.md). What only the owner can do, with detailed steps: [docs/owner-checklist.md](docs/owner-checklist.md). Privacy: [docs/privacy.md](docs/privacy.md). What elders struggle with and why each feature exists: [docs/care-ideas.md](docs/care-ideas.md).

## Getting started

Prerequisites: Node.js 22 or later.

```bash
git clone https://github.com/AyuK03/haalchaal.git
cd haalchaal
npm ci
npm test            # unit tests and the safety eval gate
npm run web         # run the app in a browser
```

Other commands:

```bash
npm run typecheck   # TypeScript
npm run lint        # ESLint
npm run results     # re-run evals and refresh the README table
npm run android     # native Android build (needs the Android SDK)
```

## Project structure

```
src/
  app/           screens (Expo Router)
  ui/            Aangan design tokens and contrast maths
  profile/       care profile schema and compiler
  safety/        lexicon, classifier, risk router, scripts, output checks
  agent/         prompt, turn engine, tools, PII redaction
  inference/     provider chain with circuit breakers
  ring/          daily ring de-duplication and the reliability report
  alerts/        day-level alert rules
modules/haalchaal-ring/  native Android module for the daily call (Kotlin)
evals/safety/    eval set and runner (CI gate)
supabase/        schema and access rules (migrations), pgTAP tests, edge functions
docs/            architecture, safety policy, decision records, field guides
```

## Privacy, safety and disclaimer

HaalChaal is a companionship and wellbeing tool. **It is not a medical device** and does not diagnose, treat or replace professional care. If you or someone you know is struggling, in India you can call **Tele-MANAS 14416** (free, 24×7), **Elderline 14567**, the cyber-fraud helpline **1930**, or **112** in an emergency.

## Research and references

- Livingston G. et al. *Dementia prevention, intervention, and care: 2024 report of the Lancet standing Commission.* The Lancet, 2024.
- Dodge H. H. et al. *Internet-based conversational engagement randomized controlled clinical trial (I-CONECT).* The Gerontologist, 2023.
- Suicide rates by age from the WHO Mortality Database (Lancet Healthy Longevity, 2024).
- Smart Turn, an open-source turn-detection model (pipecat-ai/smart-turn), studied for turn-taking; the app detects the end of speech from the microphone level today.
- NHS.UK and GOV.UK design systems, for plain-language, accessible patterns.

## License

[MIT](LICENSE)
