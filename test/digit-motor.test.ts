// Go Digit's motor quick quote (shared/insurers/digit.ts, 1 December 2026): the product type a
// vehicle takes, the city typed, and the run's request as the contract takes it.
import { describe, expect, it } from 'vitest';
import type { Vehicle } from '../src/shared/contracts/vehicle';
import { digitCity, digitMotorRunSchema, digitProductType } from '../src/shared/insurers/digit';
import { digitMotorProblems } from '../src/main/quotes/run-digit-motor';
import { quoteRunRequestSchema } from '../src/shared/ipc/contract';

const CAR: Vehicle = {
  vehicleClass: 'private-car',
  condition: 'pre-owned',
  registrationDate: '2021-06-15',
  zone: 'A',
  idvRupees: 450000,
  quoteDetails: { rtoCity: 'PUNE - MAHARASHTRA', previousPolicyEnd: '2026-12-20' },
};

describe("Go Digit's motor quote", () => {
  it('takes a Four Wheeler or Two Wheeler, Comprehensive or Third Party, by the saved cover', () => {
    expect(digitProductType(CAR)).toBe('4W');
    expect(digitProductType({ ...CAR, quoteDetails: { cover: 'liability' } })).toBe('4WTP');
    expect(digitProductType({ ...CAR, vehicleClass: 'two-wheeler' })).toBe('2W');
    expect(
      digitProductType({
        ...CAR,
        vehicleClass: 'two-wheeler',
        quoteDetails: { cover: 'liability' },
      }),
    ).toBe('2WTP');
    expect(digitProductType({ ...CAR, vehicleClass: 'taxi-upto-6' })).toBeNull();
  });

  it("types the city part of the RTO city saved for HDFC's PIE", () => {
    expect(digitCity('PUNE - MAHARASHTRA')).toBe('PUNE');
    expect(digitCity('Pune')).toBe('Pune');
    expect(digitCity('  ')).toBeNull();
    expect(digitCity(undefined)).toBeNull();
  });

  it('says what a registered vehicle lacks; a new one needs nothing', () => {
    expect(digitMotorProblems(CAR, { registrationNumber: 'MH12AB1234' })).toEqual([]);
    expect(digitMotorProblems({ ...CAR, quoteDetails: undefined }, {})).toEqual([
      'Add the registration number.',
      "Add the RTO city in the vehicle's Additional details (Quote details).",
      "Add the previous policy's end date in the vehicle's Additional details.",
    ]);
    expect(digitMotorProblems({ ...CAR, condition: 'new', quoteDetails: undefined }, {})).toEqual(
      [],
    );
  });

  it('takes the number as written, and a 6-digit pincode only', () => {
    expect(digitMotorRunSchema.parse({ registrationNumber: 'mh 12-ab 1234' })).toEqual({
      registrationNumber: 'MH12AB1234',
    });
    expect(digitMotorRunSchema.safeParse({ pincode: '41100' }).success).toBe(false);
    expect(digitMotorRunSchema.safeParse({ pincode: '411001', extra: 1 }).success).toBe(false);
  });

  it('is a quote request the contract accepts, for a saved vehicle', () => {
    const request = {
      product: 'digit-motor',
      vehicleId: '33333333-3333-4333-8333-333333333333',
      insurerId: 'go-digit',
      run: { registrationNumber: 'MH12AB1234', pincode: '411001' },
    };
    expect(quoteRunRequestSchema.safeParse(request).success).toBe(true);
    expect(
      quoteRunRequestSchema.safeParse({ ...request, clientId: request.vehicleId }).success,
    ).toBe(false);
  });
});
