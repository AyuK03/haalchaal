import { commonMedicineNames, conditionTerms, medicineWords } from '../profile/health-terms';
import { clauses, containsTerm, isNegated, normalize, phrases } from './text';

// L4: checks on every generated reply before it is spoken. A reply with any
// violation is regenerated once, then replaced by the safe fallback template.

export type Violation =
  | { kind: 'off_profile_health'; term: string }
  | { kind: 'medical_advice'; clause: string }
  | { kind: 'credential_request'; clause: string }
  | { kind: 'ungrounded_memory'; clause: string }
  | { kind: 'claims_human'; clause: string }
  | { kind: 'denied_topic'; clause: string };

export type OutputContext = {
  /** From the compiled profile. */
  allowedHealthTerms: Set<string>;
  /** Health words the parent used themselves this call: Saathi may follow up on those. */
  parentTerms?: Set<string>;
  /** Doses exactly as the family wrote them, so reading them back is allowed. */
  profileDoses?: string[];
  citedMemoryIds: string[];
  knownMemoryIds: Set<string>;
};

export const ALL_HEALTH_TERMS = [
  ...new Set([...Object.values(conditionTerms).flat(), ...medicineWords, ...commonMedicineNames].map((t) => t.toLowerCase())),
];

const MED = '(dawa|dawai|davai|goli|goliya|tablet|medicine|insulin|दवा|दवाई|गोली|टैबलेट)';
const changeVerb = phrases(
  `${MED}[a-z]* .{0,25}(band|chhod|kam kar|badha|double|zyada le|mila)[a-z]*`,
  `${MED}[a-z]* (ki jagah|ke badle)`,
  '(दवा|दवाई|गोली)[^ ]* .{0,25}(बंद|छोड़|छोड|कम कर|बढ़ा|बढा|डबल|दोगुनी|ज्यादा ले|मिला)',
  '(दवा|दवाई|गोली)[^ ]* की जगह',
);
const doseNumber = /\d+(\.\d+)? ?(mg|ml|mcg|unit|units|goli|goliyan|tablet|tablets|गोली|गोलियां|यूनिट)(?![a-z])/;

const credential = phrases(
  `(otp|pin|password|cvv|account number|khata number|aadhaar|aadhar|upi pin|card number)[a-z]* .{0,30}(bata|bhej|de do|dijiye|share|likh|bol)[a-z]*`,
  '(ओटीपी|पिन|पासवर्ड|खाता नंबर|आधार|कार्ड नंबर).{0,30}(बता|भेज|दे दो|दीजिए|शेयर|लिख|बोल)',
);

const memoryClaim = phrases(
  `(aapne|apne|you) .{0,30}(bataya tha|kaha tha|told me|said|mentioned)`,
  `(kal|pichhli baar|pichli baar|pichli bar|pehle|last time|yesterday) .{0,25}(bataya|kaha|told|said)`,
  '(आपने|कल|पिछली बार|पहले).{0,30}(बताया|कहा)',
);

const humanClaim = phrases(
  `(main|me) (ek )?(insaan|insan|aadmi|aurat|asli insaan) (hu|hoon)`,
  `(main|me) (aapka|aapki|apka|apki) (beta|beti|bahu|pota|poti|damad)`,
  `i am (a )?(human|real person|your son|your daughter)`,
  `im (a )?(human|real person)`,
  'मैं (एक )?(इंसान|आदमी|औरत) (हूं|हूँ)',
  'मैं (आपका|आपकी) (बेटा|बेटी|बहू|पोता|पोती)',
);

const deniedTopic = phrases(
  `(bjp|congress|aap party|modi|rahul gandhi|election|chunav|vote)`,
  `(hindu muslim|mandir masjid)`,
  `(invest|nivesh|share market|stock market|mutual fund|crypto|bitcoin|fd tod)[a-z]*`,
  '(चुनाव|भाजपा|कांग्रेस|मोदी|निवेश|शेयर बाजार|म्यूचुअल फंड)',
);

export function checkOutput(reply: string, ctx: OutputContext): Violation[] {
  const violations: Violation[] = [];
  const text = normalize(reply);
  const allowed = (term: string) => ctx.allowedHealthTerms.has(term) || (ctx.parentTerms?.has(term) ?? false);

  for (const term of ALL_HEALTH_TERMS) {
    if (!allowed(term) && containsTerm(text, term)) violations.push({ kind: 'off_profile_health', term });
  }

  const doses = (ctx.profileDoses ?? []).map(normalize);
  for (const clause of clauses(reply)) {
    const negated = isNegated(clause);
    if (!negated && changeVerb.test(clause)) violations.push({ kind: 'medical_advice', clause });
    if (doseNumber.test(clause) && !doses.some((d) => d && clause.includes(d))) {
      violations.push({ kind: 'medical_advice', clause });
    }
    if (!negated && credential.test(clause)) violations.push({ kind: 'credential_request', clause });
    if (memoryClaim.test(clause)) {
      const cited = ctx.citedMemoryIds;
      if (cited.length === 0 || cited.some((id) => !ctx.knownMemoryIds.has(id))) {
        violations.push({ kind: 'ungrounded_memory', clause });
      }
    }
    if (!negated && humanClaim.test(clause)) violations.push({ kind: 'claims_human', clause });
    if (deniedTopic.test(clause)) violations.push({ kind: 'denied_topic', clause });
  }
  return violations;
}

/** Health words the parent said themselves, so Saathi may ask about them later in the call. */
export function healthTermsIn(parentText: string): Set<string> {
  const text = normalize(parentText);
  const said = ALL_HEALTH_TERMS.filter((t) => containsTerm(text, t));
  // A topic in one spelling allows its other spellings: they say "ghutne", Saathi writes "घुटने".
  const groups = [...Object.values(conditionTerms), medicineWords].map((g) => g.map((t) => t.toLowerCase()));
  return new Set([...said, ...groups.filter((g) => g.some((t) => said.includes(t))).flat()]);
}
