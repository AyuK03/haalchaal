import { Linking } from 'react-native';

import { Ring } from '../../modules/haalchaal-ring';
import { pairedName } from '../backend/pairing';
import { cachedCareProfile } from '../backend/profile';
import type { EmergencyContact } from '../profile/schema';
import { raiseHelp } from '../sync/device';
import { helpDetail, helpPlan, helpReport, helpSms, smsComposer, type Place } from './plan';

export type HelpOutcome = {
  others: EmergencyContact[];
  composer: string | null; // set when the SMS could not go by itself
  dialed: boolean;
  lines: string[];
};

const LOCATION_WAIT_MS = 3_000;

/** Calls straight away when the phone allows it, otherwise opens the dialer with the number. */
export function callNow(phone: string) {
  let dialed = false;
  try {
    dialed = !!Ring?.callNumber(phone);
  } catch {
    // fall back to the dialer
  }
  if (!dialed) Linking.openURL(`tel:${phone}`).catch(() => {});
  return dialed;
}

/**
 * After the countdown: the family's app gets a critical alert (and, through it,
 * email), every emergency contact gets an SMS from this phone, and the first
 * contact is called. `place` was asked for when the countdown began.
 */
export async function sendHelp(place: Promise<Place | null>): Promise<HelpOutcome> {
  const profile = await cachedCareProfile();
  const contacts = profile?.emergencyContacts ?? [];
  const name = profile?.elder.name ?? (await pairedName()) ?? 'Your parent';
  const where = await Promise.race([place.catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), LOCATION_WAIT_MS))]);
  const plan = helpPlan(contacts);
  const text = helpSms(name, new Date(), where);

  const familyTold = await raiseHelp(helpDetail(where)).catch(() => false);
  let smsSent = 0;
  if (plan.smsTo.length) {
    try {
      smsSent = Ring?.sendSms(plan.smsTo, text) ?? 0;
    } catch {
      // no SMS permission: the parent gets a button for the SMS app instead
    }
  }
  const dialed = plan.callFirst ? callNow(plan.callFirst.phone) : false;

  return {
    others: plan.others,
    composer: plan.smsTo.length && !smsSent ? smsComposer(plan.smsTo, text) : null,
    dialed,
    lines: helpReport({ called: plan.callFirst, dialed, smsSent, familyTold, contacts: contacts.length }),
  };
}
