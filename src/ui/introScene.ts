// The logo scene (an aangan arch at sunset, a rocking chair under a tree) as
// separate vector layers on one 1024 x 1024 canvas. The opening animation moves
// the layers; scripts/build-icons.mjs stacks them into the splash image, so the
// two always match. Plain strings, no imports: Node reads this file directly.

export const SCENE_BG = '#D95A22'; // the logo's own orange: screen and splash background

const C = {
  frame: '#B8411B',
  sky: '#FDEFC8',
  skyLow: '#FBE2B0',
  sun: '#FBAA33',
  glow: '#FCCB6B',
  cloud: '#F7D49A',
  rail: '#D9682B',
  baluster: '#E8884B',
  floor: '#F3AC58',
  floorLight: '#F8C67A',
  trunk: '#7A3B17',
  leafDark: '#4C7426',
  leaf: '#6B8C2E',
  leafLight: '#A4A43A',
  chair: '#7B3312',
  chairDark: '#5E260C',
  chairLight: '#94431A',
  pot: '#B4461E',
  brass: '#C8902E',
  brassDark: '#A2711E',
  brassLight: '#E6BC5E',
  water: '#3E8A86',
  waterLight: '#6FB5A9',
  light: '#FFF4D6',
  marigold: '#F39A1E',
  sparrow: '#9A6A3A',
  sparrowDark: '#5E3A1C',
  sparrowBelly: '#ECDDBF',
};

// The urli is drawn around (640, 863) and placed here; its water details share the move.
const URLI = (body: string) => `<g transform="translate(655 852) scale(1.15) translate(-640 -863)">${body}</g>`;
/** Where the urli's water centre lands, for the ripple's animation origin (percent of the canvas). */
// Sparrows: feet position, size, and whether drawn facing left (mirrored).
type Perch = { x: number; y: number; k: number; left: boolean };
const SPARROWS: Perch[] = [
  { x: 728, y: 841, k: 1.3, left: true }, // on the urli's right rim
  { x: 790, y: 884, k: 1.15, left: true }, // beside it, preening
];
const sparrowAt = (p: Perch, body: string) => `<g transform="translate(${p.x} ${p.y}) scale(${p.left ? -p.k : p.k} ${p.k})">${body}</g>`;
/** Where a sparrow's head turns (its neck), as an animation origin, and which way it dips. */
export const sparrowNeck = (i: 0 | 1) => {
  const p = SPARROWS[i];
  // the back of the neck (local 0, -15): turning about it swings the head forward and down
  return { origin: `${(p.x / 1024) * 100}% ${((p.y - 15 * p.k) / 1024) * 100}%`, dir: p.left ? -1 : 1 };
};
/** The second sparrow's shoulder, where its wing hinges. */
export const WING2_ORIGIN = `${((SPARROWS[1].x - 4 * SPARROWS[1].k) / 1024) * 100}% ${((SPARROWS[1].y - 16 * SPARROWS[1].k) / 1024) * 100}%`;
/** Where the first sparrow's beak meets the water. */
export const SIP_ORIGIN = `${(709 / 1024) * 100}% ${(853 / 1024) * 100}%`;
/** Where the plant's stem leaves the pot: it sways about this point. */
export const PLANT_ORIGIN = `${(801 / 1024) * 100}% ${(714 / 1024) * 100}%`;
export const URLI_ORIGIN = `${(655 / 1024) * 100}% ${(852 / 1024) * 100}%`;

const svg = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">${body}</svg>`;

// The arch opening; everything inside the scene sits within it.
const INNER = 'M162 476 A350 350 0 0 1 862 476 V825 A80 80 0 0 1 782 905 H242 A80 80 0 0 1 162 825 Z';
const OUTER = 'M110 470 A402 402 0 0 1 914 470 V820 A100 100 0 0 1 814 920 H210 A100 100 0 0 1 110 820 Z';

const leafPath = 'M0 0 C18 -20 52 -20 74 0 C52 20 18 20 0 0 Z';
const leaf = (x: number, y: number, angle: number, fill: string, scale = 1) =>
  `<path d="${leafPath}" fill="${fill}" transform="translate(${x} ${y}) rotate(${angle}) scale(${scale})"/>`;

// A house sparrow facing right, feet at (0, 0); the head is separate so it can dip.
const SPARROW_BODY =
  `<path d="M-24 -12 L-42 -20 L-40 -9 Z" fill="${C.sparrowDark}"/>` +
  `<ellipse cx="-8" cy="-13" rx="19" ry="11.5" fill="${C.sparrow}"/>` +
  `<ellipse cx="-4" cy="-9" rx="13" ry="6.5" fill="${C.sparrowBelly}"/>` +
  `<path d="M-6 -3 V1 M1 -3 V1" stroke="${C.sparrowDark}" stroke-width="2.4" stroke-linecap="round"/>`;
/** The near wing, hinged at the shoulder (4, -16): it lifts when the sparrow preens. */
const SPARROW_WING = `<path d="M-24 -17 Q-10 -28 6 -16 Q-6 -11 -24 -13 Z" fill="${C.sparrowDark}"/>`;
const SPARROW_HEAD =
  `<circle cx="9" cy="-22" r="8.5" fill="${C.sparrow}"/>` +
  `<path d="M2 -27 Q9 -33 16 -27" stroke="${C.sparrowDark}" stroke-width="4" fill="none" stroke-linecap="round"/>` +
  `<circle cx="11" cy="-20" r="3.6" fill="${C.sparrowBelly}"/>` +
  `<circle cx="13" cy="-24" r="1.7" fill="#1E140C"/>` +
  `<path d="M16.5 -23.5 L24 -21.5 L16.5 -19.5 Z" fill="${C.sparrowDark}"/>`;

const balusters = Array.from({ length: 19 }, (_, i) => {
  const x = 178 + i * 37;
  return `<path d="M${x} 620 h18 c-6 14 6 26 0 40 c6 14 -6 26 0 40 h-18 c6 -14 -6 -26 0 -40 c-6 -14 6 -26 0 -40 Z" fill="${C.baluster}"/>`;
}).join('');

export const layers = {
  sky: svg(
    `<defs><linearGradient id="hcSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.sky}"/><stop offset="1" stop-color="${C.skyLow}"/></linearGradient></defs>` +
      `<path d="${INNER}" fill="url(#hcSky)"/>`,
  ),
  sun: svg(`<circle cx="612" cy="392" r="124" fill="${C.glow}" opacity="0.45"/><circle cx="612" cy="392" r="90" fill="${C.sun}"/>`),
  // clouds drift across the lower sun
  clouds: svg(
    `<rect x="560" y="452" width="300" height="14" rx="7" fill="${C.cloud}"/>` +
      `<rect x="660" y="474" width="200" height="12" rx="6" fill="${C.cloud}"/>` +
      `<rect x="420" y="540" width="170" height="12" rx="6" fill="${C.cloud}"/>` +
      `<rect x="470" y="560" width="230" height="12" rx="6" fill="${C.cloud}"/>`,
  ),
  middle: svg(
    // railing and floor
    `<rect x="162" y="598" width="700" height="22" fill="${C.rail}"/>` +
      balusters +
      `<rect x="162" y="700" width="700" height="28" fill="${C.rail}"/>` +
      `<path d="M162 728 H862 V825 A80 80 0 0 1 782 905 H242 A80 80 0 0 1 162 825 Z" fill="${C.floor}"/>` +
      `<path d="M300 905 L520 728 H600 L400 905 Z M600 905 L760 728 H820 L690 905 Z" fill="${C.floorLight}" opacity="0.7"/>` +
      // potted plant at the back right, against the railing, with a little gap from the arch
      `<path d="M772 714 H830 L824 766 Q801 778 778 766 Z" fill="${C.pot}"/>`,
  ),
  tree: svg(
    `<path d="M112 540 C160 450 230 350 330 262" stroke="${C.trunk}" stroke-width="26" stroke-linecap="round" fill="none"/>` +
      `<path d="M250 340 C320 316 420 296 530 282" stroke="${C.trunk}" stroke-width="13" stroke-linecap="round" fill="none"/>` +
      `<path d="M330 262 C366 222 404 196 456 182" stroke="${C.trunk}" stroke-width="10" stroke-linecap="round" fill="none"/>` +
      [
        [214, 330, -150, C.leafDark, 1.2], [250, 280, -120, C.leaf, 1.3], [300, 220, -100, C.leafDark, 1.2],
        [350, 190, -70, C.leaf, 1.3], [410, 170, -40, C.leafLight, 1.1], [456, 182, -10, C.leafDark, 1.2],
        [470, 160, -60, C.leaf, 1.0], [520, 190, 10, C.leaf, 1.2], [390, 230, 40, C.leafDark, 1.1],
        [330, 330, 60, C.leafLight, 1.1], [400, 320, 80, C.leaf, 1.2], [470, 296, 50, C.leafDark, 1.1],
        [530, 282, 20, C.leafLight, 1.2], [440, 350, 100, C.leafDark, 1.0], [290, 300, 140, C.leaf, 1.0],
        [560, 240, -20, C.leafDark, 1.0], [180, 300, -160, C.leaf, 1.3], [240, 240, -130, C.leafLight, 1.2],
        [290, 170, -95, C.leaf, 1.3], [340, 140, -60, C.leafDark, 1.3], [400, 130, -30, C.leaf, 1.2],
        [360, 270, 20, C.leafLight, 1.2], [430, 250, 0, C.leafDark, 1.3], [500, 230, -30, C.leaf, 1.2],
        [250, 380, 150, C.leafDark, 1.1], [560, 300, 30, C.leaf, 1.1], [190, 380, -170, C.leafLight, 1.1],
      ]
        .map(([x, y, a, f, s]) => leaf(x as number, y as number, a as number, f as string, s as number))
        .join(''),
  ),
  // Drawn around its rocking point (480, 836): the animation rotates the layer about it.
  chair: svg(
    `<g transform="translate(480 836)" stroke-linecap="round" stroke-linejoin="round" fill="none">` +
      `<path d="M-150 -44 Q30 6 235 -52" stroke="${C.chairDark}" stroke-width="13"/>` +
      `<path d="M-86 -44 L-134 -392" stroke="${C.chairDark}" stroke-width="18"/>` +
      `<path d="M28 -140 L42 -40" stroke="${C.chairDark}" stroke-width="14"/>` +
      `<path d="M-160 -20 L-210 -380" stroke="${C.chair}" stroke-width="20"/>` +
      `<path d="M-222 -378 L-122 -398" stroke="${C.chair}" stroke-width="26"/>` +
      `<path d="M-190 -350 L-158 -176 M-170 -356 L-136 -180 M-150 -360 L-114 -184" stroke="${C.chair}" stroke-width="12"/>` +
      `<path d="M-168 -176 L72 -190 L88 -156 L-152 -140 Z" fill="${C.chairLight}" stroke="${C.chairLight}" stroke-width="6"/>` +
      `<path d="M-152 -140 L88 -156 L88 -136 L-152 -118 Z" fill="${C.chairDark}" stroke="${C.chairDark}" stroke-width="4"/>` +
      `<path d="M76 -150 L100 -24" stroke="${C.chair}" stroke-width="18"/>` +
      `<path d="M-172 -262 L112 -282" stroke="${C.chair}" stroke-width="18"/>` +
      `<path d="M98 -278 L84 -156" stroke="${C.chair}" stroke-width="14"/>` +
      `<path d="M-200 -14 Q-10 46 210 -26" stroke="${C.chair}" stroke-width="16"/>` +
      `</g>`,
  ),
  // The pot's plant, its own layer so it sways in the wind from the top of the pot (801, 714).
  plant: svg(
    `<path d="M801 714 V662" stroke="${C.trunk}" stroke-width="4" stroke-linecap="round"/>` +
      leaf(801, 716, -126, C.leaf, 1.0) +
      leaf(801, 716, -54, C.leafDark, 0.95) +
      leaf(801, 684, -110, C.leafDark, 0.9) +
      leaf(801, 672, -72, C.leafLight, 0.8),
  ),
  // The urli: a shallow brass bowl of water at the front of the courtyard.
  urli: svg(
    `<defs><linearGradient id="hcWater" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.waterLight}"/><stop offset="1" stop-color="${C.water}"/></linearGradient></defs>` +
      URLI(
        `<ellipse cx="640" cy="900" rx="70" ry="7" fill="${C.chairDark}" opacity="0.18"/>` +
          `<path d="M564 862 Q570 900 640 902 Q710 900 716 862 Z" fill="${C.brass}"/>` +
          `<path d="M590 884 Q640 900 690 884" stroke="${C.brassDark}" stroke-width="4" fill="none" opacity="0.6"/>` +
          `<ellipse cx="640" cy="862" rx="76" ry="18" fill="${C.brassLight}"/>` +
          `<ellipse cx="640" cy="863" rx="68" ry="13" fill="url(#hcWater)"/>`,
      ),
  ),
  // Two sparrows on the right, facing the water: one drinks from the urli's rim, one
  // preens beside it. Each head is its own layer so it can dip.
  sparrows: svg(SPARROWS.map((p) => sparrowAt(p, SPARROW_BODY)).join('') + sparrowAt(SPARROWS[0], SPARROW_WING)),
  sparrowWing2: svg(sparrowAt(SPARROWS[1], SPARROW_WING)),
  sparrowHead1: svg(sparrowAt(SPARROWS[0], SPARROW_HEAD)),
  sparrowHead2: svg(sparrowAt(SPARROWS[1], SPARROW_HEAD)),
  // a marigold floating on the urli's water
  marigold: svg(
    URLI(
    `<g transform="translate(618 862)">` +
      [0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<ellipse cx="0" cy="-6" rx="4" ry="6.5" fill="${C.marigold}" transform="rotate(${a})"/>`).join('') +
      `<circle r="4.5" fill="${C.trunk}"/></g>`,
    ),
  ),
  // The arch frame, on top: covers anything that strays past the opening.
  frame: svg(`<path d="M-1024 -1024 H2048 V2048 H-1024 Z ${OUTER}" fill="${SCENE_BG}" fill-rule="evenodd"/><path d="${OUTER} ${INNER}" fill="${C.frame}" fill-rule="evenodd"/>`),
};

// Moving extras for the animation only (they start out of view, so the splash leaves them out).
const bird = (x: number, y: number, k: number, up: boolean) =>
  `<path d="${up ? 'M0 0 Q12 -16 24 -2 Q36 -16 48 0' : 'M0 -6 Q12 6 24 -2 Q36 6 48 -6'}" stroke="${C.chairDark}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" fill="none" transform="translate(${x} ${y}) scale(${k})"/>`;
const flock = (up: boolean) => svg(bird(150, 292, 1.5, up) + bird(240, 256, 1.2, !up) + bird(315, 306, 1.05, up));

export const extras = {
  birdsUp: flock(true),
  birdsDown: flock(false),
  // wind: soft streaks that blow across the sky and the floor
  wind: svg(
    `<g stroke="#FFF7E2" stroke-width="7" stroke-linecap="round" fill="none" opacity="0.85">` +
      `<path d="M200 430 C260 410 320 450 400 430 C430 422 450 426 470 434"/>` +
      `<path d="M300 520 C360 500 420 540 520 518"/>` +
      `<path d="M220 790 C300 770 380 810 480 786"/>` +
      `</g>`,
  ),
  // water in the urli: a ring that spreads, the sun's glint
  ripple: svg(URLI(`<ellipse cx="640" cy="863" rx="62" ry="11.5" stroke="${C.light}" stroke-width="2.5" fill="none"/>`)),
  sip: svg(`<ellipse cx="709" cy="853" rx="24" ry="5" stroke="${C.light}" stroke-width="2.5" fill="none"/>`),
  glint: svg(URLI(`<ellipse cx="662" cy="859" rx="16" ry="3" fill="${C.light}"/>`)),
  // dappled sunlight through the leaves, drifting on the floor
  dapples: svg(
    [
      [235, 790, 38, 9], [360, 868, 52, 11], [545, 772, 42, 8], [790, 885, 30, 7], [430, 760, 26, 6], [292, 884, 28, 6], [700, 790, 34, 7],
    ]
      .map(([x, y, rx, ry]) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${C.light}" opacity="0.32"/>`)
      .join(''),
  ),
  // one leaf that the wind takes off the tree
  leaf: svg(leaf(330, 300, -30, C.leafLight, 1.1)),
};

const STILL = ['sky', 'sun', 'clouds', 'middle', 'plant', 'tree', 'chair', 'urli', 'marigold', 'sparrows', 'sparrowWing2', 'sparrowHead1', 'sparrowHead2', 'frame'] as const;

/** The still layers stacked: the scene at rest (used for the splash image). */
export const sceneSvg = (background = 'none') =>
  svg(
    `<rect width="1024" height="1024" fill="${background}"/>` +
      STILL.map((k) => layers[k])
        .map((l) => l.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, ''))
        .join(''),
  );
