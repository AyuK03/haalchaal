# Roadmap: what to test, what is left

Updated 2026-12-21. Build: ring-test-29 (install with the QR in the README).

## 1. Test on a real phone before building further

Parent phone (Android), family app on a second phone or the web:

1. **Hands-free voice call** – Saathi greets, listens by herself, answers when you stop speaking; a TV or fan does not start a turn; she never hears her own voice; tap the orb to interrupt; "बात ख़त्म करें" ends the call and the family sees a summary. Long-press the title to see seconds per turn.
2. **Saathi's voice** – always a female voice, and she speaks of herself as a woman.
3. **Keyboard** – in "Type instead", the message box stays above the keyboard.
4. **Care profile** – family adds a medicine and an emergency contact; open the app on the parent phone once; the change arrives.
5. **Medicine reminder** – rings at the set time over the lock screen; "ले ली" logs taken; "बाद में" rings again after 10 minutes; ignored three times = missed, and the family's Today shows it.
6. **Reminders after a restart** – restart the parent phone; the reminder still rings.
7. **Help button** – countdown with Cancel; SMS with a map link reaches every contact; the first contact is called; Today shows the red banner; email arrives (after the SMTP secrets are set).
8. **Missed daily call** – let the call ring out; the family sees "didn't take Saathi's call".
9. **Daily call setup** – set times, "Ring in 1 minute" works, the checklist shows every permission.
10. **5-day ring test** – the daily call rings on time on at least 95% of days.

One-time setup: SMTP secrets for alert emails and phone permissions (see [field/setup-runbook.md](field/setup-runbook.md)).

## 2. Left to build

**Conversation**
- Memory between calls ("कल घुटने में दर्द था, अब कैसा है?")
- Saathi asks only about doses not confirmed on the reminder
- Family voice notes played at the start of the next call
- Faster replies: speak the first sentence while the rest is written

**Family app**
- Push notifications for alerts (no need to open the app)
- Invite more family members, with roles and a safety contact
- "Seen" and "useful / wrong" on alerts
- Family sets the daily call times remotely
- Trend alerts: 2 missed calls in a row, 3 low-mood days, no outings in a week
- Installable, polished web app for iPhone users

**Reliability**
- Server backup ring for phones that kill alarms
- Per-family daily AI budget and a second free provider
- Move the database to Mumbai
- An "update available" notice (release signing with our own key is done)

**Trust and launch**
- Spoken consent for the parent, privacy policy, delete-my-data
- Crisis and medical scripts reviewed by a mental-health professional
- Elder usability test (3–5 elders), then a 3-family, 2-week pilot

**Then:** UI polish, animations on the parent and family screens, responsive layouts.
