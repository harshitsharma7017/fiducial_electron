// Go Digit's motor quick quote (Digit Plus, plus.godigit.com/#/motor-new), built from the
// recording go-digit-2026-12-01T11-44-49-600Z: Motor Insurance → Select Product Type (Two
// Wheeler / Four Wheeler, Comprehensive / Saod / Third Party) → Vehicle with Registration, owner
// Individual, Bharat series No, Registration Number → Search (Digit fills the vehicle in itself) →
// City, Pincode → Get Quote → "Please verify Vehicle Registration Number, Vehicle Brand And
// Vehicle Variant. Do you want to proceed?" Yes → Previous Policy Expiry Date, NCB → Get Quote →
// "Final Premium ₹ 2251.20". A new vehicle (recording go-digit-2026-12-09T06-19-24-557Z): Brand
// new vehicle → RTO Code (optional), Vehicle Brand (make and model in one list), Fuel Type,
// Vehicle Variant, Chassis Number, Engine Number, City, Pincode. Shared by the request contract and
// the screens; what is filled is in src/main/quotes/run-digit-motor.ts.
import { z } from 'zod';
import type { FuelType, Vehicle } from '../contracts/vehicle';
import { iciciRegistrationNumber } from './icici';

/** One Go Digit motor run's choices, besides the saved vehicle (not kept by the app). */
export const digitMotorRunSchema = z
  .object({
    /**
     * A registered vehicle's number (Digit fills the vehicle in from it); the one saved in the
     * vehicle's Additional details if absent.
     */
    registrationNumber: iciciRegistrationNumber.optional(),
    /** The owner's pincode (Digit's Pincode box; optional there). */
    pincode: z
      .string()
      .trim()
      .regex(/^[1-9]\d{5}$/, 'a 6-digit pincode')
      .optional(),
  })
  .strict();
export type DigitMotorRun = z.infer<typeof digitMotorRunSchema>;

/** Digit's Select Product Type values (the Comprehensive and Third Party ones the app uses). */
export const DIGIT_PRODUCT_TYPES = {
  '2W': 'Two Wheeler Comprehensive',
  '2WTP': 'Two Wheeler Third Party',
  '4W': 'Four Wheeler Comprehensive',
  '4WTP': 'Four Wheeler Third Party',
} as const;
export type DigitProductType = keyof typeof DIGIT_PRODUCT_TYPES;

/**
 * The product type for a vehicle: a private car is a Four Wheeler, a two-wheeler a Two Wheeler;
 * its saved cover (Additional details) picks Comprehensive or Third Party. Other classes
 * (commercial vehicles: Digit asks their category, usage and body type) are not automated: null.
 */
export function digitProductType(vehicle: Vehicle): DigitProductType | null {
  const tp = vehicle.quoteDetails?.cover === 'liability';
  if (vehicle.vehicleClass === 'private-car') return tp ? '4WTP' : '4W';
  if (vehicle.vehicleClass === 'two-wheeler') return tp ? '2WTP' : '2W';
  return null;
}

/** The city as typed into Digit's City box: the RTO city saved for HDFC ("PUNE - MAHARASHTRA"). */
export function digitCity(rtoCity: string | undefined): string | null {
  const city = rtoCity?.split(' - ')[0]?.trim();
  return city ? city : null;
}

/** The number to search by: the run's, else the one saved with the vehicle. */
export function digitRegistrationNumber(vehicle: Vehicle, run: DigitMotorRun): string | null {
  return run.registrationNumber ?? vehicle.quoteDetails?.registrationNumber ?? null;
}

/** A new vehicle's RTO code, from a number saved for it ("MH12" of MH12AB1234); else null. */
export function digitRtoCode(registrationNumber: string | null | undefined): string | null {
  const m = /^([A-Z]{2})(\d{1,2})/.exec(registrationNumber ?? '');
  return m ? `${m[1]}${m[2]!.padStart(2, '0')}` : null;
}

/** Digit's Fuel Type text for a saved fuel (its list holds only the brand's own fuels). */
export const DIGIT_FUEL: Partial<Record<FuelType, string>> = {
  petrol: 'Petrol',
  diesel: 'Diesel',
  cng: 'CNG',
  lpg: 'LPG',
  electric: 'Electric',
};
