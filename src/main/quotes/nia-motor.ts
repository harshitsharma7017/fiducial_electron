// New India: its eight motor quote forms (MOTOR on the dashboard), filled from a saved vehicle as
// far as the recordings show them. Built from:
//   new-india-2026-11-04T07-28-34-221Z: every motor product's form opened, its fields and lists;
//   new-india-2026-11-04T07-36-00-336Z: a Commercial Vehicle form filled field by field, which
//     gives the order and what the page loads between fields (the make loads its models; the
//     invoice value makes New India work out the IDV again, so the IDV is entered after it);
//   new-india-2026-12-08T06-40-23-972Z: all eight opened; a renewal on the Two Wheeler form
//     (registration number, Submit, "Please check and confirm your Variant", OK, the details New
//     India found, Previous Insurer Details); the renewal pop-ups of the Standalone OD and Pay As
//     You Drive forms ("existing policy?" No, then the registration number); a Standalone CPA cover
//     quote (start date, date of birth, disability No) to its premium.
//
// What each run does:
//   - a new vehicle (Private Car, Two Wheeler, Pay As You Drive PC, Commercial Vehicle for goods):
//     "Buy insurance for a new vehicle" and the Vehicle Details;
//   - a renewal (those four, Standalone OD PC/TW, Pay As You Drive SS): "Renew existing policy",
//     the registration number and Submit; New India looks the vehicle up and fills its details;
//     then what the saved vehicle adds (first purchase date, zone, colour, previous NCB, previous
//     insurer and expiry, IDV);
//   - Standalone CPA cover: policy start date (tomorrow), the owner's date of birth, disability No.
// The run never presses Calculate Premium, Save & Continue or Approve & Pay: the advisor finishes
// the form and presses Calculate Premium, and the app reads the premium (hand-over.ts).
import type { Vehicle } from '../../shared/contracts/vehicle';
import {
  NIA_BODY_TYPES,
  NIA_COLOURS,
  NIA_FUEL,
  NIA_GOODS_BODY_TYPES,
  NIA_GOODS_CARRYING,
  NIA_MOTOR_PRODUCT_NAMES,
  NIA_OTHER_COLOUR,
  NIA_TWO_WHEELER_FUELS,
  type NiaMotorProduct,
  type NiaMotorRun,
  niaMotorProductsFor,
  niaPreviousInsurer,
  sameName,
} from '../../shared/insurers/nia-motor';
import type { PageOp } from './page-ops';
import type { NiaHealthStep } from './nia-health';

/** The product's form, to open from the dashboard and know once open. */
export interface NiaMotorFormSpec {
  name: string;
  heading: string;
  tiles: string[];
}

export const niaMotorForm = (product: NiaMotorProduct): NiaMotorFormSpec => {
  const name = NIA_MOTOR_PRODUCT_NAMES[product];
  return { name, heading: `${name} Insurance`, tiles: [name] };
};

/** Kept for the Private Car and Two Wheeler forms' names (the vehicle's class). */
export const NIA_FORMS = {
  'private-car': niaMotorForm('private-car'),
  'two-wheeler': niaMotorForm('two-wheeler'),
} as const;

export type NiaMotorPlan =
  | {
      ok: true;
      product: NiaMotorProduct;
      form: NiaMotorFormSpec;
      steps: NiaHealthStep[];
      /** What the advisor still does on the form after the run. */
      byHand: string[];
      /** The message once everything is filled. */
      done: string;
    }
  | { ok: false; problems: string[] };

const isoDate = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** A registration number in New India's four boxes: state, RTO, series, number (MH 01 AB 1234). */
export function splitRegistration(reg: string): [string, string, string, string] | null {
  const m = /^([A-Z]{2})(\d{1,2})([A-Z]{0,3})(\d{1,4})$/.exec(
    reg.toUpperCase().replace(/[\s-]/g, ''),
  );
  return m ? [m[1]!, m[2]!.padStart(2, '0'), m[3]!, m[4]!] : null;
}

/** The forms' model objects (AngularJS), each form its own. */
const OBJ = {
  twpc: 'detailQuote.detailQuoteTWPCObj',
  cv: 'detailQuote.detailQuoteCVObj',
  payd: 'detailQuote.detailQuotePayAsYouDriveObj',
} as const;
type FormObj = (typeof OBJ)[keyof typeof OBJ];

/** A field by its AngularJS model, under any spelling AngularJS accepts. */
const byModel = (obj: FormObj, tag: string, name: string): string =>
  ['ng-model', 'data-ng-model', 'x-ng-model']
    .map((a) => `${tag}[${a}="${obj}.${name}"]`)
    .join(', ');

const VARIANT_CHECK = 'Please check and confirm your Variant';

const POLICY_HOLDER = 'Policy Holder Information: the vehicle owner (new or existing customer).';
const PERIOD = 'Policy Period: check the start date.';
const COVERS = 'Coverage Details and Additional Coverage: choose the covers.';
const PRESS = 'Press Calculate Premium yourself, and check the premium New India shows.';

/** Kept for the Private Car and Two Wheeler new-vehicle runs. */
export const NIA_BY_HAND = [POLICY_HOLDER, PERIOD, COVERS, PRESS];

export function planNiaMotorQuote(
  v: Vehicle,
  options: { today: Date; run?: NiaMotorRun },
): NiaMotorPlan {
  const product: NiaMotorProduct =
    options.run?.product ?? (v.vehicleClass === 'two-wheeler' ? 'two-wheeler' : 'private-car');
  const form = niaMotorForm(product);
  if (!niaMotorProductsFor(v).includes(product)) {
    return { ok: false, problems: [whyNot(product, v)] };
  }
  if (product === 'cpa') return planCpa(form, options.run?.ownerDateOfBirth, options.today);
  const renewal = v.condition === 'pre-owned';
  return renewal
    ? planRenewal(product, form, v, options.today)
    : planNew(product, form, v, options.today);
}

function whyNot(product: NiaMotorProduct, v: Vehicle): string {
  const name = NIA_MOTOR_PRODUCT_NAMES[product];
  if (
    (product === 'sod-pc' || product === 'sod-tw' || product === 'payd-ss') &&
    v.condition === 'new'
  ) {
    return `New India's ${name} form is for renewals only.`;
  }
  if (product === 'commercial-vehicle') {
    return "New India's Commercial Vehicle form is automated for goods-carrying vehicles only (the only kind recorded).";
  }
  return `New India's ${name} form is not for this kind of vehicle.`;
}

type Add = (label: string, op: PageOp, extra?: Omit<NiaHealthStep, 'label' | 'op'>) => void;
const stepsAdder = (): { steps: NiaHealthStep[]; add: Add } => {
  const steps: NiaHealthStep[] = [];
  return { steps, add: (label, op, extra) => steps.push({ label, op, ...extra }) };
};

/**
 * New India's "please confirm the variant" alert, answered OK when it shows. After a registration
 * lookup the run first waits for New India's answer: any of its alerts (both recorded ones read
 * "Alert": the variant to confirm, or "There is a mismatch in vehicle type and product selected").
 * Another alert than the variant's then ends the run with its text.
 */
function confirmVariant(add: Add, waitMs: number, optional: boolean): void {
  if (waitMs > 5000) {
    add(
      'Vehicle lookup',
      { op: 'waitForDialog', text: 'Alert', timeoutMs: waitMs },
      {
        dialogOk: true,
        optional,
      },
    );
  }
  add(
    'Confirm the variant',
    {
      op: 'clickButton',
      text: 'OK',
      within: VARIANT_CHECK,
      timeoutMs: waitMs > 5000 ? 3000 : waitMs,
    },
    { dialogOk: true, optional: true },
  );
}

/**
 * Opens the Vehicle Details section if New India left it closed: on 9 December 2026 (recording
 * new-india-2026-12-09T07-03-01-108Z) the form showed it collapsed after "Buy insurance for a new
 * car", its heading reading "Vehicle Details 15" (the boxes left), until it was clicked. The run
 * first gives the boxes a moment to draw (its header is a toggle: a click on an open section would
 * close it), then clicks the header only if they are still hidden.
 */
function openVehicleDetails(add: Add, shown: string, optional: boolean): void {
  add('Vehicle Details', { op: 'waitFor', selector: shown, timeoutMs: 3000 }, { optional: true });
  add(
    'Vehicle Details',
    {
      op: 'ensureShown',
      shown: { selector: shown },
      open: { link: 'Vehicle Details' },
      timeoutMs: 10_000,
    },
    optional ? { optional: true, ifMissed: 'Vehicle Details: open the section and check it.' } : {},
  );
}

function colourSteps(add: Add, obj: FormObj, colour: string, optional: boolean): void {
  const listed = NIA_COLOURS.find((c) => sameName(c, colour)) ?? NIA_OTHER_COLOUR;
  add(
    'Colour of vehicle',
    { op: 'setField', selector: byModel(obj, 'select', 'vehicleColor'), value: listed },
    { optional },
  );
  add(
    'Colour as per RC book',
    { op: 'setField', selector: byModel(obj, 'input', 'colorAsPerRCbook'), value: colour },
    { optional },
  );
}

// ---------------------------------------------------------------------------------------------
// New vehicles
// ---------------------------------------------------------------------------------------------

function planNew(
  product: NiaMotorProduct,
  form: NiaMotorFormSpec,
  v: Vehicle,
  today: Date,
): NiaMotorPlan {
  const cv = product === 'commercial-vehicle';
  const payd = product === 'payd-pc';
  const car = product === 'private-car' || payd;
  const obj: FormObj = cv ? OBJ.cv : payd ? OBJ.payd : OBJ.twpc;
  const problems: string[] = [];
  if (!cv && v.zone === 'C') {
    problems.push(
      'New India has zones A and B only for this vehicle (A: Ahmedabad, Bengaluru, Chennai, Hyderabad, Kolkata, Mumbai, New Delhi, Pune; B: rest of India). Change the zone to A or B.',
    );
  }
  if (v.registrationDate > isoDate(today)) problems.push('The registration date is in the future.');
  // A new vehicle: New India lists this year and last year only (recorded: 2026, 2025).
  const year = today.getFullYear();
  if (v.manufactureYear === undefined) problems.push('Add the year of manufacture.');
  else if (v.manufactureYear !== year && v.manufactureYear !== year - 1) {
    problems.push(`For a new vehicle New India lists the years ${year} and ${year - 1} only.`);
  }
  if (!v.make) problems.push('Add the make.');
  if (!v.model) problems.push('Add the model.');
  if (!v.variant) problems.push('Add the variant.');
  if (!v.engineNumber) problems.push('Add the engine number.');
  if (!v.chassisNumber) problems.push('Add the chassis number.');
  if (!v.colour) problems.push('Add the colour (as in the RC book).');
  if (v.invoiceValueRupees === undefined) problems.push('Add the vehicle invoice value.');
  if (!v.fuelType) problems.push('Add the type of fuel.');
  else if (product === 'two-wheeler' && !NIA_TWO_WHEELER_FUELS.includes(v.fuelType)) {
    problems.push(`New India's Two Wheeler form does not offer ${NIA_FUEL[v.fuelType]} as a fuel.`);
  }
  if (v.batteryOperated && v.fuelType && v.fuelType !== 'electric') {
    problems.push('The vehicle is marked battery operated, but its fuel is not Electric.');
  }
  if (car || cv) {
    if (v.seatingCapacity === undefined) problems.push('Add the seating capacity.');
  }
  if (car) {
    if (!v.bodyType) problems.push('Add the type of body.');
    else if (!NIA_BODY_TYPES.some((b) => sameName(b, v.bodyType!))) {
      problems.push(`New India does not list the body type "${v.bodyType}".`);
    }
  }
  if (problems.length > 0) return { ok: false, problems };

  const { steps, add } = stepsAdder();
  const m = (tag: string, name: string) => byModel(obj, tag, name);
  const byHand: string[] = [];

  // The radios by their recorded ids (the same on every form), or by model and value. The form
  // draws its body after its heading, while its lists load: wait for the radio first.
  const newVehicle = `#newVehicle1, ${m('input[value="Y"]', 'newVehicle')}`;
  add('Buy insurance for a new vehicle', {
    op: 'waitFor',
    selector: newVehicle,
    timeoutMs: 30_000,
  });
  add('Buy insurance for a new vehicle', { op: 'check', selector: newVehicle, checked: true });
  openVehicleDetails(add, m('select', 'vehicleMake'), false);
  if (cv) {
    add('Type of goods carrying', {
      op: 'setField',
      selector: m('select', 'goodsCarryingType'),
      value: NIA_GOODS_CARRYING[v.vehicleClass]!,
    });
    const body = v.bodyType
      ? NIA_GOODS_BODY_TYPES.find((b) => sameName(b, v.bodyType!))
      : undefined;
    if (body) {
      add('Type of body (Goods carrying)', {
        op: 'setField',
        selector: m('select', 'bodyGoodsCarrying'),
        value: body,
      });
    } else
      byHand.push(
        'Vehicle Details: the type of body (goods carrying) and the vehicle description.',
      );
    if (body) byHand.push('Vehicle Details: the goods carrying vehicle description.');
  }
  add('Year of manufacture', {
    op: 'setField',
    selector: m('select', 'manufactureYear'),
    value: String(v.manufactureYear),
  });
  if (payd) {
    add('Type of Private Car', {
      op: 'setField',
      selector: m('select', 'typePC'),
      value: 'Private Car',
    });
  }
  add('Make', { op: 'setField', selector: m('select', 'vehicleMake'), value: v.make! });
  // The make loads its models; the Model box is enabled once they are in.
  add(
    'Model',
    { op: 'typeahead', selector: '#vehicleModel', value: v.model!, timeoutMs: 15_000 },
    {
      dialogOk: true,
    },
  );
  // New India may ask to confirm the variant once the model is chosen (recorded on the
  // Commercial Vehicle form).
  confirmVariant(add, 2500, true);
  add(
    'Variant',
    { op: 'typeahead', selector: '#variant', value: v.variant!, timeoutMs: 15_000 },
    {
      dialogOk: true,
    },
  );
  confirmVariant(add, 1500, true);
  add('Engine no.', { op: 'setField', selector: m('input', 'engineNo'), value: v.engineNumber! });
  add('Chassis no.', { op: 'setField', selector: m('input', 'chasisNo'), value: v.chassisNumber! });
  if (v.seatingCapacity !== undefined) {
    add('Seating capacity', {
      op: 'setField',
      selector: m('input', 'seatingCapacity'),
      value: String(v.seatingCapacity),
    });
  }
  if (product === 'private-car') {
    add('Type of Private Car', {
      op: 'setField',
      selector: m('select', 'typePC'),
      value: 'Private',
    });
  }
  // For a new vehicle the first purchase is when it was bought and registered.
  add('Date of first purchase', {
    op: 'pickDate',
    input: cv ? 'input#firstPurchaseDate' : 'input#datefield2',
    date: v.registrationDate,
  });
  if (cv) {
    add('Vehicle zone', { op: 'setField', selector: m('select', 'vehicleZoneCV'), value: v.zone });
    byHand.push('Vehicle Details: the vehicle permit and IMT 23.');
    if (v.grossWeightKg !== undefined) {
      add(
        'Gross vehicle weight',
        {
          op: 'setField',
          selector: m('input', 'gvw'),
          value: String(v.grossWeightKg),
        },
        { optional: true },
      );
    }
  } else {
    add('Vehicle zone', { op: 'setField', selector: '#Zone', value: v.zone });
  }
  add('Vehicle invoice value', {
    op: 'setField',
    selector: m('input', 'vehInvoiceVal'),
    value: String(v.invoiceValueRupees),
  });
  // New India works the IDV out from the invoice value: let it, then enter the advisor's IDV.
  add('Vehicle invoice value', { op: 'pause', ms: 2000 });
  add('IDV', { op: 'setField', selector: m('input', 'vehicleIDV'), value: String(v.idvRupees) });
  colourSteps(add, obj, v.colour!, false);
  if (car) {
    add('Type of body', {
      op: 'setField',
      selector: m('select', 'bodyType'),
      value: NIA_BODY_TYPES.find((b) => sameName(b, v.bodyType!))!,
    });
  }
  // A new vehicle has no previous policy, so no no-claim bonus.
  if (cv) {
    add(
      'NCB applicable percentage',
      {
        op: 'setField',
        selector: m('select', 'applicableNCBPercent'),
        value: '0%',
      },
      { optional: true },
    );
  } else {
    add('Previous NCB', {
      op: 'check',
      selector: `#preNCB1, ${m('input[value="N"]', 'previousNCB')}`,
      checked: true,
    });
  }
  add('Type of fuel', {
    op: 'setField',
    selector: m('select', 'fuelType'),
    value: NIA_FUEL[v.fuelType!],
  });
  if (payd) {
    byHand.push(
      'Vehicle Details: whether the vehicle belongs to a group, the current odometer reading and its photo, and the driving slab.',
    );
  }
  return {
    ok: true,
    product,
    form,
    steps,
    byHand: [...byHand, POLICY_HOLDER, PERIOD, COVERS, PRESS],
    done: `New India ${form.name} form: the vehicle details are filled.`,
  };
}

// ---------------------------------------------------------------------------------------------
// Renewals
// ---------------------------------------------------------------------------------------------

function planRenewal(
  product: NiaMotorProduct,
  form: NiaMotorFormSpec,
  v: Vehicle,
  today: Date,
): NiaMotorPlan {
  const q = v.quoteDetails ?? {};
  const problems: string[] = [];
  const parts = q.registrationNumber ? splitRegistration(q.registrationNumber) : null;
  if (!q.registrationNumber) {
    problems.push('Add the registration number (Edit vehicle, Additional details).');
  } else if (!parts) {
    problems.push(
      `New India takes a registration number as state, RTO, series and number (like MH 01 AB 1234); "${q.registrationNumber}" does not fit. Enter it by hand.`,
    );
  }
  if (v.registrationDate > isoDate(today)) problems.push('The registration date is in the future.');
  if (problems.length > 0) return { ok: false, problems };

  const cv = product === 'commercial-vehicle';
  const payd = product === 'payd-pc';
  const obj: FormObj = cv ? OBJ.cv : payd ? OBJ.payd : OBJ.twpc;
  const m = (tag: string, name: string) => byModel(obj, tag, name);
  const { steps, add } = stepsAdder();
  const byHand: string[] = [];

  const renew = `#newVehicle2, ${m('input[value="N"]', 'newVehicle')}`;
  add('Renew existing policy', { op: 'waitFor', selector: renew, timeoutMs: 30_000 });
  add('Renew existing policy', { op: 'check', selector: renew, checked: true });
  // The Standalone OD and Pay As You Drive SS forms ask first whether there is an existing
  // policy; recorded answer: No (then the registration boxes show).
  add(
    'Existing policy',
    { op: 'check', selector: '#doUHaveExstPol1', checked: true },
    {
      optional: true,
    },
  );
  const [state, rto, series, number] = parts!;
  const reg = (i: number, value: string) => ({
    op: 'setField' as const,
    selector: `input#registrationNumber${i}[ng-model^="regPopupAadrilaObj."], ${['ng-model', 'data-ng-model'].map((a) => `input[${a}="regPopupAadrilaObj.registrationNumber${i}"]`).join(', ')}`,
    value,
    waitMs: i === 1 ? 10_000 : undefined,
  });
  add('Registration no.', reg(1, state));
  add('Registration no.', reg(2, rto));
  if (series) add('Registration no.', reg(3, series));
  add('Registration no.', reg(4, number));
  // Submit looks the vehicle up (Vahan); New India then asks to confirm the variant it found.
  add(
    'Registration no.: Submit',
    { op: 'clickButton', text: 'Submit', timeoutMs: 5000 },
    {
      dialogOk: true,
    },
  );
  confirmVariant(add, 45_000, true);
  openVehicleDetails(add, m('select', 'vehicleMake'), true);
  byHand.push(
    'Vehicle Details: check what New India found for the registration number (make, model, variant).',
  );

  // What the saved vehicle adds to what New India found. A box New India filled and locked is
  // left as it is (the step is skipped).
  const opt = { optional: true } as const;
  if (!cv) {
    add(
      'Date of first purchase',
      { op: 'pickDate', input: 'input#datefield2', date: v.registrationDate, waitMs: 10_000 },
      {
        optional: true,
        ifMissed: 'Vehicle Details: the date of first purchase.',
      },
    );
    if (v.zone !== 'C')
      add('Vehicle zone', { op: 'setField', selector: '#Zone', value: v.zone }, opt);
    else byHand.push('Vehicle Details: the vehicle zone (New India has A and B only).');
  } else {
    add(
      'Vehicle zone',
      { op: 'setField', selector: m('select', 'vehicleZoneCV'), value: v.zone },
      opt,
    );
  }
  if (v.colour) colourSteps(add, obj, v.colour, true);
  else byHand.push('Vehicle Details: the colour of the vehicle.');
  // No-claim bonus: none after a claim last year (or 0%); otherwise Yes, and the advisor
  // chooses the percentage New India asks for.
  const noNcb = v.claimLastYear === true || v.previousNcbPercent === 0;
  const hasNcb = v.claimLastYear === false && (v.previousNcbPercent ?? 0) > 0;
  if (!cv && (noNcb || hasNcb)) {
    add(
      'Previous NCB',
      {
        op: 'check',
        selector: noNcb
          ? `#preNCB1, ${m('input[value="N"]', 'previousNCB')}`
          : `#preNCB0, ${m('input[value="Y"]', 'previousNCB')}`,
        checked: true,
      },
      { optional: true, ifMissed: 'Vehicle Details: the previous NCB.' },
    );
    if (hasNcb)
      byHand.push(`Vehicle Details: the NCB percentage (${v.previousNcbPercent}% saved).`);
  } else byHand.push('Vehicle Details: the previous NCB.');

  // Previous Insurer Details (recorded on the Two Wheeler renewal).
  if (!cv) {
    add(
      'Previous Insurer Details',
      {
        op: 'ensureShown',
        shown: { selector: '#previousInsurerName' },
        open: { link: 'Previous Insurer Details' },
        timeoutMs: 8000,
      },
      opt,
    );
    const insurer = q.previousInsurer ? niaPreviousInsurer(q.previousInsurer) : null;
    if (insurer) {
      add(
        'Name of previous insurer',
        { op: 'setField', selector: '#previousInsurerName', value: insurer },
        {
          optional: true,
          ifMissed: 'Previous Insurer Details: the name of the previous insurer.',
        },
      );
    } else {
      byHand.push(
        q.previousInsurer
          ? `Previous Insurer Details: the previous insurer (New India lists no single insurer named "${q.previousInsurer}").`
          : 'Previous Insurer Details: the name of the previous insurer.',
      );
    }
    if (q.previousPolicyEnd) {
      add(
        'Previous policy expiry date',
        {
          op: 'pickDate',
          input: 'input#previousPolicyExpDate',
          date: q.previousPolicyEnd,
        },
        { optional: true, ifMissed: 'Previous Insurer Details: the previous policy expiry date.' },
      );
    } else byHand.push('Previous Insurer Details: the previous policy expiry date.');
    byHand.push("Previous Insurer Details: the previous policy number and the insurer's address.");
  } else {
    byHand.push('Previous Insurer Details: as New India asks them.');
  }
  // The advisor's IDV last: New India may say it is out of its range (its message ends the run).
  add(
    'IDV',
    { op: 'setField', selector: m('input', 'vehicleIDV'), value: String(v.idvRupees) },
    {
      optional: true,
      ifMissed: `Vehicle Details: the IDV (₹${v.idvRupees} saved).`,
    },
  );
  if (product === 'sod-pc' || product === 'sod-tw' || product === 'payd-ss') {
    byHand.push(
      "The app answered No to New India's existing-policy question, as recorded. If the vehicle's policy is with New India, start the form again by hand.",
    );
  }
  if (payd || product === 'payd-ss') {
    byHand.push('Vehicle Details: the odometer reading and its photo, and the driving slab.');
  }
  return {
    ok: true,
    product,
    form,
    steps,
    byHand: [...byHand, POLICY_HOLDER, PERIOD, COVERS, PRESS],
    done: `New India ${form.name} form: the registration number is looked up and the vehicle details are filled.`,
  };
}

// ---------------------------------------------------------------------------------------------
// Standalone CPA cover
// ---------------------------------------------------------------------------------------------

function planCpa(form: NiaMotorFormSpec, dob: string | undefined, today: Date): NiaMotorPlan {
  if (!dob) return { ok: false, problems: ["Enter the owner-driver's date of birth."] };
  const t = isoDate(today);
  const [y, mo, d] = dob.split('-').map(Number) as [number, number, number];
  const eighteen = `${y + 18}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  if (dob >= t) return { ok: false, problems: ['The date of birth is not in the past.'] };
  if (eighteen > t) return { ok: false, problems: ['The owner-driver must be 18 or older.'] };
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  const { steps, add } = stepsAdder();
  add('Policy Period', {
    op: 'ensureShown',
    shown: { selector: '#policyStartDate' },
    open: { link: 'Policy Period' },
    timeoutMs: 30_000,
  });
  add('Policy start date', {
    op: 'pickDate',
    input: 'input#policyStartDate',
    date: isoDate(tomorrow),
  });
  add('Member Information', {
    op: 'ensureShown',
    shown: { selector: '#dateOfBirth' },
    open: { link: 'Member Information' },
    timeoutMs: 8000,
  });
  // Typed when the box takes it (it is not read-only), else picked from the calendar.
  add(
    'Date of Birth',
    { op: 'typeDate', input: 'input#dateOfBirth', date: dob },
    { optional: true },
  );
  add('Date of Birth', { op: 'pickDate', input: 'input#dateOfBirth', date: dob });
  add('Disability', { op: 'check', selector: '#disabilityYesNo1', checked: true });
  return {
    ok: true,
    product: 'cpa',
    form,
    steps,
    byHand: [
      'Policy Period: the start date is tomorrow; change it if the cover should start later.',
      'Member Information: check the relationship and sum insured New India shows.',
      'Press Calculate Premium yourself; the app reads the premium New India shows.',
    ],
    done: `New India ${form.name} form: the start date and the owner's date of birth are filled.`,
  };
}
