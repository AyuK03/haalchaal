import type { EmergencyContact } from '../profile/schema';

// What the Help button sends, worked out without the phone, so it is tested.

export type Place = { lat: number; lng: number; accuracy: number };

export const mapsLink = (p: Place) => `https://maps.google.com/?q=${p.lat.toFixed(5)},${p.lng.toFixed(5)}`;

const clock = (at: Date) => `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;

/** The SMS from the parent's own phone. English, so it stays one short message on any phone. */
export function helpSms(name: string, at: Date, place: Place | null): string {
  const where = place ? ` Location: ${mapsLink(place)}` : '';
  return `HELP: ${name} pressed the Help button in the HaalChaal app at ${clock(at)}.${where} Please call now.`;
}

/** The family alert's detail: where the parent was, if the phone knew. */
export const helpDetail = (place: Place | null) => (place ? `Location (within ${Math.round(place.accuracy)} m): ${mapsLink(place)}` : null);

/** The first contact is called at once; the rest get big call buttons. */
export function helpPlan(contacts: EmergencyContact[]) {
  const [first, ...others] = contacts;
  return { callFirst: first ?? null, others, smsTo: contacts.map((c) => c.phone) };
}

/** The SMS app, opened with the help message to everyone: the parent taps Send (the app never texts by itself). */
export const smsComposer = (numbers: string[], text: string) => `sms:${numbers.join(';')}?body=${encodeURIComponent(text)}`;

/** What the parent hears and reads once help has gone out, in Hindi. */
export function helpReport(r: { called: EmergencyContact | null; dialed: boolean; familyTold: boolean; contacts: number }): string[] {
  if (!r.contacts) {
    return [
      'परिवार ने अभी कोई नंबर नहीं जोड़ा है।',
      ...(r.familyTold ? ['परिवार के ऐप पर ख़बर भेज दी है।'] : []),
      'ज़रूरत हो तो 112 दबाएँ।',
    ];
  }
  return [
    r.called ? `${r.called.name} को फ़ोन ${r.dialed ? 'लगा रहे हैं' : 'के लिए नंबर खोला है, हरा बटन दबाएँ'}।` : '',
    'सबको संदेश भेजने के लिए नीचे "संदेश भेजें" दबाएँ।',
    r.familyTold ? 'परिवार के ऐप पर ख़बर भेज दी है।' : '',
  ].filter(Boolean);
}
