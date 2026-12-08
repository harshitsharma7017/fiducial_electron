// The vehicle form's details, for motor quotes. Shows only the details the chosen vehicle class
// needs (as United India's Motor calculator asks for them), and for private cars and
// two-wheelers the further details New India's forms ask for (for other classes New India's make,
// model and variant only).
import { useState } from 'react';
import { isInsurerPaused } from '../../../shared/insurers/availability';
import {
  niaMakes,
  niaModelList,
  niaModels,
  niaVariants,
  type NiaModelList,
} from '../../../shared/insurers/nia-vehicle-models';
import { FormGrid, FormSection } from '../ui/FormSection';
import type { FuelType, Vehicle, VehicleClass } from '../../../shared/contracts/vehicle';
import { FUEL_TYPES, PREVIOUS_NCB, VEHICLE_CLASSES } from '../../../shared/contracts/vehicle';
import { NIA_BODY_TYPES, NIA_COLOURS, NIA_FUEL } from '../../../shared/insurers/nia-motor';

export const VEHICLE_CLASS_LABELS: Record<VehicleClass, string> = {
  'private-car': 'Private car',
  'two-wheeler': 'Two-wheeler (motorcycle / scooter)',
  'taxi-upto-6': 'Taxi / passenger 4-wheeler (up to 6 passengers)',
  'bus-above-6': 'Bus / passenger vehicle (more than 6 passengers)',
  'passenger-2w': 'Passenger 2-wheeler',
  'passenger-3w-upto-6': 'Passenger 3-wheeler (up to 6)',
  'passenger-3w-7-to-17': 'Passenger 3-wheeler (7 to 17)',
  'goods-private': 'Goods carrier (other than 3-wheeler), private',
  'goods-public': 'Goods carrier (other than 3-wheeler), public',
  'goods-3w-private': 'Goods 3-wheeler / pedal cycle, private',
  'goods-3w-public': 'Goods 3-wheeler / pedal cycle, public',
  'e-cart-private': 'E-cart, private carrier',
  'e-cart-public': 'E-cart, public carrier',
  'e-rickshaw': 'E-rickshaw',
  special: 'Miscellaneous / special vehicle',
};

const NEEDS = {
  cc: [
    'private-car',
    'two-wheeler',
    'taxi-upto-6',
    'goods-private',
    'goods-public',
    'goods-3w-private',
  ],
  seats: [
    'taxi-upto-6',
    'bus-above-6',
    'passenger-2w',
    'passenger-3w-upto-6',
    'passenger-3w-7-to-17',
    'e-rickshaw',
  ],
  weight: ['goods-private', 'goods-public', 'goods-3w-private', 'goods-3w-public'],
  battery: ['private-car', 'two-wheeler'],
  /** New India's Private Car and Two Wheeler forms. */
  newIndia: ['private-car', 'two-wheeler'],
} as const satisfies Record<string, readonly VehicleClass[]>;
const has = (list: readonly VehicleClass[], c: VehicleClass) => list.includes(c);

export interface VehicleDraft {
  vehicleClass: VehicleClass;
  condition: 'new' | 'pre-owned';
  registrationDate: string;
  zone: 'A' | 'B' | 'C';
  idvRupees: string;
  odDiscountPercent: string;
  cubicCapacityCc: string;
  horsePower: string;
  seatingCapacity: string;
  grossWeightKg: string;
  busType: '' | 'school' | 'other';
  specialType: string;
  batteryOperated: boolean;
  longTermOd: boolean;
  claimLastYear: boolean;
  previousNcbPercent: string;
  make: string;
  model: string;
  variant: string;
  manufactureYear: string;
  fuelType: '' | FuelType;
  bodyType: string;
  colour: string;
  engineNumber: string;
  chassisNumber: string;
  invoiceValueRupees: string;
  /** The quote details saved with the vehicle (its Additional details). */
  quote: VehicleQuoteDraft;
}

/** The vehicle's quote details as typed (all optional). */
export interface VehicleQuoteDraft {
  registrationNumber: string;
  rtoCity: string;
  previousPolicyEnd: string;
  previousPolicyType: '' | 'comprehensive' | 'tp';
  previousInsurer: string;
  ownerName: string;
  ownerEmail: string;
  ownerMobile: string;
  cover: '' | 'comprehensive' | 'liability';
  iciciIdv: '' | 'insurer' | 'vehicle';
}

export const EMPTY_QUOTE_DETAILS: VehicleQuoteDraft = {
  registrationNumber: '',
  rtoCity: '',
  previousPolicyEnd: '',
  previousPolicyType: '',
  previousInsurer: '',
  ownerName: '',
  ownerEmail: '',
  ownerMobile: '',
  cover: '',
  iciciIdv: '',
};

export const EMPTY_VEHICLE: VehicleDraft = {
  vehicleClass: 'private-car',
  condition: 'new',
  registrationDate: '',
  zone: 'A',
  idvRupees: '',
  odDiscountPercent: '0',
  cubicCapacityCc: '',
  horsePower: '',
  seatingCapacity: '',
  grossWeightKg: '',
  busType: '',
  specialType: '',
  batteryOperated: false,
  longTermOd: false,
  claimLastYear: false,
  previousNcbPercent: '',
  make: '',
  model: '',
  variant: '',
  manufactureYear: '',
  fuelType: '',
  bodyType: '',
  colour: '',
  engineNumber: '',
  chassisNumber: '',
  invoiceValueRupees: '',
  quote: EMPTY_QUOTE_DETAILS,
};

const num = (value: string) => (value.trim() === '' ? undefined : Number(value));

/** The vehicle as saved: only the details its class uses. */
export function vehicleToInput(d: VehicleDraft): Record<string, unknown> {
  const c = d.vehicleClass;
  return {
    vehicleClass: c,
    condition: d.condition,
    registrationDate: d.registrationDate,
    zone: d.zone,
    idvRupees: num(d.idvRupees),
    odDiscountPercent: num(d.odDiscountPercent) ?? 0,
    ...(has(NEEDS.cc, c) && num(d.cubicCapacityCc) !== undefined
      ? { cubicCapacityCc: num(d.cubicCapacityCc) }
      : {}),
    ...(c === 'special' && num(d.horsePower) !== undefined
      ? { horsePower: num(d.horsePower) }
      : {}),
    ...((has(NEEDS.seats, c) || c === 'private-car') && num(d.seatingCapacity) !== undefined
      ? { seatingCapacity: num(d.seatingCapacity) }
      : {}),
    ...(has(NEEDS.weight, c) && num(d.grossWeightKg) !== undefined
      ? { grossWeightKg: num(d.grossWeightKg) }
      : {}),
    ...(c === 'bus-above-6' && d.busType ? { busType: d.busType } : {}),
    ...(c === 'special' && d.specialType.trim() ? { specialType: d.specialType.trim() } : {}),
    ...(has(NEEDS.battery, c) ? { batteryOperated: d.batteryOperated } : {}),
    ...(has(NEEDS.battery, c) && d.condition === 'new' ? { longTermOd: d.longTermOd } : {}),
    ...(d.condition === 'pre-owned'
      ? {
          claimLastYear: d.claimLastYear,
          ...(d.previousNcbPercent !== ''
            ? { previousNcbPercent: Number(d.previousNcbPercent) }
            : {}),
        }
      : {}),
    ...(has(NEEDS.newIndia, c) ? newIndiaToInput(d, c) : newIndiaNamesToInput(d)),
    ...quoteDetailsToInput(d.quote),
  };
}

/** The quote details given (none: nothing saved); a renewal's previous policy only when pre-owned. */
function quoteDetailsToInput(q: VehicleQuoteDraft): Record<string, unknown> {
  const given = Object.fromEntries(
    Object.entries(q).filter(([, v]) => typeof v === 'string' && v.trim() !== ''),
  ) as Record<string, string>;
  for (const k of Object.keys(given)) given[k] = given[k]!.trim();
  return Object.keys(given).length > 0 ? { quoteDetails: given } : {};
}

type TextKey = 'make' | 'model' | 'variant' | 'colour' | 'engineNumber' | 'chassisNumber';
const draftText = (d: VehicleDraft, key: TextKey) =>
  d[key].trim() ? { [key]: d[key].trim() } : {};

/** A commercial vehicle's make, model and variant from New India's list, those filled in. */
function newIndiaNamesToInput(d: VehicleDraft): Record<string, unknown> {
  return { ...draftText(d, 'make'), ...draftText(d, 'model'), ...draftText(d, 'variant') };
}

/** New India's details, those filled in (all optional: only New India's forms use them). */
function newIndiaToInput(d: VehicleDraft, c: VehicleClass): Record<string, unknown> {
  const text = (key: TextKey) => draftText(d, key);
  return {
    ...newIndiaNamesToInput(d),
    ...text('colour'),
    ...text('engineNumber'),
    ...text('chassisNumber'),
    ...(num(d.manufactureYear) !== undefined ? { manufactureYear: num(d.manufactureYear) } : {}),
    ...(d.fuelType ? { fuelType: d.fuelType } : {}),
    ...(c === 'private-car' && d.bodyType ? { bodyType: d.bodyType } : {}),
    ...(num(d.invoiceValueRupees) !== undefined
      ? { invoiceValueRupees: num(d.invoiceValueRupees) }
      : {}),
  };
}

export function vehicleFromRecord(v: Vehicle): VehicleDraft {
  const text = (n: number | undefined) => (n === undefined ? '' : String(n));
  return {
    vehicleClass: v.vehicleClass,
    condition: v.condition,
    registrationDate: v.registrationDate,
    zone: v.zone,
    idvRupees: String(v.idvRupees),
    odDiscountPercent: text(v.odDiscountPercent ?? 0),
    cubicCapacityCc: text(v.cubicCapacityCc),
    horsePower: text(v.horsePower),
    seatingCapacity: text(v.seatingCapacity),
    grossWeightKg: text(v.grossWeightKg),
    busType: v.busType ?? '',
    specialType: v.specialType ?? '',
    batteryOperated: v.batteryOperated ?? false,
    longTermOd: v.longTermOd ?? false,
    claimLastYear: v.claimLastYear ?? false,
    previousNcbPercent: text(v.previousNcbPercent),
    make: v.make ?? '',
    model: v.model ?? '',
    variant: v.variant ?? '',
    manufactureYear: text(v.manufactureYear),
    fuelType: v.fuelType ?? '',
    bodyType: v.bodyType ?? '',
    colour: v.colour ?? '',
    engineNumber: v.engineNumber ?? '',
    chassisNumber: v.chassisNumber ?? '',
    invoiceValueRupees: text(v.invoiceValueRupees),
    quote: { ...EMPTY_QUOTE_DETAILS, ...(v.quoteDetails ?? {}) },
  };
}

export function VehicleFields(props: {
  value: VehicleDraft;
  onChange: (value: VehicleDraft) => void;
  /** Fields shown first in the Vehicle section (the vehicle's name). */
  lead?: React.ReactNode;
}): React.JSX.Element {
  const v = props.value;
  const set = (patch: Partial<VehicleDraft>) => props.onChange({ ...v, ...patch });
  const c = v.vehicleClass;
  return (
    <>
      <FormSection title="Vehicle" description="What it is and when it was registered.">
        <FormGrid columns={4}>
          {props.lead}
          <label>
            Vehicle class
            <select
              value={c}
              onChange={(e) => set({ vehicleClass: e.target.value as VehicleClass })}
            >
              {VEHICLE_CLASSES.map((k) => (
                <option key={k} value={k}>
                  {VEHICLE_CLASS_LABELS[k]}
                </option>
              ))}
            </select>
          </label>
          <label>
            New or pre-owned
            <select
              value={v.condition}
              onChange={(e) => set({ condition: e.target.value as VehicleDraft['condition'] })}
            >
              <option value="new">New</option>
              <option value="pre-owned">Pre-owned</option>
            </select>
          </label>
          <label>
            Date of registration
            <input
              type="date"
              value={v.registrationDate}
              min="1950-01-01"
              max={new Date().toISOString().slice(0, 10)}
              onChange={(e) => set({ registrationDate: e.target.value })}
              required
            />
          </label>
          <label>
            Vehicle zone
            <select
              value={v.zone}
              onChange={(e) => set({ zone: e.target.value as VehicleDraft['zone'] })}
            >
              <option value="A">A</option>
              <option value="B">B</option>
              <option value="C">C</option>
            </select>
          </label>
        </FormGrid>
      </FormSection>
      <FormSection
        title="Value and specifications"
        description="What the premium is worked out from."
      >
        <FormGrid columns={4}>
          <label>
            IDV (₹)
            <input
              value={v.idvRupees}
              onChange={(e) => set({ idvRupees: e.target.value.replace(/[,\s]/g, '') })}
              inputMode="numeric"
              required
            />
          </label>
          <label>
            OD discount (%)
            <input
              value={v.odDiscountPercent}
              onChange={(e) => set({ odDiscountPercent: e.target.value })}
              inputMode="numeric"
            />
          </label>
          {has(NEEDS.cc, c) && (
            <label>
              Cubic capacity (CC)
              <input
                value={v.cubicCapacityCc}
                onChange={(e) => set({ cubicCapacityCc: e.target.value })}
                inputMode="numeric"
                placeholder="for example 1197"
                required
              />
            </label>
          )}
          {c === 'special' && (
            <>
              <label>
                Special vehicle type (as the insurer lists it)
                <input
                  value={v.specialType}
                  onChange={(e) => set({ specialType: e.target.value })}
                  placeholder="for example Agricultural Tractors"
                  required
                />
              </label>
              <label>
                Horse power (HP)
                <input
                  value={v.horsePower}
                  onChange={(e) => set({ horsePower: e.target.value })}
                  inputMode="decimal"
                  required
                />
              </label>
            </>
          )}
          {has(NEEDS.seats, c) && (
            <label>
              Seating capacity
              <input
                value={v.seatingCapacity}
                onChange={(e) => set({ seatingCapacity: e.target.value })}
                inputMode="numeric"
                required
              />
            </label>
          )}
          {c === 'bus-above-6' && (
            <label>
              Type of bus
              <select
                value={v.busType}
                onChange={(e) => set({ busType: e.target.value as VehicleDraft['busType'] })}
                required
              >
                <option value="">Select</option>
                <option value="school">School bus</option>
                <option value="other">Other</option>
              </select>
            </label>
          )}
          {has(NEEDS.weight, c) && (
            <label>
              Gross vehicle weight (kg)
              <input
                value={v.grossWeightKg}
                onChange={(e) => set({ grossWeightKg: e.target.value })}
                inputMode="numeric"
                required
              />
            </label>
          )}
          {has(NEEDS.battery, c) && (
            <label className="check span-full">
              <input
                type="checkbox"
                checked={v.batteryOperated}
                onChange={(e) => set({ batteryOperated: e.target.checked })}
              />
              Battery operated (electric)
            </label>
          )}
          {has(NEEDS.battery, c) && v.condition === 'new' && (
            <label className="check span-full">
              <input
                type="checkbox"
                checked={v.longTermOd}
                onChange={(e) => set({ longTermOd: e.target.checked })}
              />
              Own damage for the whole liability period ({c === 'private-car' ? '3' : '5'} years)
            </label>
          )}
        </FormGrid>
      </FormSection>
      {v.condition === 'pre-owned' && (
        <FormSection title="Previous policy" description="For a renewal: the year just ending.">
          <FormGrid columns={4}>
            <label>
              Previous no-claim bonus (NCB)
              <select
                value={v.previousNcbPercent}
                onChange={(e) => set({ previousNcbPercent: e.target.value })}
                required
              >
                <option value="">Select</option>
                {PREVIOUS_NCB.map((n) => (
                  <option key={n} value={String(n)}>
                    {n}%
                  </option>
                ))}
              </select>
            </label>
            <label className="check span-full">
              <input
                type="checkbox"
                checked={v.claimLastYear}
                onChange={(e) => set({ claimLastYear: e.target.checked })}
              />
              Claim made in the previous policy year
            </label>
          </FormGrid>
        </FormSection>
      )}
    </>
  );
}

const FUEL_LABELS: Record<FuelType, string> = { ...NIA_FUEL, 'mild-hybrid': 'Mild hybrid' };

/**
 * Whether the For New India section shows (New India is offered): its Private Car and Two Wheeler
 * forms' details, or for other classes the make, model and variant from its commercial list.
 */
export function asksNewIndiaDetails(_v: VehicleDraft): boolean {
  return !isInsurerPaused('new-india');
}

const TYPE_IT = '\u0000type';

/**
 * A dropdown of New India's names, with "Not in the list" to type one instead (and a typed name
 * not in the list opens as typed). With nothing to choose from it is a text box.
 */
function PickOrType(props: {
  label: string;
  value: string;
  options: readonly { value: string; label: string }[];
  onPick: (value: string) => void;
  maxLength?: number;
  hint?: string;
}): React.JSX.Element {
  const listed = props.options.some((o) => o.value === props.value);
  const [typing, setTyping] = useState(props.value !== '' && !listed);
  const choices = props.options.length > 0;
  if (!choices || typing)
    return (
      <label>
        {props.label}
        <span className="pick-or-type">
          <input
            value={props.value}
            onChange={(e) => props.onPick(e.target.value)}
            maxLength={props.maxLength ?? 80}
            spellCheck={false}
            {...(props.hint ? { placeholder: props.hint } : {})}
          />
          {choices && (
            <button
              type="button"
              className="ghost btn-sm"
              onClick={() => {
                setTyping(false);
                if (!listed) props.onPick('');
              }}
            >
              Choose from list
            </button>
          )}
        </span>
      </label>
    );
  return (
    <label>
      {props.label}
      <select
        value={listed ? props.value : ''}
        onChange={(e) =>
          e.target.value === TYPE_IT ? setTyping(true) : props.onPick(e.target.value)
        }
      >
        <option value="">Select</option>
        {props.options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
        <option value={TYPE_IT}>Not in the list: type it</option>
      </select>
    </label>
  );
}

const asOptions = (names: readonly string[]) => names.map((n) => ({ value: n, label: n }));
const MAKE_HINT: Record<NiaModelList, string> = {
  'private-car': 'for example MARUTI SUZUKI',
  'two-wheeler': 'for example BAJAJ',
  commercial: 'for example TATA MOTORS',
};

/**
 * The make, model and variant, chosen from New India's list for the vehicle's class (a model with
 * one variant gets it chosen too).
 */
function NiaNames(props: {
  value: VehicleDraft;
  onChange: (patch: Partial<VehicleDraft>) => void;
}): React.JSX.Element {
  const v = props.value;
  const set = props.onChange;
  const list = niaModelList(v.vehicleClass);
  return (
    <>
      <PickOrType
        key={`make:${list}`}
        label="Make"
        value={v.make}
        options={asOptions(niaMakes(list))}
        onPick={(make) => set({ make, model: '', variant: '' })}
        maxLength={60}
        hint={MAKE_HINT[list]}
      />
      <PickOrType
        key={`model:${list}/${v.make}`}
        label="Model"
        value={v.model}
        options={asOptions(niaModels(list, v.make))}
        onPick={(model) => {
          const variants = niaVariants(list, v.make, model);
          set({ model, variant: variants.length === 1 ? variants[0]! : '' });
        }}
      />
      <PickOrType
        key={`variant:${list}/${v.make}/${v.model}`}
        label="Variant"
        value={v.variant}
        options={asOptions(niaVariants(list, v.make, v.model))}
        onPick={(variant) => set({ variant })}
        maxLength={120}
      />
    </>
  );
}

export function NewIndiaFields(props: {
  value: VehicleDraft;
  onChange: (patch: Partial<VehicleDraft>) => void;
}): React.JSX.Element {
  const v = props.value;
  const set = props.onChange;
  const car = v.vehicleClass === 'private-car';
  if (!has(NEEDS.newIndia, v.vehicleClass))
    return (
      <FormSection
        title="For New India"
        description="Choose the make, model and variant from New India's commercial vehicle list. New India's commercial vehicle quote is not automated yet; they are kept with the vehicle."
      >
        <FormGrid columns={3}>
          <NiaNames value={v} onChange={set} />
        </FormGrid>
      </FormSection>
    );
  const box = (key: 'engineNumber' | 'chassisNumber', label: string) => (
    <label>
      {label}
      <input
        value={v[key]}
        onChange={(e) => set({ [key]: e.target.value })}
        maxLength={30}
        spellCheck={false}
      />
    </label>
  );
  return (
    <FormSection
      title="For New India"
      description={`New India's ${car ? 'Private Car' : 'Two Wheeler'} form also asks for these. Choose the make, model and variant from New India's list, or type one that is not there.`}
    >
      <FormGrid columns={3}>
        <NiaNames value={v} onChange={set} />
        <label>
          Year of manufacture
          <input
            value={v.manufactureYear}
            onChange={(e) => set({ manufactureYear: e.target.value })}
            inputMode="numeric"
            maxLength={4}
          />
        </label>
        <label>
          Type of fuel
          <select
            value={v.fuelType}
            onChange={(e) => set({ fuelType: e.target.value as VehicleDraft['fuelType'] })}
          >
            <option value="">Select</option>
            {FUEL_TYPES.map((f) => (
              <option key={f} value={f}>
                {FUEL_LABELS[f]}
              </option>
            ))}
          </select>
        </label>
        {car && (
          <>
            <label>
              Type of body
              <select value={v.bodyType} onChange={(e) => set({ bodyType: e.target.value })}>
                <option value="">Select</option>
                {NIA_BODY_TYPES.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Seating capacity (including driver)
              <input
                value={v.seatingCapacity}
                onChange={(e) => set({ seatingCapacity: e.target.value })}
                inputMode="numeric"
                maxLength={2}
              />
            </label>
          </>
        )}
        <label>
          Colour (as in the RC book)
          <input
            value={v.colour}
            onChange={(e) => set({ colour: e.target.value })}
            list="nia-colours"
            maxLength={40}
          />
          <datalist id="nia-colours">
            {NIA_COLOURS.map((colour) => (
              <option key={colour} value={colour} />
            ))}
          </datalist>
        </label>
        {box('engineNumber', 'Engine number')}
        {box('chassisNumber', 'Chassis number')}
        <label>
          Vehicle invoice value (₹)
          <input
            value={v.invoiceValueRupees}
            onChange={(e) => set({ invoiceValueRupees: e.target.value.replace(/[,\s]/g, '') })}
            inputMode="numeric"
          />
        </label>
      </FormGrid>
    </FormSection>
  );
}

/**
 * The vehicle's quote details (its Additional details): what the motor quotes ask beyond the
 * vehicle, saved with it so a quote asks nothing more (HDFC ERGO's PIE and ICICI start from them,
 * and Compare quotes too).
 */
export function VehicleQuoteDetailsFields(props: {
  value: VehicleDraft;
  onChange: (patch: Partial<VehicleDraft>) => void;
}): React.JSX.Element {
  const v = props.value;
  const q = v.quote;
  const set = (patch: Partial<VehicleQuoteDraft>) => props.onChange({ quote: { ...q, ...patch } });
  const renewal = v.condition === 'pre-owned';
  return (
    <>
      <FormSection
        title="Quote details"
        description="What the motor quotes ask beyond the vehicle: given once here, every quote and Compare quotes start from them. All optional."
      >
        <FormGrid columns={4}>
          <label>
            Registration number{renewal ? '' : ' (once registered)'}
            <input
              value={q.registrationNumber}
              onChange={(e) => set({ registrationNumber: e.target.value })}
              maxLength={15}
              placeholder="MH01AB1234"
              spellCheck={false}
            />
          </label>
          <label>
            RTO city (as HDFC&rsquo;s PIE lists it)
            <input
              value={q.rtoCity}
              onChange={(e) => set({ rtoCity: e.target.value })}
              maxLength={60}
              placeholder="Mumbai"
            />
          </label>
          <label>
            Cover
            <select
              value={q.cover}
              onChange={(e) => set({ cover: e.target.value as VehicleQuoteDraft['cover'] })}
            >
              <option value="">Comprehensive (default)</option>
              <option value="comprehensive">Comprehensive</option>
              <option value="liability">Liability only</option>
            </select>
          </label>
          <label>
            IDV for ICICI
            <select
              value={q.iciciIdv}
              onChange={(e) => set({ iciciIdv: e.target.value as VehicleQuoteDraft['iciciIdv'] })}
            >
              <option value="">ICICI&rsquo;s own (default)</option>
              <option value="insurer">ICICI&rsquo;s own</option>
              <option value="vehicle">The vehicle&rsquo;s IDV</option>
            </select>
          </label>
        </FormGrid>
      </FormSection>
      {renewal && (
        <FormSection title="Previous policy" description="The policy being renewed.">
          <FormGrid columns={3}>
            <label>
              Previous policy ends
              <input
                type="date"
                value={q.previousPolicyEnd}
                onChange={(e) => set({ previousPolicyEnd: e.target.value })}
              />
            </label>
            <label>
              Previous policy
              <select
                value={q.previousPolicyType}
                onChange={(e) =>
                  set({
                    previousPolicyType: e.target.value as VehicleQuoteDraft['previousPolicyType'],
                  })
                }
              >
                <option value="">Comprehensive (default)</option>
                <option value="comprehensive">Comprehensive</option>
                <option value="tp">Third party only</option>
              </select>
            </label>
            <label>
              Previous insurer
              <input
                value={q.previousInsurer}
                onChange={(e) => set({ previousInsurer: e.target.value })}
                maxLength={80}
              />
            </label>
          </FormGrid>
        </FormSection>
      )}
      <FormSection title="Owner" description="As HDFC ERGO's PIE asks them.">
        <FormGrid columns={3}>
          <label>
            Owner&rsquo;s name
            <input
              value={q.ownerName}
              onChange={(e) => set({ ownerName: e.target.value })}
              maxLength={100}
            />
          </label>
          <label>
            Owner&rsquo;s email
            <input
              type="email"
              value={q.ownerEmail}
              onChange={(e) => set({ ownerEmail: e.target.value })}
              maxLength={254}
            />
          </label>
          <label>
            Owner&rsquo;s mobile
            <input
              value={q.ownerMobile}
              onChange={(e) => set({ ownerMobile: e.target.value.replace(/\D/g, '') })}
              inputMode="numeric"
              maxLength={10}
            />
          </label>
        </FormGrid>
      </FormSection>
    </>
  );
}
