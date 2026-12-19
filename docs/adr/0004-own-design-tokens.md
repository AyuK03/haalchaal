# 4. Our own design tokens instead of a styling framework

**Status:** accepted

## Context
The parent screens need oversized text and touch targets, AAA contrast and voice for everything: well outside the defaults of general component libraries. The app targets a brand-new Expo SDK.

## Decision
The Aangan design system is plain React Native styles driven by typed tokens (`src/ui/tokens.ts`), with two densities (parent and family). A test fails if any listed text/background pair drops below its WCAG floor.

## Consequences
- No styling build step to break on SDK upgrades; one source of truth for colour and size.
- Accessibility is enforced by CI, not by review alone.
- Components are written in-house rather than copied from a library.
