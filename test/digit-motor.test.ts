// Go Digit's motor quick quote (shared/insurers/digit.ts, 1 December 2026): the product type a
// vehicle takes, the city typed, and the run's request as the contract takes it.
import { describe, expect, it } from 'vitest';
import type { Vehicle } from '../src/shared/contracts/vehicle';
import {
  digitCity,
  digitMotorRunSchema,
  digitProductType,
  digitRegistrationNumber,
  digitRtoCode,
} from '../src/shared/insurers/digit';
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

  it('refuses only a class it does not take; what a vehicle lacks is left for the advisor', () => {
    expect(digitMotorProblems(CAR)).toEqual([]);
    expect(digitMotorProblems({ ...CAR, quoteDetails: undefined })).toEqual([]);
    expect(digitMotorProblems({ ...CAR, condition: 'new', quoteDetails: undefined })).toEqual([]);
    expect(digitMotorProblems({ ...CAR, vehicleClass: 'goods-private' })[0]).toContain(
      'private cars and two-wheelers only',
    );
  });

  it("searches by the run's number, else the one saved with the vehicle", () => {
    const saved = { ...CAR, quoteDetails: { registrationNumber: 'MH14CD5678' } };
    expect(digitRegistrationNumber(saved, {})).toBe('MH14CD5678');
    expect(digitRegistrationNumber(saved, { registrationNumber: 'MH12AB1234' })).toBe('MH12AB1234');
    expect(digitRegistrationNumber(CAR, {})).toBeNull();
  });

  it("gives a new vehicle's RTO code from a saved number, never from a Bharat series one", () => {
    expect(digitRtoCode('MH12AB1234')).toBe('MH12');
    expect(digitRtoCode('DL3CAB1234')).toBe('DL03');
    expect(digitRtoCode('22BH1234AB')).toBeNull();
    expect(digitRtoCode(undefined)).toBeNull();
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
