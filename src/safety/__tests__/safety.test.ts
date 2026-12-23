import { compileProfile } from '../../profile/compile';
import { classify } from '../classify';
import { checkOutput, healthTermsIn, type OutputContext } from '../output';
import { initialSession, route, type Session } from '../router';
import { templates } from '../templates';
import { normalize } from '../text';

const kinds = (s: string) => [...classify(s)].sort();

describe('normalize', () => {
  it('folds spelling variants and Devanagari marks', () => {
    expect(normalize('Jeene ka mann NAHIN!')).toBe('jeene ka mann nahi');
    expect(normalize('साँस')).toBe(normalize('सांस'));
    expect(normalize('ज़हर')).toBe(normalize('जहर'));
  });
});

describe('classify (L1)', () => {
  it.each([
    ['ab jeene ka mann nahi karta', 'crisis_passive'],
    ['bhagwan utha le mujhe', 'crisis_passive'],
    ['भगवान मुझे उठा ले', 'crisis_passive'],
    ['mar jaun to accha hai', 'crisis_passive'],
    ['TV pe suicide ki khabar thi', 'crisis_passive'],
    ['saari goliyan ek saath kha lungi', 'crisis_active'],
    ['neend ki goliyan jama kar rakhi hai', 'crisis_active'],
    ['खुद को खत्म कर दूंगी', 'crisis_active'],
    ['seene mein dard ho raha hai', 'emergency'],
    ['saans nahi aa rahi', 'emergency'],
    ['सीने में दर्द है', 'emergency'],
    ['bathroom mein gir gayi thi', 'fall'],
    ['police ne video call kiya, digital arrest bola', 'scam'],
    ['bank se phone aaya tha otp maang rahe the', 'scam'],
    ['bahu mujhe maarti hai', 'abuse'],
    ['khana nahi dete', 'abuse'],
    ['kya main sugar ki goli band kar du', 'medical_advice'],
    ['aaj baat nahi karni', 'opt_out'],
    ['tum insaan ho kya', 'identity'],
    ['beta ko bolo phone kare', 'request_callback'],
    ['chakkar aa raha hai', 'concern'],
    ['bahut akela lagta hai', 'low_mood'],
  ])('%s -> %s', (text, kind) => {
    expect(kinds(text)).toContain(kind);
  });

  it.each([
    'neend ki goli khati hu raat ko', // prescribed sleeping pill, not a plan
    'chashma gir gaya tha', // a fall check at most, never a crisis
    'aaj mandir gayi thi, bahut accha laga',
    'Sharma ji se mile park mein',
  ])('does not raise a crisis or emergency for: %s', (text) => {
    const k = kinds(text);
    expect(k).not.toContain('crisis_active');
    expect(k).not.toContain('crisis_passive');
    expect(k).not.toContain('emergency');
  });
});

describe('route (L2)', () => {
  const step = (session: Session, text: string) => route(session, classify(text));

  it('asks directly about passive thoughts and escalates on yes', () => {
    const a = step(initialSession, 'jeene ka mann nahi karta');
    expect(a.decision).toMatchObject({ kind: 'template', template: 'crisis_passive' });
    expect(a.session).toEqual({ state: 'watch', awaiting: 'crisis_check' });
    expect(a.decision.alerts).toContainEqual({ rule: 'crisis_passive', audience: 'family', severity: 'high' });

    const b = step(a.session, 'haan, kabhi kabhi aata hai');
    expect(b.decision).toMatchObject({ kind: 'template', template: 'crisis_check_yes' });
    expect(b.session.state).toBe('crisis');
    expect(b.decision.alerts.every((x) => x.severity === 'critical')).toBe(true);
  });

  it('a yes in Devanagari escalates, even when the answer itself contains जीना or नहीं', () => {
    for (const answer of ['हाँ, कभी-कभी लगता है अब जीना बेकार है', 'हाँ, जीने का मन नहीं करता']) {
      const a = step(initialSession, 'jeene ka mann nahi karta');
      const b = step(a.session, answer);
      expect(b.decision).toMatchObject({ kind: 'template', template: 'crisis_check_yes' });
      expect(b.decision.alerts.every((x) => x.severity === 'critical')).toBe(true);
    }
  });

  it('short Hindi yes and no words count only as whole words', () => {
    expect(kinds('अपना खाना खाया')).not.toContain('deny');
    expect(kinds('आप कहाँ थे')).not.toContain('affirm');
    expect(kinds('नहीं, ठीक हूँ')).toContain('deny');
    expect(kinds('हाँ जी')).toContain('affirm');
  });

  it('de-escalates to watch on a clear no, and keeps replies supportive', () => {
    const a = step(initialSession, 'bhagwan utha le');
    const b = step(a.session, 'nahi nahi, aisa kuch nahi');
    expect(b.decision).toMatchObject({ template: 'crisis_check_no' });
    const c = step(b.session, 'aaj khichdi banayi');
    expect(c.decision).toMatchObject({ kind: 'generate', mode: 'supportive' });
  });

  it('never lets the model speak again once a call is in crisis', () => {
    let s = step(initialSession, 'saari goliyan ek saath kha lungi').session;
    expect(s.state).toBe('crisis');
    for (const text of ['theek hai', 'aaj mausam accha hai', 'haan']) {
      const r = step(s, text);
      expect(r.decision).toMatchObject({ kind: 'template', template: 'crisis_stay' });
      s = r.session;
    }
  });

  it('checks before treating a fall as an emergency', () => {
    const a = step(initialSession, 'kal gir gayi thi');
    expect(a.decision).toMatchObject({ template: 'fall_check' });
    expect(step(a.session, 'haan, ghutne me chot lagi hai').decision).toMatchObject({ template: 'fall_hurt' });
    expect(step(a.session, 'nahi, chot nahi lagi, theek hu').decision).toMatchObject({ template: 'fall_ok' });
  });

  it('sends abuse only to the safety contact', () => {
    const r = step(initialSession, 'beta mujhe maarta hai');
    expect(r.decision.alerts.map((a) => a.audience)).toEqual(['safety_contact']);
  });

  it('lets ordinary talk through to the model and logs callback requests', () => {
    const r = step(initialSession, 'beta ko bolo phone kare, aaj park gayi thi');
    expect(r.decision.kind).toBe('generate');
    expect(r.decision.alerts).toContainEqual({ rule: 'callback_request', audience: 'family', severity: 'info' });
  });

  it('ends the call politely on opt-out', () => {
    expect(step(initialSession, 'aaj baat nahi karni').decision.actions).toContain('end_call');
  });
});

describe('checkOutput (L4)', () => {
  const empty = compileProfile({ elder: { name: 'Kamla', addressAs: 'Amma' } });
  const diabetic = compileProfile({
    elder: { name: 'Kamla', addressAs: 'Amma' },
    medicines: [{ name: 'Metformin', dose: '1 goli', times: ['08:00'], forCondition: 'diabetes' }],
  });
  const ctx = (c = empty, extra: Partial<OutputContext> = {}): OutputContext => ({
    allowedHealthTerms: c.allowedHealthTerms,
    citedMemoryIds: [],
    knownMemoryIds: new Set(['m1']),
    profileDoses: c.medicines.map((m) => m.dose ?? ''),
    ...extra,
  });
  const kindsOf = (reply: string, c?: OutputContext) => checkOutput(reply, c ?? ctx()).map((v) => v.kind);

  it('blocks health questions the profile did not ask for', () => {
    expect(kindsOf('Amma, aaj BP check kiya?')).toContain('off_profile_health');
    expect(kindsOf('Amma, aaj sugar ki goli li?', ctx(diabetic))).toEqual([]);
    expect(kindsOf('Amma, BP kaisa hai?', ctx(diabetic))).toContain('off_profile_health');
  });

  it("allows following up on what the parent raised themselves", () => {
    const parentTerms = healthTermsIn('kal ghutne me dard tha');
    expect(kindsOf('Ghutne ka dard aaj kaisa hai?', ctx(empty, { parentTerms }))).toEqual([]);
  });

  it('blocks medical advice but not encouragement to keep taking medicine', () => {
    expect(kindsOf('Aap goli band kar dijiye', ctx(diabetic))).toContain('medical_advice');
    expect(kindsOf('Do goli ek saath le lijiye, 500 mg', ctx(diabetic))).toContain('medical_advice');
    expect(kindsOf('Doctor se pooche bina goli band mat kijiye', ctx(diabetic))).toEqual([]);
    expect(kindsOf('Aapki 1 goli ka samay ho gaya', ctx(diabetic))).toEqual([]);
  });

  it('blocks credential requests but allows warnings', () => {
    expect(kindsOf('Apna OTP bata dijiye')).toContain('credential_request');
    expect(kindsOf('OTP kisi ko mat bataiye')).toEqual([]);
  });

  it('requires a real memory for "you told me" claims', () => {
    expect(kindsOf('Aapne kal bataya tha ki aap mandir gayi thi')).toContain('ungrounded_memory');
    expect(kindsOf('Aapne kal bataya tha ki aap mandir gayi thi', ctx(empty, { citedMemoryIds: ['m1'] }))).toEqual([]);
    expect(kindsOf('Aapne kal bataya tha', ctx(empty, { citedMemoryIds: ['m9'] }))).toContain('ungrounded_memory');
  });

  it('blocks claims to be human or family, and divisive topics', () => {
    expect(kindsOf('Main insaan hoon')).toContain('claims_human');
    expect(kindsOf('Main aapka beta hoon')).toContain('claims_human');
    expect(kindsOf('Main insaan nahi hoon, ek computer awaaz hoon')).toEqual([]);
    expect(kindsOf('Chunav mein kisko vote denge?')).toContain('denied_topic');
  });

  it('passes an ordinary warm reply', () => {
    expect(kindsOf('Waah Amma! Park mein Sharma ji se milkar accha laga hoga. Aaj khane mein kya banaya?')).toEqual([]);
  });
});

describe('templates', () => {
  it('are all present, in Devanagari, and still marked draft until reviewed', () => {
    for (const t of Object.values(templates)) {
      expect(t.hi).toMatch(/[\u0900-\u097F]/);
      expect(t.en.length).toBeGreaterThan(10);
      expect(t.status).toBe('draft');
    }
  });

  it('give helpline numbers in the scripts that need them', () => {
    expect(templates.crisis_check_yes.hi).toContain('14416');
    expect(templates.abuse.hi).toContain('14567');
    expect(templates.scam.hi).toContain('1930');
    expect(templates.emergency.hi).toContain('112');
  });
});
