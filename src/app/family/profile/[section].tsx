import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Pressable, StyleSheet, Text, View } from 'react-native';

import { supabase } from '@/backend/client';
import { loadCareProfile, saveCareProfile, type ProfileDoc } from '@/family/profile';
import { conditionIds, conditionLabels, type ConditionId } from '@/profile/health-terms';
import type { CareProfile } from '@/profile/schema';
import { isSection, SECTIONS, type Section } from '@/profile/sections';
import { BackLink, Body, Button, Card, Chips, Field, Label, Screen, Title } from '@/ui/components';
import { playSound } from '@/ui/sounds';
import { PersonPhoto } from '@/people/PersonPhoto';
import { photoUrls, pickAndUploadPhoto } from '@/people/photos';
import { MAX_CALLS, tooClose } from '@/ring/schedule';
import { TimePicker } from '@/ui/TimePicker';
import { display } from '@/ui/time';
import { fonts, palette, space } from '@/ui/tokens';

type Edit = { p: CareProfile; set: (p: CareProfile) => void; elderId: string };

const CALL_PRESETS = ['09:00', '10:30', '12:00', '16:00', '18:00', '19:30'];
const LENGTHS = [3, 5, 8, 10, 15];
const MEDICINE_PRESETS = ['08:00', '09:00', '13:00', '14:00', '20:00', '21:00'];
const MAX = { medicines: 15, contacts: 5, routines: 8, interests: 10, people: 15, answers: 10, times: 6 };
const ASK_EXAMPLES = [
  { asks: 'Rahul kab aayega?', say: 'Rahul Holi par aayega, 14 March ko. Har Sunday phone karta hai.' },
  { asks: 'Maine khana khaya?', say: 'Dopahar ka khana Sunita didi 1 baje deti hain.' },
  { asks: 'Pension kab aayegi?', say: 'Pension har mahine ki 1 tareekh ko bank mein aa jaati hai. Rohit dekh leta hai.' },
];

/** Replace, remove or move item `i` of a list. */
const put = <T,>(xs: T[], i: number, x: T) => xs.map((y, j) => (j === i ? x : y));
const drop = <T,>(xs: T[], i: number) => xs.filter((_, j) => j !== i);
const move = <T,>(xs: T[], i: number, by: -1 | 1) => {
  const ys = [...xs];
  [ys[i], ys[i + by]] = [ys[i + by], ys[i]];
  return ys;
};

/** Small text actions under a list item. */
function ItemActions({ i, count, onMove, onRemove }: { i: number; count: number; onMove?: (by: -1 | 1) => void; onRemove: () => void }) {
  const action = (label: string, onPress: () => void, danger = false) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.action}>
      <Text style={[styles.actionText, danger && { color: palette.danger }]}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={styles.actions}>
      {onMove && i > 0 ? action('↑ Move up', () => onMove(-1)) : null}
      {onMove && i < count - 1 ? action('↓ Move down', () => onMove(1)) : null}
      {action('Remove', onRemove, true)}
    </View>
  );
}

function About({ p, set }: Edit) {
  const e = p.elder;
  const elder = (x: Partial<CareProfile['elder']>) => set({ ...p, elder: { ...e, ...x } });
  return (
    <>
      <Field label="Full name" value={e.name} onChangeText={(name) => elder({ name })} placeholder="Kamla Devi" />
      <Field label="What Saathi calls them" value={e.addressAs} onChangeText={(addressAs) => elder({ addressAs })} placeholder="Amma, Papa ji, Dadi" />
      <Label>Language for calls</Label>
      <Chips
        options={[
          { value: 'hi', label: 'Hindi' },
          { value: 'hinglish', label: 'Hinglish' },
          { value: 'en', label: 'English' },
        ]}
        value={[e.language]}
        onChange={(language) => elder({ language })}
      />
      <Label>Saathi speaks to them as</Label>
      <Chips
        options={[
          { value: 'female', label: 'A woman' },
          { value: 'male', label: 'A man' },
          { value: 'unspecified', label: 'Not set' },
        ]}
        value={[e.gender]}
        onChange={(gender) => elder({ gender })}
      />
      <Label>Hearing</Label>
      <Chips
        options={[
          { value: 'normal', label: 'Hears well' },
          { value: 'reduced', label: 'A little hard of hearing' },
          { value: 'low', label: 'Hard of hearing' },
        ]}
        value={[e.hearing]}
        onChange={(hearing) => elder({ hearing })}
      />
      <Body soft>Saathi speaks slower for reduced hearing.</Body>
      <Label>Memory games</Label>
      <Chips
        options={[
          { value: 'on', label: 'On' },
          { value: 'off', label: 'Off' },
        ]}
        value={[p.memoryGame ? 'on' : 'off']}
        onChange={(v) => set({ ...p, memoryGame: v === 'on' })}
      />
      <Body soft>On alternate days, Saathi either gives three everyday words to remember and asks for them near the end, or asks them to name as many fruits, vegetables or animals as they can. Gentle practice, never a test; you see the scores in Trends.</Body>
    </>
  );
}

function Medicines({ p, set }: Edit) {
  const meds = p.medicines;
  const med = (i: number, x: Partial<CareProfile['medicines'][number]>) => set({ ...p, medicines: put(meds, i, { ...meds[i], ...x }) });
  return (
    <>
      <Body soft>Each time rings on the parent’s phone as a reminder. Medicines at the same time ring together. The name and dose are shown and read out exactly as you write them.</Body>
      {meds.map((m, i) => (
        <Card key={i} style={{ gap: space.sm }}>
          <Label>{`Medicine ${i + 1}`}</Label>
          <Field label="Name" value={m.name} onChangeText={(name) => med(i, { name })} placeholder="Metformin 500mg" />
          <Field label="Dose, as written (optional)" value={m.dose ?? ''} onChangeText={(dose) => med(i, { dose })} placeholder="1 tablet after breakfast" />
          {m.times.map((t, k) => (
            <View key={k} style={{ gap: space.xs }}>
              <TimePicker title={`Time ${k + 1}`} value={t} presets={MEDICINE_PRESETS} onChange={(v) => med(i, { times: put(m.times, k, v) })} />
              <ItemActions i={k} count={m.times.length} onRemove={() => med(i, { times: drop(m.times, k) })} />
            </View>
          ))}
          {m.times.length < MAX.times ? (
            <Button label="+ Add a time" variant="quiet" onPress={() => med(i, { times: [...m.times, m.times.length ? '20:00' : '08:00'] })} />
          ) : null}
          <Label>For (optional)</Label>
          <Chips
            options={conditionIds.map((c) => ({ value: c, label: conditionLabels[c].en }))}
            value={m.forCondition ? [m.forCondition] : []}
            onChange={(c: ConditionId) => med(i, { forCondition: m.forCondition === c ? undefined : c })}
          />
          <ItemActions i={i} count={meds.length} onRemove={() => set({ ...p, medicines: drop(meds, i) })} />
        </Card>
      ))}
      {meds.length < MAX.medicines ? (
        <Button label="+ Add a medicine" variant="secondary" onPress={() => set({ ...p, medicines: [...meds, { name: '', times: ['08:00'] }] })} />
      ) : null}
    </>
  );
}

function Contacts({ p, set }: Edit) {
  const cs = p.emergencyContacts;
  const c = (i: number, x: Partial<CareProfile['emergencyContacts'][number]>) => set({ ...p, emergencyContacts: put(cs, i, { ...cs[i], ...x }) });
  return (
    <>
      <Card tone="peacock" style={{ gap: space.xs }}>
        <Body>When the parent presses Help, their phone texts everyone here and calls the first person straight away. Each also gets an email, if you add one.</Body>
        <Body>Put someone who lives nearby first: a neighbour can be at the door in minutes.</Body>
        <Body soft>Numbers need the country code: +91 for India, +44 for the UK.</Body>
      </Card>
      {cs.map((x, i) => (
        <Card key={i} style={{ gap: space.sm }}>
          <Label>{i === 0 ? '1 · Called first' : `${i + 1}`}</Label>
          <Field label="Name" value={x.name} onChangeText={(name) => c(i, { name })} placeholder="Rohit" />
          <Field label="Relation" value={x.relation} onChangeText={(relation) => c(i, { relation })} placeholder="beta, padosi" />
          <Field label="Phone with country code" value={x.phone} onChangeText={(phone) => c(i, { phone })} keyboardType="phone-pad" placeholder="+91 98123 45678" autoComplete="tel" />
          <Field label="Email (optional)" value={x.email ?? ''} onChangeText={(email) => c(i, { email })} keyboardType="email-address" autoCapitalize="none" placeholder="rohit@example.com" />
          <ItemActions i={i} count={cs.length} onMove={(by) => set({ ...p, emergencyContacts: move(cs, i, by) })} onRemove={() => set({ ...p, emergencyContacts: drop(cs, i) })} />
        </Card>
      ))}
      {cs.length < MAX.contacts ? (
        <Button label="+ Add a contact" variant="secondary" onPress={() => set({ ...p, emergencyContacts: [...cs, { name: '', relation: '', phone: '+91' }] })} />
      ) : null}
    </>
  );
}

function Routines({ p, set }: Edit) {
  const rs = p.routines;
  return (
    <>
      <Body soft>Things they do most days. Saathi asks about them and nudges them to go out.</Body>
      {rs.map((r, i) => (
        <Card key={i} style={{ gap: space.sm }}>
          <Field label="Routine" value={r.label} onChangeText={(label) => set({ ...p, routines: put(rs, i, { ...r, label }) })} placeholder="Evening walk, temple" />
          <Chips
            options={[
              { value: 'morning', label: 'Morning' },
              { value: 'afternoon', label: 'Afternoon' },
              { value: 'evening', label: 'Evening' },
              { value: 'any', label: 'Any time' },
            ]}
            value={[r.when]}
            onChange={(when) => set({ ...p, routines: put(rs, i, { ...r, when }) })}
          />
          <ItemActions i={i} count={rs.length} onRemove={() => set({ ...p, routines: drop(rs, i) })} />
        </Card>
      ))}
      {rs.length < MAX.routines ? <Button label="+ Add a routine" variant="secondary" onPress={() => set({ ...p, routines: [...rs, { label: '', when: 'any' }] })} /> : null}
    </>
  );
}

function Interests({ p, set }: Edit) {
  const xs = p.interests;
  return (
    <>
      <Body soft>What they enjoy talking about: songs, cricket, cooking, their hometown.</Body>
      {xs.map((x, i) => (
        <View key={i} style={{ gap: space.xs }}>
          <Field label={`Interest ${i + 1}`} value={x} onChangeText={(v) => set({ ...p, interests: put(xs, i, v) })} placeholder="Old Hindi songs" />
          <ItemActions i={i} count={xs.length} onRemove={() => set({ ...p, interests: drop(xs, i) })} />
        </View>
      ))}
      {xs.length < MAX.interests ? <Button label="+ Add an interest" variant="secondary" onPress={() => set({ ...p, interests: [...xs, ''] })} /> : null}
      <Field label="Hometown (optional)" value={p.hometown ?? ''} onChangeText={(hometown) => set({ ...p, hometown })} placeholder="Varanasi" />
    </>
  );
}

function PersonPhotoField({ x, elderId, onChange }: { x: CareProfile['people'][number]; elderId: string; onChange: (photoUri?: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [url, setUrl] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (x.photoUri) photoUrls([x.photoUri]).then((u) => setUrl(u[x.photoUri!])).catch(() => {});
  }, [x.photoUri]);
  const pick = async () => {
    setBusy(true);
    setError(null);
    try {
      const path = await pickAndUploadPhoto(elderId);
      // The old file stays until the parent's data is deleted: the profile may not be saved.
      if (path) onChange(path);
    } catch {
      setError('Could not add the photo. Check the connection and try again.');
    }
    setBusy(false);
  };
  return (
    <View style={styles.photoRow}>
      <PersonPhoto name={x.name || '?'} path={x.photoUri} url={url} size={72} />
      <View style={{ flex: 1, gap: space.xs }}>
        <Button label={busy ? 'Adding…' : x.photoUri ? 'Change photo' : '+ Add a photo'} variant="secondary" onPress={() => void (busy || pick())} />
        {x.photoUri ? (
          <Pressable accessibilityRole="button" onPress={() => onChange(undefined)} style={styles.action}>
            <Text style={[styles.actionText, { color: palette.danger }]}>Remove photo</Text>
          </Pressable>
        ) : null}
        {error ? <Body soft>{error}</Body> : null}
      </View>
    </View>
  );
}

function People({ p, set, elderId }: Edit) {
  const ps = p.people;
  const edit = (i: number, change: Partial<CareProfile['people'][number]>) => set({ ...p, people: put(ps, i, { ...ps[i], ...change }) });
  return (
    <>
      <Body soft>Family, neighbours, old friends. With a photo, they show on the parent’s phone under “अपने लोग”: a tap says who they are, for days when faces are hard to place.</Body>
      {ps.map((x, i) => (
        <Card key={i} style={{ gap: space.sm }}>
          <PersonPhotoField x={x} elderId={elderId} onChange={(photoUri) => edit(i, { photoUri })} />
          <Field label="Name" value={x.name} onChangeText={(name) => edit(i, { name })} placeholder="Rohit" />
          <Field label="Relation" value={x.relation} onChangeText={(relation) => edit(i, { relation })} placeholder="बेटा, पड़ोसी, पुरानी सहेली" />
          <Field label="One line about them, as Saathi should say it (optional)" value={x.about ?? ''} onChangeText={(about) => edit(i, { about })} placeholder="लंदन में रहता है, हर रविवार फ़ोन करता है" />
          <Field label="Phone with country code (optional)" value={x.phone ?? ''} onChangeText={(phone) => edit(i, { phone })} keyboardType="phone-pad" placeholder="+44 7700 900123" autoComplete="tel" />
          <ItemActions i={i} count={ps.length} onMove={(by) => set({ ...p, people: move(ps, i, by) })} onRemove={() => set({ ...p, people: drop(ps, i) })} />
        </Card>
      ))}
      {ps.length < MAX.people ? <Button label="+ Add a person" variant="secondary" onPress={() => set({ ...p, people: [...ps, { name: '', relation: '' }] })} /> : null}
    </>
  );
}

function Answers({ p, set }: Edit) {
  const xs = p.answers;
  const edit = (i: number, change: Partial<CareProfile['answers'][number]>) => set({ ...p, answers: put(xs, i, { ...xs[i], ...change }) });
  return (
    <>
      <Body soft>Memory loss brings some questions back many times a day. Write your answer once: Saathi gives it the same calm way every time, and never says “you asked already”.</Body>
      {xs.map((x, i) => (
        <Card key={i} style={{ gap: space.sm }}>
          <Field label="When they ask" value={x.asks} onChangeText={(asks) => edit(i, { asks })} placeholder="Rahul kab aayega?" />
          <Field label="Saathi answers" value={x.say} onChangeText={(say) => edit(i, { say })} placeholder="Rahul Holi par aayega, 14 March ko." multiline />
          <ItemActions i={i} count={xs.length} onRemove={() => set({ ...p, answers: drop(xs, i) })} />
        </Card>
      ))}
      {xs.length < MAX.answers ? <Button label="+ Add a question" variant="secondary" onPress={() => set({ ...p, answers: [...xs, { asks: '', say: '' }] })} /> : null}
      {!xs.length ? (
        <>
          <Label>Examples to start from</Label>
          {ASK_EXAMPLES.map((e) => (
            <Pressable key={e.asks} accessibilityRole="button" accessibilityHint="Adds this example to edit" onPress={() => set({ ...p, answers: [...xs, e] })} style={styles.example}>
              <Text style={styles.exampleAsk}>“{e.asks}”</Text>
              <Text style={styles.exampleSay}>{e.say}</Text>
            </Pressable>
          ))}
        </>
      ) : null}
    </>
  );
}

function Conditions({ p, set }: Edit) {
  return (
    <>
      <Body soft>Only what is relevant. With nothing ticked, Saathi asks no health questions at all.</Body>
      <Chips
        options={conditionIds.map((c) => ({ value: c, label: conditionLabels[c].en }))}
        value={p.conditions}
        onChange={(c) => set({ ...p, conditions: p.conditions.includes(c) ? p.conditions.filter((x) => x !== c) : [...p.conditions, c] })}
      />
    </>
  );
}

function Home({ p, set }: Edit) {
  const h = p.home ?? {};
  const home = (x: Partial<NonNullable<CareProfile['home']>>) => set({ ...p, home: { ...h, ...x } });
  const [pinAt, setPinAt] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    supabase
      .from('elders')
      .select('home_set_at')
      .limit(1)
      .maybeSingle()
      .then(
        ({ data }) => setPinAt(data?.home_set_at ?? null),
        () => setPinAt(null),
      );
  }, []);
  return (
    <>
      <Card tone="peacock" style={{ gap: space.xs }}>
        <Body>When your parent taps “मैं कहाँ हूँ?” (Where am I?), their phone says where they are, how far and which way home is, and the landmark below. It offers walking directions home and a call to the first emergency contact.</Body>
        <Body>You get an alert with the location. It is urgent when they are more than 1 km from home.</Body>
      </Card>
      <Card tone={pinAt ? 'leaf' : 'sand'} style={{ gap: space.xs }}>
        <Label>Home pin</Label>
        <Body>
          {pinAt === undefined
            ? 'Checking…'
            : pinAt
              ? `Saved from the parent’s phone on ${new Date(pinAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}.`
              : 'Not set yet. At the parent’s home, open the app on their phone, tap the next-call card, and tap “यही मेरा घर है · This is home”.'}
        </Body>
      </Card>
      <Field label="Landmark, finishing “आपका घर …”" value={h.landmark ?? ''} onChangeText={(landmark) => home({ landmark })} placeholder="हनुमान मंदिर के पास" />
      <Body soft>Saathi says “आपका घर हनुमान मंदिर के पास है”. Hindi words sound best.</Body>
      <Field label="Address (optional)" value={h.address ?? ''} onChangeText={(address) => home({ address })} placeholder="12, Gandhi Road, Hazratganj" />
    </>
  );
}

/** The daily call times and length. The parent's phone takes the new times the next time it wakes. */
function Calls({ p, set }: Edit) {
  const times = p.callTimes;
  const close = tooClose(times);
  const clock = (t: string) => `${display(t).clock} ${display(t).en}`;
  return (
    <>
      <Body soft>Saathi rings the parent&apos;s phone at these times, like a phone call. Pick times they are usually free and awake.</Body>
      {times.map((t, k) => (
        <Card key={k} style={{ gap: space.xs }}>
          <TimePicker title={`Call ${k + 1}`} value={t} presets={CALL_PRESETS} onChange={(v) => set({ ...p, callTimes: put(times, k, v) })} />
          {times.length > 1 ? <ItemActions i={k} count={times.length} onRemove={() => set({ ...p, callTimes: drop(times, k) })} /> : null}
        </Card>
      ))}
      {times.length < MAX_CALLS ? <Button label="+ Add a call" variant="quiet" onPress={() => set({ ...p, callTimes: [...times, times.includes('19:00') ? '16:00' : '19:00'] })} /> : null}
      {close ? (
        <Card tone="sand">
          <Body>{`${clock(close[0])} and ${clock(close[1])} are less than an hour apart. Space the calls out.`}</Body>
        </Card>
      ) : null}
      <Label>Call length</Label>
      <Chips options={LENGTHS.map((m) => ({ value: String(m), label: `${m} min` }))} value={[String(p.callMinutes)]} onChange={(v) => set({ ...p, callMinutes: Number(v) })} />
    </>
  );
}

const EDITORS: Record<Section, (e: Edit) => ReactNode> = {
  calls: Calls,
  about: About,
  medicines: Medicines,
  contacts: Contacts,
  routines: Routines,
  interests: Interests,
  people: People,
  answers: Answers,
  conditions: Conditions,
  home: Home,
};

/** One section of the care profile, checked as a whole before it is saved. */
export default function EditSection() {
  const { section } = useLocalSearchParams<{ section: string }>();
  const [doc, setDoc] = useState<ProfileDoc | null>(null);
  const [draft, setDraft] = useState<CareProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    loadCareProfile()
      .then((d) => {
        setDoc(d);
        setDraft(d?.profile ?? null);
      })
      .catch(() => setError('Could not load the profile. Check the connection and try again.'));
  }, []);

  if (!isSection(section)) return <Screen>{null}</Screen>;
  const Editor = EDITORS[section];

  const save = async () => {
    if (!doc || !draft) return;
    setBusy(true);
    setError(null);
    const r = await saveCareProfile(doc, draft).catch(() => ({ ok: false as const, error: 'Could not save. Check the connection and try again.' }));
    setBusy(false);
    if (!r.ok) return setError(r.error);
    playSound('success', 0.7);
    if (router.canGoBack()) router.back();
    else router.replace('/family/profile');
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <Screen>
        <BackLink label="Care profile" fallback="/family/profile" />
        <Title>{SECTIONS[section]}</Title>
        {draft && doc ? <Editor p={draft} set={setDraft} elderId={doc.elderId} /> : null}
        {error ? (
          <Card tone="danger">
            <Body>{error}</Body>
          </Card>
        ) : null}
        {doc?.canEdit ? (
          <Button label={busy ? 'Saving…' : 'Save'} onPress={() => void (busy || save())} />
        ) : doc ? (
          <Card tone="sand">
            <Body>Only a family admin can change the profile.</Body>
          </Card>
        ) : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: space.md },
  action: { minHeight: 44, justifyContent: 'center', paddingHorizontal: space.xs },
  actionText: { fontFamily: fonts.semibold, fontSize: 15, color: palette.peacock },
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  example: { borderWidth: 1, borderColor: palette.sandDeep, borderRadius: 14, padding: space.md, gap: 2 },
  exampleAsk: { fontFamily: fonts.semibold, fontSize: 16, color: palette.ink },
  exampleSay: { fontFamily: fonts.regular, fontSize: 15, color: palette.inkSoft },
});
