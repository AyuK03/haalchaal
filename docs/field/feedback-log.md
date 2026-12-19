# Field feedback log

Every piece of feedback from real use, what we found, and what changed. Newest first.

## 2026-12-20 · Daily ring test, OnePlus Nord 3 (OxygenOS 16, Android 16) · build ring-test-1

| # | What the tester saw | What we found | Action | Status |
|---|---|---|---|---|
| 1 | The ring fired at the set time with the default ringtone; over the lock screen the app opened | Alarm path works: `setAlarmClock` fires on time on OxygenOS, and full-screen launch works when the phone is locked | Keep; the 5-day reliability log will confirm | ✅ working |
| 2 | With the phone in use, only a small pop-up notification, no call screen | Android shows full-screen intents only when the screen is off or locked; in use it shows a heads-up notification | Switched to Android's incoming-call notification style (`CallStyle`): a large call card with Answer and Decline | ✅ fixed in ring-test-3 |
| 3 | Tapping the pop-up stopped the ring and opened the app, but nothing relevant showed | The notification opened the app with a launcher intent; React Native only treats an intent's link as a route for VIEW intents, so the app opened wherever it last was | The call now opens with a VIEW intent to `haalchaal://call`; Answer goes straight into the call and is recorded | ✅ fixed in ring-test-3 |
| 4 | Setting call times meant typing 24-hour times like 19:00 | Unfriendly for families, impossible for elders | Time picker: large 12-hour time with "सुबह / शाम" in words, − / + in 15-minute steps, one-tap presets; reused later in the profile setup | ✅ fixed in ring-test-3 |
| 5 | The ring uses the phone's default ringtone | Familiar, but not recognisably Saathi | A gentle, recognisable Saathi ring, chosen with elders in the voice listening test | 📋 planned (voice milestone) |
