import fs from 'fs';
import path from 'path';

import { packIds, reviewPackMarkdown } from '../reviewPack';
import { templates } from '../templates';

const DOC = path.join(__dirname, '../../../docs/field/script-review.md');

describe('script review pack', () => {
  it('lists every fixed script exactly once', () => {
    expect([...packIds()].sort()).toEqual(Object.keys(templates).sort());
  });

  it('docs/field/script-review.md is up to date (UPDATE_PACK=1 rewrites it)', () => {
    if (process.env.UPDATE_PACK) fs.writeFileSync(DOC, reviewPackMarkdown());
    expect(fs.readFileSync(DOC, 'utf8')).toBe(reviewPackMarkdown());
  });
});
