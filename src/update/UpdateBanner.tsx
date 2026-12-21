import { useEffect, useState } from 'react';
import { Linking } from 'react-native';

import { APK_URL } from '@/backend/config';
import { Body, Button, Card } from '@/ui/components';
import { space } from '@/ui/tokens';
import { newerRelease } from './check';

/**
 * A calm note when a newer Android app is out, with the install link. Shows nothing
 * on the web, on an up-to-date phone, or offline. `parent` gives the larger, Hindi-first
 * version for the parent's home screen.
 */
export function UpdateBanner({ mode = 'family' }: { mode?: 'family' | 'parent' }) {
  const [tag, setTag] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void newerRelease().then((t) => live && setTag(t));
    return () => {
      live = false;
    };
  }, []);

  if (!tag) return null;
  const install = () => void Linking.openURL(APK_URL);

  if (mode === 'parent') {
    return (
      <Card tone="peacock" style={{ gap: space.sm }}>
        <Body mode="parent">नया ऐप आया है · A new version of the app is ready</Body>
        <Button mode="parent" variant="secondary" label="नया ऐप लें · Get the update" onPress={install} />
      </Card>
    );
  }
  return (
    <Card tone="peacock" style={{ gap: space.sm }}>
      <Body>{`A newer HaalChaal app is ready (${tag}). It downloads the app; open the file to install it over this one. Your settings stay.`}</Body>
      <Button variant="secondary" label="Download the update" onPress={install} />
    </Card>
  );
}
