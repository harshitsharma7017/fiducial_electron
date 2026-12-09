// Request and response schemas for every IPC channel. The main process validates requests
// before any handler runs and validates responses before they leave. Schemas are strict:
// unexpected fields are rejected, not ignored.
import { z } from 'zod';
import {
  iciciElevateRunSchema,
  iciciIntlTravelRunSchema,
  iciciStudentTravelRunSchema,
} from '../insurers/icici-nysa';
import {
  aadhaarSchema,
  clientInputSchema,
  clientRecordSchema,
  clientSummarySchema,
} from '../contracts/client';
import { entityIdSchema } from '../contracts/common';
import {
  vehicleInputSchema,
  vehicleRecordSchema,
  vehicleSummarySchema,
} from '../contracts/vehicle';
import { insurerIdSchema } from '../contracts/insurer';
import { ompTripSchema, passportNumberSchema, travelTripSchema } from '../contracts/travel';
import {
  travellerRecordSchema,
  travellerSchema,
  travellerSummarySchema,
} from '../contracts/traveller';
import { FILL_OUTCOMES } from '../insurers/fill-outcomes';
import { NIA_HEALTH_POLICIES, niaHealthRunSchema } from '../insurers/nia-health';
import { niaTripSchema } from '../insurers/nia-travel';
import { niaRuralRunSchema } from '../insurers/nia-rural';
import { ruralClientSchema, ruralRecordSchema, ruralSummarySchema } from '../contracts/rural';
import { marineClientSchema, marineRecordSchema, marineSummarySchema } from '../contracts/marine';
import { niaShipmentSchema } from '../insurers/nia-marine';
import { niaPaRunSchema } from '../insurers/nia-pa';
import { niaFireRunSchema } from '../insurers/nia-fire';
import { niaMotorRunSchema } from '../insurers/nia-motor';
import { nivaRunSchema } from '../insurers/niva-health';
import { iciciMotorRunSchema } from '../insurers/icici';
import { digitMotorRunSchema } from '../insurers/digit';
import { tataMotorRunSchema } from '../insurers/tata';
import {
  ICICI_API_MODES,
  iciciApiHealthRunSchema,
  iciciApiLoginSchema,
  iciciApiMotorRunSchema,
  iciciApiStatusSchema,
} from '../insurers/icici-api';
import {
  hdfcMotorRunSchema,
  hdfcMstRunSchema,
  hdfcRetailRunSchema,
  hdfcTravelRunSchema,
} from '../insurers/hdfc';
import { bajajPaRunSchema } from '../insurers/bajaj';
import {
  propertyClientSchema,
  propertyRecordSchema,
  propertySummarySchema,
} from '../contracts/property';
import {
  hasControlCharacter,
  LOGIN_AUTOMATION,
  LOGIN_BARRIERS,
  LOGIN_METHODS,
  OTP_SIGN_IN_IDS,
} from '../insurers/portals';
import { IPC_CHANNELS, type IpcChannel } from './channels';
import { IMPORT_KINDS } from '../import/import-kinds';
import { APP_ERROR_CODES } from './errors';

const shortText = (max: number) => z.string().min(1).max(max);

export const appInfoSchema = z
  .object({
    name: shortText(100),
    version: shortText(40),
    platform: z.enum(['darwin', 'win32', 'linux']),
    arch: shortText(20),
    electron: shortText(40),
    isPackaged: z.boolean(),
  })
  .strict();

export type AppInfo = z.infer<typeof appInfoSchema>;

/** One insurer portal as the advisor sees it. Never includes a user ID or password. */
export const insurerPortalViewSchema = z
  .object({
    id: insurerIdSchema,
    displayName: shortText(80),
    loginMethod: z.enum(LOGIN_METHODS),
    /** An OTP sign-in the app fills: what its saved ID is (a mobile number or an email address). */
    otpSignInId: z.enum(OTP_SIGN_IN_IDS).nullable(),
    /** The portal opens in the advisor's normal browser (its site refuses the app's own). */
    openInBrowser: z.boolean(),
    automation: z.enum(LOGIN_AUTOMATION),
    barrier: z.enum(LOGIN_BARRIERS),
    advisorNote: z.string().max(240),
    loginSaved: z.boolean(),
    windowOpen: z.boolean(),
    lastFill: z.enum(FILL_OUTCOMES).nullable(),
    /** When the insurer's saved session ends (ISO time), or null if none is running. */
    sessionEndsAt: z.iso.datetime().nullable(),
    /** The insurer's page is open on its sign-in page (the advisor has not signed in yet). */
    signInPending: z.boolean(),
    /** Why the last session ended, if it ended while the app was running. */
    lastSessionEnd: z.enum(['expired', 'signed-out']).nullable(),
    /** Origins the portal tried to open that are not on its allowed list (at most 5). */
    blockedOrigins: z.array(z.string().max(200)).max(5),
    /** The form recorder: running, or where the last recording was saved (null if never used). */
    recording: z
      .object({
        active: z.boolean(),
        pages: z.int().min(0),
        events: z.int().min(0),
        file: z.string().max(1024).nullable(),
      })
      .strict()
      .nullable(),
  })
  .strict();

export type InsurerPortalView = z.infer<typeof insurerPortalViewSchema>;

export const insurerPortalListSchema = z
  .object({
    /** False unless the insurer portals feature is switched on (unless FQF_INSURER_PORTALS=0). */
    enabled: z.boolean(),
    /** Null when the vault could not be opened (for example OS secure storage is unavailable). */
    vaultError: z.enum(['SECRET_STORE_UNAVAILABLE', 'STORAGE_ERROR']).nullable(),
    portals: z.array(insurerPortalViewSchema).max(20),
  })
  .strict();

export type InsurerPortalList = z.infer<typeof insurerPortalListSchema>;

/** Printable text without control characters (a sign-in detail is a single line). */
const singleLine = (max: number) =>
  z
    .string()
    .min(1)
    .max(max)
    .refine((value) => !hasControlCharacter(value), 'no control characters');

export const saveLoginRequestSchema = z
  .object({
    id: insurerIdSchema,
    username: singleLine(120),
    /** Left out for an OTP sign-in, whose ID (a mobile number or an email address) is saved alone. */
    password: singleLine(256).optional(),
  })
  .strict();

export type SaveLoginRequest = z.infer<typeof saveLoginRequestSchema>;

const insurerOnly = z.object({ id: insurerIdSchema }).strict();
const clientOnly = z.object({ id: entityIdSchema }).strict();

export const clientListSchema = z
  .object({
    /** False unless the automation features are switched on (unless FQF_INSURER_PORTALS=0). */
    enabled: z.boolean(),
    storageError: z.enum(['SECRET_STORE_UNAVAILABLE', 'STORAGE_ERROR']).nullable(),
    clients: z.array(clientSummarySchema).max(10_000),
  })
  .strict();

export type ClientListResponse = z.infer<typeof clientListSchema>;

export const saveClientRequestSchema = z
  .object({
    /** Absent for a new client. */
    id: entityIdSchema.optional(),
    client: clientInputSchema,
    /** The Aadhaar number, kept apart in the secret vault: absent keeps what is saved, null
     * removes it. */
    aadhaar: z.union([aadhaarSchema, z.null()]).optional(),
  })
  .strict();

/** A client as the renderer sees it: the record, and of the Aadhaar number only its last four
 * digits (or null if none is saved). */
export const clientViewSchema = clientRecordSchema.extend({
  aadhaarLastFour: z
    .string()
    .regex(/^\d{4}$/)
    .nullable(),
});

export type ClientView = z.infer<typeof clientViewSchema>;

export type SaveClientRequest = z.input<typeof saveClientRequestSchema>;

export const saveTravellerRequestSchema = z
  .object({
    /** Absent for a new travel client. */
    id: entityIdSchema.optional(),
    traveller: travellerSchema,
    /** Kept apart in the secret vault: absent keeps what is saved, null removes it. */
    aadhaar: z.union([aadhaarSchema, z.null()]).optional(),
    passport: z.union([passportNumberSchema, z.null()]).optional(),
  })
  .strict();
export type SaveTravellerRequest = z.input<typeof saveTravellerRequestSchema>;

/** A travel client as the renderer sees it: of its Aadhaar and passport numbers, only their last
 * four characters (or null if none is saved). */
export const travellerViewSchema = travellerRecordSchema.extend({
  aadhaarLastFour: z
    .string()
    .regex(/^\d{4}$/)
    .nullable(),
  passportLastFour: z
    .string()
    .regex(/^[A-Z0-9]{4}$/)
    .nullable(),
});
export type TravellerView = z.infer<typeof travellerViewSchema>;

export const saveRuralRequestSchema = z
  .object({
    /** Absent for a new rural client. */
    id: entityIdSchema.optional(),
    rural: ruralClientSchema,
  })
  .strict();
export type SaveRuralRequest = z.input<typeof saveRuralRequestSchema>;

export const saveMarineRequestSchema = z
  .object({
    /** Absent for a new marine client. */
    id: entityIdSchema.optional(),
    marine: marineClientSchema,
  })
  .strict();
export type SaveMarineRequest = z.input<typeof saveMarineRequestSchema>;

export const savePropertyRequestSchema = z
  .object({
    /** Absent for a new property client. */
    id: entityIdSchema.optional(),
    property: propertyClientSchema,
  })
  .strict();
export type SavePropertyRequest = z.input<typeof savePropertyRequestSchema>;

/** One insurer's latest quote, as it goes (several insurers' quotes run at once). */
export const quoteProgressSchema = z
  .object({
    insurerId: z.string().min(1).max(40),
    product: z.string().max(40),
    state: z.enum(['running', 'handed-over', 'ready', 'refused', 'failed', 'cancelled']),
    step: z.string().max(300).nullable(),
    message: z.string().max(2000).nullable(),
    premium: z
      .object({ label: z.string().max(300), amount: z.string().max(40) })
      .strict()
      .optional(),
    pdf: z
      .object({ name: z.string().min(1).max(200) })
      .strict()
      .optional(),
    toDo: z.array(z.string().max(500)).max(60).optional(),
    finish: z
      .object({ button: z.string().max(120).nullable(), guessed: z.boolean() })
      .strict()
      .optional(),
    watching: z.boolean().optional(),
    /** A form the advisor changes before its PDF: they press Generate PDF (not watched). */
    adjust: z.boolean().optional(),
    updatedAt: z.string().max(40),
  })
  .strict();
export type QuoteProgressView = z.infer<typeof quoteProgressSchema>;

export const quoteRunResultSchema = z
  .object({
    /** 'handed-over': the run filled what it could; the advisor finishes the form. */
    outcome: z.enum(['ready', 'refused', 'failed', 'cancelled', 'handed-over']),
    step: z.string().max(120).nullable(),
    message: z.string().max(1200),
    problems: z.array(z.string().max(400)).max(20),
    /** The premium read from the insurer's page (motor). */
    premium: z
      .object({ label: z.string().max(200), amount: z.string().max(40) })
      .strict()
      .optional(),
    /** E-proposals: what the advisor still fills by hand, and the insurer's messages about it. */
    toDo: z.array(z.string().max(400)).max(30).optional(),
    /**
     * Stop & make PDF found several plans on the page (request of 26 November 2026: "ask which
     * one to show"): nothing is saved yet; the advisor chooses among `plans`, then finishes with
     * them.
     */
    choose: z.boolean().optional(),
    /** Every plan quoted for the same request, and what their amounts are. */
    plans: z
      .array(z.object({ name: z.string().max(200), amount: z.string().max(40) }).strict())
      .max(20)
      .optional(),
    amountLabel: z.string().max(80).optional(),
    /** How the insurer made the premium up (ICICI's API: IDV, OD, TP, GST…). */
    breakdown: z
      .array(z.object({ label: z.string().max(80), value: z.string().max(120) }).strict())
      .max(40)
      .optional(),
    /** The quote saved as a PDF in the Downloads folder: the file's name. */
    pdf: z
      .object({ name: z.string().max(200) })
      .strict()
      .optional(),
    /**
     * A form the advisor finishes (handed over, or filled but never worked out by the app): the
     * insurer's button they press for the premium, and whether the app reads the premium by a
     * guess (common captions) rather than the form's own. The app then saves the PDF
     * (quotes:finish).
     */
    finish: z
      .object({ button: z.string().max(80).nullable(), guessed: z.boolean() })
      .strict()
      .optional(),
  })
  .strict();

export type QuoteRunResultView = z.infer<typeof quoteRunResultSchema>;

/** A client import (health clients, travel clients or vehicles), from an .xlsx or .csv file. */
const importKindSchema = z.enum(IMPORT_KINDS);

/**
 * A checked import file: each row's name, a short description, and whether it is new, already
 * saved, repeated earlier in the file, or has problems (by column; never a cell's value). The
 * checked records stay in the main process under `token` until saved (null: nothing to save).
 */
export const importPreviewSchema = z
  .object({
    token: z.uuid().nullable(),
    fileName: z.string().max(200),
    /** Why the file as a whole could not be read (then there are no rows). */
    problem: z.string().max(400).nullable(),
    /** Headers in the file the import does not know (not imported). */
    ignoredColumns: z.array(z.string().max(80)).max(50),
    rows: z
      .array(
        z
          .object({
            line: z.int().min(1).max(1_048_576),
            label: z.string().max(100),
            detail: z.string().max(200),
            status: z.enum(['new', 'saved-already', 'repeated', 'problems']),
            problems: z.array(z.string().max(300)).max(20),
          })
          .strict(),
      )
      .max(2000),
  })
  .strict();
export type ImportPreview = z.infer<typeof importPreviewSchema>;

export const importCommitResultSchema = z
  .object({
    saved: z.int().min(0),
    /** Duplicates left out. */
    skipped: z.int().min(0),
    /** Rows that could not be saved, by line, with the reason's code. */
    failed: z
      .array(z.object({ line: z.int().min(1), code: z.enum(APP_ERROR_CODES) }).strict())
      .max(2000),
  })
  .strict();
export type ImportCommitResult = z.infer<typeof importCommitResultSchema>;

/**
 * A quote run: motor quotes are for a saved vehicle; health quotes and the health e-proposals
 * (Family Medicare, Individual Health, Arogya Sanjeevani, Super Top-up, Yuvaan Health) are for a
 * health client;
 * the travel e-proposals (Overseas Travel, Overseas Mediclaim) for a travel client. E-proposals
 * are filled, never saved or submitted.
 */
/**
 * Health quotes run from Compare insurers: the advisor changes the insurer's form before its PDF
 * ("let me change it first"). The run fills the form and hands it over, even with a premium; the
 * advisor then presses Generate PDF, and the premium shown then is the quote.
 */
const adjustSchema = z.boolean().optional();

export const quoteRunRequestSchema = z.discriminatedUnion('product', [
  z
    .object({
      product: z.literal('motor'),
      vehicleId: entityIdSchema,
      insurerId: insurerIdSchema,
      /** New India: which motor product to fill, and what it asks beyond the vehicle. */
      nia: niaMotorRunSchema.optional(),
    })
    .strict(),
  z
    .object({
      product: z.enum([
        'health',
        'fm-proposal',
        'ihp-proposal',
        'as-proposal',
        'stu-proposal',
        'yhp-proposal',
      ]),
      clientId: entityIdSchema,
      insurerId: insurerIdSchema,
      /** Health: the advisor confirms, for this quote, every member's good health declaration. */
      goodHealthConfirmed: z.boolean(),
      adjust: adjustSchema,
    })
    .strict(),
  // New India health quote forms: the policy is chosen for this run.
  z
    .object({
      product: z.literal('nia-health'),
      clientId: entityIdSchema,
      insurerId: insurerIdSchema,
      policy: z.enum(NIA_HEALTH_POLICIES),
      /** The advisor confirms, for this quote, that no member has a listed condition. */
      goodHealthConfirmed: z.boolean(),
      /** What Yuva Bharat and TOP-UP Mediclaim ask beyond the client (this quote only). */
      nia: niaHealthRunSchema.optional(),
      adjust: adjustSchema,
    })
    .strict(),
  // HDFC ERGO's PIE motor forms, for a saved vehicle: the form and its choices for this run.
  z
    .object({
      product: z.literal('hdfc-motor'),
      vehicleId: entityIdSchema,
      insurerId: insurerIdSchema,
      run: hdfcMotorRunSchema,
    })
    .strict(),
  // ICICI Lombard's NYSA motor quote, for a saved vehicle: its registration number (ICICI reads
  // the vehicle from Vahan) and the choices for this run.
  z
    .object({
      product: z.literal('icici-motor'),
      vehicleId: entityIdSchema,
      insurerId: insurerIdSchema,
      run: iciciMotorRunSchema,
    })
    .strict(),
  // Go Digit's motor quick quote (Digit Plus), for a saved vehicle: its registration number
  // (Digit fills the vehicle in from it) and the owner's pincode.
  z
    .object({
      product: z.literal('digit-motor'),
      vehicleId: entityIdSchema,
      insurerId: insurerIdSchema,
      run: digitMotorRunSchema,
    })
    .strict(),
  // Tata AIG's motor products (its producer site), for a saved vehicle: which product.
  z
    .object({
      product: z.literal('tata-motor'),
      vehicleId: entityIdSchema,
      insurerId: insurerIdSchema,
      run: tataMotorRunSchema,
    })
    .strict(),
  // ICICI Lombard by its partner API (no portal): a saved vehicle's motor premium.
  z
    .object({
      product: z.literal('icici-api-motor'),
      vehicleId: entityIdSchema,
      insurerId: z.literal('icici-lombard'),
      run: iciciApiMotorRunSchema,
    })
    .strict(),
  // ICICI Lombard's NYSA health site (recordings of 26 November 2026): Elevate for a health
  // client; International Travel and Student Medical Travel for a travel client.
  z
    .object({
      product: z.literal('icici-elevate'),
      clientId: entityIdSchema,
      insurerId: z.literal('icici-lombard'),
      run: iciciElevateRunSchema,
      adjust: adjustSchema,
    })
    .strict(),
  z
    .object({
      product: z.literal('icici-intl-travel'),
      travellerId: entityIdSchema,
      insurerId: z.literal('icici-lombard'),
      run: iciciIntlTravelRunSchema,
    })
    .strict(),
  z
    .object({
      product: z.literal('icici-student-travel'),
      travellerId: entityIdSchema,
      insurerId: z.literal('icici-lombard'),
      run: iciciStudentTravelRunSchema,
    })
    .strict(),
  // ICICI Lombard by its partner API: Elevate or Activate Booster for a health client.
  z
    .object({
      product: z.literal('icici-api-health'),
      clientId: entityIdSchema,
      insurerId: z.literal('icici-lombard'),
      run: iciciApiHealthRunSchema,
    })
    .strict(),
  // HDFC ERGO's PIE retail health forms (Energy, Optima Secure, Optima Restore), for a health client.
  z
    .object({
      product: z.literal('hdfc-retail'),
      clientId: entityIdSchema,
      insurerId: insurerIdSchema,
      run: hdfcRetailRunSchema,
      adjust: adjustSchema,
    })
    .strict(),
  // HDFC ERGO's PIE Retail Travel form, for a travel client.
  z
    .object({
      product: z.literal('hdfc-travel'),
      travellerId: entityIdSchema,
      insurerId: insurerIdSchema,
      run: hdfcTravelRunSchema,
    })
    .strict(),
  // Bajaj Allianz's Personal Accident form, for a health client's proposer: the plan, and the
  // client's details for it (src/shared/insurers/bajaj.ts).
  z
    .object({
      product: z.literal('bajaj-pa'),
      clientId: entityIdSchema,
      insurerId: insurerIdSchema,
      run: bajajPaRunSchema,
    })
    .strict(),
  // HDFC ERGO's PIE MST (Medisure Super Top-up) form, for a health client.
  z
    .object({
      product: z.literal('hdfc-mst'),
      clientId: entityIdSchema,
      insurerId: insurerIdSchema,
      run: hdfcMstRunSchema,
      adjust: adjustSchema,
    })
    .strict(),
  // Niva Bupa's premium calculator, for a health client: the plan and its options for this run.
  z
    .object({
      product: z.literal('niva-health'),
      clientId: entityIdSchema,
      insurerId: insurerIdSchema,
      run: nivaRunSchema,
      adjust: adjustSchema,
    })
    .strict(),
  // New India Personal Accident forms, for a health client's proposer: choices for this run.
  z
    .object({
      product: z.literal('nia-pa'),
      clientId: entityIdSchema,
      insurerId: insurerIdSchema,
      run: niaPaRunSchema,
      /** The advisor confirms no claim in the previous three years. */
      noClaimsConfirmed: z.boolean(),
      /** The advisor confirms the insured has no physical disabilities or defects. */
      noDisabilitiesConfirmed: z.boolean(),
    })
    .strict(),
  // New India fire forms, for a property client: the form and cover are chosen for this run.
  z
    .object({
      product: z.literal('nia-fire'),
      propertyId: entityIdSchema,
      insurerId: insurerIdSchema,
      run: niaFireRunSchema,
    })
    .strict(),
  // New India's Marine Specific Voyage form, for a marine client: the shipment is for this run.
  z
    .object({
      product: z.literal('nia-marine'),
      marineId: entityIdSchema,
      insurerId: insurerIdSchema,
      shipment: niaShipmentSchema,
    })
    .strict(),
  // New India rural quote forms, for a rural client: the scheme and the like are for this run.
  z
    .object({
      product: z.literal('nia-rural'),
      ruralId: entityIdSchema,
      insurerId: insurerIdSchema,
      run: niaRuralRunSchema,
    })
    .strict(),
  // New India overseas travel quote forms, for a travel client: the trip is entered for this run.
  z
    .object({
      product: z.literal('nia-travel'),
      travellerId: entityIdSchema,
      insurerId: insurerIdSchema,
      trip: niaTripSchema,
      /** The advisor confirms no pre-existing illness, disease or disability, and no accident. */
      noPreExistingConfirmed: z.boolean(),
    })
    .strict(),
  // Travel e-proposals are for a travel client; the trip is entered for this run, never saved.
  z
    .object({
      product: z.literal('travel-proposal'),
      travellerId: entityIdSchema,
      insurerId: insurerIdSchema,
      trip: travelTripSchema,
    })
    .strict(),
  // Overseas Mediclaim e-proposals (B&H, SCHENGEN, Studies): the trip is entered for this run.
  z
    .object({
      product: z.literal('omp-proposal'),
      travellerId: entityIdSchema,
      insurerId: insurerIdSchema,
      trip: ompTripSchema,
    })
    .strict(),
]);

export type QuoteRunRequest = z.infer<typeof quoteRunRequestSchema>;

/** A tab of the app window: an insurer's page or a pop-up it opened (src/main/insurers/portal-host.ts). */
const portalTabIdSchema = z.string().regex(/^[a-z0-9-]{1,40}:\d{1,9}$/);
export const portalTabsSchema = z
  .object({
    version: z.int().min(1),
    tabs: z
      .array(
        z
          .object({
            id: portalTabIdSchema,
            insurerId: insurerIdSchema,
            title: z.string().max(120),
            kind: z.enum(['portal', 'popup']),
            loading: z.boolean(),
          })
          .strict(),
      )
      .max(50),
    /** The tab shown, or null for the app's own screens. */
    active: portalTabIdSchema.nullable(),
  })
  .strict();
export type PortalTabsView = z.infer<typeof portalTabsSchema>;

export const ipcContract = {
  [IPC_CHANNELS.appGetInfo]: {
    request: z.object({}).strict(),
    response: appInfoSchema,
  },
  [IPC_CHANNELS.insurersList]: {
    request: z.object({}).strict(),
    response: insurerPortalListSchema,
  },
  [IPC_CHANNELS.insurersSaveLogin]: {
    request: saveLoginRequestSchema,
    response: z.object({ saved: z.literal(true) }).strict(),
  },
  [IPC_CHANNELS.insurersForgetLogin]: {
    request: insurerOnly,
    response: z.object({ forgotten: z.boolean() }).strict(),
  },
  [IPC_CHANNELS.insurersOpenPortal]: {
    request: insurerOnly,
    response: z.object({ opened: z.literal(true) }).strict(),
  },
  [IPC_CHANNELS.insurersSignOut]: {
    request: insurerOnly,
    response: z.object({ signedOut: z.boolean() }).strict(),
  },
  [IPC_CHANNELS.insurersRecord]: {
    request: z.object({ id: insurerIdSchema, action: z.enum(['start', 'stop']) }).strict(),
    response: z.object({ recording: z.boolean(), file: z.string().max(1024).nullable() }).strict(),
  },
  [IPC_CHANNELS.clientsList]: {
    request: z.object({}).strict(),
    response: clientListSchema,
  },
  [IPC_CHANNELS.clientsGet]: {
    request: clientOnly,
    response: clientViewSchema,
  },
  [IPC_CHANNELS.clientsSave]: {
    request: saveClientRequestSchema,
    response: z.object({ id: entityIdSchema }).strict(),
  },
  [IPC_CHANNELS.quotesRun]: {
    request: quoteRunRequestSchema,
    response: quoteRunResultSchema,
  },
  [IPC_CHANNELS.quotesOpenPdf]: {
    /** A quote PDF the app saved, by its file name (never a path). */
    request: z.object({ name: z.string().min(1).max(200) }).strict(),
    response: z.object({ opened: z.boolean() }).strict(),
  },
  [IPC_CHANNELS.quotesFinish]: {
    /**
     * Finishes the form the last run handed over: waits up to `waitMs` for the insurer to show the
     * premium (0: reads it now), or, with `amount`, takes the premium the advisor read off the
     * insurer's page. Then saves the quote as a PDF.
     */
    request: z
      .object({
        waitMs: z.int().min(0).max(1_800_000),
        /** The insurer whose form (several may wait at once); the last one left, if absent. */
        insurerId: insurerIdSchema.optional(),
        amount: z
          .string()
          .trim()
          .transform((v) => v.replace(/[,\s₹]/g, ''))
          .pipe(z.string().regex(/^\d{1,9}(\.\d{1,2})?$/, 'an amount in rupees'))
          .optional(),
        /**
         * The plans to put in the PDF (by name), when the page showed several (the result asked
         * which: `choose`); all of them if absent and only one was shown.
         */
        plans: z.array(z.string().min(1).max(200)).min(1).max(20).optional(),
      })
      .strict(),
    response: quoteRunResultSchema,
  },
  [IPC_CHANNELS.iciciApiStatus]: {
    request: z.object({}).strict(),
    response: iciciApiStatusSchema,
  },
  [IPC_CHANNELS.iciciApiSave]: {
    /**
     * Chooses the environment premiums come from (null: not used) and, with `login`, saves the
     * partner login for `loginFor`. The login is never sent back.
     */
    request: z
      .object({
        mode: z.enum(ICICI_API_MODES).nullable(),
        loginFor: z.enum(ICICI_API_MODES).optional(),
        login: iciciApiLoginSchema.optional(),
        forget: z.enum(ICICI_API_MODES).optional(),
      })
      .strict(),
    response: iciciApiStatusSchema,
  },
  [IPC_CHANNELS.iciciApiTest]: {
    /** Signs in to the chosen environment: whether the login works, in the advisor's words. */
    request: z.object({}).strict(),
    response: z.object({ ok: z.boolean(), message: z.string().max(600) }).strict(),
  },
  [IPC_CHANNELS.quotesProgress]: {
    /** Answers once something changed after version `since` (or after 20 seconds anyway). */
    request: z.object({ since: z.int().min(0) }).strict(),
    response: z
      .object({ version: z.int().min(0), items: z.array(quoteProgressSchema).max(20) })
      .strict(),
  },
  [IPC_CHANNELS.quotesCompare]: {
    /**
     * One PDF comparing the premiums these insurers quoted for a health client, a vehicle or a
     * travel client (requests of 26 November 2026: "multiple quotes should also be for vehicle
     * clients"; "also need comparison for travel clients").
     */
    request: z
      .object({
        clientId: entityIdSchema.optional(),
        vehicleId: entityIdSchema.optional(),
        travellerId: entityIdSchema.optional(),
        insurerIds: z.array(insurerIdSchema).min(1).max(10),
      })
      .strict()
      .refine(
        (r) => [r.clientId, r.vehicleId, r.travellerId].filter((x) => x !== undefined).length === 1,
        { message: 'a health client, a vehicle or a travel client' },
      ),
    response: z.discriminatedUnion('ok', [
      z
        .object({
          ok: z.literal(true),
          pdf: z.object({ name: z.string().min(1).max(200) }).strict(),
          insurers: z.int().min(1),
        })
        .strict(),
      z.object({ ok: z.literal(false), message: z.string().max(400) }).strict(),
    ]),
  },
  [IPC_CHANNELS.quotesCancel]: {
    /** One insurer's quote, or, without one, every quote in progress. */
    request: z.object({ insurerId: insurerIdSchema.optional() }).strict(),
    /** False when no run was in progress to stop. */
    response: z.object({ cancelled: z.boolean() }).strict(),
  },
  [IPC_CHANNELS.quotesResetAll]: {
    /**
     * The sidebar's Reset: every quote being filled stopped, every form kept for Stop & make PDF
     * put away (no PDF), the insurers' pop-up tabs closed, every open insurer sent home.
     */
    request: z.object({}).strict(),
    response: z
      .object({
        stopped: z.int().min(0),
        discarded: z.int().min(0),
        closedTabs: z.int().min(0),
        sentHome: z.int().min(0),
      })
      .strict(),
  },
  [IPC_CHANNELS.portalsTabs]: {
    /** Answers once the tabs changed after version `since` (or after 20 seconds anyway). */
    request: z.object({ since: z.int().min(0) }).strict(),
    response: portalTabsSchema,
  },
  [IPC_CHANNELS.portalsShow]: {
    request: z.object({ tabId: portalTabIdSchema.nullable() }).strict(),
    response: z.object({ shown: z.literal(true) }).strict(),
  },
  [IPC_CHANNELS.portalsClose]: {
    request: z.object({ tabId: portalTabIdSchema }).strict(),
    response: z.object({ closed: z.literal(true) }).strict(),
  },
  [IPC_CHANNELS.portalsSetBounds]: {
    /** Where the insurer page goes in the app window, in its page's CSS pixels. */
    request: z
      .object({
        x: z.number().min(0).max(100_000),
        y: z.number().min(0).max(100_000),
        width: z.number().min(0).max(100_000),
        height: z.number().min(0).max(100_000),
      })
      .strict(),
    response: z.object({ set: z.literal(true) }).strict(),
  },
  [IPC_CHANNELS.clientsExport]: {
    /** Every saved client, a sheet per kind, in an Excel file the advisor picks (save dialog). */
    request: z.object({}).strict(),
    response: z.object({ saved: z.boolean(), file: z.string().max(260).nullable() }).strict(),
  },
  [IPC_CHANNELS.clientsDelete]: {
    request: clientOnly,
    response: z.object({ deleted: z.boolean() }).strict(),
  },
  [IPC_CHANNELS.vehiclesList]: {
    request: z.object({}).strict(),
    response: z.object({ vehicles: z.array(vehicleSummarySchema).max(10_000) }).strict(),
  },
  [IPC_CHANNELS.vehiclesGet]: {
    request: clientOnly,
    response: vehicleRecordSchema,
  },
  [IPC_CHANNELS.vehiclesSave]: {
    request: z
      .object({
        /** Absent for a new vehicle. */
        id: entityIdSchema.optional(),
        saved: vehicleInputSchema,
      })
      .strict(),
    response: z.object({ id: entityIdSchema }).strict(),
  },
  [IPC_CHANNELS.vehiclesDelete]: {
    request: clientOnly,
    response: z.object({ deleted: z.boolean() }).strict(),
  },
  [IPC_CHANNELS.travellersList]: {
    request: z.object({}).strict(),
    response: z.object({ travellers: z.array(travellerSummarySchema).max(10_000) }).strict(),
  },
  [IPC_CHANNELS.travellersGet]: {
    request: clientOnly,
    response: travellerViewSchema,
  },
  [IPC_CHANNELS.travellersSave]: {
    request: saveTravellerRequestSchema,
    response: z.object({ id: entityIdSchema }).strict(),
  },
  [IPC_CHANNELS.travellersDelete]: {
    request: clientOnly,
    response: z.object({ deleted: z.boolean() }).strict(),
  },
  [IPC_CHANNELS.ruralList]: {
    request: z.object({}).strict(),
    response: z.object({ rural: z.array(ruralSummarySchema).max(10_000) }).strict(),
  },
  [IPC_CHANNELS.ruralGet]: {
    request: clientOnly,
    response: ruralRecordSchema,
  },
  [IPC_CHANNELS.ruralSave]: {
    request: saveRuralRequestSchema,
    response: z.object({ id: entityIdSchema }).strict(),
  },
  [IPC_CHANNELS.ruralDelete]: {
    request: clientOnly,
    response: z.object({ deleted: z.boolean() }).strict(),
  },
  [IPC_CHANNELS.marineList]: {
    request: z.object({}).strict(),
    response: z.object({ marine: z.array(marineSummarySchema).max(10_000) }).strict(),
  },
  [IPC_CHANNELS.marineGet]: {
    request: clientOnly,
    response: marineRecordSchema,
  },
  [IPC_CHANNELS.marineSave]: {
    request: saveMarineRequestSchema,
    response: z.object({ id: entityIdSchema }).strict(),
  },
  [IPC_CHANNELS.marineDelete]: {
    request: clientOnly,
    response: z.object({ deleted: z.boolean() }).strict(),
  },
  [IPC_CHANNELS.propertiesList]: {
    request: z.object({}).strict(),
    response: z.object({ properties: z.array(propertySummarySchema).max(10_000) }).strict(),
  },
  [IPC_CHANNELS.propertiesGet]: {
    request: clientOnly,
    response: propertyRecordSchema,
  },
  [IPC_CHANNELS.propertiesSave]: {
    request: savePropertyRequestSchema,
    response: z.object({ id: entityIdSchema }).strict(),
  },
  [IPC_CHANNELS.propertiesDelete]: {
    request: clientOnly,
    response: z.object({ deleted: z.boolean() }).strict(),
  },
  [IPC_CHANNELS.importsTemplate]: {
    request: z.object({ kind: importKindSchema, format: z.enum(['xlsx', 'csv']) }).strict(),
    response: z.object({ saved: z.boolean() }).strict(),
  },
  [IPC_CHANNELS.importsPreview]: {
    /** Opens the file dialog; CANCELLED if the advisor closes it. */
    request: z.object({ kind: importKindSchema }).strict(),
    response: importPreviewSchema,
  },
  [IPC_CHANNELS.importsCommit]: {
    request: z.object({ token: z.uuid(), includeDuplicates: z.boolean() }).strict(),
    response: importCommitResultSchema,
  },
} as const satisfies Record<IpcChannel, { request: z.ZodType; response: z.ZodType }>;

export type IpcContract = typeof ipcContract;
export type IpcRequest<C extends IpcChannel> = z.infer<IpcContract[C]['request']>;
export type IpcResponse<C extends IpcChannel> = z.infer<IpcContract[C]['response']>;
