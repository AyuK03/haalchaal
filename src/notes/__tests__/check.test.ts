import { CAUTION_LINE, noteCaution, notesForModel, openingSteps, type NoteRow } from '../check';

const note = (o: Partial<NoteRow>): NoteRow => ({ id: 'n1', text: null, audio_path: null, from_name: 'Rohit', created_at: '2026-12-22T08:00:00Z', delivered_at: null, ...o });
const now = new Date('2026-12-22T10:00:00');

describe('family notes', () => {
  it('flags money and medicine-change notes, in Hindi and Roman', () => {
    expect(noteCaution('Maa, bank wale ko OTP bata dena')).toBe('money');
    expect(noteCaution('आज बैंक जाना है')).toBe('money');
    expect(noteCaution('BP ki goli band kar do')).toBe('medicine');
    expect(noteCaution('दवा आज से बंद कर दीजिए')).toBe('medicine');
    expect(noteCaution('Shaam ko phone karunga, khana kha lena')).toBeNull();
  });

  it('opens with the greeting only when nothing is waiting', () => {
    const steps = openingSteps('Amma', now, []);
    expect(steps).toHaveLength(1);
    expect(steps[0]).toMatchObject({ kind: 'say', text: expect.stringContaining('नमस्ते Amma') });
  });

  it('reads a text note, marks it delivered, and adds the caution line when needed', () => {
    const steps = openingSteps('Amma', now, [note({ text: 'OTP mat batana kisi ko' })]);
    expect(steps.find((s) => 'deliver' in s && s.deliver === 'n1')).toMatchObject({ text: expect.stringContaining('Rohit ने लिखा है') });
    expect(steps.some((s) => s.kind === 'say' && s.text === CAUTION_LINE.money)).toBe(true);
    expect(steps.at(-1)).toMatchObject({ kind: 'say', text: expect.stringContaining('अब बताइए') });
  });

  it('plays a voice note; one that could not be written out always gets the money line', () => {
    const checked = openingSteps('Amma', now, [note({ audio_path: 'e/1.m4a', text: 'shaam ko phone karunga' })]);
    expect(checked.some((s) => s.kind === 'play' && s.deliver === 'n1')).toBe(true);
    expect(checked.some((s) => s.kind === 'say' && s.text === CAUTION_LINE.money)).toBe(false);
    const unchecked = openingSteps('Amma', now, [note({ audio_path: 'e/1.m4a' })]);
    expect(unchecked.some((s) => s.kind === 'say' && s.text === CAUTION_LINE.money)).toBe(true);
  });

  it('plays at most two notes per call and skips delivered ones', () => {
    const steps = openingSteps('Amma', now, [note({ id: 'a', text: 'one' }), note({ id: 'b', text: 'two', delivered_at: '2026-12-21' }), note({ id: 'c', text: 'three' }), note({ id: 'd', text: 'four' })]);
    const delivered = steps.flatMap((s) => ('deliver' in s && s.deliver ? [s.deliver] : []));
    expect(delivered).toEqual(['a', 'c']);
  });

  it('hands the model the notes as quoted data with the caution flag', () => {
    expect(notesForModel([note({ text: 'dawai band karo' }), note({ id: 'v', audio_path: 'x' })])).toEqual([
      { from: 'Rohit', text: 'dawai band karo', caution: true },
      { from: 'Rohit', text: '(a voice note)', caution: true },
    ]);
  });
});
