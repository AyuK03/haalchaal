// Fails if the app icons are out of date with their SVG sources in assets/brand/.
//   node scripts/check-icons.mjs   (npm run icons:check, run in CI)
// Compares hashes against assets/brand/manifest.json instead of re-rendering,
// because the renderer's PNG bytes can differ between machines.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const brandDir = path.join(root, 'assets/brand');
const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const fail = (problems) => {
  console.error('App icons are out of date with assets/brand. Run `npm run icons` and commit.');
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
};

let manifest;
try {
  manifest = JSON.parse(fs.readFileSync(path.join(brandDir, 'manifest.json'), 'utf8'));
} catch {
  fail(['assets/brand/manifest.json is missing or not valid JSON']);
}
const sources = manifest.sources ?? {};
const outputs = manifest.outputs ?? {};

const problems = [];
const svgs = fs.readdirSync(brandDir).filter((f) => /\.(svg|png)$/.test(f)).sort();
for (const f of svgs) {
  if (!(f in sources)) problems.push(`assets/brand/${f} is new and not in the manifest`);
  else if (sha256(path.join(brandDir, f)) !== sources[f]) problems.push(`assets/brand/${f} has changed`);
}
for (const f of Object.keys(sources)) {
  if (f !== 'introScene.ts' && !svgs.includes(f)) problems.push(`assets/brand/${f} is in the manifest but missing`);
}
// The splash is drawn from the opening scene's layers.
if (sha256(path.join(root, 'src/ui/introScene.ts')) !== sources['introScene.ts']) problems.push('src/ui/introScene.ts has changed');
for (const [rel, hash] of Object.entries(outputs)) {
  const file = path.join(root, rel);
  if (!fs.existsSync(file)) problems.push(`${rel} is missing`);
  else if (sha256(file) !== hash) problems.push(`${rel} differs from the last build`);
}
if (!Object.keys(outputs).length) problems.push('the manifest lists no outputs');
if (problems.length) fail(problems);

console.log(`App icons match assets/brand (${svgs.length} sources, ${Object.keys(outputs).length} outputs).`);
