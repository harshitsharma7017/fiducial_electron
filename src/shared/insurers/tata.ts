// Tata AIG's motor products on its producer site (sellonline.tataaig.com/ipdsv2), built from the
// recording tata-aig-2026-12-09T06-12-17-809Z: Motor ("5 Products"), its tiles PC Single Click
// Quote, Private Car, Two Wheeler and Standalone Compulsory Personal Accident, as the advisor
// opened them (request of 9 December 2026: "implement all Tata AIG motor quotes"):
//   PC Single Click Quote (motor/privatecar/#/singlecarjourney): the registration number in one
//     box and Fetch Details (Tata looks the car up; recorded answer for a wrong number: "Invalid
//     vehicle class, please check your registration no.");
//   Private Car (customerdiary/#/customerDetails/existing, then Quick Quote, which skips the
//     customer search, to motor/privatecar/#/fwplan; recording tata-aig-2026-12-09T10-20-06-743Z):
//     the registration number in four boxes (#register_no1-4), Fetch Vehicle Details, or "I don't
//     have registration number" for a new car, whose Plan Details ask New Business, the customer
//     type and the plan (Package, Standalone TP or OD), then Proceed;
//   Two Wheeler (motor/twowheeler/#/twowheeler/createProposal): the registration number in four
//     boxes, Fetch vehicle details (Tata fills the vehicle in from Vahan), pincode, Previous Policy
//     Dates and NCB, Policy Start Date and CPA Details, then Get IDV and Premium shows "Policy
//     Premium"; "I don't have a registration number" for a new one;
//   Standalone CPA (motor/sacpa/#/motor-sacpa/plan-details/new): Plan Details (New Business or
//     Roll Over, start date, "do you hold a personal accident policy?"), then Proceed, which creates
//     a quote on Tata's side and asks for the customer, nominee and vehicle (a proposal).
// The tile that opened the single-box page was not recorded by name; it is PC Single Click Quote
// by its address (singlecarjourney) and its one-click look-up.
// Shared by the request contract and the screens; what is filled is in
// src/main/quotes/run-tata-motor.ts.
import { z } from 'zod';
import type { VehicleClass } from '../contracts/vehicle';

export const TATA_MOTOR_PRODUCTS = [
  'pc-single-click',
  'private-car',
  'two-wheeler',
  'sacpa',
] as const;
export type TataMotorProduct = (typeof TATA_MOTOR_PRODUCTS)[number];

export const TATA_MOTOR_PRODUCT_NAMES: Record<TataMotorProduct, string> = {
  'pc-single-click': 'PC Single Click Quote',
  'private-car': 'Private Car',
  'two-wheeler': 'Two Wheeler',
  sacpa: 'Standalone CPA',
};

/** Each product's page, as the recording opened it. */
export const TATA_MOTOR_URLS: Record<TataMotorProduct, string> = {
  'pc-single-click': 'https://sellonline.tataaig.com/ipdsv2/motor/privatecar/#/singlecarjourney',
  // Customer Details first; its Quick Quote opens the plan page (motor/privatecar/#/fwplan).
  'private-car': 'https://sellonline.tataaig.com/ipdsv2/customerdiary/#/customerDetails/existing',
  'two-wheeler':
    'https://sellonline.tataaig.com/ipdsv2/motor/twowheeler/#/twowheeler/createProposal',
  sacpa: 'https://sellonline.tataaig.com/ipdsv2/motor/sacpa/#/motor-sacpa/plan-details/new',
};

/**
 * The products the app fills for a vehicle, in Tata's order. PC Single Click Quote looks a car up
 * by its registration number, so a registered car only; Private Car and Two Wheeler take a
 * registered or a new vehicle of their class; Standalone CPA is the owner-driver's cover, whatever
 * the vehicle.
 */
export function tataMotorProductsFor(v: {
  vehicleClass: VehicleClass;
  condition: 'new' | 'pre-owned';
}): TataMotorProduct[] {
  const out: TataMotorProduct[] = [];
  if (v.vehicleClass === 'private-car') {
    if (v.condition === 'pre-owned') out.push('pc-single-click');
    out.push('private-car');
  }
  if (v.vehicleClass === 'two-wheeler') out.push('two-wheeler');
  out.push('sacpa');
  return out;
}

/** One Tata AIG motor run's choice, besides the saved vehicle (not kept by the app). */
export const tataMotorRunSchema = z.strictObject({ product: z.enum(TATA_MOTOR_PRODUCTS) });
export type TataMotorRun = z.output<typeof tataMotorRunSchema>;
