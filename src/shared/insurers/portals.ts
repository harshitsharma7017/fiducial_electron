// Insurer portal registry: where each insurer's portal is, how its advisor signs in, and how the
// app may help. Pure data and pure checks; the main process opens and fills the portals.
//
// Source: the insurer list and login types from Fiducial (2 November 2026), and a read-only
// inspection of each public login page on 2 November 2026 (no credentials, nothing typed, clicked
// or submitted). The selectors below are what those pages showed; a portal can change them at any
// time, in which case the app reports the field as not found and the advisor signs in by hand.
//
// What the app does at sign-in (login automation, phase 1):
// - "autofill": fills the saved user ID and password into the portal's own form. It never clicks
//   the sign-in button and never touches a CAPTCHA: the advisor completes the CAPTCHA (if any) and
//   signs in. For an OTP sign-in it fills the saved ID only (Go Digit, 1 December 2026: the
//   mobile number; Tata AIG, 8 December 2026: the producer's email address): the advisor asks for
//   the OTP and types it. An OTP is never saved or filled. Where the user ID is asked alone first
//   (Royal Sundaram, 8 December 2026), it fills the user ID, and the password once the advisor
//   has pressed Sign In and the page shows its box.
// - "shortcut": for portals drawn on a canvas (HDFC ERGO is a Flutter app: no form fields to find
//   and fill). The advisor clicks into the user ID box and presses the fill shortcut; the app then
//   types the user ID, presses Tab and types the password, as a keyboard would, checking before
//   each step that the box with the cursor is the right kind (keyboard-fill.ts). It never clicks.
// - "manual": opens the portal; the advisor signs in by hand. A portal whose site refuses the
//   app's own browser opens in the advisor's normal browser instead (`openInBrowser`: Royal
//   Sundaram, 9 December 2026); the app then neither fills nor reads anything there.
// - "later": OTP sign-in (Star Health), not automated yet; the portal opens for manual sign-in.
// User IDs and mobile numbers are never part of this file either: the advisor saves them.
// User IDs and passwords are never part of this file: they live in the encrypted vault.
import { z } from 'zod';
import { insurerIdSchema } from '../contracts/insurer';

export const LOGIN_METHODS = ['password', 'otp'] as const;
export const LOGIN_AUTOMATION = ['autofill', 'shortcut', 'manual', 'later'] as const;

/** The fill shortcut for "shortcut" portals: Cmd+Shift+L on macOS, Ctrl+Shift+L elsewhere. */
export const FILL_SHORTCUT_KEY = 'l';
export const LOGIN_BARRIERS = [
  'none',
  'image-captcha',
  'canvas-captcha',
  'recaptcha',
  'otp',
  'unknown',
] as const;

export type LoginMethod = (typeof LOGIN_METHODS)[number];
export type LoginAutomation = (typeof LOGIN_AUTOMATION)[number];
export type LoginBarrier = (typeof LOGIN_BARRIERS)[number];

/** What an OTP sign-in's saved ID is: a mobile number (Go Digit) or an email address (Tata AIG). */
export const OTP_SIGN_IN_IDS = ['mobile', 'email'] as const;
export type OtpSignInId = (typeof OTP_SIGN_IN_IDS)[number];

/** The saved ID as the advisor typed it, tidied (spaces out of a mobile number), or null if it is not one. */
export function otpSignInIdValue(kind: OtpSignInId, typed: string): string | null {
  if (kind === 'mobile') {
    const mobile = typed.replace(/\s/g, '');
    return /^\d{10}$/.test(mobile) ? mobile : null;
  }
  const email = typed.trim();
  // As Tata AIG's own check (8 December 2026): something@domain, no spaces.
  return email.length <= 120 && /^[^\s@]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/.test(email)
    ? email
    : null;
}

/** An https origin with no path, query or credentials, for example `https://portal.example`. */
const httpsOrigin = z.string().refine((value) => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.origin === value;
  } catch {
    return false;
  }
}, 'an https origin');

const httpsUrl = z.string().refine((value) => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.username === '' && url.password === '';
  } catch {
    return false;
  }
}, 'an https URL without credentials');

/** True if `value` holds a control character (U+0000 to U+001F, or U+007F). */
export function hasControlCharacter(value: string): boolean {
  for (const ch of value) {
    const code = ch.charCodeAt(0);
    if (code < 0x20 || code === 0x7f) return true;
  }
  return false;
}

/** A CSS selector: printable, short, no braces (never a style block). */
const selector = z
  .string()
  .min(1)
  .max(200)
  .refine((value) => !hasControlCharacter(value) && !/[{}]/.test(value), 'a plain selector');

/** Where the login form lives: exact path, and optionally a hash prefix for single-page apps. */
const loginPageSchema = z.strictObject({
  path: z.string().regex(/^\/[^\s?#]*$/),
  hashPrefix: z
    .string()
    .regex(/^#[^\s]*$/)
    .optional(),
});

const loginFormSchema = z.strictObject({
  /** The user ID box (for an OTP sign-in, the mobile number box). */
  username: selector,
  /** The password box; none for an OTP sign-in, which fills the mobile number only. */
  password: selector.optional(),
  /** The CAPTCHA box, focused after filling so the advisor can type straight away. */
  captcha: selector.optional(),
  /**
   * The user ID is asked alone first, and the password box appears on the same page only after
   * the advisor presses Sign In (Royal Sundaram). The app fills the user ID, then waits for the
   * password box and fills it if the user ID in the page is still the saved one.
   */
  usernameFirst: z.literal(true).optional(),
  /** Pages the form may be filled on. Fill is refused anywhere else on the portal. */
  pages: z.array(loginPageSchema).min(1).max(5),
});

export const insurerPortalSchema = z
  .strictObject({
    id: insurerIdSchema,
    displayName: z.string().min(1).max(80),
    /** The address the portal opens at (may redirect, within allowedOrigins). */
    startUrl: httpsUrl,
    /**
     * The portal's own home page once signed in, where quotes start: the tab is sent back there
     * when a quote is cancelled or completed (request of 25 November 2026), so the next one never
     * starts from a form left half-way.
     */
    homeUrl: httpsUrl.optional(),
    /**
     * Home pages on the insurer's other sites: a tab on one of their origins is sent back to that
     * one, not to homeUrl (request of 26 November 2026: HDFC ERGO's PIE dashboard, so PIE stays
     * signed in and the next quote opens its form there, without going through 1up again).
     */
    siteHomeUrls: z.array(httpsUrl).max(3).optional(),
    /** The only origin the login form may be filled on. */
    loginOrigin: httpsOrigin,
    /** Origins the portal window may navigate to. */
    allowedOrigins: z.array(httpsOrigin).min(1).max(10),
    /** Extra origins allowed in sub-frames only (for example a CAPTCHA provider). */
    subframeOrigins: z.array(httpsOrigin).max(5),
    /**
     * The insurer's own domain, for a portal whose buttons lead to many addresses of it (HDFC
     * ERGO's tiles go through ams., pie. and other hdfcergo.com hosts, handed out by its server at
     * the time): any https address on it (the domain itself or a host under it, default port) is
     * allowed like allowedOrigins. It must be the login origin's own domain.
     */
    allowedDomains: z
      .array(z.string().regex(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/))
      .max(3)
      .optional(),
    loginMethod: z.enum(LOGIN_METHODS),
    automation: z.enum(LOGIN_AUTOMATION),
    barrier: z.enum(LOGIN_BARRIERS),
    /** An OTP sign-in the app fills: what its saved ID is. */
    otpSignInId: z.enum(OTP_SIGN_IN_IDS).optional(),
    form: loginFormSchema.optional(),
    /** For "shortcut" portals: pages on which the shortcut may type sign-in details. */
    shortcutPages: z.array(loginPageSchema).min(1).max(5).optional(),
    /** Date the login page was last inspected, or null if never. */
    inspectedOn: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable(),
    /**
     * The site refuses the app's own browser (Royal Sundaram's firewall, 9 December 2026, while
     * Chrome is let in): the portal opens in the advisor's normal browser. Sign-in by hand only.
     */
    openInBrowser: z.literal(true).optional(),
    /** Shown to the advisor next to the portal. */
    advisorNote: z.string().max(240),
  })
  .refine((p) => p.allowedOrigins.includes(p.loginOrigin), 'loginOrigin must be allowed')
  .refine(
    (p) => (p.allowedDomains ?? []).every((d) => new URL(p.loginOrigin).hostname.endsWith(`.${d}`)),
    "allowedDomains must be the login origin's own domain",
  )
  .refine((p) => p.allowedOrigins.includes(new URL(p.startUrl).origin), 'startUrl must be allowed')
  .refine(
    (p) => p.homeUrl === undefined || p.allowedOrigins.includes(new URL(p.homeUrl).origin),
    'homeUrl must be allowed',
  )
  .refine(
    (p) =>
      (p.siteHomeUrls ?? []).every((u) => {
        const { origin, hostname } = new URL(u);
        return (
          p.allowedOrigins.includes(origin) ||
          (p.allowedDomains ?? []).some((d) => hostname.endsWith(`.${d}`))
        );
      }),
    'siteHomeUrls must be allowed',
  )
  .refine((p) => (p.automation === 'autofill') === (p.form !== undefined), 'autofill needs a form')
  .refine(
    (p) => (p.automation === 'shortcut') === (p.shortcutPages !== undefined),
    'shortcut needs its pages',
  )
  .refine(
    (p) =>
      p.loginMethod === 'password'
        ? p.form === undefined || p.form.password !== undefined
        : p.automation !== 'shortcut' &&
          (p.form === undefined || (p.form.password === undefined && p.form.captcha === undefined)),
    'a password sign-in fills a password; an OTP sign-in fills the mobile number only',
  )
  .refine(
    (p) =>
      (p.otpSignInId !== undefined) === (p.loginMethod === 'otp' && p.automation === 'autofill'),
    'an OTP sign-in the app fills says what its saved ID is (and only that one)',
  )
  .refine(
    (p) => !p.openInBrowser || p.automation === 'manual',
    'a portal opened in the normal browser is signed in by hand (the app cannot fill it there)',
  )
  .refine(
    (p) => !p.form?.usernameFirst || p.form.password !== undefined,
    'a user ID asked first is followed by a password',
  );

export type InsurerPortal = z.infer<typeof insurerPortalSchema>;

const PORTALS: readonly InsurerPortal[] = [
  {
    id: 'united-india',
    displayName: 'United India',
    startUrl: 'https://www.uiic.in/GCWebPortal/login/LoginAction.do?p=login',
    homeUrl: 'https://www.uiic.in/GCWebPortal/login/HomeAction.do',
    loginOrigin: 'https://www.uiic.in',
    allowedOrigins: ['https://www.uiic.in'],
    subframeOrigins: [],
    loginMethod: 'password',
    automation: 'autofill',
    barrier: 'image-captcha',
    form: {
      username: '#username',
      password: '#password',
      captcha: '#userCaptcha',
      pages: [{ path: '/GCWebPortal/login/LoginAction.do' }],
    },
    inspectedOn: '2026-11-02',
    advisorNote: 'Type the CAPTCHA shown on the page, then press LOGIN.',
  },
  {
    id: 'new-india',
    displayName: 'New India Assurance',
    startUrl: 'https://web.newindia.co.in/NIABancsPortal/IntermediaryLogin.html',
    homeUrl: 'https://web.newindia.co.in/NIABancsPortal/NonCustomerDashboard.html',
    loginOrigin: 'https://web.newindia.co.in',
    allowedOrigins: ['https://web.newindia.co.in'],
    subframeOrigins: ['https://www.google.com'],
    loginMethod: 'password',
    automation: 'autofill',
    barrier: 'recaptcha',
    form: {
      username: '#userName',
      password: '#password',
      pages: [{ path: '/NIABancsPortal/IntermediaryLogin.html' }],
    },
    inspectedOn: '2026-11-02',
    advisorNote: 'Tick "I’m not a robot", then press Login.',
  },
  {
    id: 'hdfc-ergo',
    displayName: 'HDFC ERGO',
    startUrl: 'https://1up.hdfcergo.com/',
    homeUrl: 'https://1up.hdfcergo.com/dashBoardScreen',
    // A tab on PIE stays there (its dashboard, as in the recording of 5 November 2026).
    siteHomeUrls: ['https://pie.hdfcergo.com/Dashboard/Details'],
    loginOrigin: 'https://1up.hdfcergo.com',
    allowedOrigins: ['https://1up.hdfcergo.com'],
    subframeOrigins: [],
    // Its tiles go through HDFC ERGO's other addresses (ams.hdfcergo.com for policy issuance, PIE,
    // payment), handed out by its server (5 November 2026: they were blocked).
    allowedDomains: ['hdfcergo.com'],
    loginMethod: 'password',
    automation: 'shortcut',
    barrier: 'none',
    // The Flutter app keeps its sign-in screen at the root address.
    shortcutPages: [{ path: '/' }],
    inspectedOn: '2026-11-02',
    advisorNote:
      'Click in the Username box, then press \u2318\u21e7L (Ctrl+Shift+L on Windows) to fill. Then press Login.',
  },
  {
    id: 'icici-lombard',
    displayName: 'ICICI Lombard',
    startUrl: 'https://nysa.icicilombard.com/#/login',
    homeUrl: 'https://nysa.icicilombard.com/#/dashboard',
    // A tab on the health site stays there (its dashboard), signed in for the next quote.
    siteHomeUrls: ['https://nysa-health.icicilombard.com/health/dashboard'],
    loginOrigin: 'https://nysa.icicilombard.com',
    allowedOrigins: ['https://nysa.icicilombard.com'],
    // NYSA's dashboard tiles ask its server where to go (ProductRedirect) and are sent there:
    // Motor stays on nysa.icicilombard.com, but Health, Corporate and Home/Travel/Cyber go to other
    // icicilombard.com addresses, which were blocked (20 November 2026: only Motor opened).
    allowedDomains: ['icicilombard.com'],
    subframeOrigins: [],
    loginMethod: 'password',
    automation: 'autofill',
    barrier: 'canvas-captcha',
    form: {
      username: 'input[formcontrolname="username"]',
      password: 'input[formcontrolname="password"]',
      captcha: 'input[formcontrolname="captcha"]',
      pages: [{ path: '/', hashPrefix: '#/login' }],
    },
    inspectedOn: '2026-11-02',
    advisorNote: 'Type the CAPTCHA shown on the page, then press LOGIN.',
  },
  {
    id: 'niva-bupa',
    displayName: 'Niva Bupa',
    startUrl: 'https://uno.nivabupa.com/uno/#/login',
    homeUrl: 'https://uno.nivabupa.com/uno/#/landing-page',
    loginOrigin: 'https://uno.nivabupa.com',
    allowedOrigins: ['https://uno.nivabupa.com'],
    subframeOrigins: [],
    loginMethod: 'password',
    automation: 'autofill',
    barrier: 'none',
    form: {
      username: 'input.native-input[type="text"]',
      password: 'input.native-input[type="password"]',
      pages: [{ path: '/uno/', hashPrefix: '#/login' }],
    },
    inspectedOn: '2026-11-02',
    advisorNote: 'Check the "I am an" role (Agent unless told otherwise), then press LOGIN.',
  },
  {
    id: 'bajaj-allianz',
    displayName: 'Bajaj Allianz',
    startUrl: 'https://partner.bajajgeneral.com/',
    homeUrl: 'https://partner.bajajgeneral.com/',
    loginOrigin: 'https://auth.prod.bajajgeneral.com',
    // partner.bajajallianz.com is the same partner site under Bajaj's former name (24 November
    // 2026: it serves the same page, signing in on auth.prod.bajajgeneral.com); Bajaj sends the tab
    // there, and it was blocked. That one address only, not the whole bajajallianz.com domain.
    allowedOrigins: [
      'https://partner.bajajgeneral.com',
      'https://auth.prod.bajajgeneral.com',
      'https://partner.bajajallianz.com',
    ],
    // Its products and services are on Bajaj's other bajajgeneral.com addresses (webapi. for its
    // single sign-on, product pages handed out by its server and opened in new windows), blocked
    // until 24 November 2026: Bajaj's own domain, as HDFC ERGO's.
    allowedDomains: ['bajajgeneral.com'],
    subframeOrigins: [],
    loginMethod: 'password',
    automation: 'autofill',
    barrier: 'none',
    form: {
      username: '#username',
      password: '#password',
      pages: [
        { path: '/auth/realms/Bagic/protocol/openid-connect/auth' },
        // Keycloak shows the form again here after a failed attempt.
        { path: '/auth/realms/Bagic/login-actions/authenticate' },
      ],
    },
    inspectedOn: '2026-11-02',
    advisorNote: 'Press Sign In.',
  },
  {
    // Digit Plus, Go Digit's partner portal (added 1 December 2026). Its sign-in (Keycloak, realm
    // ABS-21, at accounts.godigit.com) takes no fixed password: a mobile number and the OTP sent
    // to it, or a code from the Digit Partner app. The app fills the saved mobile number into the
    // "Mob No." box (#phone, its only visible box of that id; 1 December 2026); the advisor presses
    // Send OTP and types the OTP. The app keeps the session. The portal sends the browser to its sign-in with fresh one-time values, so it
    // opens at plus.godigit.com rather than at a copied sign-in address.
    id: 'go-digit',
    displayName: 'Go Digit',
    startUrl: 'https://plus.godigit.com/',
    homeUrl: 'https://plus.godigit.com/#/home',
    loginOrigin: 'https://accounts.godigit.com',
    allowedOrigins: ['https://plus.godigit.com', 'https://accounts.godigit.com'],
    // After sign-in Digit Plus asks "Verify your browser": Cloudflare's check, drawn in a frame of
    // its own (1 December 2026: blocked, the box stayed empty and the page went no further). The
    // advisor ticks it; the app never touches it. Frames only: the tab itself never goes there.
    subframeOrigins: ['https://challenges.cloudflare.com'],
    allowedDomains: ['godigit.com'],
    loginMethod: 'otp',
    automation: 'autofill',
    barrier: 'otp',
    otpSignInId: 'mobile',
    form: {
      username: '#phone',
      pages: [
        { path: '/auth/realms/ABS-21/protocol/openid-connect/auth' },
        { path: '/auth/realms/ABS-21/login-actions/authenticate' },
      ],
    },
    inspectedOn: '2026-12-01',
    advisorNote:
      'OTP sign-in: the app fills your saved mobile number; press Send OTP and type the OTP. Or choose Authentication code and enter the code from the Digit Partner app.',
  },
  {
    // Royal Sundaram's iLounge (iPolicyMotor; added 8 December 2026). Read-only inspection of its
    // sign-in page and its own login script (8 December 2026): the page asks for the Username
    // alone (#uName) with Sign In; Royal Sundaram then decides, per user, what follows on the same
    // page: the Password box (#pWord), with a CAPTCHA drawn on a canvas (#captcha) when it asks
    // for one, or an OTP it sends by email (#otp, Validate OTP). Its firewall (Akamai) refuses the
    // app's own browser and lets Chrome in (9 December 2026): it opens in the advisor's normal
    // browser and is signed in by hand. Filling it in the app's window (the user ID, then the
    // password after Sign In: form.usernameFirst with #uName, #pWord, #captcha) can come back if
    // Royal Sundaram allows the app.
    id: 'royal-sundaram',
    displayName: 'Royal Sundaram',
    startUrl: 'https://ilounge.royalsundaram.in/iPolicyMotor/login',
    loginOrigin: 'https://ilounge.royalsundaram.in',
    allowedOrigins: ['https://ilounge.royalsundaram.in'],
    // Its products and services are on Royal Sundaram's other royalsundaram.in addresses (its
    // script names api., kyc., commercial., mopis. and others).
    allowedDomains: ['royalsundaram.in'],
    subframeOrigins: [],
    loginMethod: 'password',
    automation: 'manual',
    openInBrowser: true,
    barrier: 'canvas-captcha',
    inspectedOn: '2026-12-08',
    advisorNote:
      "Opens in your normal browser (Royal Sundaram's site refuses the app's own). Sign in there; the app does not fill or read it.",
  },
  {
    id: 'star-health',
    displayName: 'Star Health',
    startUrl: 'https://atompro.starhealth.in/sso/login',
    loginOrigin: 'https://atompro.starhealth.in',
    allowedOrigins: ['https://atompro.starhealth.in'],
    subframeOrigins: [],
    loginMethod: 'otp',
    automation: 'later',
    barrier: 'otp',
    inspectedOn: null,
    advisorNote: 'OTP sign-in: not automated yet. Sign in by hand with the OTP.',
  },
  {
    // Tata AIG eConnect V2 (sign-in automated 8 December 2026). Read-only inspection of its sign-in
    // page and its own login script (8 December 2026): user type Producer, Employee or Other Role;
    // a Producer types the Username (#user-name), which the page accepts only as an email address,
    // presses Submit and types the OTP Tata AIG sends into six boxes. After three failed attempts
    // it adds a Google reCAPTCHA (a frame of its own). The app fills the saved email; the advisor
    // presses Submit and types the OTP.
    id: 'tata-aig',
    displayName: 'Tata AIG',
    startUrl: 'https://sellonline.tataaig.com/ipdsv2/login/#/login',
    loginOrigin: 'https://sellonline.tataaig.com',
    allowedOrigins: ['https://sellonline.tataaig.com'],
    allowedDomains: ['tataaig.com'],
    subframeOrigins: ['https://www.google.com'],
    loginMethod: 'otp',
    automation: 'autofill',
    barrier: 'otp',
    otpSignInId: 'email',
    form: {
      username: '#user-name',
      pages: [{ path: '/ipdsv2/login/', hashPrefix: '#/login' }],
    },
    inspectedOn: '2026-12-08',
    advisorNote:
      'OTP sign-in: with Producer chosen, the app fills your saved email address; press Submit and type the OTP Tata AIG sends.',
  },
];

/** The registry, validated once at load: a bad entry stops the app rather than misbehave. */
export const INSURER_PORTALS: readonly InsurerPortal[] = Object.freeze(
  z
    .array(insurerPortalSchema)
    .refine((list) => new Set(list.map((p) => p.id)).size === list.length, 'duplicate ids')
    .parse(PORTALS),
);

export function findPortal(id: string): InsurerPortal | undefined {
  return INSURER_PORTALS.find((p) => p.id === id);
}

/** Whether saved sign-in details are useful for this portal (only autofill portals use them). */
export function usesSavedLogin(portal: InsurerPortal): boolean {
  return portal.automation === 'autofill' || portal.automation === 'shortcut';
}

/**
 * Whether the login form may be filled on `url`: exactly the login origin, on one of the listed
 * login pages. Everything else on the portal (and every other site) is refused.
 */
export function mayFillLogin(portal: InsurerPortal, url: string): boolean {
  const pages = portal.form?.pages ?? portal.shortcutPages;
  if (!pages) return false;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.origin !== portal.loginOrigin || parsed.username || parsed.password) return false;
  return pages.some(
    (page) =>
      parsed.pathname === page.path &&
      (page.hashPrefix === undefined || hashMatches(parsed.hash, page.hashPrefix)),
  );
}

/**
 * Whether a page is the insurer's sign-in page: where the app fills sign-in details, or, for a
 * portal signed in by hand or by OTP whose sign-in has a site of its own (Go Digit's accounts.godigit.com,
 * apart from its plus.godigit.com), any page there. Until the tab leaves it, the advisor has not
 * signed in ("Waiting for sign-in"; the session is not kept alive on it).
 */
export function isSignInPage(portal: InsurerPortal, url: string): boolean {
  if (mayFillLogin(portal, url)) return true;
  // A password sign-in the app fills: its form's pages only. An OTP sign-in (Go Digit) has more
  // pages than the one with the mobile number box (the OTP, the Partner app code).
  if (portal.loginMethod === 'password' && (portal.form || portal.shortcutPages)) return false;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  const appOrigin = new URL(portal.homeUrl ?? portal.startUrl).origin;
  return portal.loginOrigin !== appOrigin && parsed.origin === portal.loginOrigin;
}

/** `#/login` matches `#/login`, `#/login?…` and `#/login/…`, never `#/loginhistory`. */
function hashMatches(hash: string, prefix: string): boolean {
  if (!hash.startsWith(prefix)) return false;
  const next = hash.charAt(prefix.length);
  return next === '' || next === '?' || next === '/';
}

/** Whether a frame may navigate to `url` in this portal's window. */
/**
 * The secure address for a plain-http one on the portal's own site, or null. Some insurer pages
 * still send the browser to http:// addresses of their own site (United India, 27 November 2026:
 * after its session ends it redirects to its login page over http, which the app blocked, leaving a
 * blank tab). Such a navigation is loaded over https instead; anything else stays blocked.
 */
export function secureUpgrade(portal: InsurerPortal, url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' || parsed.username || parsed.password) return null;
  // Only the default port: http://host:8080 is another service, not the same site over https.
  if (parsed.port !== '') return null;
  parsed.protocol = 'https:';
  const secure = parsed.toString();
  return mayNavigate(portal, secure, true) ? secure : null;
}

export function mayNavigate(portal: InsurerPortal, url: string, isMainFrame: boolean): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (!isMainFrame && (url === 'about:blank' || url === 'about:srcdoc')) return true;
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return false;
  const host = parsed.hostname;
  const onOwnDomain =
    parsed.port === '' &&
    (portal.allowedDomains ?? []).some((d) => host === d || host.endsWith(`.${d}`));
  return (
    portal.allowedOrigins.includes(parsed.origin) ||
    onOwnDomain ||
    (!isMainFrame && portal.subframeOrigins.includes(parsed.origin))
  );
}
