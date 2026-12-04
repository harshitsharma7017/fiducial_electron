// New India's makes, models and variants, for the vehicle form's dropdowns (lists given on
// 2 December 2026, replacing the earlier car-only list): one for private cars, one for
// two-wheelers and one for every commercial class (goods carriers, taxis, buses, three-wheelers,
// e-rickshaws, special vehicles). Each is { make: { model: [variants] } } with New India's own
// spelling, so a name chosen from it is the name New India's Make, Model and Variant boxes look
// for. The lists have names only (no fuel, cc or seats).
import type { VehicleClass } from '../contracts/vehicle';
import { compareText } from '../comparison/comparability';
import privateCar from './nia-models/private-car.json';
import twoWheeler from './nia-models/two-wheeler.json';
import commercial from './nia-models/commercial.json';

export type NiaModelList = 'private-car' | 'two-wheeler' | 'commercial';

/** The list a vehicle class's names come from. */
export function niaModelList(vehicleClass: VehicleClass): NiaModelList {
  if (vehicleClass === 'private-car' || vehicleClass === 'two-wheeler') return vehicleClass;
  return 'commercial';
}

type Raw = Record<string, Record<string, string[]>>;
const key = (s: string) => s.trim().toUpperCase();

interface Model {
  name: string;
  variants: string[];
}
interface Make {
  name: string;
  models: Map<string, Model>;
}

/**
 * A list indexed by upper-cased name. A few names appear twice in different case (the commercial
 * list has "GEM CARGO" and "GEM Cargo"): they are one entry, under the first spelling, with the
 * variants of both.
 */
function index(raw: Raw): Map<string, Make> {
  const makes = new Map<string, Make>();
  for (const [makeName, models] of Object.entries(raw)) {
    const make = makes.get(key(makeName)) ?? { name: makeName, models: new Map<string, Model>() };
    makes.set(key(makeName), make);
    for (const [modelName, variants] of Object.entries(models)) {
      const model = make.models.get(key(modelName)) ?? { name: modelName, variants: [] };
      make.models.set(key(modelName), model);
      for (const v of variants)
        if (!model.variants.some((x) => key(x) === key(v))) model.variants.push(v);
    }
  }
  for (const make of makes.values())
    for (const model of make.models.values()) model.variants.sort(compareText);
  return makes;
}

const RAW: Record<NiaModelList, Raw> = {
  'private-car': privateCar,
  'two-wheeler': twoWheeler,
  commercial,
};
const LISTS = new Map<NiaModelList, Map<string, Make>>();
/** A list, indexed on first use (the commercial one is large). */
function list(which: NiaModelList): Map<string, Make> {
  let l = LISTS.get(which);
  if (!l) LISTS.set(which, (l = index(RAW[which])));
  return l;
}

const names = (it: Iterable<{ name: string }>) => [...it].map((x) => x.name).sort(compareText);
const findMake = (which: NiaModelList, make: string) => list(which).get(key(make));
const findModel = (which: NiaModelList, make: string, model: string) =>
  findMake(which, make)?.models.get(key(model));

/** The makes, A to Z. */
export function niaMakes(which: NiaModelList): string[] {
  return names(list(which).values());
}

/** The list's own spelling of a make typed in any case (null if not listed). */
export function niaMake(which: NiaModelList, typed: string): string | null {
  return findMake(which, typed)?.name ?? null;
}

/** A make's models, A to Z (none for a make not in the list). */
export function niaModels(which: NiaModelList, make: string): string[] {
  const m = findMake(which, make);
  return m ? names(m.models.values()) : [];
}

export function niaModel(which: NiaModelList, make: string, typed: string): string | null {
  return findModel(which, make, typed)?.name ?? null;
}

/** A model's variants, A to Z (none for a make or model not in the list). */
export function niaVariants(which: NiaModelList, make: string, model: string): string[] {
  return [...(findModel(which, make, model)?.variants ?? [])];
}

export function niaVariant(
  which: NiaModelList,
  make: string,
  model: string,
  typed: string,
): string | null {
  return findModel(which, make, model)?.variants.find((v) => key(v) === key(typed)) ?? null;
}
