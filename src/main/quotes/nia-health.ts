// New India: the health quote forms (QuoteNonCustomer.html) of twelve policies, for a saved
// health client. Built from the recording new-india-2026-11-04T09-24-53-914Z, in which every
// health product's form was opened from the dashboard (Product Selection, HEALTH, the policy's
// tile), its sections opened and its members added. Nothing was typed in it and no premium was
// worked out, so:
//   - dates of birth are typed as dd/mm/yyyy (the boxes are labelled so and are not read-only);
//   - the run fills and stops: it never presses Save & Calculate Premium (that saves a quote on
//     New India) or Continue. The advisor checks the form and presses it.
// What every form shares: the sections Policy Period, Basic Information and Member Information
// (links whose text ends with a count New India keeps up to date); the proposer's date of birth
// (#proposerDob); one "Add …" button per member, each adding one row numbered in the order added
// (#spouseDob; #childDob0 or #daughterDob0, …; #parentDob0, …; #parentInLawDob0, …).
// What differs is in FORMS below. What the client record cannot answer (threshold limits of
// top-ups, plans, zones, smoking, earning member, the terms box) is left to the advisor and listed.
import { ageOn, type ClientInput, type ClientMember } from '../../shared/contracts/client';
import {
  type NiaHealthPolicy,
  type NiaHealthRun,
  NIA_HEALTH_POLICY_NAMES,
  NIA_TOP_UP_THRESHOLDS,
} from '../../shared/insurers/nia-health';
import type { PageOp } from './page-ops';
import type { PlanStep } from './uiic-health';

export interface NiaHealthStep extends PlanStep {
  /** The step opens one of New India's pop-ups on purpose (the postal codes list). */
  dialogOk?: boolean;
}

type ChildButtons = string | { son: string; daughter: string };
type ParentButtons = string | { father: string; mother: string };

interface NiaHealthForm {
  /** The form's heading, as recorded. */
  heading: string;
  /** Members the form takes besides the proposer: the button that adds each. */
  spouse?: string;
  children?: ChildButtons;
  parents?: ParentButtons;
  parentsInLaw?: string;
  /** Proposer only (one person per quote). */
  single?: boolean;
  /** Policy Period offers 1, 2 or 3 years (radios #policyPeriod1-3). */
  period?: boolean;
  /** What shows once Basic Information is open (to open it only if it is not). */
  basic?: { selector?: string; text?: string };
  /** Policy holder's pincode with New India's postal code search (Arogya Sanjeevani). */
  pincodeSearch?: boolean;
  /** One sum insured for the family (floater), in Basic Information. `tile`: the FLOATER tile
   * that shows it, when the form asks the cover type that way. */
  floaterSum?: { selector: string; tile?: boolean; rupees: readonly number[] };
  /** A sum insured asked of each member (#propSumInsured, #spouseSumInsured, …): individual cover. */
  memberSum?: { rupees: readonly number[] };
  /** Child's dependent type (a select per child), set to Normal for a child under 18. */
  childDependentType?: (i: number) => string;
  /** Diabetes and hypertension asked of each member (Yes/No radios): "No" when confirmed. */
  diabetesHypertension?: boolean;
  /** Gender asked of each member (radios). */
  genderRadios?: boolean;
  /** New India asks, before it opens the form, whether anyone has a listed condition. */
  askedOnOpen?: boolean;
  /**
   * Basic Information asks the cover type as tiles (INDIVIDUAL / FLOATER) and shows nothing until
   * one is chosen (recording of 9 December 2026): the tile is clicked by the client's cover type.
   */
  coverTiles?: boolean;
  /** The proposer's own sum insured box, where it is not #propSumInsured (Yuva Bharat). */
  proposerSum?: string;
  /** TOP-UP Mediclaim's threshold limit: in Basic Information (floater) or the proposer's row. */
  threshold?: { floater: string; proposer: string };
  /** Yuva Bharat's plan, zone, payment frequency and the proposer's health details. */
  yuva?: boolean;
  /**
   * New India Mediclaim (recording new-india-2026-12-09T07-36-47-230Z): the policy period as tiles
   * ("1 Year", "2 Years", "3 Years"; the radios behind them are hidden), the zone as tiles in Basic
   * Information (ZONE1, ZONE2), the plan as tiles in each member's row (BASIC, UPLIFT) and "Do you
   * have a previous NIA Health Policy?" (Yes/No) above the sections.
   */
  mediclaim?: boolean;
  /** Always for the advisor, on this form. */
  byHand: string[];
}

const TERMS = 'New India\'s terms (the "I agree" box)';
const lakhs = (...l: number[]) => l.map((n) => n * 100_000);

const FORMS: Record<NiaHealthPolicy, NiaHealthForm> = {
  'arogya-pragati-plus': {
    heading: 'Arogya Pragati Plus (Top up Reinvented) (Cashless facility available) Insurance',
    spouse: 'Add Spouse',
    children: 'Add Child',
    parents: 'Add Parent',
    period: true,
    childDependentType: (i) => `#dependentType${i}`,
    byHand: [
      'cover type (Floater or Individual) and plan (Gold or Platinum)',
      'threshold limit and sum insured (for each member on individual cover)',
      TERMS,
    ],
  },
  'arogya-sanjeevani': {
    heading: 'Arogya Sanjeevani Policy (Cashless facility available) Insurance',
    spouse: 'Add Spouse',
    children: 'Add Children',
    parents: 'Add Parent',
    parentsInLaw: 'Add Parent-In-Law',
    basic: { selector: '#pincodeAdd' },
    pincodeSearch: true,
    floaterSum: {
      selector: '#propSumInsuredFloater',
      tile: true,
      rupees: Array.from({ length: 20 }, (_, i) => (i + 1) * 50_000),
    },
    childDependentType: (i) => `#childDepType${i}`,
    diabetesHypertension: true,
    byHand: ['premium payment frequency', 'height and weight of each member (optional)', TERMS],
  },
  'jan-arogya-bima': {
    heading: 'Jan Arogya Bima Policy (Cashless facility available) Insurance',
    spouse: 'Add Spouse',
    children: { son: 'Add Son', daughter: 'Add Daughter' },
    period: true,
    // The sum insured is fixed by New India.
    byHand: [TERMS],
  },
  'janata-mediclaim': {
    heading: 'Janata Mediclaim Policy (Cashless facility available) Insurance',
    spouse: 'Add Spouse',
    children: { son: 'Add Son', daughter: 'Add Daughter' },
    parents: { father: 'Add Father', mother: 'Add Mother' },
    period: true,
    memberSum: { rupees: [50_000, 75_000] },
    byHand: [TERMS],
  },
  'asha-kiran': {
    heading: 'New India Asha Kiran Policy (Cashless facility available) Insurance',
    spouse: 'Add Spouse',
    children: { son: '', daughter: 'Add Daughter' },
    basic: { selector: '#propSumInsured' },
    floaterSum: { selector: '#propSumInsured', rupees: lakhs(2, 3, 5, 8, 10, 12, 15) },
    childDependentType: (i) => `#dependentType${i}`,
    byHand: ['city of residence (Zone I, II or III)', TERMS],
  },
  'cancer-guard': {
    heading: 'New India Cancer Guard Policy (Cashless facility available) Insurance',
    spouse: 'Add Spouse',
    children: 'Add Children',
    parents: 'Add Parent',
    period: true,
    genderRadios: true,
    byHand: [
      'sum insured of each member',
      'smoking and tobacco answers of each member',
      'whether the parents were diagnosed with cancer',
      'the declaration that no member holds a Cancer Guard policy',
      TERMS,
    ],
  },
  'criti-protect': {
    heading: 'New India Criti Protect Policy (Cashless facility available) Insurance',
    single: true,
    byHand: [
      'critical illnesses plan',
      'earning member and occupation',
      'height and weight',
      'policy period',
      TERMS,
    ],
  },
  mediclaim: {
    heading: 'New India Mediclaim Policy (Cashless facility available) Insurance',
    spouse: 'Add Spouse',
    children: 'Add Child',
    parents: 'Add Parent',
    period: true,
    memberSum: { rupees: lakhs(1, 2, 3, 5, 8, 10, 12, 15) },
    mediclaim: true,
    byHand: ["each child's dependent type", TERMS],
  },
  'premier-mediclaim': {
    heading: 'New India Premier Mediclaim Policy (Cashless facility available) Insurance',
    spouse: 'Add Spouse',
    children: 'Add Child',
    askedOnOpen: true,
    byHand: ['plan (A or B), cover type and sum insured', TERMS],
  },
  'top-up-mediclaim': {
    heading: 'New India TOP-UP Mediclaim Policy (Cashless facility available) Insurance',
    spouse: 'Add Spouse',
    children: 'Add Child',
    childDependentType: (i) => `#dependentType${i}`,
    basic: { text: 'FLOATER' },
    coverTiles: true,
    floaterSum: { selector: '#propSumInsured', tile: true, rupees: lakhs(5, 10, 15) },
    memberSum: { rupees: lakhs(5, 10, 15) },
    threshold: { floater: '#thresholdLimit', proposer: '#propThresholdLimit' },
    byHand: [TERMS],
  },
  'universal-health': {
    heading: 'Universal Health Insurance Scheme (APL)(Cashless facility available) Insurance',
    spouse: 'Add Spouse',
    children: 'Add Child',
    // The sum insured is fixed by New India.
    byHand: ['policy start date', TERMS],
  },
  'yuva-bharat': {
    heading: 'Yuva Bharat Health policy (Cashless facility available) Insurance',
    spouse: 'Add Spouse',
    children: 'Add Child',
    period: true,
    basic: { text: 'FLOATER' },
    coverTiles: true,
    floaterSum: {
      selector: '#propSumInsuredFloater',
      tile: true,
      rupees: lakhs(5, 10, 15, 25, 50, 75, 100),
    },
    memberSum: { rupees: lakhs(5, 10, 15, 25, 50, 75, 100) },
    proposerSum: '#proposerSumInsured',
    yuva: true,
    byHand: ['maternity cover', TERMS],
  },
};

/** The form New India opens for a policy: its heading and the dashboard tiles that may open it. */
export function niaHealthForm(policy: NiaHealthPolicy): {
  name: string;
  heading: string;
  tiles: string[];
  askedOnOpen: boolean;
} {
  const form = FORMS[policy];
  const full = form.heading.replace(/\s*Insurance$/, '');
  // The tile likely reads as the heading without "Insurance" (as on the motor tiles); else
  // without New India's "(Cashless facility available)" note.
  const short = full.replace(/\s*\(Cashless facility available\)\s*$/, '').trim();
  return {
    name: NIA_HEALTH_POLICY_NAMES[policy],
    heading: form.heading,
    tiles: [...new Set([full, short])],
    askedOnOpen: form.askedOnOpen ?? false,
  };
}

export type NiaHealthPlan =
  { ok: true; steps: NiaHealthStep[]; byHand: string[] } | { ok: false; problems: string[] };

const GENDER_INDEX = { male: 0, female: 1, transgender: 2 } as const;
const rupeesText = (r: number) => `₹${r.toLocaleString('en-IN')}`;

/**
 * Checks the client against the policy's form and lists every step. `goodHealth`: the advisor's
 * confirmation, for this quote, that no member has diabetes, hypertension or another listed
 * condition (answers "No" where the form asks it).
 */
export function planNiaHealthQuote(
  client: ClientInput,
  options: { policy: NiaHealthPolicy; goodHealth: boolean; today: Date; run?: NiaHealthRun },
): NiaHealthPlan {
  const run = options.run ?? {};
  const form = FORMS[options.policy];
  const name = NIA_HEALTH_POLICY_NAMES[options.policy];
  const problems: string[] = [];
  const byHand: string[] = [];

  const of = (...r: ClientMember['relationship'][]) =>
    client.members.filter((m) => r.includes(m.relationship));
  const selves = of('self');
  const spouses = of('spouse');
  const children = of('son', 'daughter');
  const parents = of('father', 'mother');
  const inLaws = of('father_in_law', 'mother_in_law');
  if (selves.length !== 1) problems.push('The client needs exactly one member who is "Self".');
  if (spouses.length > 1) problems.push('Only one spouse can be added.');
  const self = selves[0];

  const childButton = (m: ClientMember): string | undefined =>
    typeof form.children === 'string'
      ? form.children
      : form.children?.[m.relationship === 'son' ? 'son' : 'daughter'] || undefined;
  const parentButton = (m: ClientMember): string | undefined =>
    typeof form.parents === 'string'
      ? form.parents
      : form.parents?.[m.relationship === 'father' ? 'father' : 'mother'];

  if (!form.single) {
    if (spouses.length > 0 && !form.spouse) problems.push(`${name} does not cover a spouse.`);
    if (children.some((c) => !childButton(c))) {
      problems.push(
        form.children
          ? `${name} covers daughters only, not sons.`
          : `${name} does not cover children.`,
      );
    }
    if (parents.length > 0 && !form.parents) problems.push(`${name} does not cover parents.`);
    if (inLaws.length > 0 && !form.parentsInLaw) {
      problems.push(`${name} does not cover parents-in-law.`);
    }
  }
  const covered = form.single
    ? selves
    : [...selves, ...spouses, ...children, ...parents, ...inLaws];
  for (const m of covered) {
    const who = m.relationship === 'self' ? 'proposer (self)' : m.relationship.replace(/_/g, ' ');
    if (!m.dateOfBirth) problems.push(`Add the ${who}'s date of birth.`);
    if (form.genderRadios && !m.gender) problems.push(`Add the ${who}'s gender.`);
  }
  if (form.askedOnOpen && !options.goodHealth) {
    problems.push(
      `Before it opens ${name}, New India asks whether anyone to be insured has hypertension, diabetes, a critical, chronic or recurring illness or an adverse medical history, and opens the form only if not. Confirm good health for this quote, or open the form by hand.`,
    );
  }
  if (problems.length > 0 || !self) return { ok: false, problems };

  const steps: NiaHealthStep[] = [];
  const add = (label: string, op: PageOp, more: Partial<NiaHealthStep> = {}) =>
    steps.push({ label, op, ...more });
  const prefs = client.preferences;

  // New India Mediclaim: whether the client holds a previous New India health policy.
  if (form.mediclaim) {
    if (run.previousNiaPolicy === undefined)
      byHand.push('whether the client has a previous New India health policy');
    else {
      add(
        'Previous New India health policy',
        {
          op: 'check',
          selector: run.previousNiaPolicy
            ? '#douhavePrevHealthPolicy0'
            : '#douhavePrevHealthPolicy1',
          checked: true,
        },
        { optional: true, ifMissed: 'whether the client has a previous New India health policy' },
      );
      if (run.previousNiaPolicy) byHand.push('the previous New India health policy details');
    }
  }

  // Policy Period: 1 year is New India's default.
  if (form.period && prefs && prefs.tenureYears > 1) {
    if (prefs.tenureYears > 3) byHand.push('policy period (New India offers 1, 2 or 3 years)');
    else if (form.mediclaim) {
      add(
        'Policy Period',
        {
          op: 'ensureShown',
          shown: { text: '1 Year' },
          open: { link: 'Policy Period' },
          timeoutMs: 8000,
        },
        { optional: true },
      );
      add(
        'Policy Period',
        { op: 'clickText', text: `${prefs.tenureYears} Years`, timeoutMs: 5000 },
        { optional: true, ifMissed: `policy period (${prefs.tenureYears} years)` },
      );
    } else {
      add(
        'Policy Period',
        {
          op: 'ensureShown',
          shown: { selector: '#policyPeriod1' },
          open: { link: 'Policy Period' },
          timeoutMs: 8000,
        },
        { optional: true, ifMissed: `policy period (${prefs.tenureYears} years)` },
      );
      add(
        'Policy Period',
        { op: 'check', selector: `#policyPeriod${prefs.tenureYears}`, checked: true },
        { optional: true, ifMissed: `policy period (${prefs.tenureYears} years)` },
      );
    }
  }

  // Yuva Bharat: the premium payment frequency (tiles under Policy Period, recorded).
  if (form.yuva) {
    if (!run.paymentFrequency) byHand.push('premium payment frequency');
    else {
      const tile = run.paymentFrequency.replace('-', ' ').toUpperCase();
      add(
        'Payment frequency',
        {
          op: 'ensureShown',
          shown: { text: 'YEARLY' },
          open: { link: 'Policy Period' },
          timeoutMs: 8000,
        },
        { optional: true },
      );
      add(
        'Payment frequency',
        { op: 'clickText', text: tile, timeoutMs: 5000 },
        { optional: true, ifMissed: `premium payment frequency (${tile.toLowerCase()})` },
      );
    }
  }

  // Basic Information.
  if (form.basic) {
    add(
      'Basic Information',
      {
        op: 'ensureShown',
        shown: form.basic,
        open: { link: 'Basic Information' },
        timeoutMs: 8000,
      },
      { optional: true, ifMissed: 'Basic Information (open it and check it)' },
    );
  }
  if (form.pincodeSearch) {
    const pick = 'Please select one of the following postal codes';
    add('Policy holder pincode', {
      op: 'setField',
      selector: '#pincodeAdd',
      value: client.pincode,
    });
    add(
      'Policy holder pincode',
      { op: 'clickButton', text: 'Search', timeoutMs: 5000 },
      { dialogOk: true },
    );
    add(
      'Policy holder pincode',
      { op: 'waitForDialog', text: pick, timeoutMs: 15_000 },
      { dialogOk: true },
    );
    // The postal codes listed for the pincode: the first (the zone goes by the pincode).
    add('Policy holder pincode', {
      op: 'clickButton',
      text: client.pincode,
      within: pick,
      timeoutMs: 5000,
    });
  }
  // TOP-UP Mediclaim: the threshold limit (the deductible), chosen for this quote.
  const thresholdOk =
    run.topUpThreshold !== undefined &&
    (NIA_TOP_UP_THRESHOLDS as readonly number[]).includes(run.topUpThreshold);
  if (form.floaterSum) {
    const { selector, tile, rupees } = form.floaterSum;
    const wanted = prefs ? prefs.sumInsuredPaise / 100 : null;
    if (!prefs) byHand.push('cover type and sum insured (no quote details saved for the client)');
    else if (prefs.coverType !== 'floater') {
      // A form asking the cover type by tile has each member's sum insured filled below.
      if (!form.coverTiles)
        byHand.push('cover type (Individual) and the sum insured of each member');
    } else if (!rupees.includes(wanted!)) {
      byHand.push(
        `sum insured: New India offers ${rupees.map(rupeesText).join(', ')} on ${name}, not ${rupeesText(wanted!)}`,
      );
    } else {
      if (tile) {
        add(
          'Cover type: Floater',
          {
            op: 'ensureShown',
            shown: { selector },
            open: { text: 'FLOATER' },
            timeoutMs: 8000,
          },
          { optional: true, ifMissed: 'cover type (Floater) and sum insured' },
        );
      }
      if (form.threshold && thresholdOk) {
        add(
          'Threshold limit',
          { op: 'setField', selector: form.threshold.floater, value: String(run.topUpThreshold) },
          { optional: true, ifMissed: `threshold limit (${rupeesText(run.topUpThreshold!)})` },
        );
      }
      add(
        'Sum insured',
        { op: 'setField', selector, value: String(wanted) },
        { optional: true, ifMissed: `sum insured (${rupeesText(wanted!)})` },
      );
    }
  }
  // Individual cover, where the form asks it by tile: the sums insured are then each member's.
  if (form.coverTiles && prefs?.coverType === 'individual') {
    add(
      'Cover type: Individual',
      { op: 'clickText', text: 'INDIVIDUAL', timeoutMs: 8000 },
      { optional: true, ifMissed: 'cover type (Individual)' },
    );
  }
  if (form.threshold && !thresholdOk) byHand.push('threshold limit');
  // New India Mediclaim: the zone (tiles in Basic Information).
  if (form.mediclaim) {
    if (!run.zone) byHand.push('zone (Zone 1 or Zone 2, the rest of India)');
    else {
      add(
        'Zone',
        {
          op: 'ensureShown',
          shown: { text: `ZONE${run.zone}` },
          open: { link: 'Basic Information' },
          timeoutMs: 8000,
        },
        { optional: true },
      );
      add(
        'Zone',
        { op: 'clickText', text: `ZONE${run.zone}`, timeoutMs: 5000 },
        { optional: true, ifMissed: `zone (Zone ${run.zone})` },
      );
    }
  }
  // Yuva Bharat: zone and plan type (tiles in Basic Information).
  if (form.yuva) {
    if (!run.zone) byHand.push('zone (Zone 1 or Zone 2)');
    else
      add(
        'Zone',
        { op: 'clickText', text: `ZONE-${run.zone}`, timeoutMs: 5000 },
        { optional: true, ifMissed: `zone (Zone ${run.zone})` },
      );
    if (!run.yuvaPlan) byHand.push('plan type (Basic, Gold or Platinum)');
    else
      add(
        'Plan type',
        { op: 'clickText', text: run.yuvaPlan.toUpperCase(), timeoutMs: 5000 },
        { optional: true, ifMissed: `plan type (${run.yuvaPlan})` },
      );
  }

  // Member Information: the proposer, then each member in turn.
  // Open once the proposer's date of birth, or a button to add the proposer or the spouse, shows.
  add('Member Information', {
    op: 'ensureShown',
    shown: {
      selector: '#proposerDob',
      text: form.single ? undefined : (form.spouse ?? 'Add Proposer'),
    },
    open: { link: 'Member Information' },
    timeoutMs: 8000,
  });

  const memberSum = form.memberSum;
  const sumWanted =
    memberSum && prefs && prefs.coverType === 'individual' ? prefs.sumInsuredPaise / 100 : null;
  if (memberSum) {
    if (sumWanted === null) {
      // A form asking the cover type by tile takes a floater's one sum in Basic Information.
      if (!(form.coverTiles && prefs?.coverType === 'floater')) {
        byHand.push(
          `sum insured of each member (${name} asks one per member; the client is not on individual cover)`,
        );
      }
    } else if (!memberSum.rupees.includes(sumWanted)) {
      byHand.push(
        `sum insured of each member: New India offers ${memberSum.rupees.map(rupeesText).join(', ')} on ${name}, not ${rupeesText(sumWanted)}`,
      );
    }
  }
  const fillSum = sumWanted !== null && memberSum!.rupees.includes(sumWanted);
  const healthAnswers = form.diabetesHypertension && options.goodHealth;
  if (form.diabetesHypertension && !options.goodHealth) {
    byHand.push('diabetes and hypertension answers of each member');
  }

  interface Row {
    who: string;
    member: ClientMember;
    dob: string;
    button?: string;
    sum: string;
    diabetes?: string;
    hypertension?: string;
    gender?: (g: 0 | 1 | 2) => string;
    dependentType?: string;
  }
  const rows: Row[] = [
    {
      who: 'Proposer',
      member: self,
      dob: '#proposerDob',
      sum: form.proposerSum ?? '#propSumInsured',
      diabetes: 'propSufferingDiabetes',
      hypertension: 'propSufferingHypertension',
      gender: (g) => `#gender${g}`,
    },
  ];
  if (!form.single) {
    for (const spouse of spouses) {
      rows.push({
        who: 'Spouse',
        member: spouse,
        dob: '#spouseDob',
        button: form.spouse!,
        sum: '#spouseSumInsured',
        diabetes: 'spouseSufferingDiabetes',
        hypertension: 'spouseSufferingHypertension',
        gender: (g) => `#spouseGender${g}`,
      });
    }
    children.forEach((child, i) => {
      rows.push({
        who: `Child ${i + 1}`,
        member: child,
        // Sons and daughters share one numbering (Jan Arogya Bima: #daughterDob1 after Add Son).
        dob: `#childDob${i}, #daughterDob${i}`,
        button: childButton(child)!,
        sum: `#childSumInsured${i}`,
        diabetes: `childSufferingDiabetes${i}`,
        hypertension: `childSufferingHyperTension${i}`,
        gender: (g) => `#childGender${g}${i}`,
        dependentType: form.childDependentType?.(i),
      });
    });
    parents.forEach((parent, i) => {
      rows.push({
        who: `Parent ${i + 1}`,
        member: parent,
        dob: `#parentDob${i}`,
        button: parentButton(parent)!,
        sum: `#parentSumInsured${i}`,
        diabetes: `parentSufferingDiabetes${i}`,
        hypertension: `parentSufferingHyperTension${i}`,
        gender: (g) => `#parentgender${g}${i}`,
      });
    });
    inLaws.forEach((inLaw, i) => {
      rows.push({
        who: `Parent-in-law ${i + 1}`,
        member: inLaw,
        dob: `#parentInLawDob${i}`,
        button: form.parentsInLaw!,
        sum: `#parentInLawSumInsured${i}`,
        diabetes: `parentInLawSufferingDiabetes${i}`,
        hypertension: `parentInLawSufferingHyperTension${i}`,
      });
    });
  } else if (client.members.length > 1) {
    byHand.push(`${name} quotes one person: only the proposer is filled`);
  }

  let childrenToType = false;
  for (const row of rows) {
    const { who, member } = row;
    add(`${who}: add`, {
      op: 'ensureShown',
      shown: { selector: row.dob },
      open: { button: row.button ?? 'Add Proposer' },
      timeoutMs: 10_000,
    });
    // New India Mediclaim: the plan tile, in the proposer's row (recorded before the date). The
    // other rows show their own tiles, which a click by text cannot tell apart: left for you.
    if (form.mediclaim && row.who === 'Proposer') {
      const plan = run.mediclaimPlan;
      if (!plan) byHand.push('plan (Basic or Uplift) of each member');
      else
        add(
          'Proposer: plan',
          { op: 'clickText', text: plan.toUpperCase(), timeoutMs: 5000 },
          { optional: true, ifMissed: `proposer's plan (${plan})` },
        );
    }
    add(`${who}: date of birth`, {
      op: 'typeDate',
      input: row.dob,
      date: member.dateOfBirth!,
      ...(form.coverTiles || form.mediclaim ? { orPick: true } : {}),
    });
    // New India works the age out (and may redraw the member) once the date is in.
    add(`${who}: date of birth`, { op: 'pause', ms: 800 });
    if (form.genderRadios && row.gender) {
      add(`${who}: gender`, {
        op: 'check',
        selector: row.gender(GENDER_INDEX[member.gender!]),
        checked: true,
      });
    }
    if (row.dependentType) {
      if (ageOn(member.dateOfBirth!, options.today) < 18) {
        add(
          `${who}: dependent type`,
          { op: 'setField', selector: row.dependentType, value: 'Normal' },
          { optional: true, ifMissed: `${who.toLowerCase()}'s dependent type` },
        );
      } else childrenToType = true;
    }
    if (fillSum) {
      add(
        `${who}: sum insured`,
        { op: 'setField', selector: row.sum, value: String(sumWanted) },
        { optional: true, ifMissed: `${who.toLowerCase()}'s sum insured` },
      );
    }
    if (form.threshold && thresholdOk && prefs?.coverType === 'individual') {
      if (row.who === 'Proposer') {
        add(
          'Proposer: threshold limit',
          {
            op: 'setField',
            selector: form.threshold.proposer,
            value: String(run.topUpThreshold),
          },
          { optional: true, ifMissed: `proposer's threshold limit` },
        );
      } else if (!byHand.includes(OTHER_THRESHOLD)) byHand.push(OTHER_THRESHOLD);
    }
    if (form.yuva && row.who === 'Proposer') yuvaHealth(add, run, byHand);
    if (healthAnswers && row.diabetes && row.hypertension) {
      add(`${who}: diabetes`, { op: 'radio', name: row.diabetes, value: 'N' });
      add(`${who}: hypertension`, { op: 'radio', name: row.hypertension, value: 'N' });
    }
  }
  if (childrenToType) byHand.push('dependent type of each child aged 18 or over');
  if (form.mediclaim && run.mediclaimPlan && rows.length > 1) {
    byHand.push("the other members' plan (Basic or Uplift)");
  }
  if (form.yuva && rows.length > 1) {
    byHand.push(
      "the other members' blood pressure, HbA1c, height, weight and hospitalisation answers",
    );
  }

  if (form.single) {
    add(
      'Type of insured member',
      { op: 'setField', selector: '#typeOfMember', value: 'Proposer' },
      { optional: true, ifMissed: 'type of insured member (Proposer)' },
    );
    if (options.goodHealth) {
      add(
        'Good health',
        { op: 'setField', selector: '#healthCondition', value: 'Yes' },
        { optional: true, ifMissed: 'good health answer' },
      );
    } else byHand.push('good health answer');
    const wanted = prefs ? prefs.sumInsuredPaise / 100 : null;
    if (wanted !== null && lakhs(5, 10, 15, 20).includes(wanted)) {
      add(
        'Sum insured',
        { op: 'setField', selector: '#sumInsured', value: `${wanted / 100_000} lacs` },
        { optional: true, ifMissed: `sum insured (${rupeesText(wanted)})` },
      );
    } else {
      byHand.push(
        `sum insured (New India offers ${lakhs(5, 10, 15, 20).map(rupeesText).join(', ')} on ${name})`,
      );
    }
  }

  return { ok: true, steps, byHand: [...byHand, ...form.byHand] };
}

const OTHER_THRESHOLD = "the other members' threshold limits";

/**
 * Yuva Bharat's questions of the proposer (recorded): Blood Pressure and Diabetic (lists, by New
 * India's codes), Height and Weight (sliders with a box), and hospitalisation (Yes/No).
 */
function yuvaHealth(
  add: (label: string, op: PageOp, more?: Partial<NiaHealthStep>) => void,
  run: NiaHealthRun,
  byHand: string[],
): void {
  const pick = (label: string, selector: string, value: string | undefined, what: string) => {
    if (value === undefined) byHand.push(`proposer's ${what}`);
    else
      add(
        `Proposer: ${label}`,
        { op: 'setField', selector, value },
        {
          optional: true,
          ifMissed: `proposer's ${what}`,
        },
      );
  };
  const BP = { low: 'LOW', normal: 'NORM', high: 'HIGH' } as const;
  const HBA1C = { 'up-to-6.4': 'LS', 'above-6.4': 'RS' } as const;
  pick(
    'blood pressure',
    '#propBloodPressure',
    run.bloodPressure && BP[run.bloodPressure],
    'blood pressure',
  );
  pick('diabetic', '#propDiabetic', run.hba1c && HBA1C[run.hba1c], 'HbA1c (Diabetic)');
  pick('height', '#bmiX-height', run.heightCm?.toString(), 'height');
  pick('weight', '#bmiX-weight', run.weightKg?.toString(), 'weight');
  if (run.hospitalised === undefined) byHand.push("proposer's hospitalisation answer");
  else
    add(
      'Proposer: hospitalised',
      {
        op: 'check',
        selector: run.hospitalised ? '#propSufferingHospitalized0' : '#propSufferingHospitalized1',
        checked: true,
      },
      { optional: true, ifMissed: "proposer's hospitalisation answer" },
    );
}
