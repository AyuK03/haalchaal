import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { familyEmail, setRole } from '@/backend/pairing';
import { redeemInvite, ROLE_HELP, ROLE_LABEL } from '@/circle/circle';
import { BackLink, Body, Button, Card, Field, Screen, Title } from '@/ui/components';
import { space } from '@/ui/tokens';

/** Joining a parent's family circle with the 8-letter code an admin shared. */
export default function JoinFamily() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      void familyEmail().then((e) => setSignedIn(!!e));
    }, []),
  );

  const join = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const joined = await redeemInvite(code, name);
      if (!joined) {
        setMessage('That code did not work. Check the letters, or ask for a new code: each works once, for 3 days.');
        return;
      }
      await setRole('family');
      setMessage(`Joined as ${ROLE_LABEL[joined.role]}. ${ROLE_HELP[joined.role]}`);
      setTimeout(() => router.replace('/family'), 1500);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not join. Check the connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <BackLink label="Back" fallback="/family" />
      <Title>Join a family</Title>
      {signedIn === false ? (
        <Card style={{ gap: space.sm }}>
          <Body>Sign in with your email first, then come back here with the code.</Body>
          <Button label="Sign in" onPress={() => router.push('/family/pair')} />
        </Card>
      ) : (
        <>
          <Body soft>Enter the 8-letter code a family admin sent you.</Body>
          <Field label="Invite code" value={code} onChangeText={(t) => setCode(t.toUpperCase())} autoCapitalize="characters" maxLength={9} placeholder="ABCD2345" />
          <Field label="Your name, as the family knows you" value={name} onChangeText={setName} maxLength={80} placeholder="Rohit" />
          <Button label={busy ? 'Joining…' : 'Join'} disabled={busy || code.replace(/[^A-Za-z0-9]/g, '').length !== 8} onPress={() => void join()} />
        </>
      )}
      {message ? <Body>{message}</Body> : null}
    </Screen>
  );
}
