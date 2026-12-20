import fs from 'fs';
import path from 'path';

// Brand rule: every colour comes from src/ui/tokens.ts, so a palette change
// (and its contrast tests) reaches the whole app. See docs/brand.md.

const SRC = path.join(__dirname, '..');
const HEX = /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b(?![0-9a-fA-F])/;

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === '__tests__' ? [] : files(p);
    return /\.(ts|tsx)$/.test(e.name) ? [p] : [];
  });
}

describe('brand: colours come only from the tokens', () => {
  it('has no hard-coded hex colours outside src/ui/tokens.ts', () => {
    const offenders = files(SRC)
      // introScene.ts is the logo artwork itself, drawn in the logo's own colours.
      .filter((f) => !f.endsWith(path.join('ui', 'tokens.ts')) && !f.endsWith(path.join('ui', 'introScene.ts')))
      .flatMap((f) =>
        fs
          .readFileSync(f, 'utf8')
          .split('\n')
          .map((line, i) => ({ line, i }))
          .filter(({ line }) => HEX.test(line))
          .map(({ line, i }) => `${path.relative(SRC, f)}:${i + 1}: ${line.trim()}`),
      );
    expect(offenders).toEqual([]);
  });
});
