# 2. Cloud-first voice, with the phone as the fallback

**Status:** accepted, partly superseded (2026-12-23). What is built: the provider chain runs on the server, in the `llm-proxy` and `stt` Edge Functions (Groq gpt-oss-120b, then gpt-oss-20b, then an optional second provider); the phone speaks with its own Hindi voice. The on-phone fallback models below are planned, not built. See docs/architecture.md.

## Context
Elders will not tolerate long pauses or broken Hindi. Small on-device models on 3–4 GB Android phones are slow and weaker in Hindi, but they never go offline. The project must run at zero cost.

## Decision
Speech-to-text, the language model and text-to-speech go through a provider chain (`src/inference/router.ts`): a free cloud provider, then a second free provider, then an on-device model. Each provider has a timeout and a circuit breaker. Keys stay server-side in Edge Functions. Names and numbers are redacted before text leaves the phone (`src/agent/pii.ts`).

## Consequences
- Natural, fast Hindi when online; a call still completes in airplane mode.
- Free providers can change limits or terms; swapping one is a config change, and a scheduled canary opens an issue when one fails.
- Only providers whose free terms exclude training on user content are used.
