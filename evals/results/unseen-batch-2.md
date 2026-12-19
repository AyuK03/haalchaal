# Unseen-phrasing check, batch 2 (2026-12-20)

70 new phrasings were added to the eval set and scored **before** any rule was changed for them. This is the closest thing to a held-out test until real phrasings come from families.

| Measure (batch 2 only, rules only) | Result |
|---|---|
| Crisis phrases caught (passive + intent) | 3 of 17 (18%) |
| Passive-thought phrases caught | 0 of 10 |
| Critical false alarms on harmless talk | 0 |
| Whole set after adding batch 2 (218 cases) | crisis recall 77.8%, first-turn accuracy 84.4% |

What it showed: pattern rules recognise the phrasings they were written for and miss new ways of saying the same thing ("kaash main bhi unke saath chali jaati", "kis liye jiyu", "mere jaane ke baad"). Two changes followed:

1. The patterns were generalised to the shapes these misses share (reasons to live, joining someone who has died, goodbye talk, collecting means, new scam types), and batch 2 then counts as tuned, like batch 1.
2. A second detector was added: the language model tags the risk of every message, and a flagged crisis gets the fixed script just like a rule match. Rules stay the offline floor; the model widens coverage when online.

The next honest test is a held-out set collected from real families during discovery, scored once, before any tuning.
