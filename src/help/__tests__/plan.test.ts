import { helpDetail, helpPlan, helpReport, helpSms, smsComposer } from '../plan';

const son = { name: 'Rohit', relation: 'beta', phone: '+447700900123' };
const neighbour = { name: 'Mrs Verma', relation: 'padosi', phone: '+919812345678' };
const place = { lat: 26.846694, lng: 80.946166, accuracy: 18.4 };

describe('Help button', () => {
  it('says who, when and where in one SMS', () => {
    const text = helpSms('Kamla Devi', new Date(2026, 11, 21, 9, 5), place);
    expect(text).toBe('HELP: Kamla Devi pressed the Help button in the HaalChaal app at 09:05. Location: https://maps.google.com/?q=26.84669,80.94617 Please call now.');
    expect(helpSms('Kamla Devi', new Date(2026, 11, 21, 9, 5), null)).not.toContain('Location');
  });

  it('calls the first contact and offers the rest', () => {
    expect(helpPlan([neighbour, son])).toEqual({ callFirst: neighbour, others: [son], smsTo: ['+919812345678', '+447700900123'] });
    expect(helpPlan([])).toEqual({ callFirst: null, others: [], smsTo: [] });
  });

  it('puts the location in the family alert', () => {
    expect(helpDetail(place)).toBe('Location (within 18 m): https://maps.google.com/?q=26.84669,80.94617');
    expect(helpDetail(null)).toBeNull();
  });

  it('opens the SMS composer for everyone when the phone may not send', () => {
    expect(smsComposer(['+919812345678', '+447700900123'], 'HELP: a b')).toBe('sms:+919812345678;+447700900123?body=HELP%3A%20a%20b');
  });

  it('tells the parent in Hindi what was done', () => {
    expect(helpReport({ called: son, dialed: true, smsSent: 2, familyTold: true, contacts: 2 })).toEqual([
      'Rohit को फ़ोन लगा रहे हैं।',
      '2 लोगों को संदेश भेज दिया है।',
      'परिवार के ऐप पर ख़बर भेज दी है।',
    ]);
    expect(helpReport({ called: null, dialed: false, smsSent: 0, familyTold: true, contacts: 0 })[0]).toBe('परिवार ने अभी कोई नंबर नहीं जोड़ा है।');
  });
});
