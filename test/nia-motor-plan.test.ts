// New India's eight motor forms for a saved vehicle: which products fit which vehicle, the request,
// what each plan fills (new vehicle, renewal, Standalone CPA cover), what it leaves to the advisor,
// and that it never presses Calculate Premium or a save button. Synthetic data only.
import { describe, expect, it } from 'vitest';
import type { PageOp } from '../src/main/quotes/page-ops';
import { planNiaMotorQuote, splitRegistration } from '../src/main/quotes/nia-motor';
import { vehicleSchema, type Vehicle } from '../src/shared/contracts/vehicle';
import {
  NIA_MOTOR_PRODUCTS,
  NIA_PREVIOUS_INSURERS,
  niaMotorProductsFor,
  niaPreviousInsurer,
  type NiaMotorRun,
} from '../src/shared/insurers/nia-motor';
import { quoteRunRequestSchema } from '../src/shared/ipc/contract';

const TODAY = new Date(2026, 11, 8);
const NEW_CAR = vehicleSchema.parse({
  vehicleClass: 'private-car',
  condition: 'new',
  registrationDate: '2026-12-01',
  zone: 'A',
  idvRupees: 610000,
  seatingCapacity: 5,
  make: 'MARUTI',
  model: 'SWIFT',
  variant: 'VXI',
  manufactureYear: 2026,
  fuelType: 'petrol',
  bodyType: 'Hatch-Back',
  colour: 'Pearl White',
  engineNumber: 'K12NE1234567',
  chassisNumber: 'MA3EZDE1S00123456',
  invoiceValueRupees: 680000,
});
const OLD_BIKE = vehicleSchema.parse({
  vehicleClass: 'two-wheeler',
  condition: 'pre-owned',
  registrationDate: '2022-05-10',
  zone: 'B',
  idvRupees: 45000,
  colour: 'Black',
  claimLastYear: false,
  previousNcbPercent: 25,
  quoteDetails: {
    registrationNumber: 'ka 05 mj 1234',
    previousInsurer: 'ICICI Lombard',
    previousPolicyEnd: '2026-12-20',
  },
});
const NEW_GOODS = vehicleSchema.parse({
  ...NEW_CAR,
  vehicleClass: 'goods-public',
  bodyType: 'Open',
  grossWeightKg: 7500,
  zone: 'C',
  fuelType: 'diesel',
  seatingCapacity: 3,
});

const plan = (v: Vehicle, run?: NiaMotorRun) => planNiaMotorQuote(v, { today: TODAY, run });
const ok = (v: Vehicle, run?: NiaMotorRun) => {
  const r = plan(v, run);
  if (!r.ok) throw new Error(r.problems.join('; '));
  return r;
};
const ops = (v: Vehicle, run?: NiaMotorRun): PageOp[] => ok(v, run).steps.map((s) => s.op);
const setValue = (list: PageOp[], fragment: string) =>
  list.find(
    (o): o is Extract<PageOp, { op: 'setField' }> =>
      o.op === 'setField' && o.selector.includes(fragment),
  )?.value;
const PRESSES = /calculate|save|approve|pay|proposal|continue|buy/i;

describe('New India motor products', () => {
  it('offers the forms that fit the vehicle', () => {
    expect(niaMotorProductsFor({ vehicleClass: 'private-car', condition: 'new' })).toEqual([
      'private-car',
      'payd-pc',
      'cpa',
    ]);
    expect(niaMotorProductsFor({ vehicleClass: 'private-car', condition: 'pre-owned' })).toEqual([
      'private-car',
      'payd-pc',
      'sod-pc',
      'payd-ss',
      'cpa',
    ]);
    expect(niaMotorProductsFor({ vehicleClass: 'two-wheeler', condition: 'pre-owned' })).toEqual([
      'two-wheeler',
      'sod-tw',
      'cpa',
    ]);
    expect(niaMotorProductsFor({ vehicleClass: 'goods-3w-private', condition: 'new' })).toEqual([
      'commercial-vehicle',
      'cpa',
    ]);
    expect(niaMotorProductsFor({ vehicleClass: 'taxi-upto-6', condition: 'new' })).toEqual(['cpa']);
  });

  it('a motor request may name a New India product; CPA carries a real date of birth', () => {
    const base = { product: 'motor', vehicleId: 'v1', insurerId: 'new-india' };
    expect(quoteRunRequestSchema.safeParse(base).success).toBe(true);
    for (const product of NIA_MOTOR_PRODUCTS) {
      expect(quoteRunRequestSchema.safeParse({ ...base, nia: { product } }).success).toBe(true);
    }
    expect(
      quoteRunRequestSchema.safeParse({
        ...base,
        nia: { product: 'cpa', ownerDateOfBirth: '1985-02-30' },
      }).success,
    ).toBe(false);
    expect(
      quoteRunRequestSchema.safeParse({ ...base, nia: { product: 'cpa', extra: 1 } }).success,
    ).toBe(false);
    expect(quoteRunRequestSchema.safeParse({ ...base, nia: { product: 'bus' } }).success).toBe(
      false,
    );
  });

  it('refuses a product that does not fit the vehicle', () => {
    const r = plan(NEW_CAR, { product: 'sod-pc' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.problems[0]).toMatch(/renewals only/);
    expect(plan(NEW_CAR, { product: 'two-wheeler' }).ok).toBe(false);
    expect(plan(OLD_BIKE, { product: 'commercial-vehicle' }).ok).toBe(false);
  });

  it('never presses Calculate Premium or a save button, on any form', () => {
    const runs: [Vehicle, NiaMotorRun | undefined][] = [
      [NEW_CAR, undefined],
      [NEW_CAR, { product: 'payd-pc' }],
      [NEW_GOODS, { product: 'commercial-vehicle' }],
      [OLD_BIKE, { product: 'two-wheeler' }],
      [OLD_BIKE, { product: 'sod-tw' }],
      [OLD_BIKE, { product: 'cpa', ownerDateOfBirth: '1980-04-02' }],
    ];
    for (const [v, run] of runs) {
      for (const o of ops(v, run)) {
        if (o.op === 'clickButton' || o.op === 'clickText') {
          expect(o.text).not.toMatch(PRESSES);
        }
      }
    }
  });
});

describe('New India motor: new vehicles', () => {
  it('Private Car (the default for a car): the vehicle details, as before', () => {
    const r = ok(NEW_CAR);
    expect(r.form).toEqual({
      name: 'Private Car',
      heading: 'Private Car Insurance',
      tiles: ['Private Car'],
    });
    const list = r.steps.map((s) => s.op);
    expect(setValue(list, '.typePC')).toBe('Private');
    expect(setValue(list, '.vehicleMake')).toBe('MARUTI');
    expect(setValue(list, '.vehicleIDV')).toBe('610000');
    expect(list.some((o) => o.op === 'check' && o.selector.startsWith('#newVehicle1'))).toBe(true);
  });

  it('Pay As You Drive PC: its own model, "Private Car" type, odometer left to the advisor', () => {
    const r = ok(NEW_CAR, { product: 'payd-pc' });
    expect(r.form.heading).toBe('Pay As You Drive Policy for PC Insurance');
    const list = r.steps.map((s) => s.op);
    expect(setValue(list, 'detailQuotePayAsYouDriveObj.typePC')).toBe('Private Car');
    expect(setValue(list, 'detailQuotePayAsYouDriveObj.bodyType')).toBe('Hatch-Back');
    expect(r.byHand.join(' ')).toMatch(/odometer/);
  });

  it('Commercial Vehicle (goods): carrier type, goods body, CV zone and gross weight', () => {
    const r = ok(NEW_GOODS, { product: 'commercial-vehicle' });
    const list = r.steps.map((s) => s.op);
    expect(setValue(list, 'goodsCarryingType')).toBe('Other than 3 wheeler - Public Carrier');
    expect(setValue(list, 'bodyGoodsCarrying')).toBe('Open');
    expect(setValue(list, 'vehicleZoneCV')).toBe('C');
    expect(setValue(list, '.gvw')).toBe('7500');
    expect(setValue(list, 'detailQuoteCVObj.fuelType')).toBe('Diesel');
    expect(list.some((o) => o.op === 'pickDate' && o.input === 'input#firstPurchaseDate')).toBe(
      true,
    );
    expect(r.byHand.join(' ')).toMatch(/permit/);
  });

  it('asks for what a new vehicle needs', () => {
    const r = plan({ ...NEW_CAR, make: undefined, zone: 'C' });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.problems).toContain('Add the make.');
      expect(r.problems.join(' ')).toMatch(/zones A and B/);
    }
  });
});

describe('New India motor: renewals', () => {
  it('splits a registration number into New India four boxes', () => {
    expect(splitRegistration('KA05MJ1234')).toEqual(['KA', '05', 'MJ', '1234']);
    expect(splitRegistration('dl-1c-0042')).toEqual(['DL', '01', 'C', '0042']);
    expect(splitRegistration('MH121234')).toEqual(['MH', '12', '', '1234']);
    expect(splitRegistration('22BH1234AA')).toBeNull();
  });

  it('Two Wheeler: Renew, the registration lookup, the variant confirmed, then what the vehicle adds', () => {
    const r = ok(OLD_BIKE);
    expect(r.form.heading).toBe('Two Wheeler Insurance');
    const list = r.steps.map((s) => s.op);
    expect(list.some((o) => o.op === 'check' && o.selector.startsWith('#newVehicle2'))).toBe(true);
    expect(setValue(list, 'registrationNumber1')).toBe('KA');
    expect(setValue(list, 'registrationNumber2')).toBe('05');
    expect(setValue(list, 'registrationNumber3')).toBe('MJ');
    expect(setValue(list, 'registrationNumber4')).toBe('1234');
    const submit = list.findIndex((o) => o.op === 'clickButton' && o.text === 'Submit');
    const confirm = list.findIndex(
      (o) =>
        o.op === 'clickButton' && o.text === 'OK' && o.within?.includes('confirm your Variant'),
    );
    expect(submit).toBeGreaterThan(0);
    expect(confirm).toBeGreaterThan(submit);
    expect(setValue(list, '#previousInsurerName')).toBe('ICICI LOMBARD GENERAL INSURANCE CO. LTD.');
    expect(list.some((o) => o.op === 'pickDate' && o.date === '2026-12-20')).toBe(true);
    // A bonus with no claim: Yes, and the advisor picks the percentage.
    expect(list.some((o) => o.op === 'check' && o.selector.startsWith('#preNCB0'))).toBe(true);
    expect(r.byHand.join(' ')).toMatch(/25% saved/);
    // The IDV last (New India may refuse it), and optional.
    const last = r.steps.at(-1)!;
    expect(last.label).toBe('IDV');
    expect(last.optional).toBe(true);
  });

  it('Standalone OD: answers the existing-policy question No, and says so', () => {
    const r = ok(OLD_BIKE, { product: 'sod-tw' });
    expect(r.form.heading).toBe('Standalone OD for Motor TW Insurance');
    expect(r.steps.some((s) => s.op.op === 'check' && s.op.selector === '#doUHaveExstPol1')).toBe(
      true,
    );
    expect(r.byHand.join(' ')).toMatch(/answered No/);
  });

  it('needs a registration number New India can take', () => {
    const none = plan({ ...OLD_BIKE, quoteDetails: {} });
    expect(none.ok).toBe(false);
    const bh = plan({ ...OLD_BIKE, quoteDetails: { registrationNumber: '22BH1234AA' } });
    expect(bh.ok).toBe(false);
    if (!bh.ok) expect(bh.problems[0]).toMatch(/does not fit/);
  });

  it('a previous insurer New India does not list as one is left to the advisor', () => {
    const r = ok({
      ...OLD_BIKE,
      quoteDetails: { ...OLD_BIKE.quoteDetails, previousInsurer: 'Acme' },
    });
    expect(r.steps.some((s) => s.label === 'Name of previous insurer')).toBe(false);
    expect(r.byHand.join(' ')).toMatch(/named "Acme"/);
  });
});

describe('New India motor: Standalone CPA cover', () => {
  it('start date tomorrow, the date of birth, disability No', () => {
    const r = ok(OLD_BIKE, { product: 'cpa', ownerDateOfBirth: '1980-04-02' });
    expect(r.form.heading).toBe('Standalone CPA cover Insurance');
    const list = r.steps.map((s) => s.op);
    expect(list).toContainEqual({
      op: 'pickDate',
      input: 'input#policyStartDate',
      date: '2026-12-09',
    });
    expect(list).toContainEqual({ op: 'typeDate', input: 'input#dateOfBirth', date: '1980-04-02' });
    expect(list).toContainEqual({ op: 'check', selector: '#disabilityYesNo1', checked: true });
  });

  it('needs an adult owner-driver', () => {
    expect(plan(OLD_BIKE, { product: 'cpa' }).ok).toBe(false);
    expect(plan(OLD_BIKE, { product: 'cpa', ownerDateOfBirth: '2010-01-01' }).ok).toBe(false);
    expect(plan(OLD_BIKE, { product: 'cpa', ownerDateOfBirth: '2008-12-08' }).ok).toBe(true);
  });
});

describe("New India's previous insurer names", () => {
  it('finds the insurer saved in the advisor own words', () => {
    expect(niaPreviousInsurer('ICICI Lombard')).toBe('ICICI LOMBARD GENERAL INSURANCE CO. LTD.');
    expect(niaPreviousInsurer('hdfc ergo')).toBe('HDFC ERGO GENERAL INSURANCE CO. LTD.');
    expect(niaPreviousInsurer('HDFC')).toBe('HDFC GENERAL INSURANCE COMPANY LIMITED');
    expect(niaPreviousInsurer('New India')).toBe('THE NEW INDIA ASSURANCE COMPANY LTD.');
    expect(niaPreviousInsurer('Go Digit General Insurance Ltd')).toBe(
      'GO DIGIT GENERAL INSURANCE CO. LTD',
    );
    for (const name of NIA_PREVIOUS_INSURERS) expect(niaPreviousInsurer(name)).toBe(name);
  });

  it('none, or several that fit, is left to the advisor', () => {
    expect(niaPreviousInsurer('Acme')).toBeNull();
    expect(niaPreviousInsurer('')).toBeNull();
    expect(niaPreviousInsurer('General Insurance')).toBeNull();
  });
});
