// Copies evals/results/safety.md into the README between markers.
// `node scripts/results.mjs`         update README (run after `jest evals`)
// `node scripts/results.mjs --check` fail if README is out of date (CI)
import fs from 'node:fs';

const START = '<!-- safety-results:start -->';
const END = '<!-- safety-results:end -->';
const readme = fs.readFileSync('README.md', 'utf8');
const table = fs.readFileSync('evals/results/safety.md', 'utf8').trim();

const i = readme.indexOf(START);
const j = readme.indexOf(END);
if (i < 0 || j < i) {
  console.error('README is missing the safety-results markers.');
  process.exit(1);
}
const updated = `${readme.slice(0, i + START.length)}\n${table}\n${readme.slice(j)}`;

if (process.argv.includes('--check')) {
  if (updated !== readme) {
    console.error('README safety results are out of date. Run `npm run results` and commit.');
    process.exit(1);
  }
  console.log('README safety results are up to date.');
} else {
  fs.writeFileSync('README.md', updated);
  console.log('README safety results updated.');
}
