# Google Play: listing and forms

Everything the Play Console asks for, ready to paste. The build side is done: tag `v1.0.0` (or later) and the release gets `haalchaal-v1.0.0.aab`, signed with the HaalChaal key, with a version code higher than every earlier build.

## Before the first upload (owner)

- **Play Console account:** a one-time US$25 registration (the only cost on the way to launch).
- **New personal accounts must run a closed test first:** at least 12 testers opted in for 14 days in a row before production access. The 3-family pilot plus friends covers this ([field/pilot-plan.md](../field/pilot-plan.md)).
- **Play App Signing:** upload with the HaalChaal key as the *upload key*; Play keeps its own app-signing key. Keep `~/haalchaal-keys` backed up: it is still the only way to publish updates for phones that installed from GitHub.
- **Privacy policy URL:** https://ayuk03.github.io/haalchaal/privacy (fill in the grievance contact in `src/trust/privacy.ts` first).

## Store listing

| Field | Text |
|---|---|
| App name (30) | HaalChaal: Saathi for parents |
| Short description (80) | A warm daily Hindi call for parents living alone, and a calm view for family. |
| Category | Health & Fitness (with the Health apps declaration below) |
| Tags | Caregiving, Seniors, Reminders |
| Contact | the project email |

**Full description (English)**

> Your parent lives alone. You call when you can, but the days in between are long and quiet.
>
> HaalChaal gives them Saathi: a warm, patient voice that calls at the time they choose and chats in Hindi or Hinglish about their day: what they ate, whether they went out, who they met, how they slept. Saathi says plainly that it is a computer companion, and every call ends by pointing them back to a real person.
>
> For the parent, almost nothing to learn: big buttons, everything spoken aloud, and a Help button that calls the family.
> - A daily call that rings like a phone call, hands-free once it starts
> - Medicine reminders the family sets from anywhere, with "taken" and "later"
> - "मैं कहाँ हूँ?" (Where am I?): where they are, the way home, and the family told
> - "अपने लोग": the family's photos; a tap says who each person is
> - A notice of today's day and date, and answers the family wrote to the questions they ask again and again
> - Gentle memory games, never a test
>
> For the family:
> - Today: how the day went, mood, sleep, outings, medicines, and anything worth knowing
> - Things to talk about tonight, so your own call goes further
> - Stories: send a question ("How did you meet Amma?"); Saathi asks it and brings back the answer in their own words, a book you keep
> - Trends over weeks and months, and a one-page report for the doctor
> - Voice and text notes Saathi plays at the start of the next call
> - Alerts for missed calls, missed medicines, low mood, scam calls and the Help button
>
> Safety comes first: Saathi never gives medical advice, never asks for OTPs or bank details, warns about "digital arrest" and KYC scams, and follows fixed, reviewed scripts when someone sounds in crisis, with helplines (Tele-MANAS 14416, Elderline 14567).
>
> HaalChaal is a wellness and companionship app. It is not a medical device and does not diagnose or treat any condition.

**Full description (Hindi)**

> आपके माता-पिता अकेले रहते हैं। आप जब हो सके फ़ोन करते हैं, पर बीच के दिन लंबे और चुप होते हैं।
>
> HaalChaal उन्हें देता है "साथी": एक प्यार भरी, धीरज वाली आवाज़, जो उनके चुने समय पर फ़ोन करती है और हिंदी में उनके दिन की बात करती है: क्या खाया, बाहर गए या नहीं, किससे मिले, नींद कैसी रही। साथी साफ़ बताती है कि वह कंप्यूटर की साथी है, और हर बात के अंत में उन्हें अपने लोगों से जोड़ती है।
>
> बड़े बटन, हर बात बोलकर, और "मदद" बटन जो परिवार को फ़ोन करता है। दवा की याद, "मैं कहाँ हूँ?", अपने लोगों की फ़ोटो, आज का दिन और तारीख़, और याददाश्त के हल्के खेल।
>
> परिवार के लिए: आज का हाल, रात की बातचीत के लिए बातें, उनकी अपनी आवाज़ में कहानियाँ, हफ़्तों और महीनों का हाल, डॉक्टर के लिए एक पन्ने की रिपोर्ट, और ज़रूरी बातों पर ख़बर।
>
> HaalChaal कोई मेडिकल डिवाइस नहीं है।

**Graphics:** icon (512 px, from `assets/images/icon.png`), feature graphic 1024×500, and 4–8 phone screenshots: parent home, the call, अपने लोग, family Today, Stories, Trends. Take them from the web demo or a phone with the sample family.

## Data safety form

| Question | Answer |
|---|---|
| Collects or shares user data? | Collects. Shares with no third party (the AI and email providers process data on our behalf, which Play does not count as sharing) |
| Encrypted in transit? | Yes |
| Users can ask for deletion? | Yes: in the app (Family settings → Delete) and by email |
| **Personal info: name** | Collected (parent's name, family names), required for the service, not shared |
| **Personal info: email** | Collected (family sign-in), account management |
| **Personal info: phone number** | Collected (emergency contacts the family enters), app functionality |
| **Health and fitness: health info** | Collected (medicines, conditions the family enters, mood and sleep from calls), app functionality |
| **Audio: voice or sound recordings** | Collected, processed ephemerally (turned into text for the reply; the audio is not stored). Family voice notes are stored until deleted |
| **Photos** | Collected (family photos for अपने लोग), stored privately |
| **Location: precise** | Collected only when the parent presses Help or "मैं कहाँ हूँ?", shared with their own family in the app |
| **App activity: other user-generated content** | Collected (call summaries, stories, notes) |
| **Device or other IDs** | Collected (push token, for alerts) |
| Data used for ads or sold? | No |

## Permission declarations

| Permission | Why (paste into the declaration) |
|---|---|
| `USE_FULL_SCREEN_INTENT` | The daily call is an incoming-call screen: it rings over the lock screen at the time the family set, like a phone call, and the parent answers with one tap. |
| `SCHEDULE_EXACT_ALARM` | The call and medicine reminders must ring at the minute chosen. The user can turn it off in Alarms & reminders; the app then rings slightly late. |
| `CALL_PHONE` | The Help button calls the first emergency contact straight away. |
| `ACCESS_FINE_LOCATION` (foreground only) | Only when the parent presses Help or "मैं कहाँ हूँ?": the map link goes to their own family. |
| `RECORD_AUDIO` | The parent talks to Saathi by voice. |

Not requested, and CI fails a build that asks for them: SMS, call log, `USE_EXACT_ALARM`, battery-optimisation exemption, screen overlay, storage, camera, accessibility, all-packages query.

## Other forms

- **Health apps declaration:** wellness and medication reminders; not a medical device; no diagnosis.
- **Content rating (IARC):** no violence or sexual content; users talk to an AI companion (the questionnaire's "AI-generated content" answer: yes, with the safeguards above).
- **Target audience:** 18 and over. Not designed for children.
- **Ads:** none.
- **Government app / financial features:** no.

## Release steps

1. `git tag v1.0.0 && git push origin v1.0.0`; wait for the Android build.
2. Download `haalchaal-v1.0.0.aab` from the release.
3. Play Console → Testing → Closed testing → Create release → upload the bundle → add testers (email list) → roll out.
4. After 14 days with 12+ testers: apply for production access, then promote the release.
