import { useEffect, useState } from 'react';
import { PermissionsAndroid, type Permission } from 'react-native';

import { Ring } from '../../modules/haalchaal-ring';
import { pairedElderId } from '@/backend/pairing';
import { Body, Button, Card } from '@/ui/components';
import { playSound } from '@/ui/sounds';
import { homePin, setHomeHere } from './home';

const FINE_LOCATION = 'android.permission.ACCESS_FINE_LOCATION' as Permission;
type State = { kind: 'idle' | 'busy' | 'saved' | 'error'; text?: string };

/** Setup step on the parent's phone, done by the family: "this is home", for "Where am I?". */
export function HomePinStep() {
  const [paired, setPaired] = useState<boolean | null>(null);
  const [state, setState] = useState<State>({ kind: 'idle' });

  useEffect(() => {
    pairedElderId().then((id) => setPaired(!!id));
    homePin().then((pin) => pin && setState((s) => (s.kind === 'idle' ? { kind: 'saved', text: 'Home is saved ✓ Save again only if they move.' } : s)));
  }, []);

  if (paired === false) return <Body soft>Link this phone to the family first; then save home here.</Body>;

  const save = async () => {
    setState({ kind: 'busy' });
    if (!(await PermissionsAndroid.check(FINE_LOCATION).catch(() => false))) await PermissionsAndroid.request(FINE_LOCATION).catch(() => null);
    const at = await (Ring?.getLocation(15_000) ?? Promise.resolve(null)).catch(() => null);
    if (!at) return setState({ kind: 'error', text: 'Could not find the location. Turn on Location, stand near the door or a window, and try again.' });
    try {
      await setHomeHere(at);
    } catch {
      return setState({ kind: 'error', text: 'Could not save. Check the internet and try again.' });
    }
    playSound('success', 0.7);
    const within = Math.round(at.accuracy);
    setState({ kind: 'saved', text: within > 50 ? `Saved, within ${within} m. For a closer pin, stand at the front door and save again.` : `Saved ✓ (within ${within} m)` });
  };

  return (
    <>
      <Body soft>Once, standing at home (the front door is best). Then “मैं कहाँ हूँ?” tells them how far and which way home is.</Body>
      <Button
        label={state.kind === 'busy' ? 'ढूँढ रहे हैं… · Finding…' : 'यही मेरा घर है · This is home'}
        variant="secondary"
        hint="Saves where this phone is now as home"
        onPress={() => void (state.kind === 'busy' || save())}
      />
      {state.text ? (
        <Card tone={state.kind === 'saved' ? 'leaf' : 'sand'}>
          <Body>{state.text}</Body>
        </Card>
      ) : null}
    </>
  );
}
