// The email for an urgent alert. Plain TypeScript, so Jest tests it too. It holds
// only what the alert row holds (never call content): who, what kind, when, where.

export type ClaimedAlert = {
  rule: string;
  severity: string;
  detail: string | null;
  created_at: string;
  name: string;
  recipients: string[];
};

const WHAT: Record<string, string> = {
  help_button: 'pressed the Help button',
  emergency: 'mentioned a possible emergency (chest pain, breathlessness or similar) to Saathi',
  fall: 'mentioned a fall to Saathi',
  crisis_active: 'said something very worrying to Saathi about wanting to die',
  crisis_passive: 'sounded very low with Saathi and spoke of not wanting to live',
  abuse: 'said something to Saathi about being hurt or mistreated',
  scam: 'mentioned a call or message asking for money or an OTP',
  callback_request: 'asked Saathi for you to call',
  missed_calls: "didn't take Saathi's last two calls",
  phone_silent: "has not been heard from since before Saathi's call (the call may have been missed, or the phone may be off)",
};

/** The project's service key: the legacy JWT key, or the first new-style secret key. */
export function serviceKey(env: (name: string) => string | undefined): string | undefined {
  const legacy = env('SUPABASE_SERVICE_ROLE_KEY');
  if (legacy) return legacy;
  try {
    return Object.values(JSON.parse(env('SUPABASE_SECRET_KEYS') ?? '{}') as Record<string, string>)[0];
  } catch {
    return undefined;
  }
}

export function alertEmail(a: ClaimedAlert): { subject: string; text: string } {
  const what = WHAT[a.rule] ?? 'raised an alert in HaalChaal';
  const when = new Date(a.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });
  const urgent = a.severity === 'critical' || a.rule === 'help_button';
  return {
    subject: `${urgent ? 'URGENT: ' : ''}${a.name} ${what}`,
    text: [
      `${a.name} ${what}, at ${when} (India time).`,
      ...(a.detail ? [a.detail] : []),
      urgent ? `Please call ${a.name} now.` : `Please call ${a.name} when you can.`,
      '',
      'Open the HaalChaal app for more.',
      'You get this email because you are in their HaalChaal family circle or an emergency contact.',
    ].join('\n'),
  };
}
