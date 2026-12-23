# HaalChaal: the pitch

**One line:** Saathi rings your parent's phone every day, talks with them in Hindi, and helps with the small memory slips of later life: who is in this photo, what day it is, did I take my pill. You get a short, calm note about how they are, and you can see changes over the weeks.

Written 23 December 2026 for an investor or a startup jury. Every claim about the product says what is built today; planned items are marked **planned**. Numbers that are our own guesses are marked **assumption**. Sources are listed at the end, and the ones we could not check are listed separately.

---

## 1. In one minute

| | |
|---|---|
| **Who pays** | A son or daughter in another city or abroad |
| **Who uses it** | Their parent, 65 or older, Hindi-speaking, living alone or with only a spouse, already using an Android phone, and starting to forget things |
| **What the parent does** | Answers a call. Saathi rings full-screen like an incoming call. There is nothing to learn. |
| **What the family gets** | A daily summary, alerts, ideas for their own call that evening, the parent's stories in their own words, and trends to show the doctor |
| **Why us** | Memory help that needs a screen (photos, the day and date, a medicine log), crisis and scam handling written as fixed code rather than left to the AI model, and well under ₹1 of AI cost per call (estimate, to be measured in the pilot) |
| **Stage** | Working Android and web app. No users yet. A 3-family pilot is waiting on a clinician's review of the crisis scripts. |
| **Ask** | A grant or pre-seed round to fund a reviewed, measured 20 to 100 family pilot that includes a price test (section 14) |

---

## 2. The problem

India is ageing fast, and more and more parents grow old without their children nearby.

| Fact | Number | Source |
|---|---|---|
| People aged 60+ in India | 13.8 crore in 2021, projected at 19.4 crore by 2031 and 22.7 crore by 2036 | NSO *Elderly in India 2021*; TGPP projection quoted in Lok Sabha, Dec 2025 |
| Live alone (60+) | about 6% | LASI Wave 1 India report (2020) |
| Live alone or with only a spouse | about one in five | UNFPA *India Ageing Report 2023* (as reported) |
| Older parents with at least one child who moved away | 36%; 35% are "empty nesters" | LASI 2017–18, *SSM Population Health* 2023 |
| Indians living abroad | 18.5 million, the world's largest diaspora | UN DESA migrant stock 2024 (via MPI) |
| Dementia (60+) | 7.4%, about 88 lakh people | Lee et al., LASI-DAD, *Alzheimer's & Dementia* 2023 |
| Mild cognitive decline (60+) | 17.6% | Gross et al., LASI-DAD, *PLOS ONE* 2024 |
| Smartphone access | 44.7% at ages 60–69, 42% at 70+. More than half of people 60+ rely fully or partly on basic phones. | NSS CMS:T 2025, via Ideas for India / ThePrint, Sep 2026 |
| Elderly in the poorest wealth fifth | more than 40% | UNFPA *India Ageing Report 2023* |

**What families tell us** (from our design brief; not yet checked in interviews): the decline is quiet. A parent goes out less, sees fewer people, watches more TV and starts to lose track of days and names. The family finds out at a crisis. The child abroad calls when they can, and the calls are short: "khana kha liya? dawai li?"

**Why talking matters, and what we don't know yet:** the 2024 Lancet Commission puts social isolation, depression and hearing loss among 14 changeable dementia risk factors. In the I-CONECT trial, socially isolated people over 75 who had video chats several times a week scored better on cognitive tests at 6 months, with a large effect in those with mild cognitive impairment. **Those chats were with trained humans.** Nobody has shown that an AI companion gives the same benefit. We do not claim it does; our pilot measures loneliness before and after (section 11).

---

## 3. Who it is for: the niche

**The niche: "memory-care-lite" for left-behind parents.**

These are Hindi-speaking parents aged 65+ who:

- live alone or with only a spouse,
- already use an Android smartphone,
- have started to forget things (names, the day, whether they took a pill) but have no dementia diagnosis.

Their children live in another city or abroad and are willing to pay.

**Why this group:**

| Reason | Detail |
|---|---|
| Nobody serves the gap between "fine" and "dementia care" | Formal dementia care (Epoch, Samarth's care plans) starts around ₹10,000 a month and begins after a diagnosis. Cheap AI check-in calls are general-purpose: they ask "how are you?" and stop there. A parent who keeps asking "who is this?" or "did I take it?" gets nothing between the two. |
| Our best features need a screen | Photos of family with names ("अपने लोग"), a large card with the day and date, "मैंने दवा ली थी क्या?" answered from the reminder log, and "मैं कहाँ हूँ?" with the way home. A phone-network call cannot do these. A smartphone is the right tool here, not a limitation. |
| The payer feels it most | A child abroad cannot drop in. They pay to know, and to feel connected. Stories in the parent's own words give them a reason to open the app every week, not only when worried. |
| Size, roughly | 15.5 crore people 60+ (2026, interpolated) × 44% Hindi speakers × 20% alone or with spouse only × 43% smartphone access × 17.6% mild decline ≈ **10 lakh people** at the core. Without the memory filter, about 59 lakh. **Assumption:** these rates are multiplied as if independent, which they are not (smartphones are rarer in rural areas, where memory decline is more common). Treat it as an order of magnitude. |

**The first customers:** NRI children of parents in Hindi-belt tier 1 and 2 cities. They pay more, already use apps to manage their parents' lives, and recover the cost of acquiring them fastest (section 9).

**Who we are not for (yet):** parents with only a basic phone (more than half of over-60s), non-Hindi speakers, advanced dementia, anyone in a mental-health crisis, iPhone-only parents (the family side runs on the web, so iPhone children are covered).

---

## 4. Why now

- **Indian-language speech AI became cheap and good.** Whisper-large-v3-turbo transcription costs $0.04 an hour on Groq, and Sarvam's Saaras costs about ₹30 an hour. A 5-minute Hindi conversation now costs about ₹2 in AI (section 9).
- **People are getting used to talking to AI in Hindi.** Alexa+ launched in India in Hindi and Hinglish in September 2026, and Gemini Live has spoken Hindi since October 2024. Both wait for the user to start the conversation. Neither rings the parent, involves the family, or follows a crisis protocol.
- **Rules are arriving that reward safety designed in from the start.** India's DPDP Rules were notified in November 2025, and their main obligations apply from May 2027. CDSCO's final guidance on medical-device software came out in July 2026. California's companion-chatbot law (SB 243, in force January 2026) requires the chatbot to say it is a bot and to have a suicide protocol. HaalChaal already does both.
- **The model has been proven abroad, paid for by governments and insurers.** Korea's CLOVA CareCall (AI check-in calls) is used in 128 of 229 districts. New York State gives ElliQ to more than 900 isolated seniors. Japan Post sells a monitoring visit for ¥2,500 a month.

---

## 5. What is built today

| Feature | Status |
|---|---|
| Daily call that rings full-screen at the chosen time (Android alarm, with a backup push from the server), hands-free Hindi conversation | Built; tested on one phone; the 5-day reliability test is running |
| Health questions asked only about what the family listed (an empty profile means no health questions at all) | Built |
| Crisis, emergency, fall, abuse, scam and medicine-change handling by fixed scripts and a code state machine; the AI model never writes those replies | Built; **every script is still "draft"** until a mental-health professional reviews it |
| Safety eval gate in CI: 218 Hindi, Hinglish and English cases | Built. 100% crisis recall on the development set. This number is optimistic because the rules were tuned on that set: before tuning, the rules alone caught 3 of 17 new crisis phrasings. Since then the model also tags risk as a second detector, and a 60-case test with the real model caught every crisis. |
| Memory between calls, the 3-word and naming games (scored by code), voice notes from the family | Built |
| अपने लोग (photos with names), the day card, "did I take my medicine?" from the log, family-written answers to questions asked again and again, "where am I?" | Built; phone test pending for some |
| Help button (calls the first contact, alerts the family, opens an SMS to everyone that the parent sends with one tap), medicine reminders | Built; phone test pending |
| Family: Today, call coach, Stories, Trends, doctor report, alerts with "Got it" and "False alarm" | Built |
| Consent spoken aloud, privacy policy, data download and delete, roles, a separate safety contact | Built |
| Home-screen widget, matching game, breathing minute, calm music | Built |
| Payments, pricing page | **Not built** |
| Calls over the phone network for basic phones | **Not built** (planned experiment, section 9) |
| Natural (neural) Hindi voice | **Not built.** Saathi uses the phone's own Google Hindi voice, and a listening test with elders is planned. |
| Speech and language models running on the phone when offline | **Not built.** Offline, the call cannot continue; reminders, Help and the memory tools still work. |
| Per-call logging of speed, AI provider and tokens | Built: one trace per call (first-audio and full-reply times, the model path, turns answered by code vs the model), provider-reported tokens per parent per day (including tokens served from the provider's cache), and a weekly pilot view, `pilot_weekly` |
| The server notices a silent phone (a call time passed and no word from the phone) and tells the family once a day | Built |
| Other languages | Hindi, Hinglish and English only |

Running cost so far: ₹0 (free tiers). There are no users yet.

---

## 6. How it compares

| Product | How it reaches the parent | Language | Price | Family side | Memory help | Where they are stronger than us |
|---|---|---|---|---|---|---|
| **HaalChaal** | Android app rings like a call; family uses web and app | Hindi, Hinglish | Free in pilot; plans in section 8 | Daily summary, coach, stories, trends, alerts | Photos with names, day card, medicine log, repeated questions, where-am-I, naming game | (our weaknesses: smartphone only, one language, robotic voice, no humans, no users) |
| **Hassist (Maya)** | Real phone call to any +91 number; no app | 5+ Indian languages | ₹799–1,599 per 30 days | Dashboard after each call | Medicine check | Reaches basic phones, more languages, add-on services (refills, teleconsults, cabs) |
| **CallHome** | Real phone call; landline or basic phone | Hindi, English | ₹299–899 a month | WhatsApp summary | Life-story questions | Reaches any phone, cheap, already asks life-story questions (so Stories alone is not unique) |
| **Silver Saathi** | Web app the parent opens | Hindi, English | ₹0–299 a month | SOS alerts | Memory notes, reads prescriptions | Cheaper, free tier, data stored in Mumbai today |
| **Cocarely** | Daily voice calls (details unclear) | Not stated | Not public | Family reports | Not stated | Says it sells to hospitals; publishes a DPDP compliance page |
| **Emoha (Age Care Labs)** | Human care team, 24×7 emergency response, app | Many | Subscription (not public) | Care managers | Dementia daycare via Epoch | Real people on the ground, a brand, ₹68–74 Cr revenue (FY25), raised ₹85 Cr (Jul 2026) |
| **Samarth Elder Care** | Care managers, visits, 350+ cities | Many | From ₹9,999 a month | Care manager reports | Care plans | Physical help, 24×7 emergency response, NRI families in 33+ countries |
| **Khyaal** | Community and content app for active seniors | Several | Free with paid membership | — | — | Reach (claims 10–20 lakh users), engagement content, $5.4M raised |
| **Alexa+ (India)** | Echo speaker or Alexa app; the parent starts the talk | Hindi, Hinglish | Free (early access) | None for caregivers (Alexa Together ended) | Reminders | A far better voice, a huge ecosystem, free |
| **ElliQ (US only)** | Tabletop robot that starts conversations | English | $29.99–59.99 a month + $249.99 setup | Family app | Reminders, cognitive games | Hardware that starts talks itself, paid by US state and Medicaid programs; 95% of New York users say it reduces loneliness (their own rating) |
| **CLOVA CareCall (Korea)** | AI phone call, paid by local government | Korean | Free to the elder | Welfare officers | Follow-up memory | Proven at government scale (about 15,000 households) |

**What this table says, honestly:** "a daily AI call in Hindi with a summary for the family" is already a crowded and cheap category. At least six Indian products launched in 2026, and a hackathon project even uses the name "haal-chaal". Several of them reach basic phones, which we do not. HaalChaal stands out on three things:

1. **memory-care-lite tools** that need a screen,
2. **safety you can check**: published policy, fixed scripts, an eval gate in CI, a separate safety contact for abuse,
3. **low cost per call**, because the voice runs on the phone and several answers are decided by code without calling the AI.

None of the three is proven with users yet.

---

## 7. Why big companies and incumbents won't serve this niche well

| Who | Why they are unlikely to own this niche | The real threat |
|---|---|---|
| **Amazon** | It launched Alexa Together for caregivers at $19.99 a month and then ended it (third parties say 2024; Amazon's own page notice is dated May 2025). It sent users to Emergency Assist at about $5.99. Amazon gave no reason. Our reading: elder care plus family features is too small and too liability-heavy at Amazon's scale. Alexa+ India waits for the user to speak and needs an Echo. | Alexa+ adds a "check-in" routine; a free general assistant is "good enough" |
| **Google** | Gemini Live speaks Hindi but has no outbound ring, no family view, no crisis scripts tuned to Hindi elder phrasing. Suicide-risk handling for millions of elders is a liability a general assistant avoids. | Android adds proactive check-ins at OS level |
| **Jio / telcos** | They own the phone network and cheap minutes, but usually build add-on services that are basic and the same for everyone. | The most likely big entrant for basic phones. They could also be a channel partner |
| **Apple** | Older Indians mostly use Android; not a focus | Low |
| **Emoha, Samarth, Anvayaa** | Their business is human care managers at ₹10,000+ a month. A ₹400 AI product undercuts their own pricing. More likely partners (a cheap entry plan that leads up to them) or acquirers | They add an AI call to an existing brand and customer base |
| **New AI-call startups** | They compete on reach and price, not on memory care or safety you can check | **The real competition.** Fast, cheap, and they reach basic phones |

---

## 8. Business model and pricing hypothesis

| Plan | Who | Price (hypothesis) | Includes |
|---|---|---|---|
| **Free** | Any family | ₹0 | 14-day daily-call trial, then: medicine reminders, Help, day card, अपने लोग, where-am-I (none of these call the AI, so they cost almost nothing) and **one AI call a week** |
| **Family (India)** | Child in India | ₹399 a month or ₹3,999 a year | Daily call for up to 2 parents, Stories and the story book, Trends and the doctor report, up to 6 family members |
| **Family (abroad)** | NRI child | $9.99 a month or $99 a year | Same as Family (India) |
| **Printed life-story book** | Any family | ₹1,499 one-off | Printed and posted (planned) |
| **Clinics (B2B2C)** | Memory clinics, geriatricians | 20% revenue share or ₹199 per patient per month | Doctor report; the clinic recommends HaalChaal to forgetful-but-not-demented patients |
| **Employers and insurers (B2B2C)** | Parent-care benefit (Anvayaa's "Nischint" is a precedent) | ₹149 per parent per month, bought in bulk | Family plan |

**Why not a free daily AI call forever?** A daily AI call costs about ₹18–26 a month per parent (section 9, an estimate until the pilot measures it). If 20% of families pay, each paying family carries four free ones (about ₹125 with hosting), about half of its ₹258 contribution. So a free daily call is affordable but halves the margin; it pays off fully only if a government, insurer or employer funds it (the CareCall model) or conversion is well above 20%. Keep the trial and one free AI call a week until the pilot measures real token use, then decide.

**Reference prices:** CallHome ₹299–899, Hassist ₹799–1,599, Silver Saathi ₹0–299, Samarth from ₹9,999, Alexa Together $19.99, ElliQ $29.99–59.99, StoryWorth $69–99 a year (proof that families pay for a parent's stories), Japan Post monitoring ¥2,500.

---

## 9. Unit economics (all assumptions until the pilot measures them)

**Cost to serve one parent:**

| Item | Assumption | Per month |
|---|---|---|
| AI per 5-minute call | About 22,000 tokens (`scripts/token-budget.mjs`), 87% of the prompt a cached prefix that Groq bills at half price, on gpt-oss-120b ($0.33 in, $0.17 cached, $0.71 out per million), plus 2.5 minutes of speech on Whisper turbo ($0.04 an hour). About ₹0.6–0.85 per call (method in docs/study-guide.md) | **₹18–26** for 30 calls |
| Saathi's voice | The phone's own Hindi voice | ₹0 |
| *Optional* natural Hindi voice | About 2,500 characters spoken per call at ₹20–30 per 10,000 (Sarvam Bulbul) | +₹150–225 |
| *Optional* phone-network call for basic phones | About ₹0.40 a minute (Plivo list price) × 5 minutes | +₹60, plus number rental |
| Hosting | A paid Supabase plan shared by about 1,000 families | about ₹5 |
| Support | Mostly WhatsApp | about ₹30 |
| Payment fees | about 2–3% | about ₹8 |

**What one paying family leaves after costs:**

| | Family (India) | Family (abroad) |
|---|---|---|
| Price | ₹399 including GST, so ₹338 net | $9.99, about ₹880 |
| Cost (1.4 parents on average) | about ₹80 | about ₹100 |
| **Left after costs** | **about ₹258 (76%)** | **about ₹780 (89%)** |
| Months to earn back a ₹1,500 acquisition cost | about 6 | about 2 |

**What this means:**

- Our own voice-and-AI stack is cheaper than products that call over the phone network with a natural voice.
- Selling to children abroad first pays back fastest.
- A natural voice for everyone would take most of the Indian margin (₹150–225 a parent a month against ₹258). It should be a paid-plan feature, and the fixed lines (greetings, scripts) should be recorded once rather than generated on every call.
- **Unknown:** the real tokens per call (logged from the pilot on, in `pilot_weekly`), acquisition cost, and churn. Churn in this market includes parents who are hospitalised, move in with their children, or die; assume 2–3% a month on top of families who simply cancel.

---

## 10. Moat (honest)

**Today:** almost none. A funded team could copy the app in a quarter. What has to be built:

1. **Trust you can check.** Crisis scripts reviewed by a clinician, a held-out safety test on real Hindi phrasings, published results, and an incident log. Clinics, insurers and government buyers will ask for this, and the cheap AI-call startups do not publish it. The safety layer behind the AI is already built:
   - deterministic routing,
   - a model risk tag as a second detector,
   - a strict output format with a check-then-fallback loop,
   - PII redaction,
   - a daily AI budget per parent,
   - an eval gate in CI.
2. **History each family builds up.** Months of memory-game and mood trends, and an archive of the parent's own stories. Leaving means losing them.
3. **Cost structure.** On-device voice, code-decided answers that skip the AI, and a small fallback model mean we can run a free tier others cannot afford. This will only become a claim once per-call cost is measured.
4. **Channels.** Memory-clinic and RWA relationships take time to earn and are hard to copy.

---

## 11. Traction plan

| Step | What | Gate to the next step |
|---|---|---|
| 0 | Clinician review of crisis scripts (pack ready in `docs/field/script-review.md`); usability test with 3–5 elders; 5–10 discovery interviews, which also supply real phrasings for a held-out safety test | Every script "reviewed"; blocking usability issues fixed |
| 1 | **3 families, 2 weeks** (`docs/field/pilot-plan.md`): safety and usability, not demand | Measures below; no safety incident handled wrongly |
| 2 | **20 families, 30 days, with a price test**, recruited through one memory clinic and one NRI or RWA group. A ₹99 refundable deposit or a payment link. Loneliness score (UCLA 3-item) and "calls with your parent this week" measured before and after | Day-30 answer rate of 60% or more; 30% or more pay |
| 3 | Play Store closed test (12 testers, 14 days), then production; 100 paying families | Cost per family and payback known for each channel |

**Pilot measures, and whether we can collect them today:**

| Measure | Target | Data source today |
|---|---|---|
| Day-14 answer rate | 70% or more | ✅ `daily_summaries.status` |
| Average call length | 3 minutes or more | ✅ `daily_summaries` minutes |
| Family uses Today, Trends or the coach | 4 or more days a week | ❌ not logged |
| Alert precision ("useful" out of rated alerts) | 80% or more | ✅ alert feedback |
| Crisis and emergency scripts used correctly | 100% | ✅ alerts, and each call's trace (turns answered by a script vs the model) |
| Daily ring on time (within 2 minutes) | 95% or more | ⚠️ the ring log stays on the phone |
| Time to Saathi's first word (median) | under 2 seconds | ✅ traces (p50 and p90 per call), weekly in `pilot_weekly` |
| AI tokens and cost per call | under ₹2 | ✅ provider-reported tokens in `elder_usage`, per call in `pilot_weekly` |
| Will the family pay? | 30% or more | ❌ no payments yet (step 2) |

---

## 12. Risks and how they are handled

| Risk | How it is handled |
|---|---|
| Parents stop answering once the novelty fades | The family's voice note opens the call; calls are short; "not today" is respected; misses alert the family. **Unproven:** this is the first thing the pilot measures. |
| A missed crisis, or a harmful reply | The model never writes crisis replies. Two detectors run (rules offline, model tag online). Once a call reaches crisis, the model stays silent for the rest of it. Every reply is checked against output rules. Helplines: Tele-MANAS 14416, Elderline 14567, 112. **Gap:** the scripts are not reviewed yet and there is no held-out test on real phrasings, so no pilot runs until both exist. |
| Abuse by a family member | Alerts go only to a separate safety contact |
| Scams ("digital arrest", KYC) | Scam scripts; Saathi never asks for an OTP or bank details; a family note that mentions an OTP or a medicine change is flagged |
| The parent forms an unhealthy attachment, or is deceived | Saathi says she is a computer, never imitates a relative's voice, keeps calls to 5–15 minutes, and ends each call by pointing to a real person |
| Privacy and the DPDP Act | Audio is not stored; names and numbers are redacted before text reaches a model; Row Level Security on every table; download and delete. **Open:** a grievance contact, moving the database to Mumbai, the main DPDP obligations from May 2027, and correcting one doc claim ("audio never leaves the phone" is wrong: each spoken turn is sent for transcription and then discarded) |
| Becoming a medical device without meaning to | Positioned as wellness only, with no diagnosis. The memory-game trend must be described as "a change to discuss with your doctor", never as "early warning of dementia", or it may fall under CDSCO's medical-device software guidance. One session with health-law counsel before launch. |
| Free AI tiers end, or their terms change | Provider chain with a second provider; a daily budget per parent; costs are modelled at paid prices (section 9) |
| Phone makers kill the alarm | Exact alarm, a backup push from the server, a phone-setup checklist, missed-call alerts |
| Competitors reach basic phones | Planned experiment: a phone-network call only when the app ring is missed twice |
| Name clashes | A hackathon project called "haal-chaal" exists; "Saathi" is used by Silver Saathi (formerly "Saathi AI") and by a CallHome plan. Do a trademark search before spending on the brand. |
| Solo founder with a day job | Field packs and runbooks are written so a part-time field coordinator can run pilots; the money asked for in section 14 funds this |

---

## 13. Investor questions we cannot answer yet

| Question | Cheapest way to answer it |
|---|---|
| Do parents still answer on day 30 and day 90? | A 20-family, 30-day pilot; the answer rate comes from `daily_summaries` |
| Will children pay, and how much? | A payment link or ₹99 deposit in the pilot; a price-sensitivity survey of 30 children in India and abroad |
| What does it cost to win a family, and which channel works? | ₹5,000 tests on two channels (one memory clinic, one NRI or RWA WhatsApp group): installs → paired → active at day 7 |
| Why you rather than a phone-call competitor at ₹299? | Let 5 elders try both, and log how often they use the memory tools |
| How safe is it, really? | Clinician script review, then a held-out set of about 100 real phrasings from discovery, scored once, results published |
| Does it reduce loneliness? | UCLA 3-item score and "calls this week" before and after in the pilot |
| What is the real AI cost per call? | Read it from `pilot_weekly` during the pilot. Estimate today: about 22,000 tokens for a 5-minute call, about 87% of it a prompt prefix the provider can serve from its cache (`scripts/token-budget.mjs`) |

---

## 14. The ask

**Grants first.** The Startup India Seed Fund gives up to ₹20 lakh, through an incubator, for proof of concept and product trials (needs DPIIT recognition). SAGE, the Ministry of Social Justice's elder-care startup scheme, takes equity of up to ₹1 crore (whether a new round is open is unverified).

**Or a pre-seed of ₹75 lakh to ₹1 crore for 12 months:**

| Use | Share |
|---|---|
| Founder full-time | 40% |
| Field coordinator for pilots in two cities | 15% |
| Channel tests (clinics, NRI groups, RWAs) | 15% |
| Clinical advisor: script review, incident protocol, safety audit | 10% |
| AI, natural-voice and phone-network credits for 500 families | 10% |
| Legal: DPDP, trademark, medical-device opinion | 5% |
| Buffer | 5% |

**What it buys:**

- reviewed scripts and a published held-out safety report,
- 100 paying families,
- a day-30 answer rate of 60% or more,
- two clinic partners,
- a measured AI cost per call under ₹2.

---

## Sources

- UNFPA India, *India Ageing Report 2023*: https://india.unfpa.org/en/news/india-ageing-elderly-make-20-population-2050-unfpa-report ; one-fifth alone or with spouse only, as reported by Scroll: https://scroll.in/latest/1056724/scroll_in
- NSO *Elderly in India 2021* (138 million in 2021; 194 million by 2031), via ThePrint: https://theprint.in/india/indias-elderly-population-to-rise-41-over-next-decade-to-touch-194-mn-in-2031-govt-report/710476
- 2036 projection (22.74 crore), Lok Sabha reply, via LatestLY: https://www.latestly.com/agency-news/india-news-elderly-population-to-rise-to-22-74-crore-by-2036-mos-home-nityanand-rai-7232741.html
- LASI Wave 1 India Report (living alone): https://www.citizenshealth.in/wp-content/uploads/2021/02/LASI_India_Report_2020.pdf
- Migrant children and empty nests, LASI, *SSM Population Health* 2023: https://doaj.org/article/21e89c2cf6774729b4eda9635689bbf5
- Lee et al. 2023, dementia prevalence (LASI-DAD): https://pmc.ncbi.nlm.nih.gov/articles/PMC10338640/ ; NIH Fogarty summary: https://www.fic.nih.gov/News/GlobalHealthMatters/march-april-2023/Pages/new-estimate-dementia-prevalence-magnitude-india-challenge.aspx
- Gross et al. 2024, mild neurocognitive disorder 17.6%: https://doaj.org/article/11e3fb33cd8b4e8385e571c0dddf33c7
- Smartphone access by age (NSS CMS:T 2025): https://theprint.in/opinion/from-aadhaar-to-upi-how-indias-digital-rails-can-include-not-exclude-older-adults/3053392/
- UN DESA migrant stock 2024, via MPI: https://www.migrationpolicy.org/data-tool/top-25-countries-international-migrants
- I-CONECT trial: https://www.massgeneral.org/news/press-release/internent-conversations-brain-function ; https://clinicaltrials.gov/study/NCT02871921
- Hassist: https://www.hassist.in/ · CallHome: https://callhome-six.vercel.app/ · Silver Saathi: https://saathiai.health/ · Cocarely: https://www.cocarely.com/ · SAM-AI: https://sam-ai.in/ · hackathon "haal-chaal": https://github.com/Poochi2011/haal-chaal
- Emoha / Age Care Labs funding: https://yourstory.com/2026/07/age-care-labs-raises-85-crore-to-expand-elder-care-platform ; revenue: https://inc42.com/company/emoha-elder-care/
- Samarth pricing: https://care.samarth.community/
- Khyaal funding and users: https://prnewswire.com/news-releases/indian-agetech-start-up-khyaal-raises-usd-4-2-million-accelerating-its-mission-to-empower-senior-citizens-302059529.html
- Anvayaa corporate plan: https://telanganatoday.com/anvayaa-doubles-office-space-in-hyderabad-launches-corporate-benefit-plan-nischint
- Alexa Together end: https://www.aboutamazon.com/news/devices/alexa-together-is-helping-bridge-the-miles-between-families ; launch price: https://www.aboutamazon.com/news/devices/alexa-together-launches-to-help-customers-remotely-care-for-loved-ones
- Alexa+ India, Hindi: https://techcrunch.com/2026/09/16/amazon-launches-alexa-in-india-with-hindi-support/ · Gemini Live Hindi: https://www.digit.in/news/general/gemini-live-is-now-available-in-9-indian-languages-including-hindi-everything-announced-at-google-for-india.html
- ElliQ, New York State: https://aging.ny.gov/news/nysofas-rollout-ai-companion-robot-elliq-shows-95-reduction-loneliness ; pricing: https://medcitynews.com/2022/05/how-an-ai-robot-can-help-seniors-battle-loneliness/
- CLOVA CareCall: https://www.asiae.co.kr/en/article/2024090509175645982 ; EU case study: https://futurium.ec.europa.eu/da/node/12561
- Japan Post mimamori: https://www.post.japanpost.jp/life/mimamori/pdf/houmon_instructions.pdf
- Papa and Medicare Advantage contracts: https://www.bloomberg.com/news/articles/2023-09-11/eldercare-startup-papa-loses-contracts-with-major-health-insurers
- Meela seed round: https://www.mobihealthnews.com/news/meela-launches-and-secures-35m-tackle-loneliness-older-adults
- StoryWorth pricing: https://welcome.storyworth.com/storyworth-pricing
- Groq model prices: https://console.groq.com/docs/models · Sarvam prices: https://docs.sarvam.ai/api-reference-docs/getting-started/pricing · Plivo India voice: https://www.plivo.com/voice/pricing/in/
- DPDP Rules 2025 timeline: https://yourstory.com/2025/11/digital-personal-data-protection-dpdp-rules-2025-rollout-over-18-months
- CDSCO medical-device software guidance (final, July 2026): https://www.emergobyul.com/news/india-cdsco-finalizes-guidance-medical-device-software
- California SB 243: https://skadden.com/insights/publications/2025/10/new-california-companion-chatbot-law
- Startup India Seed Fund: https://www.myscheme.gov.in/schemes/sisfs-fs · SAGE: https://pib.gov.in/PressReleasePage.aspx?PRID=1724425

**Not verified (read only in summaries or secondary sources, or conflicting):**

- The LASI "6% of 60+ live alone" figure (quoted from the national report by secondary sources; the table itself was not opened). Another line of the same report says 3%.
- The UNFPA "one in five alone or with spouse only" figure (from Scroll's coverage, not the report table).
- The *SSM Population Health* 36% figure (abstract via search; the page refused our fetch).
- The 2026 total of 60+ (interpolated between 2021 and 2031).
- The 44% Hindi-speaker share (Census 2011, from memory, not fetched).
- Why Alexa Together ended, and exactly when (Amazon gave no reason; third parties say 2024, Amazon's notice is dated May 2025).
- All competitor user counts and prices (company claims; Cocarely's details did not load).
- Whether a new SAGE round is open.
- Groq and Sarvam prices as of today (read from their docs pages; they change).
- No source was found for how much NRI or urban children are willing to pay for elder care, or how much they spend. Section 8's prices are hypotheses for the pilot to test.
