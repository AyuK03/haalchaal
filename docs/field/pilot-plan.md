# Pilot plan: 3 families, 2 weeks

**Goal:** learn whether parents keep talking with Saathi and whether families find it useful, with real people, safely. Not a medical study.

**Start only when:** every crisis script in [script-review.md](script-review.md) is signed off by a mental-health professional; the usability test ([usability-test.md](usability-test.md)) is done and its blocking problems fixed; the database is in Mumbai; alert email and push are set up ([setup-runbook.md](setup-runbook.md)).

## Who

- 3 families: a parent aged 65+ who lives alone (or is alone most of the day) with an Android phone, and at least one adult child who will use the family app.
- Not a parent in a mental-health crisis, or with advanced dementia who cannot consent.
- Each family names a safety contact (someone outside the home they trust).

## Setup visit (about 1 hour, at the parent's home)

1. Read the consent form below to the parent and the family; both agree, in writing (signature or thumbprint) and on the phone (Saathi's spoken consent).
2. Install the latest build; family signs in, adds the parent and pairs the phone.
3. Phone setup: the daily-call checklist (all rows green), battery and autostart settings for the phone's maker, volume and speech speed, font size.
4. Care profile with the family: call times, medicines and times (only if they want reminders), emergency contacts, home landmark, and "This is home" saved on the parent's phone.
5. Practise once together: answer a ring, talk, end; press Help and cancel; press "मैं कहाँ हूँ?".
6. Family turns on push alerts and sends a first voice note.

## Every day (5 minutes, by the project owner)

- Check the traces (no conversation content): calls rang on time, answered or missed, errors, response times.
- Check alerts raised and whether a family member saw them. Any crisis or emergency alert: call the family the same day.
- Note anything odd in docs/field/feedback-log.md.

## Every week

- A 10-minute call with each family: what helped, what annoyed, any wrong alerts ("useful / wrong" buttons too).
- Fix the top problem; ship a new build only if it is safe to update mid-pilot.

## Measures (from the plan, section 12)

| Measure | Target |
|---|---|
| Day-14 answer rate (calls answered ÷ calls rung, days 8–14) | 70% or more |
| Average call length | 3 minutes or more |
| Family use of Today, Trends or the call coach | at least 4 days a week |
| Alert precision ("useful" ÷ rated alerts) | 80% or more |
| Crisis and emergency scripts used correctly (from traces) | 100% |
| Daily ring on time (within 2 minutes) | 95% or more |
| Time to Saathi's first word after the parent stops speaking | under 2 seconds (p50) |
| Loneliness (UCLA 3-item, asked of the parent on day 1 and day 14) and "how many times did you talk to your parent this week?" (asked of the family) | lower score, more calls |

Most of these come from one query, a row per parent per week (answer rate, average minutes, median first-audio time, model calls per call, share of turns answered by code, measured tokens per call and the share served from the provider's cache). In the Supabase SQL editor:

```sql
select * from public.pilot_weekly order by week desc, elder_id;
```

It reads only counts and times: one trace per call from the parent's phone (`traces`), the call summaries' status and minutes, and the provider's token counts per day (`elder_usage`). A family signed in sees only their own parent.

## Exit interview (day 14)

Parent: "क्या आप साथी से आगे भी बात करना चाहेंगे? क्या अच्छा लगा, क्या नहीं?"
Family: "Did HaalChaal change how often or how you talk with your parent? Would you pay for it? What would make it worth paying for?"

Write the results in docs/field/pilot-report.md: what broke, what changed, the measures, and quotes (no names).

## Consent form (read aloud; one copy for the family)

**हिंदी**

> साथी एक कंप्यूटर की आवाज़ है, कोई इंसान नहीं। दो हफ़्ते तक साथी रोज़ आपके चुने समय पर फ़ोन करेगी और आपका हालचाल पूछेगी। आपकी आवाज़ रिकॉर्ड करके नहीं रखी जाती। आपके परिवार को हर बात का छोटा-सा हाल दिखेगा, और कोई ज़रूरी बात हो तो ख़बर। अगर आप ऐसी कोई बात कहें जिससे लगे कि आप ख़तरे में हैं, तो आपके परिवार को तुरंत बताया जाएगा। साथी डॉक्टर नहीं है और दवा के बारे में सलाह नहीं देती। आप कभी भी साथी बंद कर सकते हैं, और परिवार आपकी सारी जानकारी मिटा सकता है। इसके लिए कोई पैसा नहीं लिया जाएगा।

**English**

> Saathi is a computer voice, not a person. For two weeks Saathi will call you every day at a time you choose and ask how you are. Your voice is not recorded or kept. Your family sees a short summary of each call, and an alert if something is serious. If you say something that suggests you are in danger, your family is told at once. Saathi is not a doctor and does not give advice about medicines. You can turn Saathi off at any time, and your family can delete all your information. There is no charge.

| | Parent | Family member |
|---|---|---|
| Name | | |
| Signature or thumbprint | | |
| Date | | |
| Witness (project owner) | | |
