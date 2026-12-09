// Saved vehicles, for motor quotes: kept on their own, not as part of a client (decision of
// 3 November 2026), encrypted on this computer until the advisor deletes them. Each vehicle has a
// name the advisor chooses and the details United India's Motor calculator asks for, and can be
// quoted from here ("Motor quote"): United India's premium, or (private cars and two-wheelers)
// New India's vehicle details filled in its quote form.
import { Car, Pencil, Tag, Trash2, Zap } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Modal } from '../ui/Modal';
import { FormShell } from '../ui/FormShell';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { RecordPage, type RecordItem } from '../ui/RecordPage';
import { toast } from '../ui/toast';
import { isInsurerPaused } from '../../../shared/insurers/availability';
import {
  TATA_MOTOR_PRODUCT_NAMES,
  type TataMotorProduct,
  tataMotorProductsFor,
} from '../../../shared/insurers/tata';
import {
  NIA_MOTOR_PRODUCT_NAMES,
  type NiaMotorProduct,
  type NiaMotorRun,
  niaMotorProductsFor,
} from '../../../shared/insurers/nia-motor';
import { QuoteWorkspace, type QuoteOption } from '../quote/QuoteWorkspace';
import type { VehicleSummary } from '../../../shared/contracts/vehicle';
import type { QuoteRunResultView } from '../../../shared/ipc/contract';
import {
  HDFC_MOTOR_NAMES,
  HDFC_PREVIOUS_INSURERS,
  hdfcProductFor,
  type HdfcMotorRun,
} from '../../../shared/insurers/hdfc';
import type { IciciMotorRun } from '../../../shared/insurers/icici';
import { showAppScreens } from '../insurers/PortalTabs';
import {
  EMPTY_VEHICLE,
  VEHICLE_CLASS_LABELS,
  VehicleFields,
  VehicleQuoteDetailsFields,
  NewIndiaFields,
  asksNewIndiaDetails,
  vehicleFromRecord,
  vehicleToInput,
  type VehicleDraft,
} from './VehicleFields';
import { runQuote } from '../quote/run';
import { useSavedQuoteDetails } from './saved-quote-details';
import { IciciApiMotorSection, useIciciApiReady } from '../quote/IciciApiPanels';

interface Draft {
  id: string | null;
  name: string;
  vehicle: VehicleDraft;
}

export function VehiclesPanel(): React.JSX.Element | null {
  const [vehicles, setVehicles] = useState<VehicleSummary[] | null>(null);
  const [hidden, setHidden] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  /** The quote workspace is open for this record, with the product chosen in it (if any). */
  const [quoting, setQuoting] = useState<{ id: string; product: string | null } | null>(null);
  // ICICI's Partner API product only once the API is set up (as for health clients).
  const iciciApi = useIciciApiReady();

  const refresh = useCallback(async () => {
    const result = await window.fqf.vehicles.list().catch(() => null);
    if (result?.ok) {
      setVehicles(result.data.vehicles);
      setError(null);
    } else if (result && result.error.code === 'UNSUPPORTED_FLOW') {
      // The automation features are switched off (FQF_INSURER_PORTALS=0): no vehicles screen.
      setHidden(true);
    } else {
      setError(result ? result.error.message : 'Vehicles could not be loaded.');
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  if (hidden) return null;

  const edit = async (summary: VehicleSummary) => {
    setError(null);
    const result = await window.fqf.vehicles.get(summary.id);
    if (!result.ok) {
      setError(result.error.message);
      return;
    }
    setDraft({
      id: summary.id,
      name: result.data.saved.name,
      vehicle: vehicleFromRecord(result.data.saved.vehicle),
    });
  };

  const remove = async (id: string) => {
    setConfirmDelete(null);
    const result = await window.fqf.vehicles.delete(id);
    if (!result.ok) setError(result.error.message);
    else toast('Vehicle deleted.');
    await refresh();
  };
  const quoteFor = quoting ? (vehicles?.find((v) => v.id === quoting.id) ?? null) : null;
  const toDelete = confirmDelete ? vehicles?.find((v) => v.id === confirmDelete) : undefined;
  const items: RecordItem[] | null =
    vehicles?.map((v) => ({
      id: v.id,
      title: v.name,
      subtitle: 'Vehicle',
      icon: Car,
      hue: 2,
      meta: [{ icon: Tag, text: VEHICLE_CLASS_LABELS[v.vehicleClass] }],
      badge:
        v.condition === 'new'
          ? { label: 'New', tone: 'info' as const }
          : { label: 'Pre-owned', tone: 'neutral' as const },
      updatedAt: v.updatedAt,
      primary: {
        label: 'Motor quote',
        icon: Zap,
        onClick: () => setQuoting({ id: v.id, product: null }),
      },
      // The motor quote starts from the card's button; its menu only edits and deletes.
      menu: [
        { label: 'Edit vehicle', icon: Pencil, onSelect: () => void edit(v) },
        {
          label: 'Delete vehicle',
          icon: Trash2,
          danger: true,
          onSelect: () => setConfirmDelete(v.id),
        },
      ],
      search: `${v.name} ${VEHICLE_CLASS_LABELS[v.vehicleClass]}`,
    })) ?? null;

  return (
    <RecordPage
      view="vehicles"
      icon={Car}
      title="Vehicles"
      subtitle="Saved vehicles for motor quotes, kept apart from clients and stored encrypted on this computer."
      noun={{ one: 'vehicle', many: 'vehicles' }}
      addLabel="Add vehicle"
      onAdd={() => setDraft({ id: null, name: '', vehicle: EMPTY_VEHICLE })}
      importKind="vehicles"
      onImported={() => void refresh()}
      items={items}
      failed={!vehicles && !!error}
      filters={[
        {
          id: 'new',
          label: 'New',
          test: (id) => vehicles?.find((v) => v.id === id)?.condition === 'new',
        },
        {
          id: 'pre-owned',
          label: 'Pre-owned',
          test: (id) => vehicles?.find((v) => v.id === id)?.condition !== 'new',
        },
      ]}
      empty={{
        icon: Car,
        title: 'No vehicles yet',
        text: isInsurerPaused('new-india')
          ? 'Add a vehicle to quote motor policies, or import a list.'
          : 'Add a vehicle to quote United India and New India motor policies, or import a list.',
      }}
      alerts={
        error && (
          <p className="error" role="alert">
            {error}
          </p>
        )
      }
    >
      <Modal
        open={draft !== null}
        title={draft?.id ? 'Edit vehicle' : 'New vehicle'}
        subtitle={draft?.id && draft.name ? `Vehicle · ${draft.name}` : 'Vehicle'}
        onClose={() => setDraft(null)}
        size="xl"
        fill
      >
        {draft && (
          <VehicleForm
            draft={draft}
            onChange={setDraft}
            onCancel={() => setDraft(null)}
            onSaved={() => {
              toast(draft.id ? 'Vehicle updated.' : 'Vehicle saved.');
              setDraft(null);
              void refresh();
            }}
          />
        )}
      </Modal>
      <QuoteWorkspace
        open={quoteFor !== null}
        subject={quoteFor?.name ?? ''}
        options={quoteFor ? motorQuoteOptions(quoteFor, iciciApi) : []}
        selected={quoting?.product ?? null}
        onSelect={(product) => quoting && setQuoting({ id: quoting.id, product })}
        onClose={() => setQuoting(null)}
      >
        {quoteFor && quoting?.product && (
          // Keyed by the product, so each one starts with its own fields and no earlier result.
          <MotorProductPanel key={quoting.product} vehicle={quoteFor} product={quoting.product} />
        )}
      </QuoteWorkspace>
      <ConfirmDialog
        open={toDelete !== undefined}
        title="Delete this vehicle?"
        message={`${toDelete?.name ?? 'The vehicle'} will be deleted from this computer. This cannot be undone.`}
        confirmLabel="Delete vehicle"
        onConfirm={() => confirmDelete && void remove(confirmDelete)}
        onCancel={() => setConfirmDelete(null)}
      />
    </RecordPage>
  );
}

function VehicleForm(props: {
  draft: Draft;
  onChange: (draft: Draft) => void;
  onCancel: () => void;
  onSaved: () => void;
}): React.JSX.Element {
  const { draft: d, onChange } = props;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // As a health client's form (request of 26 November 2026): Basic details, Additional details.
  const [tab, setTab] = useState<'basic' | 'additional'>('basic');

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const result = await window.fqf.vehicles
      .save({
        ...(d.id ? { id: d.id } : {}),
        saved: { name: d.name.trim(), vehicle: vehicleToInput(d.vehicle) as never },
      })
      .catch(() => null);
    setBusy(false);
    if (result?.ok) props.onSaved();
    else {
      const paths =
        result?.ok === false
          ? ((result.error.details?.['issues'] as { path: string }[] | undefined) ?? []).map(
              (i) => i.path,
            )
          : [];
      // A quote detail (or New India's) not valid: its tab is shown.
      const inAdditional = paths.some((p) =>
        /quoteDetails|make|model|variant|manufactureYear|fuelType|bodyType|colour|engineNumber|chassisNumber|invoiceValueRupees/.test(
          p,
        ),
      );
      if (paths.length > 0) setTab(inAdditional ? 'additional' : 'basic');
      setError(
        result?.ok === false && result.error.code === 'VALIDATION_FAILED'
          ? inAdditional
            ? 'Check the Additional details: a detail is not valid (the registration number, email or 10-digit mobile).'
            : 'Check the vehicle details: a required detail is missing or not valid.'
          : (result?.error.message ?? 'The vehicle could not be saved.'),
      );
    }
  };

  const patch = (change: Partial<Draft['vehicle']>) =>
    onChange({ ...d, vehicle: { ...d.vehicle, ...change } });
  return (
    <FormShell
      label="Vehicle details"
      tabs={[
        { id: 'basic', title: 'Basic details', hint: 'Vehicle, value, previous policy' },
        {
          id: 'additional',
          title: 'Additional details',
          hint: d.vehicle.quote.registrationNumber.trim()
            ? `Quote details · ${d.vehicle.quote.registrationNumber.trim().toUpperCase()}`
            : 'Quote details, owner',
        },
      ]}
      tab={tab}
      onTab={setTab}
      onSubmit={(e) => void submit(e)}
      onCancel={props.onCancel}
      busy={busy}
      saveLabel="Save vehicle"
      error={error}
    >
      {tab === 'basic' && (
        <div className="cf-stack">
          <VehicleFields
            value={d.vehicle}
            onChange={(vehicle) => onChange({ ...d, vehicle })}
            lead={
              <label className="span-2">
                Name (for you to find it, for example &ldquo;Swift &ndash; Ramesh&rdquo;)
                <input
                  value={d.name}
                  onChange={(e) => onChange({ ...d, name: e.target.value })}
                  maxLength={100}
                  required
                />
              </label>
            }
          />
        </div>
      )}
      {tab === 'additional' && (
        <div className="cf-stack">
          <VehicleQuoteDetailsFields value={d.vehicle} onChange={patch} />
          {asksNewIndiaDetails(d.vehicle) && <NewIndiaFields value={d.vehicle} onChange={patch} />}
        </div>
      )}
    </FormShell>
  );
}

/** True for the classes Digit's and ICICI's motor quotes take. */
const carOrBike = (v: VehicleSummary) =>
  v.vehicleClass === 'private-car' || v.vehicleClass === 'two-wheeler';

/**
 * The motor products offered for a vehicle, by insurer, as a health client's (request of
 * 9 December 2026): the drawer lists them, and shows only the chosen one's form. New India and
 * Tata AIG list each of their forms that fit the vehicle.
 */
function motorQuoteOptions(vehicle: VehicleSummary, iciciApi: boolean): QuoteOption[] {
  const renewal = vehicle.condition === 'pre-owned';
  const hdfc = hdfcProductFor(vehicle.vehicleClass);
  const notCarOrBike = carOrBike(vehicle)
    ? {}
    : { unavailable: 'Private cars and two-wheelers only.' };
  return [
    {
      key: 'uiic-motor',
      insurer: 'United India',
      label: 'Motor (Package Policy)',
      description: 'Fills the Motor Premium Calculator and reads the premium',
    },
    ...niaMotorProductsFor(vehicle).map((p) => ({
      key: `nia:${p}`,
      insurer: 'New India Assurance',
      label: NIA_MOTOR_PRODUCT_NAMES[p],
      description:
        p === 'cpa'
          ? "Fills the owner-driver's cover; you press Calculate Premium"
          : renewal
            ? 'Looks the vehicle up by its number; you press Calculate Premium'
            : 'Fills the vehicle details; you press Calculate Premium',
    })),
    {
      key: 'hdfc-motor',
      insurer: 'HDFC ERGO',
      label: hdfc ? `${HDFC_MOTOR_NAMES[hdfc]} (PIE)` : 'Motor (PIE)',
      description: 'Fills PIE, calculates and reads the premium',
      ...(hdfc ? {} : { unavailable: 'PIE does not quote this class of vehicle.' }),
    },
    {
      key: 'icici-motor',
      insurer: 'ICICI Lombard',
      label: renewal ? 'Motor (NYSA, Rollover)' : 'Motor (NYSA, New Business)',
      description: renewal
        ? 'Fetches the vehicle from Vahan and reads the premium'
        : 'Opens New Business for you to fill',
    },
    ...(iciciApi
      ? [
          {
            key: 'icici-api-motor',
            insurer: 'ICICI Lombard',
            label: 'Motor premium (partner API)',
            description: 'Asks ICICI’s partner API for the premium',
            ...notCarOrBike,
          },
        ]
      : []),
    {
      key: 'digit-motor',
      insurer: 'Go Digit',
      label: renewal ? 'Motor (Digit Plus)' : 'Motor (Digit Plus, Brand new vehicle)',
      description: renewal
        ? 'Searches the saved number, fills the rest and reads the premium'
        : 'Fills the Brand new vehicle form and reads the premium',
      ...notCarOrBike,
    },
    ...tataMotorProductsFor(vehicle).map((p) => ({
      key: `tata:${p}`,
      insurer: 'Tata AIG',
      label: TATA_MOTOR_PRODUCT_NAMES[p],
      description:
        p === 'sacpa'
          ? 'Opens Plan Details for you to fill'
          : 'Fetches the vehicle by its number; you press Tata’s premium button',
    })),
  ];
}

/** The chosen motor product's form (see motorQuoteOptions). */
function MotorProductPanel(props: {
  vehicle: VehicleSummary;
  product: string;
}): React.JSX.Element | null {
  const { vehicle, product } = props;
  const [kind, which] = product.split(':') as [string, string | undefined];
  return (
    <div className="quote-panel">
      {kind === 'uiic-motor' && <UiicMotorSection vehicle={vehicle} />}
      {kind === 'nia' && which && (
        <NewIndiaMotorSection vehicle={vehicle} product={which as NiaMotorProduct} />
      )}
      {kind === 'hdfc-motor' && <HdfcMotorSection vehicle={vehicle} />}
      {kind === 'icici-motor' && <IciciMotorSection vehicle={vehicle} />}
      {kind === 'icici-api-motor' && <IciciApiMotorSection vehicle={vehicle} />}
      {kind === 'digit-motor' && <DigitMotorSection vehicle={vehicle} />}
      {kind === 'tata' && which && (
        <TataMotorSection vehicle={vehicle} product={which as TataMotorProduct} />
      )}
    </div>
  );
}

/** A motor run's outcome: the premium, the message, and what is left for the advisor. */
function MotorRunResult(props: {
  result: QuoteRunResultView | { error: string } | null;
}): React.JSX.Element | null {
  const { result } = props;
  if (!result) return null;
  if ('error' in result) {
    return (
      <p className="error" role="alert">
        {result.error}
      </p>
    );
  }
  const list = [...result.problems, ...(result.toDo ?? [])];
  return (
    <div role="status">
      {result.premium && (
        <p className="premium">
          Premium (including GST): <strong>₹{result.premium.amount}</strong>
        </p>
      )}
      <p className={result.outcome === 'ready' ? undefined : 'error'}>
        {result.step ? `${result.step}: ` : ''}
        {result.message}
      </p>
      {list.length > 0 && (
        <ul>
          {list.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Starts a motor run and keeps its result (a saved PDF brings the app's screens back). */
function useMotorRun(): {
  busy: boolean;
  result: QuoteRunResultView | { error: string } | null;
  run: (request: Parameters<typeof runQuote>[0]) => Promise<void>;
} {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<QuoteRunResultView | { error: string } | null>(null);
  const run = async (request: Parameters<typeof runQuote>[0]) => {
    setBusy(true);
    setResult(null);
    const r = await runQuote(request).catch(() => null);
    setBusy(false);
    setResult(r?.ok ? r.data : { error: r ? r.error.message : 'The quote could not be started.' });
    // A form kept for the advisor stays in front (Stop & make PDF); a saved PDF comes back here.
    if (r?.ok && r.data.pdf) showAppScreens();
  };
  return { busy, result, run };
}

/** United India: its Motor Premium Calculator, filled for the vehicle (src/main/quotes/uiic-motor.ts). */
function UiicMotorSection(props: { vehicle: VehicleSummary }): React.JSX.Element {
  const { busy, result, run } = useMotorRun();
  return (
    <>
      <p className="insurer-note">
        <strong>United India, motor (Package Policy).</strong> Sign in to United India and leave it
        on its home page. The app opens the Motor Premium Calculator, fills it for this vehicle and
        reads the premium.
      </p>
      <div className="insurer-actions">
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            void run({ product: 'motor', vehicleId: props.vehicle.id, insurerId: 'united-india' })
          }
        >
          {busy ? 'Getting the premium…' : 'Get United India motor premium'}
        </button>
      </div>
      <MotorRunResult result={result} />
    </>
  );
}

/**
 * New India: the motor products that fit the vehicle (MOTOR on its dashboard). The app opens the
 * chosen form and fills what the vehicle gives: a new vehicle's details, or for a renewal the
 * registration number (New India looks the vehicle up) and what the vehicle adds; Standalone CPA
 * cover asks the owner-driver's date of birth. The advisor finishes the form and presses Calculate
 * Premium; the app reads the premium.
 */
function NewIndiaMotorSection(props: {
  vehicle: VehicleSummary;
  product: NiaMotorProduct;
}): React.JSX.Element {
  const { vehicle, product: chosen } = props;
  const [dob, setDob] = useState('');
  const { busy, result, run } = useMotorRun();
  const onRun = (nia: NiaMotorRun) =>
    void run({ product: 'motor', vehicleId: vehicle.id, insurerId: 'new-india', nia });
  const cpa = chosen === 'cpa';
  const renewal = vehicle.condition === 'pre-owned';
  const name = NIA_MOTOR_PRODUCT_NAMES[chosen];
  const what = cpa
    ? "fills the start date (tomorrow) and the owner-driver's date of birth"
    : renewal
      ? 'chooses Renew, enters the registration number for New India to look the vehicle up, and fills what the vehicle adds'
      : 'fills the vehicle details';
  return (
    <>
      <p className="insurer-note">
        <strong>New India, motor.</strong> Sign in to New India and leave it on its dashboard. The
        app opens the {name} quote form and {what}; you finish the form and press Calculate Premium,
        and the app reads the premium.
      </p>
      <div className="insurer-actions">
        {cpa && (
          <label>
            Owner-driver's date of birth{' '}
            <input type="date" value={dob} onChange={(e) => setDob(e.target.value)} />
          </label>
        )}
        <button
          type="button"
          disabled={busy || (cpa && dob === '')}
          onClick={() =>
            onRun(cpa ? { product: chosen, ownerDateOfBirth: dob } : { product: chosen })
          }
        >
          {busy ? 'Filling…' : `Fill New India ${name}`}
        </button>
      </div>
      <MotorRunResult result={result} />
    </>
  );
}

/** HDFC ERGO: fills PIE's motor form for the vehicle and reads the premium (src/main/quotes/run-hdfc.ts). */
function HdfcMotorSection(props: { vehicle: VehicleSummary }): React.JSX.Element | null {
  const { vehicle } = props;
  const product = hdfcProductFor(vehicle.vehicleClass);
  const renewal = vehicle.condition === 'pre-owned';
  const twoOrCar = product === 'private-car' || product === 'two-wheeler';
  const [cover, setCover] = useState<HdfcMotorRun['cover']>('comprehensive');
  const [customerType, setCustomerType] = useState<HdfcMotorRun['customerType']>('individual');
  const [rtoCity, setRtoCity] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [previousInsurer, setPreviousInsurer] = useState('');
  const [previousEnd, setPreviousEnd] = useState('');
  const [previousType, setPreviousType] = useState<'comprehensive' | 'tp'>('comprehensive');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  // Started from the vehicle's saved quote details (its Additional details).
  useSavedQuoteDetails(vehicle.id, (q) => {
    if (q.cover) setCover(q.cover);
    if (q.rtoCity) setRtoCity(q.rtoCity);
    if (q.registrationNumber) setRegistrationNumber(q.registrationNumber);
    if (q.previousInsurer) setPreviousInsurer(q.previousInsurer);
    if (q.previousPolicyEnd) setPreviousEnd(q.previousPolicyEnd);
    if (q.previousPolicyType) setPreviousType(q.previousPolicyType);
    if (q.ownerName) setName(q.ownerName);
    if (q.ownerEmail) setEmail(q.ownerEmail);
    if (q.ownerMobile) setMobile(q.ownerMobile);
  });
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<QuoteRunResultView | { error: string } | null>(null);
  if (!product) return null;
  const ready =
    rtoCity.trim() !== '' &&
    name.trim() !== '' &&
    email.trim() !== '' &&
    mobile.trim() !== '' &&
    (!renewal || (registrationNumber.trim() !== '' && previousEnd !== ''));
  const run = async () => {
    setBusy(true);
    setResult(null);
    const r = await runQuote({
      product: 'hdfc-motor',
      vehicleId: vehicle.id,
      insurerId: 'hdfc-ergo',
      run: {
        product,
        cover,
        customerType,
        rtoCity,
        ...(registrationNumber.trim() ? { registrationNumber } : {}),
        ...(renewal
          ? {
              previous: {
                endDate: previousEnd,
                policyType: previousType,
                ...(previousInsurer ? { insurer: previousInsurer } : {}),
              },
            }
          : {}),
        customer: { name, email, mobile },
      },
    }).catch(() => null);
    setBusy(false);
    setResult(r?.ok ? r.data : { error: r ? r.error.message : 'The quote could not be started.' });
    if (r?.ok && r.data.pdf) showAppScreens();
  };
  return (
    <>
      <p className="insurer-note">
        <strong>HDFC ERGO, {HDFC_MOTOR_NAMES[product]} (PIE).</strong> Sign in to HDFC&rsquo;s 1up.
        From 1up&rsquo;s home page the app opens PIE itself (Issue Quotes &amp; Policy, then PIE
        Dashboard), then opens the {HDFC_MOTOR_NAMES[product]} form, fills it, presses Calculate
        Premium and reads the premium. It never presses Generate Quote. PIE asks the
        customer&rsquo;s name, email and mobile before it works the premium out; they are not saved.
      </p>
      <div className="form-grid">
        <label>
          Cover{' '}
          <select value={cover} onChange={(e) => setCover(e.target.value as HdfcMotorRun['cover'])}>
            <option value="comprehensive">Comprehensive</option>
            <option value="liability">Liability only</option>
            {twoOrCar && renewal && <option value="own-damage">Own damage only</option>}
          </select>
        </label>
        <label>
          Customer{' '}
          <select
            value={customerType}
            onChange={(e) => setCustomerType(e.target.value as HdfcMotorRun['customerType'])}
          >
            <option value="individual">Individual</option>
            <option value="corporate">Corporate</option>
          </select>
        </label>
        <label>
          RTO / registration city{' '}
          <input
            value={rtoCity}
            onChange={(e) => setRtoCity(e.target.value)}
            placeholder="Ahmedabad"
          />
        </label>
        <label>
          Registration number{renewal ? '' : ' (if known)'}{' '}
          <input
            value={registrationNumber}
            onChange={(e) => setRegistrationNumber(e.target.value)}
            placeholder="MH01AB1234"
          />
        </label>
        {renewal && (
          <>
            <label>
              Previous insurer{' '}
              <select value={previousInsurer} onChange={(e) => setPreviousInsurer(e.target.value)}>
                <option value="">(leave as PIE sets it)</option>
                {HDFC_PREVIOUS_INSURERS.map((i) => (
                  <option key={i} value={i}>
                    {i}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Previous policy ends{' '}
              <input
                type="date"
                value={previousEnd}
                onChange={(e) => setPreviousEnd(e.target.value)}
              />
            </label>
            <label>
              Previous policy type{' '}
              <select
                value={previousType}
                onChange={(e) => setPreviousType(e.target.value as 'comprehensive' | 'tp')}
              >
                <option value="comprehensive">Comprehensive</option>
                <option value="tp">Third party (TP)</option>
              </select>
            </label>
          </>
        )}
        <label>
          Customer name <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          Email <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>
          Mobile <input value={mobile} onChange={(e) => setMobile(e.target.value)} maxLength={10} />
        </label>
      </div>
      <div className="insurer-actions">
        <button type="button" disabled={busy || !ready} onClick={() => void run()}>
          {busy ? 'Working on PIE…' : 'Get HDFC ERGO premium'}
        </button>
      </div>
      {result && 'error' in result && (
        <p className="error" role="alert">
          {result.error}
        </p>
      )}
      {result && 'outcome' in result && (
        <div role="status">
          {result.premium && (
            <p className="premium">
              Total payable premium: <strong>₹{result.premium.amount}</strong> &mdash;{' '}
              {result.premium.label}
            </p>
          )}
          <p className={result.outcome === 'ready' ? undefined : 'error'}>
            {result.step ? `${result.step}: ` : ''}
            {result.message}
          </p>
          {result.problems.length > 0 && (
            <ul>
              {result.problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
          {result.toDo && result.toDo.length > 0 && (
            <ul>
              {result.toDo.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </>
  );
}

/**
 * Go Digit: Digit Plus's motor quick quote (src/main/quotes/run-digit-motor.ts). A registered
 * vehicle by the registration number saved with it (Digit fills the vehicle in itself); a new one
 * through the Brand new vehicle form, from the saved make, model, variant, chassis and engine
 * numbers. What the vehicle lacks is left for the advisor, listed; the rest is filled.
 */
function DigitMotorSection(props: { vehicle: VehicleSummary }): React.JSX.Element {
  const { vehicle } = props;
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [pincode, setPincode] = useState('');
  useSavedQuoteDetails(vehicle.id, (q) => {
    if (q.registrationNumber) setRegistrationNumber(q.registrationNumber);
  });
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<QuoteRunResultView | { error: string } | null>(null);
  const isNew = vehicle.condition === 'new';
  const run = async () => {
    setBusy(true);
    setResult(null);
    const r = await runQuote({
      product: 'digit-motor',
      vehicleId: vehicle.id,
      insurerId: 'go-digit',
      run: {
        ...(!isNew && registrationNumber.trim()
          ? { registrationNumber: registrationNumber.trim() }
          : {}),
        ...(pincode.trim() ? { pincode: pincode.trim() } : {}),
      },
    }).catch(() => null);
    setBusy(false);
    setResult(r?.ok ? r.data : { error: r ? r.error.message : 'The quote could not be started.' });
    if (r?.ok && r.data.pdf) showAppScreens();
  };
  return (
    <>
      {isNew ? (
        <p className="insurer-note">
          <strong>Go Digit, motor (Brand new vehicle).</strong> Sign in to Go Digit. The app opens
          Digit Plus&rsquo;s motor quote, chooses Brand new vehicle and fills the brand, fuel,
          variant, chassis and engine numbers and city saved with the vehicle. With all of them
          there it presses Get Quote and reads the Final Premium; otherwise it lists what is left
          for you to fill there (then press Get Quote, and Stop &amp; make PDF once the premium
          shows).
        </p>
      ) : (
        <p className="insurer-note">
          <strong>Go Digit, motor (Digit Plus).</strong> Sign in to Go Digit. The app opens the
          motor quote, enters the saved registration number and presses Search (Digit fills the
          vehicle in), chooses the RTO city, fills the previous policy, presses Get Quote and reads
          the Final Premium. A detail not saved (RTO city, previous policy end) is left for you,
          listed, and the rest filled. It presses nothing past Get Quote.
        </p>
      )}
      <div className="form-grid">
        {!isNew && (
          <label>
            Registration number (saved one used if blank){' '}
            <input
              value={registrationNumber}
              onChange={(e) => setRegistrationNumber(e.target.value)}
              placeholder="MH01AB1234"
            />
          </label>
        )}
        {!isNew && (
          <label>
            Owner&rsquo;s pincode (optional){' '}
            <input
              value={pincode}
              onChange={(e) => setPincode(e.target.value)}
              inputMode="numeric"
              maxLength={6}
            />
          </label>
        )}
      </div>
      <div className="insurer-actions">
        <button type="button" disabled={busy} onClick={() => void run()}>
          {busy
            ? 'Working on Digit Plus…'
            : isNew
              ? 'Fill Go Digit Brand new vehicle'
              : 'Get Go Digit premium'}
        </button>
      </div>
      {result && 'error' in result && (
        <p className="error" role="alert">
          {result.error}
        </p>
      )}
      {result && 'outcome' in result && (
        <div role="status">
          {result.premium && (
            <p className="premium">
              Final premium: <strong>₹{result.premium.amount}</strong> &mdash;{' '}
              {result.premium.label}
            </p>
          )}
          <p className={result.outcome === 'ready' ? undefined : 'error'}>
            {result.step ? `${result.step}: ` : ''}
            {result.message}
          </p>
          {[...result.problems, ...(result.toDo ?? [])].length > 0 && (
            <ul>
              {[...result.problems, ...(result.toDo ?? [])].map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </>
  );
}

/**
 * Tata AIG: its motor products on its producer site (src/main/quotes/run-tata-motor.ts). PC Single
 * Click Quote, Private Car and Two Wheeler start from the saved registration number (Tata looks the
 * vehicle up), or Tata's new-vehicle form; Standalone CPA opens its Plan Details. The advisor
 * finishes the form and presses Tata's premium button; the app reads the premium.
 */
function TataMotorSection(props: {
  vehicle: VehicleSummary;
  product: TataMotorProduct;
}): React.JSX.Element {
  const { vehicle, product: chosen } = props;
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<QuoteRunResultView | { error: string } | null>(null);
  const run = async () => {
    setBusy(true);
    setResult(null);
    const r = await runQuote({
      product: 'tata-motor',
      vehicleId: vehicle.id,
      insurerId: 'tata-aig',
      run: { product: chosen },
    }).catch(() => null);
    setBusy(false);
    setResult(r?.ok ? r.data : { error: r ? r.error.message : 'The quote could not be started.' });
    if (r?.ok && r.data.pdf) showAppScreens();
  };
  const name = TATA_MOTOR_PRODUCT_NAMES[chosen];
  return (
    <>
      <p className="insurer-note">
        <strong>Tata AIG, motor.</strong> Sign in to Tata AIG. The app opens its {name} form
        {chosen === 'sacpa'
          ? ' (Plan Details) for you to fill and proceed'
          : vehicle.condition === 'new'
            ? ' and switches it to a new vehicle (no registration number yet)'
            : ", enters the vehicle's saved registration number and presses Fetch, so Tata fills the vehicle in"}
        ; you finish the form and press Get IDV and Premium, and the app reads the premium.
      </p>
      <div className="insurer-actions">
        <button type="button" disabled={busy} onClick={() => void run()}>
          {busy ? 'Working on Tata AIG…' : `Fill Tata AIG ${name}`}
        </button>
      </div>
      {result && 'error' in result && (
        <p className="error" role="alert">
          {result.error}
        </p>
      )}
      {result && 'outcome' in result && (
        <div role="status">
          {result.premium && (
            <p className="premium">
              Premium: <strong>₹{result.premium.amount}</strong> &mdash; {result.premium.label}
            </p>
          )}
          <p className={result.outcome === 'ready' ? undefined : 'error'}>
            {result.step ? `${result.step}: ` : ''}
            {result.message}
          </p>
          {[...result.problems, ...(result.toDo ?? [])].length > 0 && (
            <ul>
              {[...result.problems, ...(result.toDo ?? [])].map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </>
  );
}

/**
 * ICICI Lombard: NYSA's motor quote for a registered vehicle (renewal), by its registration number:
 * ICICI reads the vehicle from Vahan itself (src/main/quotes/run-icici-motor.ts). A new vehicle is
 * taken to NYSA's form with New Business chosen and handed to the advisor (not recorded further).
 */
function IciciMotorSection(props: { vehicle: VehicleSummary }): React.JSX.Element {
  const { vehicle } = props;
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [ownershipChanged, setOwnershipChanged] = useState(false);
  const [idv, setIdv] = useState<IciciMotorRun['idv']>('insurer');
  // Started from the vehicle's saved quote details (its Additional details).
  useSavedQuoteDetails(vehicle.id, (q) => {
    if (q.registrationNumber) setRegistrationNumber(q.registrationNumber);
    if (q.iciciIdv) setIdv(q.iciciIdv);
  });
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<QuoteRunResultView | { error: string } | null>(null);
  const isNew = vehicle.condition === 'new';
  const run = async () => {
    setBusy(true);
    setResult(null);
    const r = await runQuote({
      product: 'icici-motor',
      vehicleId: vehicle.id,
      insurerId: 'icici-lombard',
      run: {
        ...(!isNew || registrationNumber.trim() ? { registrationNumber } : {}),
        ownershipChanged,
        idv,
      },
    }).catch(() => null);
    setBusy(false);
    setResult(r?.ok ? r.data : { error: r ? r.error.message : 'The quote could not be started.' });
    if (r?.ok && r.data.pdf) showAppScreens();
  };
  return (
    <>
      {isNew ? (
        <p className="insurer-note">
          <strong>ICICI Lombard, motor (NYSA, New Business).</strong> Sign in to ICICI Lombard. The
          app opens Motor and chooses New Business, then hands the form to you: ICICI&rsquo;s New
          Business form has not been recorded yet, so fill the vehicle&rsquo;s details on NYSA, get
          the premium, and press Stop &amp; make PDF. It never presses Buy Now.
        </p>
      ) : (
        <p className="insurer-note">
          <strong>ICICI Lombard, motor (NYSA, Rollover).</strong> Sign in to ICICI Lombard and leave
          it on its dashboard. The app opens Motor, enters the registration number, presses Fetch
          Vehicle Data (ICICI reads the vehicle from Vahan) and reads the Total Premium. It never
          presses Buy Now.
        </p>
      )}
      {!isNew && (
        <div className="form-grid">
          <label>
            Registration number{' '}
            <input
              value={registrationNumber}
              onChange={(e) => setRegistrationNumber(e.target.value)}
              placeholder="MH01AB1234"
            />
          </label>
          <label>
            Ownership changed in the last year{' '}
            <select
              value={ownershipChanged ? 'yes' : 'no'}
              onChange={(e) => setOwnershipChanged(e.target.value === 'yes')}
            >
              <option value="no">No</option>
              <option value="yes">Yes</option>
            </select>
          </label>
          <label>
            IDV{' '}
            <select value={idv} onChange={(e) => setIdv(e.target.value as IciciMotorRun['idv'])}>
              <option value="insurer">ICICI&rsquo;s own IDV</option>
              <option value="vehicle">The vehicle&rsquo;s saved IDV</option>
            </select>
          </label>
        </div>
      )}
      <div className="insurer-actions">
        <button
          type="button"
          disabled={busy || (!isNew && registrationNumber.trim() === '')}
          onClick={() => void run()}
        >
          {busy
            ? 'Working on NYSA…'
            : isNew
              ? 'Open ICICI Lombard New Business'
              : 'Get ICICI Lombard premium'}
        </button>
      </div>
      {result && 'error' in result && (
        <p className="error" role="alert">
          {result.error}
        </p>
      )}
      {result && 'outcome' in result && (
        <div role="status">
          {result.premium && (
            <p className="premium">
              Total premium: <strong>₹{result.premium.amount}</strong> &mdash;{' '}
              {result.premium.label}
            </p>
          )}
          <p className={result.outcome === 'ready' ? undefined : 'error'}>
            {result.step ? `${result.step}: ` : ''}
            {result.message}
          </p>
          {result.problems.length > 0 && (
            <ul>
              {result.problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </>
  );
}
