// New India's health policies the app can open and fill a quote form for (recording
// new-india-2026-11-04T09-24-53-914Z: every health product's quote form opened from the
// dashboard, its sections and members added; nothing typed, no premium). Shared by the request
// contract and the client screen; what is filled is in src/main/quotes/nia-health.ts.
import { z } from 'zod';
export const NIA_HEALTH_POLICIES = [
  'arogya-pragati-plus',
  'arogya-sanjeevani',
  'jan-arogya-bima',
  'janata-mediclaim',
  'asha-kiran',
  'cancer-guard',
  'criti-protect',
  'mediclaim',
  'premier-mediclaim',
  'top-up-mediclaim',
  'universal-health',
  'yuva-bharat',
] as const;
export type NiaHealthPolicy = (typeof NIA_HEALTH_POLICIES)[number];

/**
 * The policies the app offers (request of 9 December 2026: "in health only New India Mediclaim
 * and Yuva Bharat"). The others' forms stay in the planner, to bring back by adding them here.
 */
export const NIA_HEALTH_OFFERED: readonly NiaHealthPolicy[] = ['mediclaim', 'yuva-bharat'];

/** The policy's name, as the advisor knows it. */
export const NIA_HEALTH_POLICY_NAMES: Record<NiaHealthPolicy, string> = {
  'arogya-pragati-plus': 'Arogya Pragati Plus (Top up Reinvented)',
  'arogya-sanjeevani': 'Arogya Sanjeevani',
  'jan-arogya-bima': 'Jan Arogya Bima',
  'janata-mediclaim': 'Janata Mediclaim',
  'asha-kiran': 'Asha Kiran',
  'cancer-guard': 'Cancer Guard',
  'criti-protect': 'Criti Protect',
  mediclaim: 'New India Mediclaim',
  'premier-mediclaim': 'Premier Mediclaim',
  'top-up-mediclaim': 'TOP-UP Mediclaim',
  'universal-health': 'Universal Health Insurance Scheme (APL)',
  'yuva-bharat': 'Yuva Bharat Health',
};

// What the forms ask beyond the client record, chosen for each quote (recordings
// new-india-2026-12-09T07-07-13-623Z and new-india-2026-12-09T07-36-47-230Z, requests of 9 December
// 2026): Yuva Bharat's plan, zone, payment frequency and the proposer's health details; New India
// Mediclaim's plan (Basic or Uplift), zone and previous New India health policy; TOP-UP
// Mediclaim's threshold limit.
export const NIA_YUVA_PLANS = ['basic', 'gold', 'platinum'] as const;
export const NIA_YUVA_PLAN_NAMES: Record<(typeof NIA_YUVA_PLANS)[number], string> = {
  basic: 'Basic',
  gold: 'Gold',
  platinum: 'Platinum',
};
export const NIA_PAYMENT_FREQUENCIES = ['yearly', 'half-yearly', 'quarterly', 'monthly'] as const;
export const NIA_PAYMENT_FREQUENCY_NAMES: Record<(typeof NIA_PAYMENT_FREQUENCIES)[number], string> =
  { yearly: 'Yearly', 'half-yearly': 'Half yearly', quarterly: 'Quarterly', monthly: 'Monthly' };
/** New India's blood pressure bands (its Blood Pressure list). */
export const NIA_BLOOD_PRESSURE_NAMES = {
  low: 'Up to 120/80',
  normal: 'Above 120/80, up to 139/89',
  high: 'Above 139/89',
} as const;
export const NIA_HBA1C_NAMES = {
  'up-to-6.4': 'HbA1c up to 6.4%',
  'above-6.4': 'HbA1c above 6.4%',
} as const;
export const NIA_TOP_UP_THRESHOLDS = [500_000, 800_000] as const;
export const NIA_MEDICLAIM_PLANS = ['basic', 'uplift'] as const;
export const NIA_MEDICLAIM_PLAN_NAMES: Record<(typeof NIA_MEDICLAIM_PLANS)[number], string> = {
  basic: 'Basic',
  uplift: 'Uplift',
};
/** The zones of New India Mediclaim and Yuva Bharat (Zone 2: the rest of India). */
export const NIA_ZONE_NAMES = { '1': 'Zone 1', '2': 'Zone 2 (rest of India)' } as const;

export const niaHealthRunSchema = z.strictObject({
  yuvaPlan: z.enum(NIA_YUVA_PLANS).optional(),
  /** Yuva Bharat's and New India Mediclaim's zone. */
  zone: z.enum(['1', '2']).optional(),
  mediclaimPlan: z.enum(NIA_MEDICLAIM_PLANS).optional(),
  /** New India Mediclaim: "Do you have a previous NIA Health Policy?" */
  previousNiaPolicy: z.boolean().optional(),
  paymentFrequency: z.enum(NIA_PAYMENT_FREQUENCIES).optional(),
  /** The proposer's, for Yuva Bharat. */
  heightCm: z.int().min(50).max(250).optional(),
  weightKg: z.int().min(10).max(300).optional(),
  bloodPressure: z.enum(['low', 'normal', 'high']).optional(),
  hba1c: z.enum(['up-to-6.4', 'above-6.4']).optional(),
  hospitalised: z.boolean().optional(),
  topUpThreshold: z
    .int()
    .refine((v) => (NIA_TOP_UP_THRESHOLDS as readonly number[]).includes(v), 'a threshold limit')
    .optional(),
});
export type NiaHealthRun = z.infer<typeof niaHealthRunSchema>;
