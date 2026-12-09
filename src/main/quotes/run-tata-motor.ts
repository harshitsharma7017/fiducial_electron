// Runs Tata AIG's motor products on its producer site, as far as the advisor recorded them
// (tata-aig-2026-12-09T06-12-17-809Z; src/shared/insurers/tata.ts). The product's page is opened
// by its address in Tata AIG's signed-in tab (its tiles' clicks were not recorded), then:
//   PC Single Click Quote: the registration number in its one box and Fetch Details.
//   Private Car: Tata's Customer Details, then Quick Quote (never Fetch, its customer search) to
//     the plan page; the registration number in Tata's four boxes and Fetch Vehicle Details; a new
//     car: "I don't have registration number", then Plan Details (New Business, Individual, the
//     plan by the vehicle's cover), never Proceed.
//   Two Wheeler: the registration number in Tata's four boxes and Fetch vehicle details (Tata looks
//     the vehicle up and fills it in); a new one: "I don't have a registration number".
//   Standalone CPA: the Plan Details page, for the advisor (its defaults are as recorded).
// It fills what it can (request of 9 December 2026: "implement all Tata AIG motor quotes"): a
// registration number missing or not in Tata's four-box form (a Bharat series number) leaves the
// form open for the advisor, with what to enter. The advisor finishes the form and presses Get IDV
// and Premium; the app reads the premium (hand-over.ts).
// The app presses only Tata's look-ups (Fetch …), Quick Quote and its new-vehicle switch, never Get IDV and
// Premium, Proceed, Next or anything after: Proceed creates a quote on Tata's side and asks for the
// customer (a proposal).
import type { PortalPage } from '../insurers/portal-host';
import type { Vehicle } from '../../shared/contracts/vehicle';
import {
  TATA_MOTOR_PRODUCT_NAMES,
  TATA_MOTOR_URLS,
  type TataMotorProduct,
  type TataMotorRun,
  tataMotorProductsFor,
} from '../../shared/insurers/tata';
import { splitRegistration } from './nia-motor';
import { exec, runPause, type QuoteRunResult } from './run-uiic-health';
import { FillProgress, GUESSED_READING, handedOver } from './hand-over';
import type { PageOp } from './page-ops';

/** Tata's answer when the registration number is not of this kind of vehicle (recorded). */
const WRONG_CLASS = 'Invalid vehicle class, please check your registration no.';
/** Two Wheeler's premium caption (recorded), then the usual captions for the car forms. */
const TATA_PREMIUM: PageOp = {
  ...(GUESSED_READING as Extract<PageOp, { op: 'readAmount' }>),
  label: 'Policy Premium',
  alsoLabels: [
    (GUESSED_READING as Extract<PageOp, { op: 'readAmount' }>).label,
    ...((GUESSED_READING as Extract<PageOp, { op: 'readAmount' }>).alsoLabels ?? []),
  ],
  timeoutMs: 60_000,
};

/** Each form, as recorded: its first box, the registration boxes, and its buttons. */
interface TataForm {
  /**
   * A page opened first and the button on it that leads to the form (Private Car: Tata's Customer
   * Details, then Quick Quote, which skips the customer search; recording of 9 December 2026).
   */
  via?: { first: string; button: string };
  /** Shown once the form is open. */
  first: string;
  /** One box for the whole number, or four (state, RTO, series, number) by prefix 1-4. */
  registration: { one: string } | { four: string };
  /** Tata's look-up of the vehicle. */
  fetch: string;
  /** Shown once Tata has filled the vehicle in (Two Wheeler: its engine number box). */
  filled?: string;
  /** The new-vehicle switch. */
  newVehicle?: string;
  /** What the advisor does once the app hands over. */
  toDo: string[];
  /** For a new vehicle. */
  toDoNew?: string[];
  /** A new vehicle's Plan Details, shown after the new-vehicle switch (Private Car, recorded). */
  newPlan?: boolean;
}

const PRESS_PREMIUM = 'Press Get IDV and Premium yourself; the app reads the premium.';

const FORMS: Record<Exclude<TataMotorProduct, 'sacpa'>, TataForm> = {
  'pc-single-click': {
    first: '#register_number',
    registration: { one: '#register_number' },
    fetch: 'Fetch Details',
    toDo: [
      'Go on from what Tata shows for the registration number: the car, the previous policy and the plan.',
      PRESS_PREMIUM,
    ],
  },
  'private-car': {
    via: { first: '#custId', button: 'Quick Quote' },
    first: '#register_no1',
    registration: { four: '#register_no' },
    fetch: 'Fetch Vehicle Details',
    newVehicle: "I don't have registration number",
    toDo: [
      'Check the car Tata found (make, model, variant), the RTO and the pincode.',
      'The previous policy (insurer, dates, claims and NCB) and the plan and covers.',
      PRESS_PREMIUM,
    ],
    toDoNew: [
      'Plan Details: check the customer type (Individual; Organization for a company-owned car) and the plan, then press Proceed yourself.',
      "The new car's details: make, model, variant, RTO, registration date and pincode.",
      'The covers.',
      PRESS_PREMIUM,
    ],
    newPlan: true,
  },
  'two-wheeler': {
    first: '#enterRegistrationNumber1',
    registration: { four: '#enterRegistrationNumber' },
    fetch: 'Fetch vehicle details',
    filled: '#engineNo',
    newVehicle: "I don't have a registration number",
    toDo: [
      "Check the vehicle Tata found (make, model, variant) and choose the owner's pincode.",
      'Previous Policy Dates and NCB: the previous policy (Yes or No) and its details.',
      'Policy Start Date and CPA Details: the start date and the owner-driver cover.',
      PRESS_PREMIUM,
    ],
    toDoNew: [
      "The new two-wheeler's details: make, model, variant, RTO and the owner's pincode.",
      'Policy Start Date and CPA Details: the start date and the owner-driver cover.',
      PRESS_PREMIUM,
    ],
  },
};

// Standalone CPA shows no premium on Plan Details: Proceed creates a quote on Tata's side, then
// asks for the customer, a nominee and the vehicle, and the premium shows only after them (not
// reached in the recording). Kept as a hand-over at Plan Details (decision of 9 December 2026).
const SACPA_TO_DO = [
  'Plan Details: New Business (or Roll Over when renewing a Standalone CPA policy), the start date, and whether the owner holds another personal accident policy.',
  "Tata shows no premium yet: press Proceed yourself (it creates a quote on Tata AIG's side), then fill the customer, the nominee and the vehicle, pressing Next on each page.",
  'When Tata shows the premium, press Stop & make PDF in the app.',
];

/** Why this vehicle and run cannot be filled in (nothing is touched). */
export function tataMotorProblems(vehicle: Vehicle, run: TataMotorRun): string[] {
  const name = TATA_MOTOR_PRODUCT_NAMES[run.product];
  if (!tataMotorProductsFor(vehicle).includes(run.product)) {
    return [
      run.product === 'pc-single-click' && vehicle.vehicleClass === 'private-car'
        ? `Tata AIG's ${name} looks a car up by its registration number: a registered car only (use Private Car for a new one).`
        : `Tata AIG's ${name} is not offered for this vehicle.`,
    ];
  }
  // The one-click look-up needs the number; the other forms open for the advisor without it.
  if (run.product === 'pc-single-click' && !vehicle.quoteDetails?.registrationNumber) {
    return ['Add the registration number (Edit vehicle, Additional details).'];
  }
  return [];
}

export async function runTataMotorQuote(deps: {
  /** Tata AIG's pages (tabs): its portal first. */
  windows: () => PortalPage[];
  vehicle: Vehicle;
  run: TataMotorRun;
  /** The product pages (the harness serves its own copies). */
  urls?: Partial<Record<TataMotorRun['product'], string>>;
}): Promise<QuoteRunResult> {
  const { vehicle, run } = deps;
  const problems = tataMotorProblems(vehicle, run);
  if (problems.length > 0) {
    return {
      outcome: 'refused',
      step: null,
      message: 'This vehicle cannot be filled in on Tata AIG automatically.',
      problems,
    };
  }
  const name = TATA_MOTOR_PRODUCT_NAMES[run.product];
  const url = deps.urls?.[run.product] ?? TATA_MOTOR_URLS[run.product];
  const origin = new URL(url).origin;
  const pages = () => deps.windows().filter((w) => !w.isDestroyed());
  const page = pages().find((p) => p.webContents.getURL().startsWith(`${origin}/`)) ?? pages()[0];
  if (!page) {
    return {
      outcome: 'refused',
      step: null,
      message: 'Open Tata AIG and sign in, then try again.',
      problems: [],
    };
  }
  const form = run.product === 'sacpa' ? null : FORMS[run.product];

  // 1. A fresh form: the product's page, loaded again (a form left from before is not reused).
  await Promise.race([
    Promise.resolve(page.webContents.loadURL(url)).catch(() => undefined),
    runPause(30_000),
  ]);
  const wc = page.webContents;
  // Private Car: Tata's Customer Details first, then Quick Quote (never Fetch, the customer search)
  // to its plan page.
  let opened = await exec(wc, {
    op: 'waitFor',
    selector: form?.via?.first ?? form?.first ?? '#newBusiness',
    timeoutMs: 45_000,
  });
  if (opened.ok && form?.via) {
    opened = await exec(wc, { op: 'clickButton', text: form.via.button, timeoutMs: 10_000 });
    if (opened.ok)
      opened = await exec(wc, { op: 'waitFor', selector: form.first, timeoutMs: 45_000 });
  }
  if (!opened.ok) {
    page.focus();
    const signedOut = /\/login\//.test(wc.getURL());
    return {
      outcome: signedOut ? 'refused' : 'failed',
      step: 'Open the form',
      message: signedOut
        ? 'Tata AIG is not signed in: sign in on its tab (Producer, your email and the OTP), then press again.'
        : `Tata AIG did not show its ${name} form (${opened.detail ?? 'unknown'}). Open it from Motor by hand, then press again.`,
      problems: [],
    };
  }

  // Once the form is open, the advisor finishes it on Tata's page; the app reads the premium
  // (hand-over.ts).
  const progress = new FillProgress(form ? [{ label: 'Read the premium', op: TATA_PREMIUM }] : []);
  const reg = (vehicle.quoteDetails?.registrationNumber ?? '').toUpperCase().replace(/[\s-]/g, '');
  const isNew = vehicle.condition === 'new';
  const handOver = (
    toDo: string[],
    done: string,
    stopped?: { label: string; why: string },
  ): QuoteRunResult => {
    page.focus();
    return handedOver({
      insurer: 'Tata AIG',
      page,
      progress,
      stopped,
      toDo,
      done,
      button: form ? 'Get IDV and Premium' : 'Proceed',
      compose: (read) => ({
        outcome: 'ready',
        step: null,
        message: `Tata AIG ${name}: the premium shown is ₹${read.value ?? ''}.`,
        problems: [],
        premium: {
          label: reg && !isNew && form ? `Tata AIG ${name}, ${reg}` : `Tata AIG ${name}`,
          amount: (read.value ?? '').replace(/[^\d.]/g, ''),
        },
      }),
    });
  };

  if (!form) {
    return handOver(
      SACPA_TO_DO,
      `Tata AIG ${name}: its Plan Details page is open. Tata shows the premium only after the customer, nominee and vehicle pages.`,
    );
  }

  const looked = `Tata AIG ${name}: the registration number is entered and Tata has looked the vehicle up.`;
  const open = `Tata AIG ${name}: the form is open.`;
  const step = async (
    label: string,
    op: PageOp,
    toDo: string[],
  ): Promise<QuoteRunResult | null> => {
    const result = await exec(wc, op);
    if (result.ok) return null;
    return handOver(toDo, open, {
      label,
      why: `Tata AIG's page did not take this step (${result.detail ?? 'unknown'})`,
    });
  };

  // 2a. A new vehicle: Tata's new-vehicle switch, then the form is the advisor's (not recorded
  // further).
  if (isNew) {
    const toDo = form.toDoNew ?? form.toDo;
    const pressed = await step(
      form.newVehicle ?? 'New vehicle',
      { op: 'clickButton', text: form.newVehicle ?? '', timeoutMs: 5000 },
      [`Press "${form.newVehicle ?? ''}".`, ...toDo],
    );
    if (pressed) return pressed;
    if (!form.newPlan) {
      await runPause(1500);
      return handOver(toDo, `Tata AIG ${name}: the new-vehicle form is open.`);
    }
    // Plan Details for a new car (recorded): New Business, the customer type and the plan. The
    // app never presses Proceed.
    const plan = vehicle.quoteDetails?.cover === 'liability' ? 'standalone_tp' : 'package';
    const shown = await step(
      'Plan Details',
      { op: 'waitFor', selector: '#new_business', timeoutMs: 15_000 },
      toDo,
    );
    if (shown) return shown;
    const left: string[] = [];
    for (const [label, selector] of [
      ['Business type: New Business', '#new_business'],
      ['Customer type: Individual', '#individual'],
      [`Policy plan: ${plan === 'package' ? 'Package' : 'Standalone TP'}`, `#${plan}`],
    ] as const) {
      const done = await exec(wc, { op: 'check', selector, checked: true });
      if (!done.ok) left.push(`${label}: choose it yourself (${done.detail ?? 'not taken'}).`);
    }
    return handOver(
      [...left, ...toDo],
      `Tata AIG ${name}: the new-car Plan Details are filled (New Business, Individual, ${plan === 'package' ? 'Package' : 'Standalone TP'}).`,
    );
  }

  // 2b. A registered vehicle: the registration number, then Tata's look-up of the vehicle.
  const enterIt = (why: string) => [`Registration number: ${why}`, ...form.toDo];
  if (!reg) {
    return handOver(enterIt('enter it and press Fetch (none is saved for the vehicle).'), open);
  }
  if ('one' in form.registration) {
    const typed = await step(
      'Registration number',
      { op: 'setField', selector: form.registration.one, value: reg },
      enterIt(`enter ${reg} and press ${form.fetch}.`),
    );
    if (typed) return typed;
  } else {
    const parts = splitRegistration(reg);
    if (!parts) {
      return handOver(
        enterIt(
          `"${reg}" is not in Tata's four boxes (state, RTO, series, number). For a Bharat series number, tick "Bharat registration number", enter it and press ${form.fetch}.`,
        ),
        open,
      );
    }
    for (const [i, value] of parts.entries()) {
      if (value === '') continue;
      const typed = await step(
        'Registration number',
        { op: 'setField', selector: `${form.registration.four}${i + 1}`, value },
        enterIt(`enter ${reg} and press ${form.fetch}.`),
      );
      if (typed) return typed;
    }
  }
  const fetch = await step(form.fetch, { op: 'clickButton', text: form.fetch, timeoutMs: 5000 }, [
    `Press ${form.fetch}.`,
    ...form.toDo,
  ]);
  if (fetch) return fetch;

  // 3. Tata's answer: the vehicle filled in (Two Wheeler: its engine number box), or its message.
  // What follows the car forms' look-up was not recorded: after a moment without a message the
  // form is the advisor's.
  for (let waited = 0; waited < 45_000; waited += 1500) {
    if (form.filled) {
      if ((await exec(wc, { op: 'waitFor', selector: form.filled, timeoutMs: 1500 })).ok) {
        return handOver(form.toDo, looked);
      }
    } else await runPause(1500);
    const wrong = await exec(wc, {
      op: 'hasText',
      text: WRONG_CLASS,
      timeoutMs: 0,
      anywhere: true,
    });
    if (wrong.ok) {
      return handOver(form.toDo, open, {
        label: form.fetch,
        why: `Tata AIG says: ${WRONG_CLASS} Check that the vehicle's registration number is of a ${run.product === 'two-wheeler' ? 'two-wheeler' : 'private car'}`,
      });
    }
    const popup = await exec(wc, { op: 'popup' });
    if (popup.errors) {
      return handOver(form.toDo, open, {
        label: form.fetch,
        why: `Tata AIG says: ${popup.errors}`,
      });
    }
    if (!form.filled && waited >= 4500) return handOver(form.toDo, looked);
  }
  return handOver(form.toDo, open, {
    label: form.fetch,
    why: 'Tata AIG did not show the vehicle for the registration number in time',
  });
}
