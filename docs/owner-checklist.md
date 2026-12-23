# Owner checklist: what only you can do

Everything in code is done. These steps need your accounts, your decisions or other people. Tick each one when it is done and tell Claude, so this file stays current.

Status: updated 2026-12-23.

| # | Task | Time | Cost | Needed before | Done |
|---|---|---|---|---|---|
| 1 | Back up the app's signing key | 15 min | free | anything else (if it is lost, phones can't get updates) | ☐ |
| 2 | Fill in the grievance contact in the privacy policy | 5 min | free | the pilot (the law requires it) | ☐ |
| 3 | Email settings for alerts and sign-in codes | 20 min | free | the pilot | ☐ |
| 4 | Free Firebase project (instant alerts, backup ring) | 30 min | free | the pilot | ☐ |
| 5 | Web push keys (alerts in the family web app) | 10 min | free | the pilot | ☐ |
| 6 | Trademark check for the names | 1 hour | free to search | spending on the brand or Play listing | ☐ |
| 7 | Google Play developer account | 1 hour + 1–3 days wait | US$25 once | the Play closed test | ☐ |
| 8 | Move the database to Mumbai (do it with Claude) | 1 hour | free | the pilot | ☐ |
| 9 | The 31 phone tests | a few days | free | the pilot | ☐ |
| 10 | People: script review, elder usability test, pilot | weeks | small | launch | ☐ |

Before you start: the Supabase dashboard is at https://supabase.com/dashboard, project **haalchaal** (ref `tlrdnbkcwahemdsldnld`). The GitHub repo is https://github.com/AyuK03/haalchaal.

---

## 1. Back up the app's signing key

Every Android build is signed with a private key kept only on this Mac, in `~/haalchaal-keys` (files `haalchaal-release.p12`, `PASSWORD.txt`, `cert.pem`). GitHub has a copy inside its secrets, but you can never download it from there. If the Mac is lost and you have no backup, phones that installed HaalChaal can never receive an update (they must uninstall, losing their setup).

1. Open **Terminal**.
2. Make an encrypted zip (it asks for a password twice; choose a long one and save it in your password manager, or write it down and keep it safe):
   ```sh
   cd ~ && zip -er haalchaal-keys-backup.zip haalchaal-keys
   ```
3. Check the backup opens: double-click `haalchaal-keys-backup.zip` in Finder (in your home folder), enter the password, and confirm the three files are inside. Then delete the unzipped copy it made, not the original folder.
4. Put `haalchaal-keys-backup.zip` in **two** places, for example:
   - Google Drive or iCloud Drive (it is encrypted, so this is safe), and
   - a USB drive kept at home.
5. Never put the key or the password in the repo, an email, or a chat.

Done when: the zip is in two places and you have tested that it opens.

## 2. Fill in the grievance contact in the privacy policy

India's data protection law (DPDP Act 2023) expects a contact for privacy questions and complaints. The policy currently says "[grievance contact, to be filled in before launch]".

1. Decide the contact: your name and a dedicated email, for example a new Gmail like `haalchaal.privacy@gmail.com` (better than your personal one).
2. Easiest: tell Claude "grievance contact: <name>, <email>". Claude updates `src/trust/privacy.ts`, regenerates `docs/privacy.md` and ships it.
3. If you do it yourself: open `src/trust/privacy.ts`, replace `[grievance contact, to be filled in before launch]` with e.g. `Your Name, haalchaal.privacy@gmail.com`, then in Terminal:
   ```sh
   cd ~/code/haalchaal && UPDATE_PRIVACY=1 npx jest --testPathPatterns privacy
   ```
   and commit both files.

Done when: the privacy screen in the app shows the real contact.

## 3. Email settings (alert emails and sign-in codes)

Two things use email: urgent alerts to the family (Help pressed, crisis) and the 6-digit sign-in code for the family app. Supabase's built-in email only sends a few emails an hour, and only to you, so the pilot needs your own sender. A Gmail account works and is free.

**A. Make a Gmail app password**
1. Use a Gmail account for sending (a new one like `haalchaal.alerts@gmail.com` is best).
2. Go to https://myaccount.google.com/security → turn on **2-Step Verification** (follow the prompts with your phone).
3. Go to https://myaccount.google.com/apppasswords → name it `HaalChaal` → **Create**. Google shows a 16-letter password once. Copy it into your password manager.

**B. Alert emails (Edge Function secrets)**
1. Supabase dashboard → project haalchaal → **Edge Functions** (left menu) → **Secrets** (or Project Settings → Edge Functions).
2. Add these secrets one by one (**Add new secret**, name, value, **Save**):
   | Name | Value |
   |---|---|
   | `SMTP_HOST` | `smtp.gmail.com` |
   | `SMTP_PORT` | `465` |
   | `SMTP_USER` | the Gmail address |
   | `SMTP_PASS` | the 16-letter app password (no spaces) |
   | `ALERT_FROM` | `HaalChaal <the Gmail address>` |

**C. Sign-in codes (Auth email)**
1. Supabase dashboard → **Authentication** → **Emails** → **SMTP Settings** → turn on **Enable custom SMTP**.
2. Sender email: the Gmail address. Sender name: `HaalChaal`. Host `smtp.gmail.com`, port `465`, username the Gmail address, password the app password. **Save**.
3. Still in Authentication → Emails → **Templates**: in **Magic link or OTP** and **Confirm sign up**, the subject should be `{{ .Token }} is your HaalChaal code` and the body the contents of `supabase/templates/code.html`. (CI may already have set this; check it.)

**Check:** sign in to the family app with a new email; the code arrives within a minute. Then press Help on the parent's test phone: the family email gets an alert.

## 4. Free Firebase project (instant alerts and the backup ring)

Without it everything still works, but family alerts arrive only when they open the app, and there is no second ring from the server for phones whose maker kills alarms.

1. Go to https://console.firebase.google.com → **Create a project** → name `haalchaal` → turn **off** Google Analytics → **Create**.
2. On the project page, click the **Android** icon (Add app):
   - Android package name: `app.haalchaal` (exactly this).
   - App nickname: `HaalChaal`. Leave the SHA-1 empty. **Register app**.
   - **Download google-services.json**. Skip the remaining steps (Next, Next, Continue to console).
3. Put that file into GitHub:
   - Open the file in TextEdit (right-click → Open With → TextEdit) and copy **all** its text.
   - GitHub → the repo → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**.
   - Name `GOOGLE_SERVICES_JSON`, value: paste the text. **Add secret**.
4. Create the server key that lets our server send pushes:
   - Firebase → the gear icon → **Project settings** → **Service accounts** tab → **Generate new private key** → **Generate key**. A `.json` file downloads. Keep it private (treat it like a password).
   - Open it in TextEdit and copy all its text.
   - Supabase dashboard → Edge Functions → **Secrets** → add `FCM_SERVICE_ACCOUNT` with that whole text as the value.
   - Then delete the downloaded file (or move it into the encrypted backup from step 1).
5. Tell Claude: "Firebase is set". Claude makes a new build, which turns push on.

**Check:** install the new build on the parent's phone and open it once. On the family phone, Today shows **Turn on alerts**: tap it. Press Help on the parent's phone: the family phone gets a notification within seconds.

## 5. Web push keys (alerts in the family web app)

1. In Terminal:
   ```sh
   npx web-push generate-vapid-keys
   ```
   It prints a **Public Key** and a **Private Key**.
2. Supabase dashboard → Edge Functions → **Secrets** → add:
   | Name | Value |
   |---|---|
   | `VAPID_PUBLIC_KEY` | the public key |
   | `VAPID_PRIVATE_KEY` | the private key |
   | `VAPID_SUBJECT` | `mailto:` followed by your project email, e.g. `mailto:haalchaal.alerts@gmail.com` |
3. Save the two keys in your password manager too.

**Check:** open https://ayuk03.github.io/haalchaal/family on a computer, sign in, press **Turn on alerts**, allow notifications, then press Help on the parent's phone. (iPhone: first Share → **Add to Home Screen**, then open it from the Home Screen; Apple allows web push only there.)

## 6. Trademark check for the names

"Saathi" is already used by Silver Saathi (formerly "Saathi AI") and a CallHome plan, and "haal-chaal" by a hackathon project. Check before spending on the brand.

1. Go to the Indian trademark public search: https://tmrsearch.ipindia.gov.in/eregister/ (or search "IP India trademark public search").
2. Choose **Wordmark**, match type **Contains**, and search each of: `HAALCHAAL`, `HAAL CHAAL`, `HALCHAL`, `SAATHI`, `SATHI`.
3. Look at these classes (the "class" column): **9** (apps and software), **42** (software as a service), **44** (health-related services), **45** (personal and social services, which covers companionship for older people).
4. Write down any mark that is the same or close, in those classes, with status "Registered" or "Objected/Accepted/Advertised". Save screenshots.
5. Also search the Play Store and the web for apps with the same names.
6. Decide:
   - If `HAALCHAAL` is clear in classes 9, 42 and 45, file it yourself online at https://ipindia.gov.in (form TM-A). As an individual or startup the e-filing fee is about ₹4,500 per class (check the current fee on the site). An agent costs more but avoids mistakes.
   - If `SAATHI` is taken, keep "Saathi" only as the companion's name inside the app (a description, not a brand) or rename her. Tell Claude the decision; the name appears in many screens and docs.

Done when: you have the search results saved and a decision on both names.

## 7. Google Play developer account

1. Go to https://play.google.com/console/signup and sign in with the Google account that will own the app (a project account is better than your personal one).
2. Choose **Yourself** (a personal account). An organisation account needs a D-U-N-S number; switch later if you form a company.
3. Pay the one-time **US$25** fee with a card.
4. Complete **identity verification**: legal name, address, and a government ID (Aadhaar, PAN or passport) as asked. Google also verifies a phone number and email. This can take 1–3 days.
5. New personal accounts must run a **closed test**: at least **12 testers** opted in for **14 days in a row** before the app can go public. Start collecting 12–15 Gmail addresses of friends and family willing to install it (the pilot families count).
6. When the account is approved, tell Claude. Claude then:
   - tags the release `v1.0.0`, which builds the signed `.aab` file Play needs;
   - walks you through creating the app in Play Console and pasting everything from `docs/store/play-store.md` (listing text, data safety answers, permission declarations, content rating, health declaration).
7. You upload the `.aab` to **Testing → Closed testing**, add the testers' emails, and roll out. After 14 days with 12+ testers, apply for production access.

## 8. Move the database to Mumbai (with Claude)

Today the database is in Singapore. Indian users' data is better kept in India (lower delay too). Do this before real families join; nothing needs copying while it is test data.

1. Supabase dashboard → **New project** → name `haalchaal-in`, region **South Asia (Mumbai)**, a strong database password (save it). Free plan.
2. Tell Claude the new project's **Project ref** and **publishable key** (Project Settings → API). Claude updates the app config (`src/backend/config.ts`), the GitHub secrets list, and the one database setting for the function address:
   ```sql
   update public.private_settings set value = 'https://<new ref>.supabase.co/functions/v1' where key = 'functions_url';
   ```
3. Claude runs the migrations and deploys the functions to the new project through CI.
4. You re-enter the secrets from steps 3, 4 and 5 in the new project (Edge Functions → Secrets, and the Auth SMTP settings), and `GROQ_API_KEY`.
5. Re-pair the test phones with a new code. Old test data stays in the Singapore project; pause or delete it after a week.

## 9. The 31 phone tests

The full list is in `docs/roadmap.md`, section 1. Install the latest build (QR in the README), go through them, and tell Claude anything that fails, with a screenshot if you can.

## 10. People

| What | Pack | Who |
|---|---|---|
| Review of the crisis and medical scripts | `docs/field/script-review.md` | a mental-health professional (psychologist, psychiatrist or counsellor); no pilot runs before this |
| Elder usability test | `docs/field/usability-test.md` | 3–5 elders, 30 minutes each |
| 3-family, 2-week pilot | `docs/field/pilot-plan.md` | 3 families, then 20 with a price test |
