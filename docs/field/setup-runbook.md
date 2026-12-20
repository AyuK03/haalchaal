# Setting up a parent's phone

A checklist for the person setting up HaalChaal on a parent's Android phone. Most failures in the field come from the phone, not the app.

1. **Install** the APK from the GitHub release and open it once.
2. **Pair**: on the family member's app, open "Pair a parent's phone", sign in with the emailed code, add the parent, and tap "Get a code". On the parent's phone, open "Link this phone to a family" and type the 6 digits (one use, 15 minutes).
3. **Permissions**: allow notifications, microphone, "display over other apps" / full-screen alerts, and exact alarms.
4. **Battery**: set HaalChaal to "Unrestricted" / "No restrictions". On Xiaomi, Oppo, Vivo and Realme also turn on Autostart and lock the app in recent apps. See dontkillmyapp.com for the exact steps for the phone model.
5. **Sound**: ring volume at maximum; check the phone is not on silent at call times.
6. **Voice**: on the Daily ring test screen, check "Hindi voice" is green and play the sample with the parent. If it is not green, install the Hindi (India) voice in Android's text-to-speech settings. Set speech speed and volume with the parent.
7. **Text size**: set the parent screen text size with the parent; it should be readable without glasses.
8. **Consent**: play the consent message and confirm the parent agrees, in their own words.
9. **Test call**: tap "Call now", complete a short call, and confirm it appears on the family Today screen.
10. **Ring test**: leave the phone overnight and confirm the next morning's call rang on time (the ring log is in Settings → Diagnostics).

## One-time backend setup (project owner)

The family sign-in email must show the 6-digit code. CI pushes this from `supabase/config.toml` when its token may change auth settings; otherwise set it by hand once:

1. Supabase dashboard → Authentication → Emails → Templates.
2. In **Magic link or OTP** and **Confirm sign up**, set the subject to `{{ .Token }} is your HaalChaal code` and replace the body with the contents of `supabase/templates/code.html`. The code in the subject keeps each email separate (Gmail would otherwise group them into one thread, where an older code is easy to pick) and shows it in the phone's notification.
3. Supabase's built-in email only sends a few emails an hour, and only to the project's team members. Before other families sign up, add your own SMTP under Authentication → Emails → SMTP settings (a Gmail account with an app password works).
