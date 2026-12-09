// Tata AIG's motor products for a saved vehicle: which products fit, what a run needs before it
// touches anything, and the request. Synthetic data only.
import { describe, expect, it } from 'vitest';
import { tataMotorProblems } from '../src/main/quotes/run-tata-motor';
import { vehicleSchema } from '../src/shared/contracts/vehicle';
import { TATA_MOTOR_URLS, tataMotorProductsFor } from '../src/shared/insurers/tata';
import { quoteRunRequestSchema } from '../src/shared/ipc/contract';

const BIKE = vehicleSchema.parse({
  vehicleClass: 'two-wheeler',
  condition: 'pre-owned',
  registrationDate: '2022-05-10',
  zone: 'B',
  idvRupees: 45000,
  quoteDetails: { registrationNumber: 'UP19AB1234' },
});

describe('Tata AIG motor', () => {
  it('offers Two Wheeler or Private Car for a registered vehicle, Standalone CPA for every vehicle', () => {
    expect(tataMotorProductsFor({ vehicleClass: 'two-wheeler', condition: 'pre-owned' })).toEqual([
      'two-wheeler',
      'sacpa',
    ]);
    expect(tataMotorProductsFor({ vehicleClass: 'private-car', condition: 'pre-owned' })).toEqual([
      'private-car',
      'sacpa',
    ]);
    expect(tataMotorProductsFor({ vehicleClass: 'private-car', condition: 'new' })).toEqual([
      'sacpa',
    ]);
    expect(tataMotorProductsFor({ vehicleClass: 'goods-public', condition: 'pre-owned' })).toEqual([
      'sacpa',
    ]);
  });

  it('opens only Tata AIG producer pages', () => {
    for (const url of Object.values(TATA_MOTOR_URLS)) {
      expect(new URL(url).origin).toBe('https://sellonline.tataaig.com');
    }
  });

  it('needs a registration number Tata can take, before touching anything', () => {
    expect(tataMotorProblems(BIKE, { product: 'two-wheeler' })).toEqual([]);
    expect(tataMotorProblems(BIKE, { product: 'sacpa' })).toEqual([]);
    expect(tataMotorProblems({ ...BIKE, quoteDetails: {} }, { product: 'two-wheeler' })[0]).toMatch(
      /Add the registration number/,
    );
    expect(
      tataMotorProblems(
        { ...BIKE, quoteDetails: { registrationNumber: '22BH1234AA' } },
        { product: 'two-wheeler' },
      )[0],
    ).toMatch(/does not fit/);
    expect(tataMotorProblems(BIKE, { product: 'private-car' })[0]).toMatch(
      /registered private car/,
    );
    expect(tataMotorProblems({ ...BIKE, condition: 'new' }, { product: 'two-wheeler' })[0]).toMatch(
      /new-vehicle form was not recorded/,
    );
  });

  it('a request names the vehicle and the product, nothing else', () => {
    const base = { product: 'tata-motor', vehicleId: 'v1', insurerId: 'tata-aig' };
    expect(quoteRunRequestSchema.safeParse({ ...base, run: { product: 'sacpa' } }).success).toBe(
      true,
    );
    expect(quoteRunRequestSchema.safeParse({ ...base, run: { product: 'bus' } }).success).toBe(
      false,
    );
    expect(
      quoteRunRequestSchema.safeParse({ ...base, run: { product: 'sacpa', extra: 1 } }).success,
    ).toBe(false);
    expect(quoteRunRequestSchema.safeParse(base).success).toBe(false);
  });
});
