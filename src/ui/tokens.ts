// Aangan design tokens: a calm, warm courtyard palette.
// Every text/background pair the app uses is listed in `textPairs`, and a test
// holds each one to its WCAG contrast floor, so a colour change can't quietly
// make the parent screens harder to read.

export const palette = {
  paper: '#FBF6EC', // app background: warm cream, never pure white
  surface: '#FFFDF8', // cards
  sand: '#F1E7D6', // quiet panels, chips
  sandDeep: '#E4D5BC', // dividers, card borders (decorative only)
  control: '#8C7660', // edges of unticked checkboxes and toggles: must stay >= 3:1
  ink: '#2B1D14', // body text: deep warm brown
  inkSoft: '#5A4636', // secondary text
  terracotta: '#A8431C', // primary actions
  terracottaSoft: '#F6E1D3',
  marigold: '#E39B2D', // decorative accent only, never behind text
  marigoldSoft: '#F6E8CC', // "thinking" halo
  peacock: '#0E5A60', // secondary actions, links, "listening"
  peacockDeep: '#0A4247', // pressed / hover
  peacockSoft: '#DCEDEC',
  leaf: '#1E6A41', // answer call, success
  leafSoft: '#DDEFE2',
  leafLine: '#B9DCC4', // border of a completed card (decorative)
  danger: '#9F1F1B', // emergencies only
  dangerSoft: '#F8DEDB',
  white: '#FFFFFF',
} as const;

export type PaletteKey = keyof typeof palette;

/**
 * Text pairs and the contrast floor each must meet.
 * body: normal-size text. large: >= 24px regular or >= 18.7px bold.
 * Parent mode uses WCAG AAA (7:1 body, 4.5:1 large).
 * Family mode uses WCAG AA (4.5:1 body, 3:1 large).
 */
export const textPairs: {
  fg: PaletteKey;
  bg: PaletteKey;
  size: 'body' | 'large';
  mode: 'parent' | 'family';
}[] = [
  { fg: 'ink', bg: 'paper', size: 'body', mode: 'parent' },
  { fg: 'ink', bg: 'surface', size: 'body', mode: 'parent' },
  { fg: 'ink', bg: 'sand', size: 'body', mode: 'parent' },
  { fg: 'ink', bg: 'terracottaSoft', size: 'body', mode: 'parent' },
  { fg: 'ink', bg: 'peacockSoft', size: 'body', mode: 'parent' },
  { fg: 'ink', bg: 'leafSoft', size: 'body', mode: 'parent' },
  { fg: 'ink', bg: 'dangerSoft', size: 'body', mode: 'parent' },
  { fg: 'inkSoft', bg: 'paper', size: 'body', mode: 'parent' },
  { fg: 'inkSoft', bg: 'surface', size: 'body', mode: 'parent' },
  { fg: 'white', bg: 'terracotta', size: 'large', mode: 'parent' },
  { fg: 'white', bg: 'peacock', size: 'large', mode: 'parent' },
  { fg: 'white', bg: 'leaf', size: 'large', mode: 'parent' },
  { fg: 'white', bg: 'danger', size: 'large', mode: 'parent' },
  { fg: 'white', bg: 'ink', size: 'large', mode: 'parent' }, // dark buttons: End call, turn Saathi off
  { fg: 'terracotta', bg: 'paper', size: 'large', mode: 'parent' },
  { fg: 'peacock', bg: 'paper', size: 'large', mode: 'parent' },
  { fg: 'danger', bg: 'dangerSoft', size: 'large', mode: 'parent' },
  { fg: 'inkSoft', bg: 'sand', size: 'body', mode: 'family' },
  { fg: 'peacock', bg: 'surface', size: 'body', mode: 'family' },
  { fg: 'terracotta', bg: 'surface', size: 'body', mode: 'family' },
  { fg: 'leaf', bg: 'leafSoft', size: 'body', mode: 'family' },
  { fg: 'white', bg: 'terracotta', size: 'body', mode: 'family' },
];

/**
 * Non-text pairs: the edge or icon that shows a control's state.
 * WCAG 1.4.11 needs 3:1 against what is next to it.
 */
export const controlPairs: { fg: PaletteKey; bg: PaletteKey; what: string }[] = [
  { fg: 'control', bg: 'surface', what: 'unticked checkbox or toggle edge' },
  { fg: 'control', bg: 'paper', what: 'unticked control on the page' },
  { fg: 'leaf', bg: 'surface', what: 'ticked toggle' },
  { fg: 'terracotta', bg: 'terracottaSoft', what: 'selected chip edge' },
  { fg: 'danger', bg: 'dangerSoft', what: 'help button edge' },
];

export const contrastFloor = {
  parent: { body: 7, large: 4.5 },
  family: { body: 4.5, large: 3 },
} as const;

export const fonts = {
  regular: 'Mukta_400Regular',
  medium: 'Mukta_500Medium',
  semibold: 'Mukta_600SemiBold',
  bold: 'Mukta_700Bold',
  extrabold: 'Mukta_800ExtraBold',
  wordmark: 'Kalam_700Bold', // the name हालचाल only: hand-written, like a note to family
} as const;

/** Two densities: parent (elder, voice-first) and family (standard app). */
export const density = {
  parent: {
    body: 24,
    lead: 28,
    title: 34,
    display: 44,
    caption: 20,
    button: 26,
    touch: 72, // minimum tappable height
    gap: 20,
    lineHeight: 1.45,
  },
  family: {
    body: 17,
    lead: 19,
    title: 26,
    display: 32,
    caption: 14,
    button: 18,
    touch: 52,
    gap: 12,
    lineHeight: 1.45,
  },
} as const;

export type Mode = keyof typeof density;

export const space = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 } as const;

export const radius = { sm: 10, md: 16, lg: 24, pill: 999 } as const;

export const shadow = {
  card: {
    shadowColor: '#5A3A1A',
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
} as const;

/** The call orb: colour and word for each conversation state. */
export const callStates = {
  listening: { color: palette.peacock, hi: 'सुन रही हूँ', en: 'Listening' },
  thinking: { color: palette.marigold, hi: 'सोच रही हूँ', en: 'Thinking' },
  speaking: { color: palette.terracotta, hi: 'बोल रही हूँ', en: 'Speaking' },
} as const;

export type CallState = keyof typeof callStates;
