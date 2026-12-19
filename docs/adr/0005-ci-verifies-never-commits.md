# 5. CI verifies; it never commits

**Status:** accepted

## Context
Eval results belong in the README, and generated files tend to go stale. A bot that commits results would add commits by another author to the history.

## Decision
Results are regenerated locally with `npm run results` and committed by the maintainer. CI re-runs the evals and fails if the committed numbers no longer match, so the README can't drift from the code.

## Consequences
- A clean history with a single author.
- Forgetting to refresh the numbers fails the build, with a message saying which command to run.
