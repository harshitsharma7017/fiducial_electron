// New India health quote forms for a saved client: the request, which clients each policy's form
// takes, what is filled, what is left to the advisor, and that nothing is saved.
import { describe, expect, it } from 'vitest';
import type { PageOp } from '../src/main/quotes/page-ops';
import { niaHealthForm, planNiaHealthQuote } from '../src/main/quotes/nia-health';
import { clientInputSchema } from '../src/shared/contracts/client';
import {
  NIA_HEALTH_OFFERED,
  NIA_HEALTH_POLICIES,
  type NiaHealthPolicy,
  type NiaHealthRun,
} from '../src/shared/insurers/nia-health';
import { quoteRunRequestSchema } from '../src/shared/ipc/contract';

const TODAY = new Date(2026, 10, 4);
const member = (relationship: string, age: number, dateOfBirth: string, gender = 'female') => ({
  relationship,
  age,
  dateOfBirth,
  gender,
});
const FAMILY = {
  customer: { name: 'Synthetic Family' },
  pincode: '560001',
  members: [
    member('self', 40, '1986-04-12'),
    member('spouse', 42, '1984-02-01', 'male'),
    member('daughter', 10, '2016-05-05'),
    member('son', 19, '2007-07-07', 'male'),
  ],
  proposerMaritalStatus: 'married',
  preferences: { coverType: 'floater', sumInsuredPaise: 15_000_000, tenureYears: 1 },
};

function plan(policy: NiaHealthPolicy, client: Record<string, unknown> = {}, goodHealth = true) {
  return planNiaHealthQuote(clientInputSchema.parse({ ...FAMILY, ...client }), {
    policy,
    goodHealth,
    today: TODAY,
  });
}
function ok(...args: Parameters<typeof plan>) {
  const result = plan(...args);
  if (!result.ok) throw new Error(result.problems.join('; '));
  return result;
}
const ops = (...args: Parameters<typeof plan>): PageOp[] => ok(...args).steps.map((s) => s.op);
const valueOf = (list: PageOp[], selector: string) =>
  list.find(
    (o): o is Extract<PageOp, { op: 'setField' }> => o.op === 'setField' && o.selector === selector,
  )?.value;
const dateOf = (list: PageOp[], input: string) =>
  list.find(
    (o): o is Extract<PageOp, { op: 'typeDate' }> => o.op === 'typeDate' && o.input === input,
  )?.date;

describe('the New India health request', () => {
  it('names a client, the policy and the good health confirmation', () => {
    const request = {
      product: 'nia-health',
      clientId: '0f8fad5b-d9cb-469f-a165-70867728950e',
      insurerId: 'new-india',
      policy: 'arogya-sanjeevani',
      goodHealthConfirmed: true,
    };
    expect(quoteRunRequestSchema.safeParse(request).success).toBe(true);
    expect(quoteRunRequestSchema.safeParse({ ...request, policy: 'family-medicare' }).success).toBe(
      false,
    );
    const { policy: _policy, ...noPolicy } = request;
    expect(quoteRunRequestSchema.safeParse(noPolicy).success).toBe(false);
  });

  it('opens each policy by its recorded heading, trying the tile with and without the note', () => {
    for (const policy of NIA_HEALTH_POLICIES) {
      const form = niaHealthForm(policy);
      expect(form.heading).toMatch(/Insurance$/);
      expect(form.tiles[0]).toBe(form.heading.replace(/\s*Insurance$/, ''));
    }
    expect(niaHealthForm('jan-arogya-bima').tiles).toEqual([
      'Jan Arogya Bima Policy (Cashless facility available)',
      'Jan Arogya Bima Policy',
    ]);
    expect(niaHealthForm('premier-mediclaim').askedOnOpen).toBe(true);
  });
});

describe('planNiaHealthQuote', () => {
  it('Arogya Sanjeevani: pincode, floater sum insured, each member, health "No"', () => {
    const list = ops('arogya-sanjeevani', {
      members: [...FAMILY.members, member('father_in_law', 70, '1956-01-01', 'male')],
    });
    expect(valueOf(list, '#pincodeAdd')).toBe('560001');
    expect(list).toContainEqual({
      op: 'clickButton',
      text: '560001',
      within: 'Please select one of the following postal codes',
      timeoutMs: 5000,
    });
    expect(valueOf(list, '#propSumInsuredFloater')).toBe('150000');
    expect(dateOf(list, '#proposerDob')).toBe('1986-04-12');
    expect(dateOf(list, '#spouseDob')).toBe('1984-02-01');
    expect(dateOf(list, '#childDob1, #daughterDob1')).toBe('2007-07-07');
    expect(dateOf(list, '#parentInLawDob0')).toBe('1956-01-01');
    expect(list).toContainEqual({ op: 'radio', name: 'childSufferingDiabetes0', value: 'N' });
    expect(list).toContainEqual({
      op: 'radio',
      name: 'parentInLawSufferingHyperTension0',
      value: 'N',
    });
    // Normal for the child under 18; the 19-year-old's dependent type is the advisor's.
    expect(valueOf(list, '#childDepType0')).toBe('Normal');
    expect(valueOf(list, '#childDepType1')).toBeUndefined();
    expect(ok('arogya-sanjeevani').byHand).toContain(
      'dependent type of each child aged 18 or over',
    );
  });

  it('never presses Save & Calculate Premium or Continue, on any form', () => {
    // Without the son: Asha Kiran covers daughters only.
    const members = FAMILY.members.filter((m) => m.relationship !== 'son');
    for (const policy of NIA_HEALTH_POLICIES) {
      const json = JSON.stringify(ops(policy, { members }, true));
      expect(json).not.toMatch(/Save & Calculate Premium|"Continue"|acceptTerms/);
    }
  });

  it('leaves health answers to the advisor unless good health is confirmed', () => {
    const result = ok('arogya-sanjeevani', {}, false);
    expect(JSON.stringify(result.steps)).not.toMatch(/Suffering/);
    expect(result.byHand).toContain('diabetes and hypertension answers of each member');
  });

  it('refuses Premier Mediclaim without the confirmation (New India asks before opening it)', () => {
    const result = plan('premier-mediclaim', {}, false);
    expect(result.ok).toBe(false);
    expect(ok('premier-mediclaim', {}, true).steps.length).toBeGreaterThan(0);
  });

  it('refuses members a form does not take, and members without a date of birth', () => {
    expect(plan('asha-kiran')).toEqual({
      ok: false,
      problems: ['Asha Kiran covers daughters only, not sons.'],
    });
    expect(
      plan('jan-arogya-bima', { members: [...FAMILY.members, member('mother', 65, '1961-01-01')] }),
    ).toEqual({ ok: false, problems: ['Jan Arogya Bima does not cover parents.'] });
    const noDate = plan('janata-mediclaim', {
      members: [member('self', 40, '1986-04-12'), { relationship: 'spouse', age: 42 }],
    });
    expect(noDate).toEqual({ ok: false, problems: ["Add the spouse's date of birth."] });
  });

  it('Jan Arogya Bima and Janata: a son and a daughter by their own buttons, one numbering', () => {
    const list = ops('janata-mediclaim', {
      members: [...FAMILY.members, member('father', 68, '1958-03-03', 'male')],
    });
    const buttons = list
      .filter((o): o is Extract<PageOp, { op: 'ensureShown' }> => o.op === 'ensureShown')
      .map((o) => o.open.button)
      .filter(Boolean);
    expect(buttons).toEqual([
      'Add Proposer',
      'Add Spouse',
      'Add Daughter',
      'Add Son',
      'Add Father',
    ]);
  });

  it('a sum insured per member on individual cover; floater clients leave it to the advisor', () => {
    const individual = ops('mediclaim', {
      preferences: { coverType: 'individual', sumInsuredPaise: 20_000_000, tenureYears: 2 },
    });
    expect(valueOf(individual, '#spouseSumInsured')).toBe('200000');
    expect(valueOf(individual, '#childSumInsured1')).toBe('200000');
    // New India Mediclaim's policy period is a tile (its radios are hidden).
    expect(individual).toContainEqual({ op: 'clickText', text: '2 Years', timeoutMs: 5000 });
    expect(ok('mediclaim').byHand).toContainEqual(
      expect.stringMatching(/^sum insured of each member/),
    );
    // A sum New India does not list is never chosen.
    const odd = ok('janata-mediclaim', {
      preferences: { coverType: 'individual', sumInsuredPaise: 20_000_000, tenureYears: 1 },
    });
    expect(JSON.stringify(odd.steps)).not.toMatch(/SumInsured/);
    expect(odd.byHand[0]).toContain('₹50,000, ₹75,000');
  });

  it('Cancer Guard: each member’s gender (needed)', () => {
    const list = ops('cancer-guard');
    expect(list).toContainEqual({ op: 'check', selector: '#gender1', checked: true });
    expect(list).toContainEqual({ op: 'check', selector: '#childGender01', checked: true });
    const noGender = plan('cancer-guard', {
      members: [{ relationship: 'self', age: 40, dateOfBirth: '1986-04-12' }],
    });
    expect(noGender).toEqual({ ok: false, problems: ["Add the proposer (self)'s gender."] });
  });

  it('Criti Protect: the proposer alone, with the sum insured in lakhs', () => {
    const result = ok('criti-protect', {
      preferences: { coverType: 'individual', sumInsuredPaise: 100_000_000, tenureYears: 1 },
    });
    const list = result.steps.map((s) => s.op);
    expect(valueOf(list, '#sumInsured')).toBe('10 lacs');
    expect(valueOf(list, '#typeOfMember')).toBe('Proposer');
    expect(valueOf(list, '#healthCondition')).toBe('Yes');
    expect(dateOf(list, '#spouseDob')).toBeUndefined();
    expect(result.byHand).toContain('Criti Protect quotes one person: only the proposer is filled');
  });
});

// Yuva Bharat and TOP-UP Mediclaim, filled as recorded on 9 December 2026
// (new-india-2026-12-09T07-07-13-623Z), with what they ask beyond the client chosen per quote.
describe('Yuva Bharat and TOP-UP Mediclaim (recording of 9 December 2026)', () => {
  const SELF = { members: [member('self', 25, '2001-05-01', 'male')] };
  const INDIVIDUAL_10L = {
    preferences: { coverType: 'individual', sumInsuredPaise: 100_000_000, tenureYears: 1 },
  };
  const YUVA_RUN = {
    yuvaPlan: 'basic',
    zone: '1',
    paymentFrequency: 'yearly',
    heightCm: 177,
    weightKg: 95,
    bloodPressure: 'low',
    hba1c: 'up-to-6.4',
    hospitalised: false,
  } as const;
  const withRun = (policy: NiaHealthPolicy, client: Record<string, unknown>, run: object) => {
    const result = planNiaHealthQuote(clientInputSchema.parse({ ...FAMILY, ...client }), {
      policy,
      goodHealth: true,
      today: TODAY,
      run: run,
    });
    if (!result.ok) throw new Error(result.problems.join('; '));
    return result;
  };
  const clicked = (list: PageOp[]) =>
    list
      .filter((o): o is Extract<PageOp, { op: 'clickText' }> => o.op === 'clickText')
      .map((o) => o.text);

  it('Yuva Bharat, individual: frequency, cover, zone and plan tiles; the proposer in full', () => {
    const result = withRun('yuva-bharat', { ...SELF, ...INDIVIDUAL_10L }, YUVA_RUN);
    const list = result.steps.map((s) => s.op);
    expect(clicked(list)).toEqual(['YEARLY', 'INDIVIDUAL', 'ZONE-1', 'BASIC']);
    expect(valueOf(list, '#proposerSumInsured')).toBe('1000000');
    expect(valueOf(list, '#propBloodPressure')).toBe('LOW');
    expect(valueOf(list, '#propDiabetic')).toBe('LS');
    expect(valueOf(list, '#bmiX-height')).toBe('177');
    expect(valueOf(list, '#bmiX-weight')).toBe('95');
    expect(list).toContainEqual({
      op: 'check',
      selector: '#propSufferingHospitalized1',
      checked: true,
    });
    const dob = list.find((o): o is Extract<PageOp, { op: 'typeDate' }> => o.op === 'typeDate');
    expect(dob).toEqual({
      op: 'typeDate',
      input: '#proposerDob',
      date: '2001-05-01',
      orPick: true,
    });
    // Only the maternity cover and the terms are left; Save & Calculate is the advisor's.
    expect(result.byHand).toEqual(['maternity cover', 'New India\'s terms (the "I agree" box)']);
    expect(JSON.stringify(list)).not.toMatch(/Save & Calculate|acceptTerms/);
  });

  it('Yuva Bharat without the choices: lists each one, fills the rest', () => {
    const result = withRun('yuva-bharat', { ...SELF, ...INDIVIDUAL_10L }, {});
    expect(clicked(result.steps.map((s) => s.op))).toEqual(['INDIVIDUAL']);
    for (const item of [
      'premium payment frequency',
      'zone (Zone 1 or Zone 2)',
      'plan type (Basic, Gold or Platinum)',
      "proposer's blood pressure",
      "proposer's height",
      "proposer's hospitalisation answer",
    ])
      expect(result.byHand).toContain(item);
    expect(
      valueOf(
        result.steps.map((s) => s.op),
        '#proposerSumInsured',
      ),
    ).toBe('1000000');
  });

  it('TOP-UP, floater: the FLOATER tile, threshold then sum insured in Basic Information', () => {
    const result = withRun(
      'top-up-mediclaim',
      {
        ...SELF,
        preferences: { coverType: 'floater', sumInsuredPaise: 50_000_000, tenureYears: 1 },
      },
      { topUpThreshold: 800_000 },
    );
    const list = result.steps.map((s) => s.op);
    const tile = list.find(
      (o): o is Extract<PageOp, { op: 'ensureShown' }> =>
        o.op === 'ensureShown' && o.open.text === 'FLOATER',
    );
    expect(tile?.shown.selector).toBe('#propSumInsured');
    const fields = list
      .filter((o): o is Extract<PageOp, { op: 'setField' }> => o.op === 'setField')
      .map((o) => [o.selector, o.value]);
    expect(fields).toEqual([
      ['#thresholdLimit', '800000'],
      ['#propSumInsured', '500000'],
    ]);
    expect(result.byHand).toEqual(['New India\'s terms (the "I agree" box)']);
  });

  it("TOP-UP, individual: the INDIVIDUAL tile, then the proposer's threshold and sum insured", () => {
    const result = withRun(
      'top-up-mediclaim',
      { ...SELF, ...INDIVIDUAL_10L },
      {
        topUpThreshold: 500_000,
      },
    );
    const list = result.steps.map((s) => s.op);
    expect(clicked(list)).toEqual(['INDIVIDUAL']);
    expect(valueOf(list, '#propSumInsured')).toBe('1000000');
    expect(valueOf(list, '#propThresholdLimit')).toBe('500000');
    expect(result.byHand).toEqual(['New India\'s terms (the "I agree" box)']);
    // No threshold chosen: listed for the advisor.
    expect(withRun('top-up-mediclaim', { ...SELF, ...INDIVIDUAL_10L }, {}).byHand).toContain(
      'threshold limit',
    );
  });

  it('takes the choices in the request, and refuses a threshold New India does not offer', () => {
    const request = {
      clientId: '11111111-1111-4111-8111-111111111111',
      insurerId: 'new-india',
      product: 'nia-health',
      policy: 'yuva-bharat',
      goodHealthConfirmed: true,
      nia: YUVA_RUN,
    };
    expect(quoteRunRequestSchema.safeParse(request).success).toBe(true);
    expect(
      quoteRunRequestSchema.safeParse({ ...request, nia: { topUpThreshold: 600_000 } }).success,
    ).toBe(false);
  });
});

describe('New India Mediclaim (recording of 9 December 2026)', () => {
  const mediclaim = (run: NiaHealthRun, client: Record<string, unknown> = {}) => {
    const result = planNiaHealthQuote(
      clientInputSchema.parse({
        ...FAMILY,
        members: [FAMILY.members[0], FAMILY.members[1], member('father', 68, '1958-03-03', 'male')],
        preferences: { coverType: 'individual', sumInsuredPaise: 50_000_000, tenureYears: 1 },
        ...client,
      }),
      { policy: 'mediclaim', goodHealth: true, today: TODAY, run },
    );
    if (!result.ok) throw new Error(result.problems.join('; '));
    return result;
  };

  it('is one of the two policies offered, with Yuva Bharat', () => {
    expect([...NIA_HEALTH_OFFERED]).toEqual(['mediclaim', 'yuva-bharat']);
  });

  it('answers the previous policy, picks the zone and the proposer’s plan, fills each member', () => {
    const { steps, byHand } = mediclaim({
      previousNiaPolicy: false,
      zone: '2',
      mediclaimPlan: 'basic',
    });
    const list = steps.map((s) => s.op);
    expect(list[0]).toEqual({ op: 'check', selector: '#douhavePrevHealthPolicy1', checked: true });
    expect(list).toContainEqual({
      op: 'ensureShown',
      shown: { text: 'ZONE2' },
      open: { link: 'Basic Information' },
      timeoutMs: 8000,
    });
    expect(list).toContainEqual({ op: 'clickText', text: 'ZONE2', timeoutMs: 5000 });
    // The plan tile comes before the proposer's date of birth, as recorded.
    const plan = list.findIndex((o) => o.op === 'clickText' && o.text === 'BASIC');
    const dob = list.findIndex((o) => o.op === 'typeDate' && o.input === '#proposerDob');
    expect(plan).toBeGreaterThan(-1);
    expect(plan).toBeLessThan(dob);
    expect(list[dob]).toMatchObject({ orPick: true });
    expect(valueOf(list, '#propSumInsured')).toBe('500000');
    expect(valueOf(list, '#spouseSumInsured')).toBe('500000');
    expect(valueOf(list, '#parentSumInsured0')).toBe('500000');
    expect(byHand).toContain("the other members' plan (Basic or Uplift)");
    expect(byHand).not.toContainEqual(expect.stringMatching(/zone|previous/));
    // Never Save & Calculate Premium, never the terms box.
    expect(JSON.stringify(steps)).not.toMatch(/Calculate|acceptTerms/);
  });

  it('leaves what is not chosen for the advisor', () => {
    const { steps, byHand } = mediclaim({});
    expect(JSON.stringify(steps)).not.toMatch(/douhavePrevHealthPolicy|ZONE|BASIC|UPLIFT/);
    expect(byHand).toEqual(
      expect.arrayContaining([
        'whether the client has a previous New India health policy',
        'zone (Zone 1 or Zone 2, the rest of India)',
        'plan (Basic or Uplift) of each member',
      ]),
    );
    const yes = mediclaim({ previousNiaPolicy: true });
    expect(yes.steps[0]?.op).toEqual({
      op: 'check',
      selector: '#douhavePrevHealthPolicy0',
      checked: true,
    });
    expect(yes.byHand).toContain('the previous New India health policy details');
  });
});
