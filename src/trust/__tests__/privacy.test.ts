import fs from 'fs';
import path from 'path';

import { PRIVACY_SECTIONS, privacyMarkdown } from '../privacy';

const DOC = path.join(__dirname, '../../../docs/privacy.md');

describe('privacy policy', () => {
  it('docs/privacy.md matches the in-app text (UPDATE_PRIVACY=1 rewrites it)', () => {
    if (process.env.UPDATE_PRIVACY) fs.writeFileSync(DOC, privacyMarkdown());
    expect(fs.readFileSync(DOC, 'utf8')).toBe(privacyMarkdown());
  });

  it('covers the rights the DPDP Act gives and says what is not kept', () => {
    const all = PRIVACY_SECTIONS.flatMap((s) => s.points).join(' ');
    for (const word of ['Access', 'Correction', 'Erasure', 'Consent', 'Complaints', 'never recorded']) expect(all).toContain(word);
  });
});
