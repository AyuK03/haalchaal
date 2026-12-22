# Setting up a parent's phone

A checklist for the person setting up HaalChaal on a parent's Android phone. Most failures in the field come from the phone, not the app.

1. **Install** the APK from the GitHub release and open it once.
2. **Pair**: on the family member's app, open "Pair a parent's phone", sign in with the emailed code, add the parent, and tap "Get a code". On the parent's phone, open "Link this phone to a family" and type the 6 digits (one use, 15 minutes).
3. **Permissions**: allow notifications, microphone, "display over other apps" / full-screen alerts, and exact alarms. On the Daily call setup screen, also allow the three Help permissions: **SMS** (Help texts the emergency contacts from this phone), **phone calls** (Help calls the first contact without another tap) and **location** (a map link goes with the SMS and the family alert, only when Help is pressed). If Android says the SMS permission is a "restricted setting" (Android 15 and later, for apps installed outside the Play Store): Settings → Apps → HaalChaal → ⋮ → **Allow restricted settings**, then allow SMS again.
4. **Battery**: set HaalChaal to "Unrestricted" / "No restrictions". On Xiaomi, Oppo, Vivo and Realme also turn on Autostart and lock the app in recent apps. See dontkillmyapp.com for the exact steps for the phone model.
5. **Sound**: ring volume at maximum; check the phone is not on silent at call times.
6. **Voice**: on the Daily ring test screen, check "Hindi voice" is green and play the sample with the parent. If it is not green, install the Hindi (India) voice in Android's text-to-speech settings. Set speech speed and volume with the parent.
7. **Text size**: set the parent screen text size with the parent; it should be readable without glasses.
8. **Consent**: play the consent message and confirm the parent agrees, in their own words.
9. **Care profile** (family app → Today → Care profile): add the **emergency contacts** (someone nearby first; numbers with the country code, e.g. +91…, +44…; email optional) and the **medicines** with their times. Open the app on the parent's phone once afterwards, so it picks up the profile and sets the medicine reminders. Later changes arrive the next time the phone is online and the app wakes (opened, or a call or reminder rings).
10. **Try Help with the family on the phone**: press Help, let the countdown run, and check the first contact's phone rings, everyone got the SMS (and email, once set up below), and the family Today screen shows the red Help banner.
11. **Test call**: tap "Call now", complete a short call, and confirm it appears on the family Today screen.
12. **Ring test**: leave the phone overnight and confirm the next morning's call rang on time (the ring log is in Settings → Diagnostics).

## One-time backend setup (project owner)

The family sign-in email must show the 6-digit code. CI pushes this from `supabase/config.toml` when its token may change auth settings; otherwise set it by hand once:

1. Supabase dashboard → Authentication → Emails → Templates.
2. In **Magic link or OTP** and **Confirm sign up**, set the subject to `{{ .Token }} is your HaalChaal code` and replace the body with the contents of `supabase/templates/code.html`. The code in the subject keeps each email separate (Gmail would otherwise group them into one thread, where an older code is easy to pick) and shows it in the phone's notification.
3. Supabase's built-in email only sends a few emails an hour, and only to the project's team members. Before other families sign up, add your own SMTP under Authentication → Emails → SMTP settings (a Gmail account with an app password works).

## Email for urgent alerts (project owner, once)

When the parent presses Help (or Saathi raises a critical or high alert, or a "please call" request), the `alert-email` function emails the family circle and the emergency contacts that have an email. Until these secrets are set it sends nothing; the app alert and the SMS still go out.

1. Use a Gmail account for sending: turn on 2-Step Verification, then create an **app password** (Google Account → Security → App passwords).
2. Set the secrets (Supabase blocks ports 25 and 587, so use 465):

   ```sh
   supabase secrets set --project-ref tlrdnbkcwahemdsldnld \
     SMTP_HOST=smtp.gmail.com SMTP_PORT=465 \
     SMTP_USER=you@gmail.com SMTP_PASS='the 16-letter app password' \
     ALERT_FROM='HaalChaal <you@gmail.com>'
   ```
3. The database calls the function through `pg_net` with the alert's id only; the function reads the alert itself and sends each one once.

## Google Play note

The app asks only for permissions Google Play allows for an app like this one, and CI fails a build that asks for more:
- **No `SEND_SMS`.** Play Protect blocks sideloaded apps that can text by themselves, and Play allows it only for default SMS apps. The Help button opens the phone's SMS app with the message to every contact; the parent taps Send. The family is told without any tap by the app alert, push and email, and the first contact is called (`CALL_PHONE`).
- **`SCHEDULE_EXACT_ALARM`, not `USE_EXACT_ALARM`.** Play keeps the second for alarm-clock and calendar apps. On Android 14 and later the family turns on "Alarms and reminders" once, from the phone checklist.
- **No `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`.** The checklist opens the battery list instead (All apps → HaalChaal → Don't optimise).
- **`USE_FULL_SCREEN_INTENT`** needs the Play Console declaration: the daily call is an incoming-call screen.
- Expo's unused defaults (screen overlay, storage) are blocked in `app.json`.

## Push alerts and the backup ring (project owner, once, free)

Without these, everything still works: the family sees alerts when they open the app, alerts are emailed, and the parent's phone rings from its own alarm. Push adds instant alerts on family phones and in the web app, and a second ring sent by the server for phones whose maker kills alarms.

**Android push (Firebase Cloud Messaging, free):**
1. Go to console.firebase.google.com → **Add project** → name it `haalchaal` (Google Analytics not needed).
2. In the project, **Add app → Android**, package name `app.haalchaal` (check `android.package` in `app.json`). Download **google-services.json**.
3. GitHub → the repo → Settings → Secrets and variables → Actions → **New repository secret**: name `GOOGLE_SERVICES_JSON`, value = the whole content of that file. The next Android build turns push on.
4. Firebase → Project settings → **Service accounts** → **Generate new private key**. Keep the file private, then:

   ```sh
   supabase secrets set --project-ref tlrdnbkcwahemdsldnld FCM_SERVICE_ACCOUNT="$(cat path/to/the-key.json)"
   ```

**Web push for the family web app (free, no account):**
1. Make a key pair once: `npx web-push generate-vapid-keys`
2. Set them (the subject is a contact address for push services):

   ```sh
   supabase secrets set --project-ref tlrdnbkcwahemdsldnld \
     VAPID_PUBLIC_KEY='the public key' VAPID_PRIVATE_KEY='the private key' \
     VAPID_SUBJECT='mailto:you@gmail.com'
   ```

**Check:** on a family phone or browser, Today shows "Turn on alerts". Tap it, then press Help on the parent's phone: the alert arrives within seconds. iPhone users must first add the web app to the Home Screen (Share → Add to Home Screen); Apple allows web push only for installed web apps.

**Backup ring:** nothing to set beyond the Firebase steps. Every minute the database looks for parent phones whose call time has come and sends one ring message per call; the phone rings only if its own alarm did not.
