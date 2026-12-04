// Runs Go Digit's motor quick quote in Digit Plus, as the advisor recorded it
// (go-digit-2026-12-01T11-44-49-600Z; src/shared/insurers/digit.ts):
//   plus.godigit.com/#/motor-new → Select Product Type → Vehicle with Registration, Individual,
//   Bharat series No → Registration Number → Search (Digit fills the brand and variant in) →
//   City, Pincode → Get Quote → "Please verify … Do you want to proceed?" Yes → Previous Policy
//   Expiry Date, claim, NCB → Get Quote → "Final Premium ₹ 2251.20".
// A registered vehicle is quoted through to the premium. A brand new vehicle (its form was not
// recorded) is taken to the form with Brand new vehicle chosen, then handed to the advisor, who
// fills it and presses Stop & make PDF once the premium shows. Below the premium Digit asks for
// the proposal (name, KYC, payment): the app never goes there, and presses nothing after the
// premium shows. Each run is traced (diagnostics/go-digit-…json) when it does not end ready.
import type { PortalPage } from '../insurers/portal-host';
import { traced, type RunTrace } from './run-trace';
import type { Vehicle } from '../../shared/contracts/vehicle';
import {
  DIGIT_PRODUCT_TYPES,
  digitCity,
  digitProductType,
  type DigitMotorRun,
} from '../../shared/insurers/digit';
import { exec, runPause, type QuoteRunResult } from './run-uiic-health';
import { FillProgress, handedOver } from './hand-over';
import type { PageOp } from './page-ops';

export const DIGIT_MOTOR_URL = 'https://plus.godigit.com/#/motor-new';

const PRODUCT_TYPE = '#vehilce_type'; // Digit's own spelling.
const REGISTRATION = '#registrationNumber';
const SEARCH = 'button[name="Search"]';
const BRAND = '#vehicleBrand';
const CITY = '#city';
const PINCODE = '#pincode';
const EXPIRY = '#policyExpiryDate';
const NCB = '#ncb';
const GET_QUOTE = 'app-footer button';
const VERIFY_YES = 'app-quick-quote-verification button';
const radio = (name: string, value: string) => `input[name="${name}"][value="${value}"]`;
const FINAL_PREMIUM = { op: 'readAmount', label: 'Final Premium', timeoutMs: 60_000 } as const;

/** Why this vehicle and run cannot be filled in (nothing is touched). */
export function digitMotorProblems(vehicle: Vehicle, run: DigitMotorRun): string[] {
  const problems: string[] = [];
  if (!digitProductType(vehicle)) {
    problems.push(
      "Go Digit's quote is automated for private cars and two-wheelers only (a commercial vehicle's category, usage and body type were not recorded).",
    );
  }
  if (vehicle.condition !== 'new') {
    if (!run.registrationNumber) problems.push('Add the registration number.');
    else if (/^\d{2}BH/.test(run.registrationNumber)) {
      problems.push(
        "A Bharat series (BH) number takes Digit's other form, which was not recorded: quote it on Digit Plus by hand.",
      );
    }
    if (!digitCity(vehicle.quoteDetails?.rtoCity)) {
      problems.push("Add the RTO city in the vehicle's Additional details (Quote details).");
    }
    if (!vehicle.quoteDetails?.previousPolicyEnd) {
      problems.push("Add the previous policy's end date in the vehicle's Additional details.");
    }
  }
  return problems;
}

type DigitDeps = {
  /** Go Digit's pages (tabs): its portal first. */
  windows: () => PortalPage[];
  vehicle: Vehicle;
  run: DigitMotorRun;
  /** The motor quote page (the harness serves its own copy). */
  motorUrl?: string;
  diagnose?: (name: string, data: unknown) => string | null;
};

export async function runDigitMotorQuote(deps: DigitDeps): Promise<QuoteRunResult> {
  return traced(
    deps.diagnose,
    'go-digit',
    'digit-motor',
    deps.windows,
    "How Digit Plus's motor quote was opened",
    (trace) => runMotor(deps, trace),
  );
}

async function runMotor(deps: DigitDeps, trace: RunTrace): Promise<QuoteRunResult> {
  const { vehicle, run } = deps;
  const problems = digitMotorProblems(vehicle, run);
  if (problems.length > 0) {
    return {
      outcome: 'refused',
      step: null,
      message: 'This vehicle cannot be quoted on Go Digit automatically.',
      problems,
    };
  }
  const product = digitProductType(vehicle)!;
  const isNew = vehicle.condition === 'new';
  const named = isNew ? 'new vehicle' : run.registrationNumber!;
  const q = vehicle.quoteDetails ?? {};
  const motorUrl = deps.motorUrl ?? DIGIT_MOTOR_URL;
  const motorOrigin = new URL(motorUrl).origin;
  const pages = () => deps.windows().filter((w) => !w.isDestroyed());

  // 1. A fresh quote form: Digit Plus's motor page, loaded again (a form left from before is not
  // reused). The tab must be signed in: on Digit's sign-in page it is not.
  const page =
    pages().find((p) => p.webContents.getURL().startsWith(`${motorOrigin}/`)) ?? pages()[0];
  if (!page) {
    return {
      outcome: 'refused',
      step: null,
      message: 'Open Go Digit and sign in, then try again.',
      problems: [],
    };
  }
  trace.note('Opening the motor quote', { from: page.webContents.getURL() });
  await Promise.race([
    Promise.resolve(page.webContents.loadURL(motorUrl)).catch(() => undefined),
    runPause(30_000),
  ]);
  const wc = page.webContents;
  const form = await exec(wc, { op: 'waitFor', selector: PRODUCT_TYPE, timeoutMs: 45_000 });
  if (!form.ok) {
    page.focus();
    const signedOut = !wc.getURL().startsWith(`${motorOrigin}/`);
    return {
      outcome: signedOut ? 'refused' : 'failed',
      step: 'Open the motor quote',
      message: signedOut
        ? 'Go Digit is not signed in: sign in on its tab (mobile number and OTP), then press again.'
        : `Digit Plus did not show its motor quote form (${form.detail ?? 'unknown'}). Open Motor Insurance by hand, then press again.`,
      problems: [],
    };
  }
  trace.note('The motor quote form opened');

  // Once the form is open, a step that fails hands it over: the advisor finishes it on Digit Plus
  // and gets the premium, and the app reads it and saves the PDF (hand-over.ts).
  const progress = new FillProgress([{ label: 'Read the premium', op: FINAL_PREMIUM }]);
  const handOver = (label: string, why: string): QuoteRunResult => {
    page.focus();
    return handedOver({
      insurer: 'Go Digit',
      page,
      progress,
      stopped: { label, why },
      compose: (read) => ({
        outcome: 'ready',
        step: null,
        message: `Go Digit: the Final Premium shown is ₹${read.value ?? ''}.`,
        problems: [],
        premium: {
          label: `Go Digit motor, ${named}`,
          amount: (read.value ?? '').replace(/[^\d.]/g, ''),
        },
        amountLabel: 'Final premium',
      }),
    });
  };
  const step = async (label: string, op: PageOp): Promise<QuoteRunResult | null> => {
    const result = await exec(wc, op);
    if (result.ok) return null;
    return handOver(label, `Digit Plus did not take this step (${result.detail ?? 'unknown'}).`);
  };
  const steps = async (
    list: readonly (readonly [string, PageOp])[],
  ): Promise<QuoteRunResult | null> => {
    for (const [label, op] of list) {
      const stop = await step(label, op);
      if (stop) return stop;
      await runPause(400);
    }
    return null;
  };

  // 2. Product type and policy type.
  const kind = await steps([
    [
      `Select Product Type: ${DIGIT_PRODUCT_TYPES[product]}`,
      { op: 'setField', selector: PRODUCT_TYPE, value: product },
    ],
    [
      isNew ? 'Brand new vehicle' : 'Vehicle with Registration',
      { op: 'check', selector: radio('policyType', isNew ? 'N' : 'O'), checked: true },
    ],
  ]);
  if (kind) return kind;
  if (isNew) {
    return handOver(
      'Vehicle details (Brand new vehicle)',
      "Digit's Brand new vehicle form has not been recorded, so the app chose it and stops here. Fill the vehicle's brand, variant and city on Digit Plus, press Get Quote",
    );
  }

  // 3. The owner, the number, and Digit's own look-up of the vehicle.
  const lookUp = await steps([
    [
      'Owner: Individual',
      { op: 'check', selector: radio('ownershipType', 'NATURALPERSON'), checked: true },
    ],
    [
      'Bharat series number: No',
      { op: 'check', selector: radio('isBharatRegistrationNumber', 'false'), checked: true },
    ],
    [
      'Registration Number',
      { op: 'setField', selector: REGISTRATION, value: run.registrationNumber! },
    ],
    ['Search', { op: 'clickSelector', selector: SEARCH, timeoutMs: 5000 }],
  ]);
  if (lookUp) return lookUp;
  const found = await exec(wc, { op: 'waitForValue', selector: BRAND, timeoutMs: 30_000 });
  trace.note(found.ok ? 'Digit found the vehicle' : 'Digit did not fill the vehicle in');
  if (!found.ok) {
    return handOver(
      'Search',
      `Digit did not fill the vehicle's brand in for ${named} within 30 seconds (check the message on Digit's page, and the number).`,
    );
  }

  // 4. Where it is registered, and the owner's pincode if given.
  const city = digitCity(q.rtoCity)!;
  const cityShown = await exec(wc, { op: 'readValue', selector: CITY, timeoutMs: 1500 });
  if (!cityShown.ok || !cityShown.value) {
    const pick = await exec(wc, {
      op: 'pickOption',
      selector: CITY,
      type: city,
      options: [city],
      startsWith: true,
      suggestMs: 8000,
      timeoutMs: 10_000,
    });
    if (!pick.ok) {
      return handOver(
        'City',
        `Digit offers no city reading "${city}" (${pick.detail ?? 'unknown'}).`,
      );
    }
  }
  if (run.pincode) {
    const pin = await exec(wc, {
      op: 'pickOption',
      selector: PINCODE,
      type: run.pincode,
      options: [run.pincode],
      suggestMs: 8000,
      timeoutMs: 10_000,
    });
    if (!pin.ok) {
      return handOver(
        'Pincode',
        `Digit offers no pincode ${run.pincode} for ${city} (${pin.detail ?? 'unknown'}).`,
      );
    }
  }

  // 5. The policy being renewed: its end date, a claim in it, and the no-claim bonus. Digit shows
  // these boxes once it has the vehicle (or after the verify question): each is filled where shown.
  const previous = async (): Promise<QuoteRunResult | null> => {
    if ((await exec(wc, { op: 'waitFor', selector: EXPIRY, timeoutMs: 1500 })).ok) {
      const s = await step('Previous Policy Expiry Date', {
        op: 'setField',
        selector: EXPIRY,
        value: q.previousPolicyEnd!,
      });
      if (s) return s;
    }
    const claim = radio('claimLastYear', vehicle.claimLastYear ? 'true' : 'false');
    if ((await exec(wc, { op: 'waitFor', selector: claim, timeoutMs: 1000 })).ok) {
      const s = await step('Claim in the last policy', {
        op: 'check',
        selector: claim,
        checked: true,
      });
      if (s) return s;
    }
    if (
      !vehicle.claimLastYear &&
      vehicle.previousNcbPercent !== undefined &&
      (await exec(wc, { op: 'waitFor', selector: NCB, timeoutMs: 1000 })).ok
    ) {
      const s = await step('NCB', {
        op: 'matSelect',
        selector: NCB,
        pick: { text: String(vehicle.previousNcbPercent), exact: true },
        timeoutMs: 5000,
      });
      if (s) return s;
    }
    return null;
  };
  const before = await previous();
  if (before) return before;

  // 6. Get Quote; Digit asks to verify the number, brand and variant (Yes), may then ask for the
  // previous policy, and Get Quote once more works the premium out.
  const getQuote = {
    op: 'clickSelector',
    selector: GET_QUOTE,
    text: 'Get Quote',
    timeoutMs: 10_000,
  } as const;
  const first = await step('Get Quote', getQuote);
  if (first) return first;
  const verify = await exec(wc, {
    op: 'clickSelector',
    selector: VERIFY_YES,
    text: 'Yes',
    timeoutMs: 10_000,
  });
  trace.note(verify.ok ? 'Answered Yes to verify the vehicle' : 'No verify question');
  let premium = await exec(wc, { ...FINAL_PREMIUM, timeoutMs: 5000 });
  if (!premium.ok || !premium.value) {
    const after = await previous();
    if (after) return after;
    const again = await step('Get Quote', getQuote);
    if (again) return again;
    premium = await exec(wc, FINAL_PREMIUM);
  }
  if (!premium.ok || !premium.value) {
    return handOver(
      'Get Quote',
      `Digit did not show the Final Premium (${premium.detail ?? 'unknown'}; check the message on Digit's page).`,
    );
  }

  // 7. The premium, at Digit's own IDV (shown as "IDV Applied").
  const amount = premium.value;
  const idv = await exec(wc, {
    op: 'readValue',
    selector: 'app-idv-section input[type="number"]',
    timeoutMs: 2000,
  });
  const idvShown = idv.ok && idv.value ? idv.value.replace(/[^\d]/g, '') : '';
  page.focus();
  const label = `Go Digit motor, ${named}${idvShown ? `, IDV ₹${Number(idvShown).toLocaleString('en-IN')}` : ''}`;
  return {
    outcome: 'ready',
    step: null,
    message: `Go Digit worked the premium out: ₹${amount} (Final Premium, ${DIGIT_PRODUCT_TYPES[product]}). The app pressed nothing past Get Quote.`,
    problems: [],
    premium: { label, amount: amount.replace(/[^\d.]/g, '') },
    amountLabel: 'Final premium',
  };
}
