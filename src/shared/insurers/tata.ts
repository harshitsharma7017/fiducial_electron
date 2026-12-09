// Tata AIG's motor products on its producer site (sellonline.tataaig.com/ipdsv2), built from the
// recording tata-aig-2026-12-09T06-12-17-809Z: Motor, then three of its five products opened:
//   Two Wheeler (motor/twowheeler/#/twowheeler/createProposal): the registration number in four
//     boxes, Fetch vehicle details (Tata fills the vehicle in from Vahan: "Vehicle data is
//     fetched"), pincode, Previous Policy Dates and NCB, Policy Start Date and CPA Details, then
//     Get IDV and Premium shows "Policy Premium";
//   Private Car (motor/privatecar/#/singlecarjourney): the registration number in one box and
//     Fetch Details (the recording stops at Tata's answer to it);
//   Standalone CPA (motor/sacpa/#/motor-sacpa/plan-details/new): Plan Details (New Business or
//     Roll Over, start date, "do you hold a personal accident policy?"), then Proceed, which creates
//     a quote on Tata's side and asks for the customer, nominee and vehicle (a proposal).
// Shared by the request contract and the screens; what is filled is in
// src/main/quotes/run-tata-motor.ts.
import { z } from 'zod';
import type { VehicleClass } from '../contracts/vehicle';

export const TATA_MOTOR_PRODUCTS = ['two-wheeler', 'private-car', 'sacpa'] as const;
export type TataMotorProduct = (typeof TATA_MOTOR_PRODUCTS)[number];

export const TATA_MOTOR_PRODUCT_NAMES: Record<TataMotorProduct, string> = {
  'two-wheeler': 'Two Wheeler',
  'private-car': 'Private Car',
  sacpa: 'Standalone CPA',
};

/** Each product's page, as the recording opened it. */
export const TATA_MOTOR_URLS: Record<TataMotorProduct, string> = {
  'two-wheeler':
    'https://sellonline.tataaig.com/ipdsv2/motor/twowheeler/#/twowheeler/createProposal',
  'private-car': 'https://sellonline.tataaig.com/ipdsv2/motor/privatecar/#/singlecarjourney',
  sacpa: 'https://sellonline.tataaig.com/ipdsv2/motor/sacpa/#/motor-sacpa/plan-details/new',
};

/**
 * The products the app fills for a vehicle. Two Wheeler and Private Car start from the
 * registration number (Tata looks the vehicle up), so a registered vehicle only: the new-vehicle
 * path ("I don't have a registration number") was not recorded. Standalone CPA is the
 * owner-driver's cover, whatever the vehicle.
 */
export function tataMotorProductsFor(v: {
  vehicleClass: VehicleClass;
  condition: 'new' | 'pre-owned';
}): TataMotorProduct[] {
  const out: TataMotorProduct[] = [];
  if (v.condition === 'pre-owned' && v.vehicleClass === 'two-wheeler') out.push('two-wheeler');
  if (v.condition === 'pre-owned' && v.vehicleClass === 'private-car') out.push('private-car');
  out.push('sacpa');
  return out;
}

/** One Tata AIG motor run's choice, besides the saved vehicle (not kept by the app). */
export const tataMotorRunSchema = z.strictObject({ product: z.enum(TATA_MOTOR_PRODUCTS) });
export type TataMotorRun = z.output<typeof tataMotorRunSchema>;
