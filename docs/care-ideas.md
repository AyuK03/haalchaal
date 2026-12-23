# Care ideas: what elders struggle with, and what Saathi can do

Written 2026-12-23 from a geriatric-psychology point of view, as the brief for what to build next. Each idea is ranked on four questions:
- **Help:** does it ease a real daily problem, with evidence behind it?
- **No new effort for the elder:** does it fit in the call or the home screen they already use?
- **Family value:** would a son in London pay for it and tell his sister?
- **Safe and cheap:** can code decide it (not the model), on free tiers?

## The problems, as the families describe them

| Problem | What it looks like at home | What helps (evidence) |
|---|---|---|
| Loneliness, withdrawal | Days without a conversation; TV all day; stops going out | Daily conversation (I-CONECT trial), behavioural activation for late-life depression (Cuijpers 2007) |
| Losing their story, feeling useless | "Who wants to hear an old man talk?" | Reminiscence therapy improves mood and wellbeing (Cochrane, Woods 2018); being asked for advice (Erikson's generativity) |
| Not recognising people | Asks who the grandson is; forgets a son lives abroad | Photo memory aids and errorless learning (Clare 2000s) |
| Losing track of time | Wrong day, thinks it is morning at 6 pm, misses festivals | Reality orientation cues (Spector, Cochrane 2000); day clocks are widely used in dementia care |
| Losing track of place | Cannot recognise a lane they walked for 30 years | Simple landmarks and a way home (built: "मैं कहाँ हूँ?") |
| Asking the same question again and again | "When is Rahul coming?" 10 times a day; anxiety each time | Calm, identical answers; caregivers keep a "what to say" card |
| Medicine mistakes | "Did I take it?" → takes it twice, or not at all | Reminders plus a record they can ask (double dosing is a known risk in memory loss) |
| Memory and thinking slipping | Families notice only at a crisis | Cognitive stimulation (Spector 2003); semantic fluency (naming fruits in a minute) is one of the earliest measures to drop |
| Low mood | "Ab kya rakha hai", sleeps badly | Listening, one small plan a day, family told early (built: mood, low-mood alerts) |
| Anxiety, evening restlessness | Worse after sunset; poor sleep | Slow breathing and a calm routine; familiar music (Särkämö 2014) |
| Scams | "Digital arrest", KYC calls | Scam shield (built) |

## Ideas, ranked

| # | Idea | Help | No new effort | Family value | Safe/cheap | Decision |
|---|---|---|---|---|---|---|
| 1 | **Ask Papa (family questions, life-story book):** a child or grandchild sends a question ("How did you meet Amma?"); Saathi asks it in the next call; the answer comes back as a story the whole family can read and keep | High | In the call | Very high: a book of their parent's life; siblings invite each other to read it | Code decides when it is asked; the answer is the parent's own words | ✅ **Built** |
| 2 | **Apne log (my people):** big photos of family with name and relation on the parent's home; tap one and Saathi says who it is ("ये आपका बेटा रोहित है, लंदन में रहता है") and offers to call | High for memory loss | One big button | High | Family photos stay private in the family's storage | ✅ **Built** |
| 3 | **"Did I take my medicine?"** answered from the reminder log, never from the model: "हाँ, सुबह 9:10 पर आपने BP की दवा ले ली थी" | High (stops double doses) | Just ask Saathi | High | Deterministic; never tells them to take a dose | ✅ **Built** |
| 4 | **Answers for what they often ask:** the family writes the answer once ("Rahul Holi par aayega, 14 March"); Saathi gives that same calm answer every time | High for repetition and anxiety | None | High: fewer anxious calls to the family | The family's answer, given in Saathi's own warm words; nothing added | ✅ **Built** |
| 5 | **Day card on the home screen:** "आज मंगलवार, 23 दिसंबर · सुबह", huge, always there | Medium | None | Medium | Trivial | ✅ **Built** |
| 6 | **Naming game (semantic fluency):** "जितने फल याद आएँ, बताइए"; the count, kept over months, is a gentle trend on Trends to discuss with the doctor (never a diagnosis) | Medium | In the call | High: a trend they can show the doctor | Counted by code from word lists | ✅ **Built** (alternates with the 3-word game) |
| 7 | **One small plan a day:** Saathi asks for one small thing for today (walk, call a friend) and asks about it in the next call | Medium-high for low mood | In the call | Medium | Uses the existing memory follow-ups | Next |
| 8 | **Calm minute:** a one-minute slow-breathing exercise Saathi offers when they mention ghabrahat or no sleep | Medium | In the call | Medium | Fixed script, no model | ✅ **Built** as "एक मिनट आराम" (a breathing circle) |
| 9 | **Their songs:** "गाना सुनाइए" opens the song they love (from the profile) on YouTube after the call | Medium-high for mood | One request | Medium | Opens another app; no hosting | Next |
| 10 | **Weekly letter to the family:** a Sunday email: how the week went, a story, a hook for the call | Low for the elder | None | High for retention | Uses SMTP (free) | Next |
| 11 | **Festival and birthday cues:** Saathi knows today is Diwali or the grandson's birthday and suggests a call | Medium | None | Medium | Calendar list + profile dates | Later |
| 12 | Voice-based change detection (pauses, word-finding) | Possibly high | None | High | Research only; never a diagnosis | Later (v2, with consent) |

Not building: anything that pretends to be a relative's voice, diagnosis of any kind, or features that need the elder to read, type or remember steps.

## How the top six fit together

- **The parent sees only one new thing:** the "अपने लोग" button and the day card. Everything else happens inside the call they already take.
- **The family gets a new reason to open the app every week:** stories to read, answers to set, a question to send.
- **Growth loop:** a story is the thing a son forwards to his sister, and the sister joins with an invite code.
- **Premium later:** the printed life-story book, more family members, the weekly letter.

## How an elder starts using it, and keeps using it

The question a judge asks: *an elder will not open a new app; why would this one get used?* Because the elder never has to open it.

| Step | What happens | Status |
|---|---|---|
| **The child sets it up** | The son or daughter installs it, pairs it, fills the profile and makes the first call together with the parent, on a visit or a video call. The elder learns nothing new. | ✅ pairing, profile, consent spoken aloud |
| **Saathi rings, like a phone call** | At the time they already sit with tea, the phone rings full-screen with "साथी का फ़ोन". Answering a call is a skill every elder already has. | ✅ daily ring, backup ring from the server |
| **The family's voice comes first** | A note from Rohit opens the call: the reason to pick up is a person, not an app. | ✅ voice notes |
| **One card on the home screen** | Today's day and date, the next call, and one big "साथी से बात करें" button. Nothing to find. | ✅ home-screen widget (setup checklist places it in one tap) |
| **A missed call is not the end** | One gentle retry; the family sees the miss and can call. | ✅ missed-call alerts |
| **Their words matter to someone** | Stories go to the family; next idea: when Rohit taps "❤️" on a story, Saathi tells the parent in the next call that he loved it. | Next |
| **Something on the fridge** | A printed card: "साथी रोज़ सुबह 10:30 बजे फ़ोन करेगी", with the family's photo. | Next (print from the family app) |
| **Simple-phone mode** | For the most forgetful: HaalChaal as the phone's home screen (big tiles: Saathi, family photos, call son, Help). | Later |
| **Reach through people elders trust** | Doctors' clinics, pharmacies, RWAs and senior-citizen clubs hand out setup help; the child pays. | Go-to-market |
