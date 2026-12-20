import { Redirect, router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { familyEmail, getRole, pairedElderId, setRole, type Role } from '@/backend/pairing';
import { Body, Button, Screen } from '@/ui/components';
import { density, fonts, palette, space } from '@/ui/tokens';

/** Where this phone should open: decided once, then the same every launch. */
async function startHref(): Promise<Href | 'choose'> {
  const role = await getRole();
  if (role === 'parent') return (await pairedElderId()) ? '/parent' : '/pair';
  if (role === 'family') return (await familyEmail()) ? '/family' : '/family/pair';
  return 'choose';
}

export default function Start() {
  const [start, setStart] = useState<Href | 'choose' | null>(null);

  useEffect(() => {
    startHref()
      .then(setStart)
      .catch(() => setStart('choose'));
  }, []);

  if (start === null) return <Screen>{null}</Screen>;
  if (start !== 'choose') return <Redirect href={start} />;

  const choose = async (role: Role, href: Href) => {
    await setRole(role);
    router.replace(href);
  };

  return (
    <Screen>
      <Text accessibilityRole="header" style={styles.brand}>
        हालचाल
      </Text>
      <Body soft>साथी रोज़ फ़ोन करके हालचाल पूछेगी, और परिवार को पास रखेगी।</Body>

      <Text style={styles.question}>यह फ़ोन कौन चलाएगा?</Text>
      <Text style={styles.questionEn}>Who will use this phone?</Text>

      <Button
        mode="parent"
        variant="answer"
        label="मैं — साथी मुझे फ़ोन करेगी"
        hint="For the parent. Links this phone to the family with a code, once."
        onPress={() => choose('parent', '/pair')}
      />
      <Button
        label="I'm family: son, daughter or relative"
        variant="secondary"
        hint="Sign in with your email to set up and follow your parent's day"
        onPress={() => choose('family', '/family/pair')}
        style={{ marginTop: space.sm }}
      />

      <Button label="Explore the demo" variant="quiet" onPress={() => router.push('/demo')} style={{ marginTop: space.lg }} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  brand: { fontFamily: fonts.extrabold, fontSize: 56, lineHeight: 72, color: palette.terracotta, marginTop: space.xl },
  question: { fontFamily: fonts.bold, fontSize: density.parent.title, color: palette.ink, marginTop: space.lg },
  questionEn: { fontFamily: fonts.medium, fontSize: density.family.lead, color: palette.inkSoft },
});
