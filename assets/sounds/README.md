# Sounds

Rendered with [earshot](https://github.com/Leonxlnx/earshot) (MIT), which builds sounds in code from public-domain
recordings; its output is free to use. Mixed, trimmed and levelled for the app (mono AAC, about 130 KB in all).

| File | From (earshot design) | Where it plays |
|---|---|---|
| `intro-ambience.m4a` | `wind/trees` (its liveliest 8 s) with `forest/morning` birdsong softly under it, faded in and out | the opening scene |
| `chime.m4a` | `heal/chime` | the name हालचाल finishes writing |
| `success.m4a` | `success/rise` | the phone is linked, call times are saved, a pairing code is made |
| `saathi_ring.ogg` | `notify/motif` and a pause | Saathi's daily call (Android repeats it until answered) |

`calm-loop.m4a` is not from earshot: it is rendered in code by `scripts/make-music.py` (a tanpura drone and a soft pad, 40 s, seamless), so it is ours outright. It plays softly under every screen (`src/ui/music.ts`).
