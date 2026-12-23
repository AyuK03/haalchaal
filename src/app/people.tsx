import { router } from 'expo-router';
import * as Speech from 'expo-speech';
import { useEffect, useState } from 'react';

import { pairedElderId } from '@/backend/pairing';
import { cachedCareProfile } from '@/backend/profile';
import { HelpButton } from '@/help/HelpButton';
import { FaceGrid } from '@/people/FaceGrid';
import { photoUrls } from '@/people/photos';
import { SAMPLE_PEOPLE, type Person } from '@/people/who';
import type { CareProfile } from '@/profile/schema';
import { Body, Button, Screen, Title } from '@/ui/components';
import { density } from '@/ui/tokens';

const P = density.parent;

const leave = () => {
  Speech.stop();
  if (router.canGoBack()) router.back();
  else router.replace('/parent');
};

/** "अपने लोग": everyone the family added, when there are more than fit on the home screen. */
export default function People() {
  const [profile, setProfile] = useState<CareProfile | null>(null);
  const [people, setPeople] = useState<Person[] | null>(null);
  const [urls, setUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    void (async () => {
      const [p, elder] = await Promise.all([cachedCareProfile().catch(() => null), pairedElderId()]);
      setProfile(p);
      const list = elder ? (p?.people ?? []) : SAMPLE_PEOPLE;
      setPeople(list);
      const paths = list.map((x) => x.photoUri).filter((x): x is string => !!x);
      if (paths.length) setUrls(await photoUrls(paths).catch(() => ({})));
    })();
    return () => void Speech.stop();
  }, []);

  return (
    <Screen style={{ gap: P.gap }} footer={<HelpButton />}>
      <Title mode="parent">अपने लोग</Title>
      {people && !people.length ? (
        <Body mode="parent" soft>
          परिवार ने अभी किसी को नहीं जोड़ा है।
        </Body>
      ) : null}
      {people ? <FaceGrid people={people} urls={urls} profile={profile} /> : null}
      <Button mode="parent" variant="quiet" label="वापस" hint="Back" onPress={leave} />
    </Screen>
  );
}
