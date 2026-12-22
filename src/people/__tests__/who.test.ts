import { whoLine } from '../who';

describe('who is this?', () => {
  it('says the name, the relation and the family’s line', () => {
    expect(whoLine({ name: 'Rohit ', relation: 'बेटा', about: 'लंदन में रहता है' })).toBe('ये Rohit हैं। रिश्ता: बेटा। लंदन में रहता है।');
  });
  it('leaves out what the family did not write', () => {
    expect(whoLine({ name: 'Mrs Verma', relation: '' })).toBe('ये Mrs Verma हैं।');
  });
});
