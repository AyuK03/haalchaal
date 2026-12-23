import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Platform, Share, StyleSheet, Switch, Text, View } from 'react-native';

import { APK_URL } from '@/backend/config';
import { resetThisPhone } from '@/backend/pairing';
import {
  changeRole,
  confirms,
  createInvite,
  deleteElder,
  deleteMyAccount,
  exportElder,
  loadCircle,
  removeMember,
  ROLE_HELP,
  ROLE_LABEL,
  type Circle,
  type Role,
} from '@/circle/circle';
import { familyConsentLine } from '@/trust/consent';
import { BackLink, Body, Button, Card, Chips, Field, Label, Screen, Title } from '@/ui/components';
import { setMusicOn, useMusic } from '@/ui/music';
import { density, fonts, palette, space } from '@/ui/tokens';

const F = density.family;
const INVITABLE: Exclude<Role, 'admin'>[] = ['member', 'safety_contact', 'neighbour'];
const SITE = 'https://ayuk03.github.io/haalchaal/family/join';

type Danger = null | 'elder' | 'account';

/** Shares text on a phone; on the web, copies it (or downloads a file). */
async function shareText(title: string, message: string, file?: string) {
  if (Platform.OS !== 'web') return void (await Share.share({ title, message }));
  if (file) {
    const url = URL.createObjectURL(new Blob([message], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = file;
    a.click();
    URL.revokeObjectURL(url);
    return;
  }
  await navigator.clipboard?.writeText(message).catch(() => {});
}

/** Background music on this device (it plays quietly under every screen; off here turns it off everywhere on this device). */
function MusicRow() {
  const { on } = useMusic();
  return (
    <Card style={styles.musicRow}>
      <Text style={[styles.name, { flex: 1 }]}>Background music</Text>
      <Switch value={on} onValueChange={setMusicOn} accessibilityLabel="Background music" trackColor={{ true: palette.leaf, false: palette.control }} />
    </Card>
  );
}

export default function FamilySettings() {
  const [circle, setCircle] = useState<Circle | null | undefined>(undefined);
  const [inviteRole, setInviteRole] = useState<Exclude<Role, 'admin'>>('member');
  const [invite, setInvite] = useState<string | null>(null);
  const [danger, setDanger] = useState<Danger>(null);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(() => {
    loadCircle()
      .then(setCircle)
      .catch(() => setCircle(null));
  }, []);
  useFocusEffect(load);

  const run = async (work: () => Promise<unknown>, done?: string) => {
    setBusy(true);
    setMessage(null);
    try {
      await work();
      if (done) setMessage(done);
      load();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const back = <BackLink label="Today" fallback="/family" />;
  if (circle === undefined) return <Screen>{back}</Screen>;
  if (circle === null) {
    return (
      <Screen>
        {back}
        <Title>Family settings</Title>

      <MusicRow />
        <Card style={{ gap: space.sm }}>
          <Body>Sign in to see your family circle.</Body>
          <Button label="Join with an invite code" variant="secondary" onPress={() => router.push('/family/join')} />
        </Card>
        <Button label="Privacy" variant="quiet" onPress={() => router.push('/privacy')} />
      </Screen>
    );
  }

  const admin = circle.myRole === 'admin';
  const who = circle.addressAs;
  const consent = familyConsentLine(who, circle.consentAt, circle.latestConsent);
  const inviteText = invite
    ? `Join our family on HaalChaal to look after ${who} together. Your role: ${ROLE_LABEL[inviteRole]}.\n\n1. Install the app: ${APK_URL} (Android), or open ${SITE} (iPhone or computer).\n2. Choose "Family", sign in with your email.\n3. Join a family with the code ${invite} (valid for 3 days, once).`
    : '';

  return (
    <Screen style={{ maxWidth: 820 }}>
      {back}
      <Title>Family settings</Title>

      <Card tone={consent.tone === 'given' ? 'leaf' : 'sand'} style={{ gap: space.xs }}>
        <Label>{`${who}'s consent`}</Label>
        <Body>{consent.text}</Body>
      </Card>

      {admin && !circle.members.some((m) => m.role === 'safety_contact') ? (
        <Card tone="sand" style={{ gap: space.xs }}>
          <Label>No safety contact yet</Label>
          <Body>{`If Saathi hears that someone is hurting or neglecting ${who}, the alert goes only to a safety contact, never to the rest of the family. Invite someone you both trust, outside the household.`}</Body>
        </Card>
      ) : null}

      <Card style={{ gap: space.sm }}>
        <Label style={{ color: palette.terracotta }}>Family circle</Label>
        {circle.members.map((m) => (
          <View key={m.userId} style={styles.member}>
            <Text style={styles.name}>{`${m.name || (m.me ? 'You' : 'A family member')}${m.me ? ' (you)' : ''}`}</Text>
            <Text style={styles.role}>{`${ROLE_LABEL[m.role]} · ${ROLE_HELP[m.role]}`}</Text>
            {admin && !m.me ? (
              <>
                <Chips
                  options={(Object.keys(ROLE_LABEL) as Role[]).map((r) => ({ value: r, label: ROLE_LABEL[r] }))}
                  value={[m.role]}
                  onChange={(r: Role) => void run(() => changeRole(circle.familyId, m.userId, r), 'Role changed.')}
                />
                <Button label="Remove from the circle" variant="quiet" onPress={() => void run(() => removeMember(circle.familyId, m.userId), 'Removed.')} />
              </>
            ) : null}
          </View>
        ))}

        {admin ? (
          <View style={{ gap: space.sm }}>
            <Label>Invite someone</Label>
            <Chips options={INVITABLE.map((r) => ({ value: r, label: ROLE_LABEL[r] }))} value={[inviteRole]} onChange={(r) => setInviteRole(r)} />
            <Body soft>{ROLE_HELP[inviteRole]}</Body>
            <Button label={busy ? 'Making a code…' : 'Make an invite code'} variant="secondary" disabled={busy} onPress={() => void run(async () => setInvite(await createInvite(circle.familyId, inviteRole)))} />
            {invite ? (
              <Card tone="peacock" style={{ gap: space.xs }}>
                <Text style={styles.code} accessibilityLabel={`Invite code ${invite.split('').join(' ')}`}>
                  {invite}
                </Text>
                <Body>Valid for 3 days, for one person.</Body>
                <Button label={Platform.OS === 'web' ? 'Copy the invitation' : 'Share the invitation'} onPress={() => void shareText('Join our family on HaalChaal', inviteText)} />
              </Card>
            ) : null}
          </View>
        ) : (
          <Body soft>Only a family admin can invite or remove people.</Body>
        )}
      </Card>

      <Card style={{ gap: space.sm }}>
        <Label style={{ color: palette.terracotta }}>Privacy and your data</Label>
        <Button label="Read the privacy policy" variant="quiet" onPress={() => router.push('/privacy')} />
        {admin ? (
          <Button
            label={`Download everything about ${who}`}
            variant="quiet"
            hint="A file with the profile, summaries, alerts and medicine records"
            onPress={() => void run(async () => shareText(`HaalChaal data for ${who}`, await exportElder(circle.elderId), 'haalchaal-data.json'), Platform.OS === 'web' ? 'Downloaded.' : undefined)}
          />
        ) : null}
        {admin ? <Button label={`Delete all of ${who}'s data`} variant="quiet" onPress={() => setDanger('elder')} /> : null}
        <Button label="Delete my account" variant="quiet" onPress={() => setDanger('account')} />
      </Card>

      {danger ? (
        <Card tone="danger" style={{ gap: space.sm }}>
          <Body>
            {danger === 'elder'
              ? `This deletes everything about ${who}: the care profile, every call summary, alert, medicine record and note, and the voice notes. ${who}'s phone is unlinked. This cannot be undone.`
              : `This deletes your sign-in and the notes you sent.${admin && circle.members.filter((m) => m.role === 'admin').length === 1 ? ` You are the only admin, so the family and everything about ${who} is deleted too.` : ''} This cannot be undone.`}
          </Body>
          {danger === 'elder' ? <Field label={`Type “${who}” to confirm`} value={typed} onChangeText={setTyped} autoCapitalize="none" /> : null}
          <Button
            label={busy ? 'Deleting…' : 'Delete for good'}
            variant="dark"
            disabled={busy || (danger === 'elder' && !confirms(typed, who))}
            onPress={() =>
              void run(async () => {
                if (danger === 'elder') await deleteElder(circle.elderId);
                else {
                  await deleteMyAccount();
                  await resetThisPhone();
                }
                router.replace('/');
              })
            }
          />
          <Button
            label="Keep it"
            variant="quiet"
            onPress={() => {
              setDanger(null);
              setTyped('');
            }}
          />
        </Card>
      ) : null}

      {message ? <Body>{message}</Body> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  musicRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  member: { gap: space.xs, paddingTop: space.sm, borderTopWidth: 1, borderTopColor: palette.sandDeep },
  name: { fontFamily: fonts.semibold, fontSize: F.body, color: palette.ink },
  role: { fontFamily: fonts.medium, fontSize: F.caption, lineHeight: F.caption * 1.4, color: palette.inkSoft },
  code: { fontFamily: fonts.extrabold, fontSize: 34, letterSpacing: 4, color: palette.ink },
});
