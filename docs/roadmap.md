# Roadmap: what to test, what is left

Updated 2026-12-23. Build: ring-test-36 (install with the QR in the README). After installing a build from ring-test-30 or later over one from before it, uninstall the old app first (the signing key changed); later builds update normally. From ring-test-32 the app asks for no SMS permission, so Play Protect no longer blocks it.

## 1. Test on a real phone

Parent phone (Android), family app on a second phone or the web.

**First time on the parent's phone**
1. **Consent** – after pairing, Saathi explains herself aloud; "हाँ, ठीक है" starts the daily calls; "नहीं" keeps them off but the home screen stays usable (faces, games, Help; medicine reminders still ring), and "साथी से बात करें" then offers the choice again. Family settings shows the answer.

**The call**
2. **Hands-free voice call** – Saathi greets with the day ("आज सोमवार की सुबह है"), listens by herself, answers when you stop; a TV or fan does not start a turn; tap the orb to interrupt; the red "फ़ोन रखें" ends it. Say "सीने में तेज़ दर्द है": Saathi's script names the red button, and a red "112 पर फ़ोन करें" appears (and stays) on the call screen; "हाँ" to "क्या मैं ये नंबर लगा दूँ?" dials it.
3. **Faster replies** – long-press the title: "first audio" should be well under the full reply time.
4. **Memory** – mention a worry (e.g. knee pain), end the call, call again the next day: Saathi asks how it is now.
5. **Memory game** – a few turns in, Saathi gives 3 words, asks for them later, gives one hint if needed, never says "wrong". The family's Trends shows the score.
6. **Medicines in the call** – leave a reminder unanswered; in the next call Saathi asks once about that medicine only.
7. **Family note** – send a voice note and a written one from the family app; the next call opens with them; the home screen can replay the latest. A note that mentions OTP or stopping a medicine is followed by the "check with the family" line.
8. **Voice and keyboard** – always a female voice speaking as a woman; in "Type instead" the box stays above the keyboard.

**Parent home**
9. **"मैं कहाँ हूँ?"** – at home: "आप अपने घर पर ही हैं". Away from home: place name, distance and direction home, the landmark; "घर का रास्ता" opens walking directions; the family gets an alert with the map link (urgent beyond 1 km). Save "This is home" first on the daily-call setup screen.
10. **Help button** – countdown with Cancel; the first contact is called; "मैसेज भी भेजिए" opens the SMS app with a map link to every contact (tap Send); Help is pinned at the bottom of the home screen, so it is never scrolled away; red banner on Today; email (after SMTP secrets).
11. **Medicine reminder** – rings over the lock screen; "ले ली", "बाद में" (10 minutes), ignored three times = missed; still rings after a restart.

**Family app**
12. **Trends** – Week / Month / 3 months; the report shares (phone) or prints (web). Visitors who are not signed in see a 3-month sample family.
13. **Alerts** – "Seen", "Useful", "Wrong" on Today; push alerts after "Turn on alerts" (needs the Firebase setup).
14. **Call times from the family** – change them in Care profile → Daily calls; the parent's phone takes them the next time it opens.
15. **Invites** – Family settings → make a code → a second person joins with it; roles show; a neighbour or safety contact sees only their own alerts on Today (never "Add your parent"), and no daily summaries.
16. **Download and delete** – download the data file; delete-my-account on a test account.
17. **Update notice** – an older build shows "a new version is available" once a newer release exists.

**Reliability**
18. **Missed daily call** – the family sees "didn't take Saathi's call"; two in a row raise an alert.
19. **5-day ring test** – the daily call rings on time on at least 95% of days.

**Memory care (new)**
20. **Day card** – the home shows the day, date and part of day in big letters; a tap says it aloud.
21. **अपने लोग** – add people with a photo, a line about them and a phone number (Care profile → Important people); the parent's home shows their faces; a tap says "ये रोहित हैं। रिश्ता: बेटा। …" and offers a call.
22. **Stories** – Today → "Ask … a question"; send one; in the next call Saathi says who asked and that the answer goes to them; the answer appears in Stories; "Share/Print the story book". Saying "yaad nahi" is fine: asked again another day, at most twice.
23. **"मैंने दवा ली थी क्या?"** – ask in a call: Saathi answers from today's reminders (taken, or no record) and says to check the box or the family before taking any again. Never tells them to take a dose.
24. **Answers for repeated questions** – Care profile → Things they often ask; then ask that question in a call: Saathi gives the family's answer calmly.
25. **Naming game** – on alternate days Saathi asks for fruits, vegetables or animals, asks once for more, and Trends shows "Naming game".
26. **Screen stays on** during a call, so the microphone keeps listening.
27. **खेल और आराम** – from the parent home: "जोड़ी मिलाओ" (cards turn over; a match is named aloud; petals at the end; next round has one more pair) and "एक मिनट आराम" (a circle to breathe with, 6 slow breaths).
28. **Calm music** – plays by itself on the phone after the opening scene; goes quiet whenever Saathi speaks or a note plays, and stays off in a call, a ring, Help and while recording a note; the round music button (top right) turns it off and the choice is kept. On the web it starts with the first tap anywhere (browsers allow no sooner).

**Home screen and polish (new)**
29. **Widget** – daily call setup → "Saathi on the home screen" → Add: a card with the day, date and next call appears on the home screen; one tap opens a talk (or the consent screen if the parent has not said yes).
30. **Opening scene once** – it plays on the first launch only; later launches, a ring, a reminder or the widget open straight to the app.
31. **Family tabs** – Today · Tonight · Stories · Trends at the bottom; Settings is the gear on Today (with the background-music switch).

One-time setup (see [field/setup-runbook.md](field/setup-runbook.md)): SMTP secrets for alert emails; the free Firebase project and VAPID keys for push and the backup ring; phone permissions.

## 2. Left to do

**Needs the owner** (detailed steps: [owner-checklist.md](owner-checklist.md))
- Google Play: the one-time US$25 account, then the closed test (12 testers, 14 days) before production. Everything else is ready in [store/play-store.md](store/play-store.md).
- Free Firebase project and VAPID keys (push alerts, backup ring).
- Move the database to Mumbai before the pilot (a new project in the Mumbai region, then point the app and CI at it).
- Fill in the grievance contact in the privacy policy (src/trust/privacy.ts).

**Needs other people** (packs are ready)
- Crisis and medical scripts reviewed by a mental-health professional: [field/script-review.md](field/script-review.md).
- Elder usability test with 3–5 elders: [field/usability-test.md](field/usability-test.md).
- 3-family, 2-week pilot: [field/pilot-plan.md](field/pilot-plan.md).

**Next ideas** (ranked in [care-ideas.md](care-ideas.md)): one small plan a day, their favourite songs, a weekly letter to the family, festival and birthday cues.
