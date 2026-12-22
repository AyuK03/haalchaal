// The privacy policy: one source for the in-app screen (src/app/privacy.tsx) and
// docs/privacy.md (a test keeps the two identical). Plain words; honest about what
// is sent where. Change the date when the content changes.

export const PRIVACY_UPDATED = '22 December 2026';

/** Four lines for the parent, read on the privacy screen before the details. */
export const PRIVACY_HINDI = [
  'आपकी आवाज़ रिकॉर्ड करके रखी नहीं जाती।',
  'परिवार को बस हर बात का छोटा-सा हाल और ज़रूरी ख़बर दिखती है।',
  'आपकी जानकारी बेची नहीं जाती, विज्ञापन नहीं दिखते।',
  'परिवार कभी भी सारी जानकारी मिटा सकता है।',
];

export type PrivacySection = { heading: string; points: string[] };

export const PRIVACY_SECTIONS: PrivacySection[] = [
  {
    heading: 'Who we are',
    points: [
      'HaalChaal is a daily voice companion ("Saathi") for an older parent, and an app for their family. It is in a pilot. Contact for privacy questions and complaints: [grievance contact, to be filled in before launch].',
      'HaalChaal is a wellness and companionship service, not a medical device. In an emergency, call 112.',
    ],
  },
  {
    heading: 'What we keep',
    points: [
      'Family members: your email address (to sign in), your role in the family circle and the name you give.',
      'The care profile the family writes: the parent\'s name and how Saathi addresses them, language, hearing, and only what the family chooses to add (medicines and their times, conditions, routines, interests, important people, emergency contacts, a home landmark or address, daily call times).',
      'The parent\'s phone: its link to the family, its push token, time zone and call times (for the backup ring), and the home location if the family saves it from that phone.',
      'After each call: a short summary for the family (how the day went, mood, sleep, outings, people met, things they mentioned, minutes talked, and the scores of the optional memory games), and alerts when something needs the family.',
      'Medicine reminders: whether each reminder was taken, put off or missed.',
      'Help and "Where am I?": an alert with the location at that moment, sent to the family.',
      'Family notes: the text or voice note a family member sends, and when it was played.',
      'Stories: a question a family member sends, and the parent\'s spoken answer written out word for word. Saathi says who asked and that the answer goes to them before the parent answers; an answer given while a safety script runs is never kept.',
      'Family photos the family adds for "अपने लोग", shrunk to a small size and kept in a private store only the family and the parent\'s paired phone can open.',
      'The parent\'s yes or no to Saathi\'s calls, with the date.',
    ],
  },
  {
    heading: 'What we do not keep',
    points: [
      'Call audio is never recorded or stored. Each spoken turn is turned into text and the audio is discarded.',
      'Full conversations are not stored on our servers. The parent\'s own phone keeps a few short notes from earlier calls so Saathi can ask how they are; they never leave that phone except inside the next call\'s request to the language model.',
      'We do not sell data, show advertising, or use the parent\'s words to train AI models.',
    ],
  },
  {
    heading: 'Who processes data for us',
    points: [
      'Supabase (database and server functions, hosted in Singapore; moving to Mumbai before launch).',
      'Groq (speech-to-text and the language model that writes Saathi\'s replies). Names are replaced with placeholders before text is sent. Groq states that it does not use these inputs to train models.',
      'Google: Firebase Cloud Messaging for push alerts on Android phones, and the phone\'s own map service for place names in "Where am I?". Browsers\' own push services deliver web alerts.',
      'Email for urgent alerts is sent through the project\'s email account (SMTP).',
      'Emergency SMS and calls from the Help button go from the parent\'s own phone, through their mobile network.',
    ],
  },
  {
    heading: 'Who in the family sees what',
    points: [
      'Members of the parent\'s family circle see the summaries, alerts, medicine outcomes, trends, notes, stories and photos for that parent. A family admin invites members and chooses each person\'s role.',
      'An alert about the parent being hurt or mistreated goes only to the family\'s safety contact, not to everyone.',
      'Nobody outside the family circle can read a family\'s data; the database enforces this for every table.',
    ],
  },
  {
    heading: 'How long we keep it, and your rights',
    points: [
      'Data is kept until it is deleted. Under India\'s Digital Personal Data Protection Act, 2023, you can ask what we hold, correct it, and have it erased.',
      'Access: a family admin can download everything held about the parent (Family settings → Download everything).',
      'Correction: the family edits the care profile at any time.',
      'Erasure: a family admin can delete all of the parent\'s data; any family member can delete their own account; the parent can turn Saathi off, or erase and unlink their phone, from Saathi\'s settings on their phone.',
      'Consent: Saathi calls only after the parent says yes on their own phone, and the parent can withdraw it at any time. Medicine reminders set by the family keep ringing unless the family removes them or the phone is erased.',
      'Complaints: write to the contact above. If not resolved, you may approach the Data Protection Board of India.',
    ],
  },
  {
    heading: 'Changes',
    points: ['We will update this page and its date when anything changes. If what Saathi tells the parent changes, the parent is asked for consent again.'],
  },
];

/** The same policy as Markdown, for docs/privacy.md. */
export function privacyMarkdown(): string {
  const body = PRIVACY_SECTIONS.map((s) => `## ${s.heading}\n\n${s.points.map((p) => `- ${p}`).join('\n')}`).join('\n\n');
  const hindi = PRIVACY_HINDI.map((l) => `- ${l}`).join('\n');
  return `# HaalChaal privacy policy\n\nLast updated: ${PRIVACY_UPDATED}. The same text is shown in the app (Privacy).\n\n**In short (for the parent):**\n\n${hindi}\n\n${body}\n`;
}
