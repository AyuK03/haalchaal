# Privacy

What HaalChaal keeps, where, and who can see it.

| Data | Where it lives | Who can see it |
|---|---|---|
| Voice audio | Only on the parent's phone, while the call runs; never uploaded or stored | Nobody else |
| Transcripts | Only on the parent's phone | Nobody else |
| What is sent to a language model | Text with names and numbers replaced by placeholders (`src/agent/pii.ts`), through our server proxy; providers that do not train on API data | The model provider, briefly, to answer |
| Care profile (how to address them, interests, conditions and medicines if the family adds them) | Supabase database | The family's admin and members, and the paired phone. Never neighbours or safety contacts |
| Daily summaries, alerts, call-coach hooks | Supabase database | By role: family-only alerts to admin and members; emergencies to the whole circle; abuse reports only to the safety contact |
| Traces (timings, which provider, which safety checks ran) | Supabase database | The family admin and the phone. No conversation text |

## Where the database is

The Supabase project is in **Southeast Asia (Singapore, ap-southeast-1)**. That is fine for latency from India, but family data is stored outside India. A Supabase project cannot change region, so moving to Mumbai (ap-south-1) means a new project and re-applying the migrations, best done before any real family joins the pilot.

## Enforcement

- Row Level Security on every table, proven by `supabase/tests/database/rls.test.sql` in CI.
- The deploy token can change only this project's database, migrations, functions and function secrets.
- Provider keys live only in the server's function secrets and GitHub's encrypted secrets, never on a phone or in the repository.
- Not a medical device: see the [safety policy](safety-policy.md).
