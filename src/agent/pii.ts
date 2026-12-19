import { escape } from '../safety/text';

// Before any text goes to a cloud model, names become placeholders ([P1]) and
// phone, Aadhaar, card and email numbers become [PHONE]/[ID]/[EMAIL]. One
// redactor is made per call, so a name gets the same token in the system
// prompt, the history and every turn. Names are restored in the reply;
// numbers never come back, so the model can't echo them.

const PATTERNS: [RegExp, string][] = [
  [/[\w.+-]+@[\w-]+\.[\w.]+/g, '[EMAIL]'],
  [/\b\d{4}[ -]?\d{4}[ -]?\d{4}[ -]?\d{4}\b/g, '[ID]'], // 16-digit card
  [/\b\d{4}[ -]?\d{4}[ -]?\d{4}\b/g, '[ID]'], // 12-digit Aadhaar
  [/(?:\+?91[ -]?)?\b[6-9]\d{4}[ -]?\d{5}\b/g, '[PHONE]'], // Indian mobile
  [/\b\d{4,6}\b(?=\s*(?:otp|pin))/gi, '[ID]'], // "1234 otp hai"
  [/((?:otp|pin|ओटीपी|पिन)\D{0,12})\d{4,6}\b/gi, '$1[ID]'], // "otp hai 1234"
];

export type Redactor = {
  redact: (text: string) => string;
  restore: (reply: string) => string;
};

export function makeRedactor(privateNames: string[]): Redactor {
  // Longest first, so "Sita Devi" is replaced before "Sita".
  const names = [...new Set(privateNames.map((n) => n.trim()).filter((n) => n.length >= 2))].sort(
    (a, b) => b.length - a.length,
  );
  const tokens = names.map((name, i) => ({
    name,
    token: `[P${i + 1}]`,
    re: new RegExp(`(?<![\\p{L}\\p{M}])${escape(name)}(?![\\p{L}\\p{M}])`, 'giu'),
  }));

  return {
    redact(text) {
      let out = text;
      for (const [re, to] of PATTERNS) out = out.replace(re, to);
      for (const { re, token } of tokens) out = out.replace(re, token);
      return out;
    },
    restore(reply) {
      let out = reply;
      for (const { name, token } of tokens) out = out.split(token).join(name);
      return out
        .replace(/\[(PHONE|ID|EMAIL)\]/g, '')
        .replace(/\[P\d+\]/g, '')
        .replace(/ {2,}/g, ' ')
        .trim();
    },
  };
}
