// New India's makes, models and variants (shared/insurers/nia-vehicle-models.ts, lists given on
// 2 December 2026): the vehicle form's dropdowns, one list for private cars, one for two-wheelers
// and one for every commercial class.
import { describe, expect, it } from 'vitest';
import { VEHICLE_CLASSES, vehicleSchema } from '../src/shared/contracts/vehicle';
import {
  niaMake,
  niaMakes,
  niaModel,
  niaModelList,
  niaModels,
  niaVariant,
  niaVariants,
  type NiaModelList,
} from '../src/shared/insurers/nia-vehicle-models';

const LISTS: NiaModelList[] = ['private-car', 'two-wheeler', 'commercial'];

describe("New India's vehicle lists", () => {
  it('gives private cars and two-wheelers their own list, and every other class the commercial one', () => {
    expect(niaModelList('private-car')).toBe('private-car');
    expect(niaModelList('two-wheeler')).toBe('two-wheeler');
    for (const c of VEHICLE_CLASSES)
      if (c !== 'private-car' && c !== 'two-wheeler') expect(niaModelList(c)).toBe('commercial');
  });

  it('has every make once, A to Z, in each list', () => {
    expect(niaMakes('private-car')).toHaveLength(77);
    expect(niaMakes('two-wheeler')).toHaveLength(206);
    expect(niaMakes('commercial')).toHaveLength(703);
    for (const l of LISTS) {
      const makes = niaMakes(l);
      expect(new Set(makes.map((m) => m.toUpperCase())).size).toBe(makes.length);
    }
    expect(niaMakes('private-car')).toContain('MARUTI SUZUKI');
    expect(niaMakes('two-wheeler')).toContain('APRILIA');
    expect(niaMakes('commercial')).toContain('ACE');
  });

  it("finds a make's models and a model's variants, in any case", () => {
    expect(niaMake('private-car', 'maruti suzuki')).toBe('MARUTI SUZUKI');
    expect(niaModels('private-car', 'maruti suzuki')).toContain('CIAZ');
    expect(niaModel('private-car', 'MARUTI SUZUKI', 'ciaz')).toBe('CIAZ');
    expect(niaVariants('private-car', 'MARUTI SUZUKI', 'CIAZ')).toEqual(['ZDI SHVS']);
    expect(niaVariant('private-car', 'maruti suzuki', 'ciaz', 'zdi shvs')).toBe('ZDI SHVS');
    expect(niaVariants('two-wheeler', 'DUCATI', 'MULTISTRADA 1200')).toEqual([
      'PIKES PEAK',
      'STANDARD',
    ]);
  });

  it('keeps the lists apart: a car is not a two-wheeler', () => {
    expect(niaMake('two-wheeler', 'ASTON MARTIN')).toBeNull();
    expect(niaModels('two-wheeler', 'ASTON MARTIN')).toEqual([]);
  });

  it('makes one entry of a name listed twice in different case, with the variants of both', () => {
    const models = niaModels('commercial', 'ATUL AUTO');
    expect(models).toContain('GEM CARGO');
    expect(models).not.toContain('GEM Cargo');
    expect(niaModel('commercial', 'ATUL AUTO', 'Gem Cargo')).toBe('GEM CARGO');
    for (const l of LISTS)
      for (const make of niaMakes(l)) {
        const ms = niaModels(l, make);
        expect(new Set(ms.map((m) => m.toUpperCase())).size).toBe(ms.length);
      }
  });

  it('has nothing for a make or model not in the list', () => {
    expect(niaMake('private-car', 'NOT A MAKE')).toBeNull();
    expect(niaModels('private-car', 'NOT A MAKE')).toEqual([]);
    expect(niaVariants('private-car', 'MARUTI SUZUKI', 'NOT A MODEL')).toEqual([]);
    expect(niaVariant('private-car', 'MARUTI SUZUKI', 'CIAZ', 'NOT A VARIANT')).toBeNull();
  });

  it('gives a vehicle every name in the lists to save (none too long for the vehicle record)', () => {
    let checked = 0;
    for (const l of LISTS)
      for (const make of niaMakes(l))
        for (const model of niaModels(l, make))
          for (const variant of niaVariants(l, make, model)) {
            const r =
              vehicleSchema.shape.make.safeParse(make).success &&
              vehicleSchema.shape.model.safeParse(model).success &&
              vehicleSchema.shape.variant.safeParse(variant).success;
            if (!r) throw new Error(`cannot save ${l}: ${make} / ${model} / ${variant}`);
            checked++;
          }
    expect(checked).toBeGreaterThan(12_000);
  });
});
