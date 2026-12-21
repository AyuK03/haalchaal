import { bearing, directionHi, directionsUrl, distanceHi, distanceM, placeText, shouldTell, whereAlert, whereAnswer } from '../place';

// Lucknow, Hazratganj, and points a known distance away.
const home = { lat: 26.85, lng: 80.95 };
const north = (m: number) => ({ lat: home.lat + m / 111_195, lng: home.lng, accuracy: 15 });

describe('distance and direction', () => {
  it('measures metres', () => {
    expect(distanceM(home, north(400))).toBeCloseTo(400, -1);
  });

  it('names the way home in plain words', () => {
    expect(directionHi(bearing(north(400), home))).toBe('दक्षिण');
    expect(directionHi(bearing(home, { lat: home.lat, lng: home.lng + 0.01 }))).toBe('पूर्व');
    expect(directionHi(359)).toBe('उत्तर');
    expect(directionHi(135)).toBe('दक्षिण-पूर्व');
  });

  it.each([
    [12, '50 मीटर'],
    [412, '400 मीटर'],
    [980, '1000 मीटर'],
    [1_100, '1 किलोमीटर'],
    [1_400, 'डेढ़ किलोमीटर'],
    [2_600, 'ढाई किलोमीटर'],
    [2_100, '2 किलोमीटर'],
    [7_300, '7 किलोमीटर'],
  ])('%i m is said as %s', (m, said) => {
    expect(distanceHi(m)).toBe(said);
  });
});

describe('placeText', () => {
  it('joins the parts it has, without repeats', () => {
    expect(placeText({ street: 'गांधी रोड', area: 'हज़रतगंज', city: 'लखनऊ' })).toBe('गांधी रोड, हज़रतगंज, लखनऊ');
    expect(placeText({ street: null, area: 'लखनऊ', city: 'लखनऊ' })).toBe('लखनऊ');
    expect(placeText({ street: ' ' })).toBeNull();
    expect(placeText(null)).toBeNull();
  });
});

describe('whereAnswer', () => {
  const name = { street: 'गांधी रोड', area: 'हज़रतगंज', city: 'लखनऊ' };

  it('says where they are, how far home is, which way, and the family\'s landmark', () => {
    const a = whereAnswer({ here: north(400), home, name, landmark: 'हनुमान मंदिर के पास' });
    expect(a.lines).toEqual([
      'घबराइए नहीं, मैं बताती हूँ।',
      'आप अभी गांधी रोड, हज़रतगंज, लखनऊ के पास हैं।',
      'आपका घर यहाँ से लगभग 400 मीटर दूर है, दक्षिण की ओर।',
      'आपका घर हनुमान मंदिर के पास है।',
      'नीचे बटन दबाकर घर का रास्ता देखिए, या परिवार को फ़ोन कीजिए।',
    ]);
    expect(a.atHome).toBe(false);
  });

  it('reassures them when they are already home', () => {
    const a = whereAnswer({ here: north(20), home, name, landmark: 'हनुमान मंदिर के पास' });
    expect(a.atHome).toBe(true);
    expect(a.lines.join(' ')).toContain('आप अपने घर पर ही हैं');
    expect(a.lines.join(' ')).not.toContain('हनुमान');
  });

  it('treats a rough fix near home as home', () => {
    expect(whereAnswer({ here: { ...north(90), accuracy: 120 }, home, name: null }).atHome).toBe(true);
  });

  it('offline: still distance and direction from GPS', () => {
    const a = whereAnswer({ here: north(1_400), home, name: null });
    expect(a.lines[1]).toBe('आपका घर यहाँ से लगभग डेढ़ किलोमीटर दूर है, दक्षिण की ओर।');
  });

  it('without a home pin: the place, the landmark and the address', () => {
    const a = whereAnswer({ here: north(400), home: null, name, landmark: 'हनुमान मंदिर के पास', address: '12, गांधी रोड' });
    expect(a.distance).toBeNull();
    expect(a.lines).toContain('घर का पता: 12, गांधी रोड');
  });

  it('without a location fix: says so calmly and offers help', () => {
    const a = whereAnswer({ here: null, home, name: null, landmark: 'हनुमान मंदिर के पास' });
    expect(a.lines[1]).toBe('अभी फ़ोन को आपकी जगह पता नहीं चल पा रही है।');
    expect(a.lines).toContain('आपका घर हनुमान मंदिर के पास है।');
  });
});

describe('the family\'s alert', () => {
  it('is information near home, with the map link', () => {
    expect(whereAlert(north(400), 412)).toEqual({ severity: 'info', detail: 'Pressed "Where am I?". About 400 m from home. Location (within 15 m): https://maps.google.com/?q=26.85360,80.95000' });
  });

  it('is urgent more than 1 km from home', () => {
    expect(whereAlert(north(2_000), 2_000)).toMatchObject({ severity: 'high', detail: expect.stringContaining('About 2.0 km from home.') });
  });

  it('says when the location is unknown', () => {
    expect(whereAlert(null, null)).toEqual({ severity: 'info', detail: 'Pressed "Where am I?". The phone could not find its location.' });
  });

  it('is sent once per 10 minutes, unless it became urgent', () => {
    const t = 1_000_000;
    expect(shouldTell(null, t, 'info')).toBe(true);
    expect(shouldTell({ at: t, severity: 'info' }, t + 60_000, 'info')).toBe(false);
    expect(shouldTell({ at: t, severity: 'info' }, t + 60_000, 'high')).toBe(true);
    expect(shouldTell({ at: t, severity: 'high' }, t + 60_000, 'high')).toBe(false);
    expect(shouldTell({ at: t, severity: 'high' }, t + 11 * 60_000, 'info')).toBe(true);
  });
});

it('walks home on Google Maps', () => {
  expect(directionsUrl(home)).toBe('https://www.google.com/maps/dir/?api=1&destination=26.850000,80.950000&travelmode=walking');
});
