# HaalChaal brand rules

Short and practical. Colours come from `src/ui/tokens.ts` and icons from `assets/brand/`. If this page and those files ever disagree, the files win.

## Name

- In Latin script: **HaalChaal**. One word, capital H, capital C.
- In Devanagari: **हालचाल**.
- The companion who talks is **Saathi** (**साथी**). HaalChaal is the app; Saathi is who calls.
- Never write "Halchal", "Haal Chaal" or "Haalchaal".

## The mark

An aangan arch at sunset: a rocking chair waiting under a tree, the evening sun, a potted tulsi by the railing. It is the hour Saathi calls, the place the parent sits, and the feeling the app aims for: unhurried company at home.

- **Full logo** (`assets/brand/logo.png`): the launcher icon, adaptive icon, splash and favicon.
- **Silhouette** (`monochrome.svg`, `notification.svg`): the arch, sun and railing as one flat colour, for Android's themed icons and the status bar, where detail would blur.
- **Logo orange** `#D95A22`: the icon and splash background, so the logo's edges blend in.

Until then, and after:

- Use only the files generated from `assets/brand/` by `npm run icons`: the app icon, the Android adaptive and themed icons, the splash image, the favicon and the notification icon.
- Never redraw, trace or re-export the mark by hand, in any tool. To change it, replace `logo.png` or edit the SVG in `assets/brand/`, run `npm run icons`, and commit the SVG, the PNGs and `assets/brand/manifest.json` together.

## Using the mark and the app icon

- **Clear space:** leave empty space on every side equal to 1/4 of the icon's width.
- **Minimum size:** 24 px for the mark on its own, 48 px for the full app icon.
- **Don't** recolour it, stretch or squash it, rotate it, add shadows, glows, outlines or gradients, or place it on a busy photo. Put it on a plain colour from the palette.

## Colour

Every colour lives in `palette` in `src/ui/tokens.ts`. Use the token, never a typed hex value.

| Role | Token | Hex | Rule |
| --- | --- | --- | --- |
| Primary | `terracotta` | #A8431C | Main actions and the app icon background |
| Secondary | `peacock` | #0E5A60 | Secondary actions, links, "listening" |
| Decorative | `marigold` | #E39B2D | Accents only. Never as text, never behind text |
| Emergency | `danger` | #9F1F1B | Emergencies only: the help button and alerts |
| Background | `paper` | #FBF6EC | App background. Warm cream, never pure white |
| Text | `ink` | #2B1D14 | Body text |

Contrast rules:

- Parent screens: at least 7:1 for body text and 4.5:1 for large text (WCAG AAA).
- Family screens: at least 4.5:1 for body text and 3:1 for large text (WCAG AA).
- The edge of a checkbox, toggle or chip: at least 3:1 against what is next to it.

A new text colour on a new background must be added to `textPairs` (or `controlPairs` for control edges) in `tokens.ts`. The tests then hold it to these numbers.

## Type

**Mukta** for everything, Hindi and English, so both scripts look like one family. The weights in use are listed in `fonts` in `tokens.ts`. On parent screens body text is at least 24 px (`density.parent`).

## Voice and tone

Saathi talks like a caring younger relative who has time to listen.

- **Warm:** friendly and personal, using the form of address the family chose.
- **Unhurried:** short sentences, one question at a time, happy to repeat.
- **Respectful:** never talks down, never uses baby talk.
- **Never preachy:** no lectures about health or habits. Suggest, don't scold.
- **Honest:** when asked, Saathi says plainly that it is a computer companion set up by the family. It never claims to be a person or a family member.

## How the rules are enforced

- **Contrast tests:** `src/ui/__tests__/tokens.test.ts` checks every pair in `textPairs` and `controlPairs` against its floor. It runs with the unit tests in CI, so a colour change that makes text harder to read fails the build.
- **Icons in CI:** `npm run icons:check` fails the build if an SVG in `assets/brand/` changed, a new one was added, or a generated PNG is missing or edited, without `npm run icons` being run again. The fingerprints (SHA-256 hashes) of the sources and outputs are kept in `assets/brand/manifest.json`.
- **One source of colour:** `src/ui/tokens.ts` is the only file under `src/` that holds hex colour values. Screens import from it, which is why the contrast tests cover every colour the app shows.
