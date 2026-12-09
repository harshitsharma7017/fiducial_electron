// Runs Go Digit's motor quick quote in Digit Plus, as the advisor recorded it
// (go-digit-2026-12-01T11-44-49-600Z and, for a new vehicle, go-digit-2026-12-09T06-19-24-557Z;
// src/shared/insurers/digit.ts):
//   plus.godigit.com/#/motor-new → Select Product Type → Vehicle with Registration, Individual,
//   Bharat series No → Registration Number → Search (Digit fills the brand and variant in) →
//   City, Pincode → Get Quote → "Please verify … Do you want to proceed?" Yes → Previous Policy
//   Expiry Date, claim, NCB → Get Quote → "Final Premium ₹ 2251.20".
//   A new vehicle: Brand new vehicle → RTO Code (optional), Vehicle Brand, Fuel Type, Vehicle
//   Variant, Chassis Number, Engine Number, City, Pincode → Get Quote, the same way on.
// A registered vehicle is searched by the number saved with it. Whatever the vehicle lacks (no
// number, RTO city, previous policy end, make, variant, chassis or engine number) is left for the
// advisor: the app fills the rest, then hands the form over without pressing Get Quote, listing
// what is left; the advisor presses Get Quote and Stop & make PDF once the premium shows. With
// everything there, the app presses Get Quote and reads the premium itself. Below the premium
// Digit asks for the proposal (name, KYC, payment): the app never goes there, and presses nothing
// after the premium shows. Each run is traced (diagnostics/go-digit-…json) when it does not end
// ready.
import type { PortalPage } from '../insurers/portal-host';
import { traced, type RunTrace } from './run-trace';
import type { Vehicle } from '../../shared/contracts/vehicle';
import {
  DIGIT_FUEL,
  DIGIT_PRODUCT_TYPES,
  digitCity,
  digitProductType,
  digitRegistrationNumber,
  digitRtoCode,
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
const FUEL = '#fuelType';
const VARIANT = '#vehicleVariant';
const CHASSIS = '#chassisg'; // Digit's own ids.
const ENGINE = '#enginef';
const EXPIRY = '#policyExpiryDate';
const NCB = '#ncb';
const GET_QUOTE = 'app-footer button';
const VERIFY_YES = 'app-quick-quote-verification button';
const radio = (name: string, value: string) => `input[name="${name}"][value="${value}"]`;
const FINAL_PREMIUM = { op: 'readAmount', label: 'Final Premium', timeoutMs: 60_000 } as const;

/** Why this vehicle cannot be filled in at all (nothing is touched). */
export function digitMotorProblems(vehicle: Vehicle): string[] {
  return digitProductType(vehicle)
    ? []
    : [
        "Go Digit's quote is automated for private cars and two-wheelers only (a commercial vehicle's category, usage and body type were not recorded).",
      ];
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
  const problems = digitMotorProblems(vehicle);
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
  const registration = digitRegistrationNumber(vehicle, run);
  const named = isNew
    ? [vehicle.make, vehicle.model].filter(Boolean).join(' ') || 'new vehicle'
    : (registration ?? 'registered vehicle');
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
  // and gets the premium, and the app reads it and saves the PDF (hand-over.ts). What the vehicle
  // lacks is skipped and listed (`left`); the form is handed over before Get Quote if any is.
  const progress = new FillProgress([{ label: 'Read the premium', op: FINAL_PREMIUM }]);
  const left: string[] = [];
  const handOver = (label: string | null, why?: string): QuoteRunResult => {
    page.focus();
    return handedOver({
      insurer: 'Go Digit',
      page,
      progress,
      button: 'Get Quote',
      toDo: left,
      ...(label ? { stopped: { label, why: why ?? 'see what is left below' } } : {}),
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
  /** A box the advisor can fill instead: a failure is listed, and the run goes on. */
  const fill = async (label: string, op: PageOp, why: string): Promise<boolean> => {
    const result = await exec(wc, op);
    if (!result.ok) left.push(`${label}: ${why} (${result.detail ?? 'unknown'}).`);
    await runPause(400);
    return result.ok;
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

  // 2. Product type, policy type and the owner.
  const kind = await steps([
    [
      `Select Product Type: ${DIGIT_PRODUCT_TYPES[product]}`,
      { op: 'setField', selector: PRODUCT_TYPE, value: product },
    ],
    [
      isNew ? 'Brand new vehicle' : 'Vehicle with Registration',
      { op: 'check', selector: radio('policyType', isNew ? 'N' : 'O'), checked: true },
    ],
    [
      'Owner: Individual',
      { op: 'check', selector: radio('ownershipType', 'NATURALPERSON'), checked: true },
    ],
  ]);
  if (kind) return kind;

  /** Where it is registered (unless Digit filled it in), and the owner's pincode if given. */
  const place = async (): Promise<void> => {
    const city = digitCity(q.rtoCity);
    const cityShown = await exec(wc, { op: 'readValue', selector: CITY, timeoutMs: 1500 });
    if (!cityShown.ok || !cityShown.value) {
      if (!city) left.push("City: no RTO city is saved in the vehicle's Additional details.");
      else
        await fill(
          'City',
          {
            op: 'pickOption',
            selector: CITY,
            type: city,
            options: [city],
            startsWith: true,
            suggestMs: 8000,
            timeoutMs: 10_000,
          },
          `Digit offers no city reading "${city}"`,
        );
    }
    if (run.pincode) {
      await fill(
        'Pincode',
        {
          op: 'pickOption',
          selector: PINCODE,
          type: run.pincode,
          options: [run.pincode],
          suggestMs: 8000,
          timeoutMs: 10_000,
        },
        `Digit offers no pincode ${run.pincode}`,
      );
    }
  };

  if (isNew) {
    // 3. A new vehicle: Digit's Brand new vehicle form, from the saved vehicle.
    const rto = digitRtoCode(q.registrationNumber);
    if (rto) {
      await fill(
        'RTO Code',
        { op: 'setField', selector: REGISTRATION, value: rto },
        'Digit did not take it',
      );
    }
    if (!vehicle.make) left.push('Vehicle Brand: no make is saved with the vehicle.');
    else {
      // Digit lists make and model together ("Maruthisan Pvt Ltd Ms 3.0"), found by the make.
      const brand = await fill(
        'Vehicle Brand',
        {
          op: 'pickOption',
          selector: BRAND,
          type: vehicle.make,
          options: vehicle.model
            ? [`${vehicle.make} ${vehicle.model}`, vehicle.model]
            : [vehicle.make],
          contains: !!vehicle.model,
          startsWith: !vehicle.model,
          suggestMs: 8000,
          timeoutMs: 10_000,
        },
        `Digit lists no brand reading "${[vehicle.make, vehicle.model].filter(Boolean).join(' ')}"`,
      );
      if (brand && !vehicle.model) {
        left.push(
          'Vehicle Brand: no model is saved, so the first one of the make was chosen; check it.',
        );
      }
      const fuel = vehicle.fuelType ? DIGIT_FUEL[vehicle.fuelType] : undefined;
      if (brand && fuel) {
        await fill(
          'Fuel Type',
          { op: 'setField', selector: FUEL, value: fuel },
          `Digit offers no "${fuel}" for this brand`,
        );
      }
      if (!vehicle.variant) left.push('Vehicle Variant: no variant is saved with the vehicle.');
      else if (brand) {
        await fill(
          'Vehicle Variant',
          {
            op: 'pickOption',
            selector: VARIANT,
            type: vehicle.variant,
            options: [vehicle.variant],
            contains: true,
            suggestMs: 8000,
            timeoutMs: 10_000,
          },
          `Digit lists no variant reading "${vehicle.variant}"`,
        );
      } else left.push('Vehicle Variant: choose it once the brand is chosen.');
    }
    for (const [label, selector, value] of [
      ['Chassis Number', CHASSIS, vehicle.chassisNumber],
      ['Engine Number', ENGINE, vehicle.engineNumber],
    ] as const) {
      if (!value) left.push(`${label}: none is saved with the vehicle.`);
      else await fill(label, { op: 'setField', selector, value }, 'Digit did not take it');
    }
    await place();
  } else {
    // 3. A registered vehicle: the number saved with it, and Digit's own look-up.
    if (!registration) {
      left.push(
        "Registration Number: none is saved in the vehicle's Additional details; type it and press Search.",
      );
      return handOver('Registration Number', 'no registration number is saved for this vehicle');
    }
    if (/^\d{2}BH/.test(registration)) {
      left.push(`Bharat series number: answer Yes, type ${registration} and press Search.`);
      return handOver(
        'Bharat series number',
        "a Bharat series (BH) number takes Digit's other form, which was not recorded",
      );
    }
    const lookUp = await steps([
      [
        'Bharat series number: No',
        { op: 'check', selector: radio('isBharatRegistrationNumber', 'false'), checked: true },
      ],
      ['Registration Number', { op: 'setField', selector: REGISTRATION, value: registration }],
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
    await place();
  }

  // 4. The policy being renewed: a claim in it, the no-claim bonus and its end date. Digit shows
  // these boxes once it has the vehicle (or after the verify question): each is filled where shown.
  const previous = async (): Promise<QuoteRunResult | null> => {
    if (isNew) return null;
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
      await fill(
        'NCB',
        {
          op: 'matSelect',
          selector: NCB,
          pick: { text: String(vehicle.previousNcbPercent), exact: true },
          timeoutMs: 5000,
        },
        `Digit did not take ${vehicle.previousNcbPercent}%`,
      );
    }
    if ((await exec(wc, { op: 'waitFor', selector: EXPIRY, timeoutMs: 1500 })).ok) {
      if (!q.previousPolicyEnd) {
        const item =
          "Previous Policy Expiry Date: none is saved in the vehicle's Additional details.";
        if (!left.includes(item)) left.push(item);
      } else {
        const s = await step('Previous Policy Expiry Date', {
          op: 'setField',
          selector: EXPIRY,
          value: q.previousPolicyEnd,
        });
        if (s) return s;
      }
    }
    return null;
  };
  const before = await previous();
  if (before) return before;
  if (left.length > 0) return handOver(null);

  // 5. Get Quote; Digit asks to verify the number, brand and variant (Yes), may then ask for the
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
    if (left.length > 0) return handOver(null);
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

  // 6. The premium, at Digit's own IDV (shown as "IDV Applied").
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
