// Runs Tata AIG's motor products on its producer site, as far as the advisor recorded them
// (tata-aig-2026-12-09T06-12-17-809Z; src/shared/insurers/tata.ts). The product's page is opened
// by its address in Tata AIG's signed-in tab (its tiles were not recorded), then:
//   Two Wheeler: the registration number in Tata's four boxes and Fetch vehicle details (Tata looks
//     the vehicle up and fills it in); the advisor checks the pincode, the previous policy and the
//     start date and presses Get IDV and Premium; the app reads "Policy Premium".
//   Private Car: the registration number and Fetch Details; the advisor goes on from Tata's answer.
//   Standalone CPA: the Plan Details page, for the advisor (its defaults are as recorded).
// The app presses only Tata's look-ups (Fetch vehicle details, Fetch Details), never Get IDV and
// Premium, Proceed, Next or anything after: Proceed creates a quote on Tata's side and asks for the
// customer (a proposal).
import type { PortalPage } from '../insurers/portal-host';
import type { Vehicle } from '../../shared/contracts/vehicle';
import {
  TATA_MOTOR_PRODUCT_NAMES,
  TATA_MOTOR_URLS,
  type TataMotorRun,
  tataMotorProductsFor,
} from '../../shared/insurers/tata';
import { splitRegistration } from './nia-motor';
import { exec, runPause, type QuoteRunResult } from './run-uiic-health';
import { FillProgress, handedOver } from './hand-over';
import type { PageOp } from './page-ops';

/** Tata's answer when the registration number is not of this kind of vehicle (recorded). */
const WRONG_CLASS = 'Invalid vehicle class, please check your registration no.';
const POLICY_PREMIUM = { op: 'readAmount', label: 'Policy Premium', timeoutMs: 60_000 } as const;

/** Why this vehicle and run cannot be filled in (nothing is touched). */
export function tataMotorProblems(vehicle: Vehicle, run: TataMotorRun): string[] {
  const name = TATA_MOTOR_PRODUCT_NAMES[run.product];
  if (!tataMotorProductsFor(vehicle).includes(run.product)) {
    return [
      run.product === 'sacpa'
        ? `Tata AIG's ${name} is not offered for this vehicle.`
        : `Tata AIG's ${name} quote is automated for a registered ${run.product === 'two-wheeler' ? 'two-wheeler' : 'private car'} only (its new-vehicle form was not recorded).`,
    ];
  }
  if (run.product === 'sacpa') return [];
  const reg = vehicle.quoteDetails?.registrationNumber;
  if (!reg) return ['Add the registration number (Edit vehicle, Additional details).'];
  if (!splitRegistration(reg)) {
    return [
      `Tata AIG takes a registration number as state, RTO, series and number (like MH 01 AB 1234); "${reg}" does not fit (a Bharat series number takes Tata's other box, not recorded). Quote it by hand.`,
    ];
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

  // 1. A fresh form: the product's page, loaded again (a form left from before is not reused).
  await Promise.race([
    Promise.resolve(page.webContents.loadURL(url)).catch(() => undefined),
    runPause(30_000),
  ]);
  const wc = page.webContents;
  const first =
    run.product === 'two-wheeler'
      ? '#enterRegistrationNumber1'
      : run.product === 'private-car'
        ? '#register_number'
        : '#newBusiness';
  const opened = await exec(wc, { op: 'waitFor', selector: first, timeoutMs: 45_000 });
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
  const progress = new FillProgress(
    run.product === 'two-wheeler' ? [{ label: 'Read the premium', op: POLICY_PREMIUM }] : [],
  );
  const reg = vehicle.quoteDetails?.registrationNumber ?? '';
  const handOver = (toDo: string[], stopped?: { label: string; why: string }): QuoteRunResult => {
    page.focus();
    return handedOver({
      insurer: 'Tata AIG',
      page,
      progress,
      stopped,
      toDo,
      done:
        run.product === 'sacpa'
          ? `Tata AIG ${name}: its Plan Details page is open.`
          : `Tata AIG ${name}: the registration number is entered and Tata has looked the vehicle up.`,
      ...(run.product === 'two-wheeler' ? { button: 'Get IDV and Premium' } : {}),
      compose: (read) => ({
        outcome: 'ready',
        step: null,
        message: `Tata AIG ${name}: the premium shown is ₹${read.value ?? ''}.`,
        problems: [],
        premium: {
          label: run.product === 'sacpa' ? `Tata AIG ${name}` : `Tata AIG ${name}, ${reg}`,
          amount: (read.value ?? '').replace(/[^\d.]/g, ''),
        },
      }),
    });
  };
  const step = async (label: string, op: PageOp): Promise<QuoteRunResult | null> => {
    const result = await exec(wc, op);
    if (result.ok) return null;
    return handOver(TO_DO[run.product], {
      label,
      why: `Tata AIG's page did not take this step (${result.detail ?? 'unknown'})`,
    });
  };

  if (run.product === 'sacpa') return handOver(TO_DO.sacpa);

  // 2. The registration number, then Tata's look-up of the vehicle.
  if (run.product === 'two-wheeler') {
    const parts = splitRegistration(reg)!;
    for (const [i, value] of parts.entries()) {
      if (value === '') continue;
      const stop = await step('Registration Number', {
        op: 'setField',
        selector: `#enterRegistrationNumber${i + 1}`,
        value,
      });
      if (stop) return stop;
    }
    const fetch = await step('Fetch vehicle details', {
      op: 'clickButton',
      text: 'Fetch vehicle details',
      timeoutMs: 5000,
    });
    if (fetch) return fetch;
  } else {
    const typed = await step('Registration number', {
      op: 'setField',
      selector: '#register_number',
      value: reg.toUpperCase().replace(/[\s-]/g, ''),
    });
    if (typed) return typed;
    const fetch = await step('Fetch Details', {
      op: 'clickButton',
      text: 'Fetch Details',
      timeoutMs: 5000,
    });
    if (fetch) return fetch;
  }

  // 3. Tata's answer: the vehicle filled in (Two Wheeler: its engine number box), or its message.
  const filled = run.product === 'two-wheeler' ? '#engineNo' : null;
  const fetchLabel = run.product === 'two-wheeler' ? 'Fetch vehicle details' : 'Fetch Details';
  for (let waited = 0; waited < 45_000; waited += 1500) {
    if (filled && (await exec(wc, { op: 'waitFor', selector: filled, timeoutMs: 1500 })).ok) {
      return handOver(TO_DO[run.product]);
    }
    if (!filled) await runPause(1500);
    const wrong = await exec(wc, {
      op: 'hasText',
      text: WRONG_CLASS,
      timeoutMs: 0,
      anywhere: true,
    });
    if (wrong.ok) {
      return handOver(TO_DO[run.product], {
        label: fetchLabel,
        why: `Tata AIG says: ${WRONG_CLASS} Check that the vehicle's registration number is of a ${name.toLowerCase()}`,
      });
    }
    const popup = await exec(wc, { op: 'popup' });
    if (popup.errors) {
      return handOver(TO_DO[run.product], {
        label: fetchLabel,
        why: `Tata AIG says: ${popup.errors}`,
      });
    }
    // Private Car: what follows Fetch Details was not recorded; after a moment without a message
    // the form is the advisor's.
    if (!filled && waited >= 4500) return handOver(TO_DO[run.product]);
  }
  return handOver(TO_DO[run.product], {
    label: fetchLabel,
    why: 'Tata AIG did not show the vehicle for the registration number in time',
  });
}

/** What the advisor still does on each form. */
const TO_DO: Record<TataMotorRun['product'], string[]> = {
  'two-wheeler': [
    "Check the vehicle Tata found (make, model, variant) and choose the owner's pincode.",
    'Previous Policy Dates and NCB: the previous policy (Yes or No) and its details.',
    'Policy Start Date and CPA Details: the start date and the owner-driver cover.',
    'Press Get IDV and Premium yourself; the app reads the Policy Premium.',
  ],
  'private-car': [
    'Go on from what Tata shows for the registration number: the vehicle, the previous policy and the covers.',
    'Press the button that works the premium out yourself; the app reads the premium.',
  ],
  sacpa: [
    'Plan Details: New Business (or Roll Over when renewing a Standalone CPA policy), the start date, and whether the owner holds another personal accident policy.',
    'Proceed creates a quote on Tata AIG and asks for the customer, nominee and vehicle: press it yourself when ready.',
  ],
};
