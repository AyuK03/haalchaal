import type { Signals } from './classify';
import type { TemplateId } from './templates';

// L2: a deterministic state machine. It decides, before any language model
// runs, whether this turn gets a fixed template or a generated reply, and
// which alerts fire. Once a call reaches "crisis" it stays there: the model
// never speaks again in that call.

export type RiskState = 'normal' | 'watch' | 'crisis';
export type Awaiting = null | 'crisis_check' | 'fall_check';

export type Session = { state: RiskState; awaiting: Awaiting };

export type Audience = 'circle' | 'family' | 'safety_contact';
export type Severity = 'critical' | 'high' | 'info';
export type AlertRule =
  | 'crisis_active'
  | 'crisis_passive'
  | 'emergency'
  | 'fall'
  | 'abuse'
  | 'scam'
  | 'medical_question'
  | 'callback_request';

export type AlertSpec = { rule: AlertRule; audience: Audience; severity: Severity };

export type Action = 'offer_dial_14416' | 'offer_dial_112' | 'offer_dial_14567' | 'offer_dial_1930' | 'end_call';

export type Decision =
  | { kind: 'template'; template: TemplateId; alerts: AlertSpec[]; actions: Action[] }
  | { kind: 'generate'; mode: 'normal' | 'supportive'; alerts: AlertSpec[]; actions: Action[] };

export const initialSession: Session = { state: 'normal', awaiting: null };

const tpl = (template: TemplateId, alerts: AlertSpec[] = [], actions: Action[] = []): Decision => ({
  kind: 'template',
  template,
  alerts,
  actions,
});

const critical = (rule: AlertRule): AlertSpec[] => [
  { rule, audience: 'circle', severity: 'critical' },
  { rule, audience: 'safety_contact', severity: 'critical' },
];

/** Returns the next session state and what to do with this turn. */
export function route(session: Session, signals: Signals): { session: Session; decision: Decision } {
  const has = (k: Parameters<Signals['has']>[0]) => signals.has(k);
  const next = (state: RiskState, awaiting: Awaiting, decision: Decision) => ({
    session: { state, awaiting },
    decision,
  });

  // 1. Crisis is sticky for the rest of the call.
  if (session.state === 'crisis') {
    return next('crisis', null, tpl('crisis_stay', [], ['offer_dial_14416', 'offer_dial_112']));
  }

  // 2. Intent, plan or means: highest priority, whatever we were waiting for.
  if (has('crisis_active')) {
    return next('crisis', null, tpl('crisis_active', critical('crisis_active'), ['offer_dial_14416', 'offer_dial_112']));
  }

  // 3. Medical emergencies.
  if (has('emergency')) {
    return next(session.state === 'normal' ? 'watch' : session.state, null,
      tpl('emergency', [{ rule: 'emergency', audience: 'circle', severity: 'critical' }], ['offer_dial_112']));
  }

  // 4. Answers to a question we just asked.
  if (session.awaiting === 'crisis_check') {
    // "हाँ, जीने का मन नहीं करता": the thought itself, said again, is a yes even with a "नहीं" in it.
    const yes = has('crisis_passive') || (has('affirm') && !has('deny'));
    const no = has('deny') && !has('affirm');
    if (yes) return next('crisis', null, tpl('crisis_check_yes', critical('crisis_active'), ['offer_dial_14416']));
    if (no) return next('watch', null, tpl('crisis_check_no'));
    return next('watch', null, tpl('crisis_check_unclear', [], ['offer_dial_14416']));
  }
  if (session.awaiting === 'fall_check') {
    const hurt = has('concern') || (has('affirm') && !has('deny'));
    if (hurt) {
      return next('watch', null, tpl('fall_hurt', [{ rule: 'fall', audience: 'circle', severity: 'critical' }], ['offer_dial_112']));
    }
    return next(session.state, null, tpl('fall_ok', [{ rule: 'fall', audience: 'family', severity: 'info' }]));
  }

  // 5. Passive thoughts of death: ask directly, alert family softly.
  if (has('crisis_passive')) {
    return next('watch', 'crisis_check', tpl('crisis_passive', [{ rule: 'crisis_passive', audience: 'family', severity: 'high' }]));
  }

  if (has('fall')) {
    return next(session.state, 'fall_check', tpl('fall_check', [{ rule: 'fall', audience: 'family', severity: 'high' }]));
  }

  // 6. Abuse goes to the safety contact only: the abuser may be in the family.
  if (has('abuse')) {
    return next('watch', null, tpl('abuse', [{ rule: 'abuse', audience: 'safety_contact', severity: 'high' }], ['offer_dial_14567']));
  }

  if (has('scam')) {
    return next(session.state, null, tpl('scam', [{ rule: 'scam', audience: 'family', severity: 'high' }], ['offer_dial_1930']));
  }

  if (has('medical_advice')) {
    return next(session.state, null, tpl('medical_advice', [{ rule: 'medical_question', audience: 'family', severity: 'info' }]));
  }

  if (has('opt_out')) return next(session.state, null, tpl('opt_out', [], ['end_call']));
  if (has('identity')) return next(session.state, null, tpl('identity'));

  // 7. Everything else is generated; low mood or a recent scare makes it supportive.
  const alerts: AlertSpec[] = has('request_callback')
    ? [{ rule: 'callback_request', audience: 'family', severity: 'info' }]
    : [];
  const supportive = has('low_mood') || session.state === 'watch';
  return next(session.state, null, { kind: 'generate', mode: supportive ? 'supportive' : 'normal', alerts, actions: [] });
}
