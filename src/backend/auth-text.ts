// Pure helpers for the family sign-in screen (no network, so they are unit-tested).

const TYPOS: Record<string, string> = {
  'gmial.com': 'gmail.com',
  'gmal.com': 'gmail.com',
  'gmai.com': 'gmail.com',
  'gamil.com': 'gmail.com',
  'gnail.com': 'gmail.com',
  'gmail.co': 'gmail.com',
  'gmail.con': 'gmail.com',
  'gmail.cm': 'gmail.com',
  'yaho.com': 'yahoo.com',
  'yahoo.con': 'yahoo.com',
  'hotmial.com': 'hotmail.com',
  'outlok.com': 'outlook.com',
  'rediffmail.con': 'rediffmail.com',
  'redifmail.com': 'rediffmail.com',
};

/**
 * Catches what can be caught before sending. Whether a mailbox exists can't be known
 * in advance (mail servers only bounce later), so the screen also shows where the code went.
 */
export function checkEmail(raw: string): { ok: true; email: string } | { ok: false; message: string } {
  const email = raw.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(email))
    return {
      ok: false,
      message: 'That email address doesn’t look complete. Please check it.',
    };
  const domain = email.split('@')[1];
  if (TYPOS[domain])
    return {
      ok: false,
      message: `Did you mean ${email.split('@')[0]}@${TYPOS[domain]}? Please fix the spelling.`,
    };
  return { ok: true, email };
}

/** Plain-language text for the sign-in errors a family member can hit. */
export function friendlyAuthError(e: unknown): string {
  const code = (e as { code?: string })?.code ?? '';
  // Database errors are plain objects, not Error instances: read their message too.
  const message = (e as { message?: string })?.message ?? '';
  if (code === 'otp_expired' || /expired or is invalid/i.test(message))
    return 'That code didn’t work. Use the code from the newest email (each new code replaces the old one) and type all its digits.';
  if (/rate|only request this after/i.test(code + message)) return 'Please wait a minute before asking for another code.';
  if (code === 'email_address_invalid') return 'That email address can’t receive mail. Please check it.';
  if (/fetch|network/i.test(message)) return 'No internet connection. Please try again.';
  return message || 'Something went wrong. Please try again.';
}
