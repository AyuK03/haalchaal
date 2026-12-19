# 1. Safety decisions are made outside the language model

**Status:** accepted

## Context
Saathi talks with older people who may be lonely, unwell, confused, targeted by scammers or at risk of self-harm. A language model can be talked into things, can hallucinate, and behaves differently across providers and versions.

## Decision
A deterministic risk router (`src/safety/router.ts`) runs before any generation. Crisis, emergency, fall, abuse, scam and medicine-change turns get fixed, reviewed scripts, never generated text. Once a call reaches the crisis state, the model never speaks again in that call. Every generated reply also passes output checks (`src/safety/output.ts`).

## Consequences
- The most dangerous moments behave identically on every provider, offline too.
- The scripts can be reviewed word by word by a professional and tested.
- Pattern rules miss phrasings they haven't seen, so recall is measured on an eval set, which gates every merge and grows with real feedback.
