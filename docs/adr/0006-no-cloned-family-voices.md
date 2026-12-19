# 6. No cloned family voices; a library of real recordings instead

**Status:** accepted

## Context
Families asked whether Saathi could speak in the son's or daughter's voice, so the parent feels more connected. A familiar voice does help. Cloning one, though, is risky with this audience:

- Voice-clone scams ("Maa, I'm in trouble, send money") are among the fastest-growing frauds against older people in India. Saathi's scam shield teaches that a familiar voice asking for money may be fake; an app that speaks in the child's voice would undo that lesson.
- A parent with memory loss may believe the child is really on the line, and feel confused or betrayed later.
- Synthetic voices of real people raise consent and labelling duties that are still changing.

## Decision
Saathi never generates a family member's voice. Instead, a **family voice library**: the child records short real phrases once (greetings, "did you take your walk?", "good night, I love you"), and Saathi plays them at fitting moments of each call, alongside the voice notes the family already sends. Saathi itself keeps one consistent, clearly identified companion voice, chosen with elders in the listening test.

## Consequences
- The parent hears their child's genuine voice every day, with no deception.
- The scam shield's advice stays true.
- Phrases are limited to what the family recorded; that limit is the safety property.
