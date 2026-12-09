// New India's lists for its motor quote forms, as shown in the recordings of 4 November 2026
// (new-india-2026-11-04T07-28-34-221Z) and 8 December 2026 (new-india-2026-12-08T06-40-23-972Z:
// all eight motor products opened from the dashboard). Used by the vehicle form (to offer the same
// choices), by the vehicle's quote panel (which products fit the vehicle) and by the automation
// (src/main/quotes/nia-motor.ts).
import { z } from 'zod';
import { dateOfBirthSchema } from '../contracts/client';
import type { FuelType, VehicleClass } from '../contracts/vehicle';

/** "Type of body" on the Private Car form. */
export const NIA_BODY_TYPES = [
  'Convertible',
  'Coupe',
  'Crossover',
  'Estate',
  'Hatch-Back',
  'Hybrid/Electric',
  'Jeep',
  'Limousine',
  'Micro-car',
  'Mini Hatchback',
  'Minivan/Van',
  'MUV/MPV',
  'Open',
  'Pickup Truck',
  'Saloon',
  'Sedan',
  'Sports Car/Super Car',
  'Station Wagon/Wagon',
  'SUV',
] as const;

/** "Colour of vehicle" on both forms; anything else is entered as "Other Color". */
export const NIA_COLOURS = [
  'A G Metallic',
  'Artic Silver',
  'Beige',
  'Black',
  'Blue',
  'Brown',
  'Champaigne',
  'Dark Red',
  'Dark Blue',
  'Dark Green',
  'Forest Dew',
  'Gold',
  'Graphine',
  'Green',
  'Grey',
  'Ivory',
  'Lemon Yellow',
  'Light Blue',
  'Light Green',
  'Maroon',
  'Mauve',
  'Orange',
  'Peach',
  'Pearl White',
  'Pink',
  'Platinum',
  'Purple',
  'Real Earth',
  'Red',
  'Sandal',
  'Silver',
  'Simpson Red',
  'Super White',
  'Violet',
  'Warm Silver',
  'White',
  'Yellow',
] as const;
export const NIA_OTHER_COLOUR = 'Other Color';

/** "Type of fuel": the option text on each form (Two Wheeler offers fewer). */
export const NIA_FUEL: Record<FuelType, string> = {
  petrol: 'Petrol',
  diesel: 'Diesel',
  cng: 'CNG',
  lpg: 'LPG',
  lng: 'LNG',
  electric: 'Electric',
  hybrid: 'Hybrid',
  'mild-hybrid': 'MILD HYBRID',
  bifuel: 'Bifuel',
};
export const NIA_TWO_WHEELER_FUELS: readonly FuelType[] = [
  'petrol',
  'diesel',
  'electric',
  'hybrid',
  'bifuel',
];

/** Compares names as New India's lists may write them (case and spacing). */
export const sameName = (a: string, b: string): boolean =>
  a.replace(/\s+/g, ' ').trim().toLowerCase() === b.replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * New India's motor products (MOTOR on its dashboard), as its tiles name them. The form's heading
 * is the name followed by " Insurance" (recorded for all eight).
 */
export const NIA_MOTOR_PRODUCTS = [
  'private-car',
  'two-wheeler',
  'commercial-vehicle',
  'payd-pc',
  'payd-ss',
  'sod-pc',
  'sod-tw',
  'cpa',
] as const;
export type NiaMotorProduct = (typeof NIA_MOTOR_PRODUCTS)[number];

export const NIA_MOTOR_PRODUCT_NAMES: Record<NiaMotorProduct, string> = {
  'private-car': 'Private Car',
  'two-wheeler': 'Two Wheeler',
  'commercial-vehicle': 'Commercial Vehicle',
  'payd-pc': 'Pay As You Drive Policy for PC',
  'payd-ss': 'Pay As You Drive Policy for SS',
  'sod-pc': 'Standalone OD for Motor PC',
  'sod-tw': 'Standalone OD for Motor TW',
  cpa: 'Standalone CPA cover',
};

/** Goods-carrying classes, as the Commercial Vehicle form's "Type of goods carrying" lists them. */
export const NIA_GOODS_CARRYING: Partial<Record<VehicleClass, string>> = {
  'goods-private': 'Other than 3 wheeler - Private Carrier',
  'goods-public': 'Other than 3 wheeler - Public Carrier',
  'goods-3w-private': 'Three Wheeler & Pedal cycle - Private Carrier',
  'goods-3w-public': 'Three Wheeler & Pedal cycle - Public Carrier',
};

/** "Type of body (Goods carrying)" on the Commercial Vehicle form. */
export const NIA_GOODS_BODY_TYPES = [
  'Closed',
  'Fiber',
  'Open',
  'Platform',
  'Refrigerated',
  'Tanker',
] as const;

/**
 * The products the app fills for a vehicle, in the order offered. Standalone own damage (OD) and
 * Pay As You Drive for SS are renewals only on New India (their forms show only "Renew existing
 * policy"); Commercial Vehicle was recorded for goods-carrying vehicles only; Standalone CPA cover
 * is the owner-driver's cover, whatever the vehicle.
 */
export function niaMotorProductsFor(v: {
  vehicleClass: VehicleClass;
  condition: 'new' | 'pre-owned';
}): NiaMotorProduct[] {
  const renewal = v.condition === 'pre-owned';
  const out: NiaMotorProduct[] = [];
  if (v.vehicleClass === 'private-car') {
    out.push('private-car', 'payd-pc');
    if (renewal) out.push('sod-pc', 'payd-ss');
  } else if (v.vehicleClass === 'two-wheeler') {
    out.push('two-wheeler');
    if (renewal) out.push('sod-tw');
  } else if (NIA_GOODS_CARRYING[v.vehicleClass]) {
    out.push('commercial-vehicle');
  }
  out.push('cpa');
  return out;
}

/** "Name of previous insurer" on the renewal forms (recorded list, in its order). */
export const NIA_PREVIOUS_INSURERS = [
  'THE NEW INDIA ASSURANCE COMPANY LTD.',
  'SHRIRAM GENERAL INSURANCE COMPANY LIMITED',
  'ROYAL SUNDARAM GENERAL INSURANCE CO.LTD',
  'UNITED INDIA INSURANCE CO. LTD.',
  'TATA AIG GENERAL INSURANCE CO. LTD.',
  'UNIVERSAL SOMPO GENERAL INSURANCE CO. LTD.',
  'ICICI LOMBARD GENERAL INSURANCE CO. LTD.',
  'CHOLAMANDALAM MS GENERAL INSURANCE CO. LTD.',
  'FUTURE GENERALI INDIA INSURANCE COMPANY LIMITED',
  'RAHEJA QBE GENERAL INSURANCE COMPANY LIMITED',
  'BHARTI AXA GENERAL INSURANCE COMPANY LIMITED',
  'LIBERTY VIDEOCON GENERAL INSURANCE CO. LTD.',
  'MAGMA HDI GENERAL INSURANCE CO. LTD.',
  'IFFCO TOKIO GENERAL INSURANCE CO. LTD',
  'HDFC GENERAL INSURANCE COMPANY LIMITED',
  'HDFC ERGO GENERAL INSURANCE CO. LTD.',
  'SBI GENERAL INSURANCE COMPANY LIMITED',
  'BAJAJ ALLIANZ GENERAL INSURANCE CO. LTD.',
  'NATIONAL INSURANCE CO.LTD',
  'THE ORIENTAL INSURANCE CO. LTD.',
  'RELIANCE GENERAL INSURANCE CO. LTD.',
  'KOTAK MAHINDRA GENERAL INSURANCE',
  'ACKO GENERAL INSURANCE LTD',
  'GO DIGIT GENERAL INSURANCE CO. LTD',
  'LIBERTY GENERAL INSURANCE LIMITED',
  'DHFL GENERAL INSURANCE LTD.',
  'EDELWEISS GENERAL INSURANCE CO. LTD.',
  'NAVI GENERAL INSURANCE LIMITED',
  'IndusInd General Insurance Company Limited',
] as const;

/** An insurer's name without the words every name shares ("The", "General Insurance Co. Ltd."). */
const insurerKey = (name: string): string =>
  name
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .split(' ')
    .filter(
      (w) =>
        w !== '' &&
        !['THE', 'GENERAL', 'INSURANCE', 'ASSURANCE', 'CO', 'COMPANY', 'LTD', 'LIMITED'].includes(
          w,
        ),
    )
    .join(' ');

/**
 * New India's name for the previous insurer the advisor saved in their own words ("ICICI
 * Lombard", "HDFC ERGO"): the one with the same name, else the only one whose name starts so.
 * Null when none or several fit (the advisor chooses it).
 */
export function niaPreviousInsurer(saved: string): string | null {
  const key = insurerKey(saved);
  if (key === '') return null;
  const exact = NIA_PREVIOUS_INSURERS.filter((n) => insurerKey(n) === key);
  if (exact.length === 1) return exact[0]!;
  const starts = NIA_PREVIOUS_INSURERS.filter((n) => insurerKey(n).startsWith(`${key} `));
  return starts.length === 1 ? starts[0]! : null;
}

/** One New India motor run's choices, besides the saved vehicle (entered for the run, not saved). */
export const niaMotorRunSchema = z.strictObject({
  product: z.enum(NIA_MOTOR_PRODUCTS),
  /** Standalone CPA cover: the owner-driver's date of birth. */
  ownerDateOfBirth: dateOfBirthSchema.optional(),
});
export type NiaMotorRun = z.output<typeof niaMotorRunSchema>;
