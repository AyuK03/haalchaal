import { continuation, earlyStart, firstSentence, readHead, safeToSpeakEarly, sseReader, type EarlyContext } from '../stream';

const ctx: EarlyContext = { allowedHealthTerms: new Set(), parentTerms: new Set(), profileDoses: [], knownMemoryIds: new Set() };

const event = (content: string) => `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`;

describe('sseReader', () => {
  it('joins the pieces, across chunk boundaries, until [DONE]', () => {
    const r = sseReader();
    const wire = event('{"risk":') + ': keep-alive\n' + event('"none"}') + 'data: [DONE]\n\n';
    let text = '';
    for (let i = 0; i < wire.length; i += 7) text += r.push(wire.slice(i, i + 7));
    expect(text).toBe('{"risk":"none"}');
    expect(r.done).toBe(true);
  });

  it('skips events without text (reasoning, roles) and handles CRLF', () => {
    const r = sseReader();
    expect(r.push(`data: ${JSON.stringify({ choices: [{ delta: { reasoning: 'hmm' } }] })}\r\n` + event('नमस्ते').replace('\n\n', '\r\n'))).toBe('नमस्ते');
  });

  it('throws on a provider error event or a broken event', () => {
    expect(() => sseReader().push('data: {"error":{"message":"x"}}\n')).toThrow();
    expect(() => sseReader().push('data: {not json\n')).toThrow();
  });
});

describe('readHead', () => {
  it('reads risk and the reply as it arrives', () => {
    expect(readHead('')).toEqual({ replyDone: false });
    expect(readHead('{"risk": "no')).toEqual({ risk: undefined, reply: undefined, replyDone: false });
    expect(readHead('{"risk": "none", "reply": "अम्मा, आज')).toEqual({ risk: 'none', reply: 'अम्मा, आज', replyDone: false });
    expect(readHead('{"risk":"none","reply":"हाँ।","tools":[]}')).toEqual({ risk: 'none', reply: 'हाँ।', replyDone: true });
  });

  it('decodes escapes, and waits on a cut escape', () => {
    expect(readHead('{"risk":"none","reply":"उन्होंने कहा \\"चलो\\"\\n\\u0905')).toMatchObject({ reply: 'उन्होंने कहा "चलो"\nअ' });
    expect(readHead('{"risk":"none","reply":"ab\\u09')).toMatchObject({ reply: 'ab' });
    expect(readHead('{"risk":"none","reply":"ab\\')).toMatchObject({ reply: 'ab' });
  });

  it('allows prose or a code fence before the object', () => {
    expect(readHead('```json\n{"risk":"low_mood","reply":"जी')).toEqual({ risk: 'low_mood', reply: 'जी', replyDone: false });
  });

  it('never takes a "reply" from after another kind of value', () => {
    expect(readHead('{"risk":"none","tools":[{"reply":"x"}],"reply":"y"}')).toEqual({ risk: 'none', reply: undefined, replyDone: false });
  });
});

describe('firstSentence', () => {
  it('waits for a space after the end mark', () => {
    expect(firstSentence('अच्छा लगा।', false)).toBeNull();
    expect(firstSentence('अच्छा लगा। आज', false)).toBe('अच्छा लगा।');
    expect(firstSentence('क्या सच?! फिर', false)).toBe('क्या सच?!');
    expect(firstSentence('लगभग 1.5 घंटे', false)).toBeNull();
  });

  it('takes the whole reply once it is complete', () => {
    expect(firstSentence('अच्छा लगा।', true)).toBe('अच्छा लगा।');
    expect(firstSentence('  ', true)).toBeNull();
  });
});

describe('safeToSpeakEarly', () => {
  it('allows a plain sentence on an everyday turn', () => {
    expect(safeToSpeakEarly('none', 'वाह अम्मा, पार्क जाना तो बहुत अच्छा रहा।', ctx)).toBe(true);
    expect(safeToSpeakEarly('none', 'नहीं अम्मा, ये ग़लत है।', ctx)).toBe(false); // never "wrong" before the app knows a game is scoring
    expect(safeToSpeakEarly('low_mood', 'मैं समझ सकती हूँ, अम्मा।', ctx)).toBe(true);
  });

  it.each([
    ['a risk turn', 'fall', 'अरे, आप ठीक हैं?'],
    ['an unknown risk', undefined, 'अच्छा।'],
    ['a masculine Saathi', 'none', 'मैं समझ गया।'],
    ['Roman letters', 'none', 'Amma, aaj kaisa raha?'],
    ['a health topic not in the profile', 'none', 'अम्मा, आज इंसुलिन लिया?'],
    ['a memory claim (ids arrive later)', 'none', 'आपने कल बताया था कि आप मंदिर गईं।'],
    ['a claim to be human', 'none', 'मैं एक इंसान हूँ।'],
    ['medicine advice', 'none', 'दवा बंद कर दीजिए।'],
  ])('refuses %s', (_why, risk, sentence) => {
    expect(safeToSpeakEarly(risk, sentence, ctx)).toBe(false);
  });
});

describe('continuation', () => {
  it('says only the rest, never the early sentence again', () => {
    expect(continuation('अच्छा लगा।', 'अच्छा लगा। आज खाने में क्या बना?')).toBe('आज खाने में क्या बना?');
    expect(continuation('अच्छा लगा।', 'अच्छा लगा।')).toBe('');
    expect(continuation(null, ' पूरा जवाब। ')).toBe('पूरा जवाब।');
  });

  it('says the whole safe reply when the checked reply changed', () => {
    expect(continuation('अच्छा लगा।', 'माफ़ कीजिए, आज के दिन के बारे में बताइए?')).toBe('माफ़ कीजिए, आज के दिन के बारे में बताइए?');
  });
});

describe('earlyStart', () => {
  const pieces = (...parts: string[]) => async (_m: unknown, onText: (s: string) => void) => {
    let soFar = '';
    for (const p of parts) onText((soFar += p));
    return soFar;
  };
  const setup = (stream: Parameters<typeof earlyStart>[0]['stream'], extra: Partial<Parameters<typeof earlyStart>[0]> = {}) => {
    const said: string[] = [];
    const fallback = jest.fn(async () => 'FALLBACK');
    const e = earlyStart({ stream, fallback, restore: (t) => t.replace('[P1]', 'रोहित'), output: ctx, onEarly: (s) => said.push(s), ...extra });
    return { e, said, fallback };
  };

  it('speaks the first sentence once, with names restored, and returns the full text', async () => {
    const { e, said } = setup(pieces('{"risk":"none","reply":"वाह, [P1] आए', ' थे! अब', ' बताइए।","tools":[]}'));
    await expect(e.llm([])).resolves.toBe('{"risk":"none","reply":"वाह, [P1] आए थे! अब बताइए।","tools":[]}');
    expect(said).toEqual(['वाह, रोहित आए थे!']);
    expect(e.early()).toBe('वाह, रोहित आए थे!');
  });

  it('stays quiet when the first sentence fails a check', async () => {
    const { e, said } = setup(pieces('{"risk":"none","reply":"मैं समझ गया। ', 'अच्छा।"}'));
    await e.llm([]);
    expect(said).toEqual([]);
    expect(e.early()).toBeNull();
  });

  it('stays quiet on a risk turn', async () => {
    const { e, said } = setup(pieces('{"risk":"scam","reply":"अच्छा। ठीक है।"}'));
    await e.llm([]);
    expect(said).toEqual([]);
  });

  it('falls back to the normal request when the stream fails', async () => {
    const { e, fallback } = setup(async () => {
      throw new Error('cut');
    });
    await expect(e.llm([])).resolves.toBe('FALLBACK');
    expect(fallback).toHaveBeenCalledTimes(1);
  });

  it('does not retry a limit error', async () => {
    const limit = new Error('ai_budget');
    const { e, fallback } = setup(
      async () => {
        throw limit;
      },
      { final: (x) => x === limit },
    );
    await expect(e.llm([])).rejects.toBe(limit);
    expect(fallback).not.toHaveBeenCalled();
  });

  it('sends a repair request the normal way', async () => {
    const { e, fallback } = setup(pieces('{"risk":"none","reply":"x"}'));
    await e.llm([]);
    await expect(e.llm([])).resolves.toBe('FALLBACK');
    expect(fallback).toHaveBeenCalledTimes(1);
  });
});
