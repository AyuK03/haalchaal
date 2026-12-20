// Renders every app icon from the SVG sources in assets/brand/.
//   node scripts/build-icons.mjs
// Outputs: launcher icons, adaptive layers, themed (monochrome) icon, splash
// image, favicon, Android notification icons, and docs/media/brand-sheet.png,
// plus assets/brand/manifest.json for `npm run icons:check`.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { Resvg } from '@resvg/resvg-js';
import { sceneSvg } from '../src/ui/introScene.ts';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const brandDir = path.join(root, 'assets/brand');
// SVG sources may reference logo.png (the raster logo); it is inlined for rendering.
const logoUri = `data:image/png;base64,${fs.readFileSync(path.join(brandDir, 'logo.png')).toString('base64')}`;
const brand = (f) => fs.readFileSync(path.join(brandDir, f), 'utf8').replaceAll('href="logo.png"', `href="${logoUri}"`);
const sha256 = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex');
const outputs = {};
const out = (rel, png) => {
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, png);
  outputs[rel] = sha256(png);
  console.log(`${rel}  ${png.length} bytes`);
};
const fontDir = path.join(root, 'node_modules/@expo-google-fonts/mukta');
const fontFiles = ['400Regular/Mukta_400Regular.ttf', '600SemiBold/Mukta_600SemiBold.ttf', '700Bold/Mukta_700Bold.ttf', '800ExtraBold/Mukta_800ExtraBold.ttf']
  .map((f) => path.join(fontDir, f))
  .filter((f) => fs.existsSync(f));

export function render(svg, width) {
  return new Resvg(svg, {
    fitTo: { mode: 'width', value: width },
    background: 'rgba(0,0,0,0)',
    font: { fontFiles, loadSystemFonts: false, defaultFontFamily: 'Mukta' },
  })
    .render()
    .asPng();
}

const inner = (svg) => svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
const rounded = (svg, r = 224) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024"><defs><clipPath id="r"><rect width="1024" height="1024" rx="${r}"/></clipPath></defs><g clip-path="url(#r)">${inner(svg)}</g></svg>`;
const dataUri = (png) => `data:image/png;base64,${png.toString('base64')}`;

// App icons
const icon = brand('icon.svg');
out('assets/images/icon.png', render(icon, 1024));
out('assets/images/android-icon-foreground.png', render(brand('mark.svg'), 1024));
out('assets/images/android-icon-background.png', render(brand('background.svg'), 1024));
out('assets/images/android-icon-monochrome.png', render(brand('monochrome.svg'), 1024));
// Splash: the opening scene at rest, so the animation continues it exactly. Android 12+
// shows only a centred circle 2/3 of the image wide, so the arch is padded to fit inside.
const splashScene = sceneSvg().replace('viewBox="0 0 1024 1024"', 'viewBox="-298 -298 1620 1620"');
out('assets/images/splash-icon.png', render(splashScene, 1024));
out('assets/images/favicon.png', render(rounded(icon), 48));

// Android status-bar icon at each density (24dp)
const densities = { mdpi: 24, hdpi: 36, xhdpi: 48, xxhdpi: 72, xxxhdpi: 96 };
for (const [dpi, px] of Object.entries(densities)) {
  out(`assets/notification/drawable-${dpi}/ic_stat_saathi.png`, render(brand('notification.svg'), px));
}

// The brand sheet below is left out: WebKit's PNG is not byte-stable between runs.
const sources = Object.fromEntries(
  fs
    .readdirSync(brandDir)
    .filter((f) => /\.(svg|png)$/.test(f))
    .sort()
    .map((f) => [f, sha256(fs.readFileSync(path.join(brandDir, f)))])
    .concat([['introScene.ts', sha256(fs.readFileSync(path.join(root, 'src/ui/introScene.ts')))]]),
);
const sorted = Object.fromEntries(Object.entries(outputs).sort(([a], [b]) => a.localeCompare(b)));
fs.writeFileSync(path.join(brandDir, 'manifest.json'), `${JSON.stringify({ sources, outputs: sorted }, null, 2)}\n`);
console.log('assets/brand/manifest.json');

// Brand sheet for the README and reviews
const appIcon = dataUri(render(rounded(icon), 360));
const adaptiveCircle = dataUri(
  render(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><defs><clipPath id="c"><circle cx="512" cy="512" r="512"/></clipPath></defs><g clip-path="url(#c)">${inner(brand('background.svg'))}${inner(brand('mark.svg'))}</g></svg>`,
    240,
  ),
);
const themed = dataUri(
  render(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><circle cx="512" cy="512" r="512" fill="#DCEDEC"/><g style="color:#0E5A60">${inner(brand('monochrome.svg')).replaceAll('#000000', '#0E5A60')}</g></svg>`,
    240,
  ),
);
const notif = dataUri(render(brand('notification.svg'), 96));
const splashMark = dataUri(render(brand('mark.svg'), 520));
const homeIcon = dataUri(render(rounded(icon, 512), 150));

// Square canvas (WebKit thumbnails are square); the 1600x1000 content sits in the middle band.
const sheet = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 -300 1600 1600" width="1600" height="1600">
  <rect y="-300" width="1600" height="1600" fill="#FBF6EC"/>
  <text x="80" y="110" font-family="Mukta" font-weight="800" font-size="64" fill="#2B1D14">हालचाल · HaalChaal</text>
  <text x="80" y="160" font-family="Mukta" font-size="28" fill="#5A4636">App identity: an aangan arch at sunset, a rocking chair waiting under the tree.</text>

  <image x="80" y="230" width="360" height="360" href="${appIcon}"/>
  <text x="80" y="640" font-family="Mukta" font-weight="700" font-size="26" fill="#2B1D14">App icon</text>
  <text x="80" y="674" font-family="Mukta" font-size="22" fill="#5A4636">The full illustration; flat arch</text>
  <text x="80" y="702" font-family="Mukta" font-size="22" fill="#5A4636">and sun where one colour is needed.</text>

  <rect x="520" y="230" width="500" height="300" rx="28" fill="#2B1D14"/>
  <image x="560" y="275" width="150" height="150" href="${homeIcon}"/>
  <circle cx="815" cy="350" r="75" fill="#3E3028"/>
  <circle cx="975" cy="350" r="75" fill="#3E3028" opacity="0"/>
  <text x="635" y="475" text-anchor="middle" font-family="Mukta" font-weight="600" font-size="26" fill="#FFFFFF">HaalChaal</text>
  <text x="815" y="475" text-anchor="middle" font-family="Mukta" font-size="26" fill="#B8A898">Phone</text>
  <text x="520" y="580" font-family="Mukta" font-weight="700" font-size="26" fill="#2B1D14">On the home screen</text>

  <image x="1100" y="230" width="190" height="190" href="${adaptiveCircle}"/>
  <image x="1320" y="230" width="190" height="190" href="${themed}"/>
  <text x="1100" y="460" font-family="Mukta" font-weight="700" font-size="26" fill="#2B1D14">Adaptive</text>
  <text x="1320" y="460" font-family="Mukta" font-weight="700" font-size="26" fill="#2B1D14">Themed icons</text>
  <text x="1320" y="492" font-family="Mukta" font-size="22" fill="#5A4636">tinted by Android 13+</text>

  <rect x="520" y="660" width="560" height="120" rx="24" fill="#FFFFFF" stroke="#E4D5BC" stroke-width="2"/>
  <circle cx="580" cy="720" r="34" fill="#D95A22"/>
  <image x="556" y="696" width="48" height="48" href="${notif}"/>
  <text x="634" y="712" font-family="Mukta" font-weight="700" font-size="28" fill="#2B1D14">साथी का फ़ोन</text>
  <text x="634" y="748" font-family="Mukta" font-size="22" fill="#5A4636">Saathi is calling · आपका रोज़ का हालचाल</text>
  <text x="520" y="830" font-family="Mukta" font-weight="700" font-size="26" fill="#2B1D14">Call notification</text>

  <rect x="1180" y="560" width="200" height="380" rx="32" fill="#D95A22"/>
  <image x="1215" y="680" width="130" height="130" href="${splashMark}"/>
  <text x="1280" y="890" text-anchor="middle" font-family="Mukta" font-weight="800" font-size="30" fill="#FBF6EC">हालचाल</text>
  <text x="1400" y="760" font-family="Mukta" font-weight="700" font-size="26" fill="#2B1D14">Opening</text>
  <text x="1400" y="792" font-family="Mukta" font-size="22" fill="#5A4636">screen</text>
</svg>`;
// The sheet has Hindi text, which this renderer does not shape correctly
// (vowel signs are dropped). Write it as SVG with Mukta embedded and let a
// browser engine rasterise it: on macOS, `qlmanage -t -s 1600` (WebKit).
const face = (weight, file) =>
  `@font-face{font-family:Mukta;font-weight:${weight};src:url(data:font/ttf;base64,${fs.readFileSync(path.join(fontDir, file)).toString('base64')})}`;
const fonts = `<style>${face(400, '400Regular/Mukta_400Regular.ttf')}${face(600, '600SemiBold/Mukta_600SemiBold.ttf')}${face(700, '700Bold/Mukta_700Bold.ttf')}${face(800, '800ExtraBold/Mukta_800ExtraBold.ttf')}</style>`;
const sheetFile = path.join(root, 'docs/media/brand-sheet.svg');
fs.writeFileSync(sheetFile, sheet.replace('<rect y="-300"', `${fonts}<rect y="-300"`));
if (process.platform === 'darwin') {
  const dir = path.dirname(sheetFile);
  execFileSync('qlmanage', ['-t', '-s', '1600', '-o', dir, sheetFile], { stdio: 'ignore' });
  const png = path.join(dir, 'brand-sheet.png');
  fs.renameSync(`${sheetFile}.png`, png);
  execFileSync('sips', ['-c', '1000', '1600', png], { stdio: 'ignore' }); // keep the middle 1600x1000 band
  fs.unlinkSync(sheetFile); // the PNG is the artefact; the SVG embeds 1.7 MB of fonts
  console.log('docs/media/brand-sheet.png  (rendered with WebKit)');
} else {
  console.log('docs/media/brand-sheet.svg written; rasterise it in a browser');
}
