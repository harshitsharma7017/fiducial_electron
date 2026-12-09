// Insurer portals: one page per insurer, opened on the advisor's request, shown as a tab of the
// app window (portal-host.ts; decision of 3 November 2026), with the pop-ups it opens as more tabs.
//
// Each page:
// - uses the app's locked-down web preferences, with no preload: the portal gets no bridge;
// - has a saved session of its own (partition "persist:insurer-<id>", never shared between
//   insurers), with permissions and downloads denied;
// - may navigate only within the insurer's own origins (sub-frames also to its CAPTCHA
//   provider); pop-ups only within those origins, as tabs of the same insurer;
// - on the insurer's login page, and only there, fills the saved user ID and password into the
//   portal's own form (login-agent.ts). The advisor completes any CAPTCHA and signs in: the app
//   never presses the sign-in button.
//
// Sessions (12 hours): the advisor signs in once and keeps working in the portal.
// - While the app runs, the session is kept however the tab is closed: cookies belong to the
//   insurer's partition, not the page. Closing the insurer's tab only hides it, so the signed-in
//   page and the portal's own in-page state stay too.
// - The partition is saved on disk ("persist:"), so lasting cookies and site storage survive an
//   app restart (in packaged builds the cookie-encryption fuse encrypts cookie values with the OS
//   key; development builds have no fuses). Session cookies, which many portals use for sign-in
//   (Bajaj's Keycloak and United India do), are not written to disk by Electron: the session
//   keeper (session-keeper.ts) keeps them, encrypted with the OS key, while the session runs, and
//   puts them back at start-up, so a restart does not sign the advisor out (and OTP portals do
//   not need the client's OTP again). The portal then reopens on the page it was on. Portals that
//   keep the sign-in in the tab's session storage (ICICI Lombard's NYSA) have that kept too, and
//   put back in the tab before the page reopens.
// - Each session ends SESSION_HOURS after it started (session-clock.ts), or when the advisor signs
//   out: its tabs are closed, the partition's cookies, storage and caches are wiped and the
//   kept session cookies deleted, so the next open starts at the login page. Sessions with no
//   clock are wiped at start-up.
// - While a session runs, the app keeps the portal from signing the advisor out for inactivity
//   (session-alive.ts, decision of 5 November 2026): activity in its pages and a background fetch
//   of its page when it has been quiet, and "Stay signed in" pressed on its session warnings. A
//   portal that ends a session anyway (a fixed limit of its own) shows its login page, and the app
//   fills it again.
// Sign-in details are read from the vault just before a fill and are never logged or sent to
// the renderer.
import { session, type Session, type WebContents } from 'electron';
import type { FillOutcome } from '../../shared/insurers/fill-outcomes';
import {
  FILL_SHORTCUT_KEY,
  findPortal,
  INSURER_PORTALS,
  mayFillLogin,
  isSignInPage,
  mayNavigate,
  secureUpgrade,
  type InsurerPortal,
} from '../../shared/insurers/portals';
import type { Logger } from '../logging/logger';
import type { PortalHost, PortalPage } from './portal-host';
import { fitStorage, type KeptStorage, type SessionKeeper } from './session-keeper';
import { hardenSession, setNavigationRule, setSessionPolicy } from '../security/navigation-policy';
import { originOf, schemeOf } from '../security/origins';
import { LOCKED_DOWN } from '../security/web-preferences';
import type { InsurerCredentials } from './credentials';
import { fillOutcomeOf } from './fill-outcome';
import { keyboardFill } from './keyboard-fill';
import { keyboardTargetFor } from './keyboard-target';
import { insurerLoginAgent, type FillCommand, type FillResult } from './login-agent';
import type { SessionClock } from './session-clock';
import { createSessionAlive } from './session-alive';

/** The isolated world the agent runs in, apart from the portal's own scripts. */
const WORLD_ID = 1801;
const AGENT_SOURCE = insurerLoginAgent.toString();
/** How long the agent waits for a single-page app to draw its form. */
const FORM_WAIT_MS = 15_000;
/**
 * Where the user ID is asked alone first (Royal Sundaram): how long the agent waits, after filling
 * it, for the password box the advisor's Sign In brings.
 */
const NEXT_STEP_WAIT_MS = 5 * 60_000;
/** How often running sessions are checked against the 12-hour limit. */
const EXPIRY_CHECK_MS = 60_000;
/** How soon after a cookie or page change the session is kept (changes come in bursts). */
const SAVE_DELAY_MS = 1500;
/**
 * Session storage changes without any event the app sees (a portal renewing its token): a running
 * session is saved again this often too.
 */
const STORAGE_SAVE_MS = 60_000;
/** The isolated world session storage is read and put back in, apart from the portal's scripts. */
const STORAGE_WORLD = 1806;

/** In the page: its session storage, for its own origin. Serialised with toString. */
function takeSessionStorage(): { origin: string; items: [string, string][] } | null {
  try {
    const items: [string, string][] = [];
    for (let i = 0; i < sessionStorage.length; i += 1) {
      const key = sessionStorage.key(i);
      if (key !== null) items.push([key, sessionStorage.getItem(key) ?? '']);
    }
    return items.length > 0 ? { origin: location.origin, items } : null;
  } catch {
    return null;
  }
}

/** In the page: puts kept session storage back. Serialised with toString. */
function putSessionStorage(items: [string, string][]): void {
  for (const [key, value] of items) {
    try {
      sessionStorage.setItem(key, value);
    } catch {
      // Over the browser's quota: what fits is put back.
    }
  }
}

async function readSessionStorage(wc: WebContents): Promise<KeptStorage | null> {
  if (wc.isDestroyed()) return null;
  try {
    const taken = (await wc.executeJavaScriptInIsolatedWorld(STORAGE_WORLD, [
      { code: `(${takeSessionStorage.toString()})()` },
    ])) as unknown;
    return fitStorage(taken);
  } catch {
    return null;
  }
}

export type SessionEnd = 'expired' | 'signed-out';

export interface PortalWindowState {
  /** The insurer's page exists (its tab shown or hidden). */
  open: boolean;
  /** The last fill attempt in this page, or null if none was made. */
  lastFill: FillOutcome | null;
  /** When the running session ends, or null if none is running. */
  sessionEndsAt: Date | null;
  /**
   * The insurer's own page is on its sign-in page now (the session's clock runs from the moment
   * the portal opens, before the advisor signs in): what the screens call "waiting for sign-in".
   */
  onSignInPage: boolean;
  /** Why the last session ended, if it ended while the app was running. */
  lastSessionEnd: SessionEnd | null;
  /** Origins the portal tried to open that are not allowed (newest last, at most 5). */
  blockedOrigins: string[];
}

export interface PortalWindows {
  open(id: string): Promise<void>;
  state(id: string): PortalWindowState;
  /** Ends the insurer's session now: closes its tabs and wipes its cookies and storage. */
  signOut(id: string): Promise<boolean>;
  /** Every open page of the insurer: the portal first, then its pop-ups (automation, recorder). */
  pagesOf(id: string): PortalPage[];
}

export function partitionFor(id: string): string {
  return `persist:insurer-${id}`;
}

/** Wipes everything the portal stored in its partition: cookies, storage, caches. */
async function wipe(ses: Session): Promise<void> {
  await ses.clearStorageData();
  await ses.clearCache();
  await ses.clearAuthCache();
}

export function createPortalWindows(deps: {
  logger: Logger;
  credentials: InsurerCredentials;
  clock: SessionClock;
  /** Keeps sign-ins across restarts (absent in tests: nothing is kept). */
  keeper?: SessionKeeper;
  /** Where the pages are shown: tabs of the app window. */
  host: PortalHost;
  /** Told whether any insurer session runs (the app is kept from being suspended meanwhile). */
  onSessionsRunning?: (any: boolean) => void;
}): PortalWindows {
  const host = deps.host;
  /** Fill again on demand (Show portal): the agent keeps anything already in the boxes. */
  const refill = new Map<string, () => Promise<void>>();
  const lastFill = new Map<string, FillOutcome>();
  const lastEnd = new Map<string, SessionEnd>();
  const blocked = new Map<string, string[]>();

  // Keeping sign-ins across restarts: a save shortly after the portal's cookies or page change,
  // only while the insurer's session runs.
  const pendingSave = new Map<string, NodeJS.Timeout>();
  /** Where each window reopens after a restart (the page it was on), until it is opened. */
  const reopenAt = new Map<string, string>();
  /** The session storage each window had (NYSA's sign-in), put back before it reopens. */
  const reopenStorage = new Map<string, KeptStorage>();
  /** Insurers whose window is putting its session storage back: nothing is saved meanwhile. */
  const restoring = new Set<string>();
  const watched = new WeakSet<Session>();
  // Keeping sessions alive while the advisor is away (session-alive.ts).
  const alive = createSessionAlive({
    running: () =>
      INSURER_PORTALS.map((p) => p.id).filter(
        (id) => deps.clock.startedAt(id) !== null && host.portalOf(id) !== null,
      ),
    pagesOf: (id) => host.pagesOf(id),
    signedIn: (id, url) => {
      const portal = findPortal(id);
      return !!portal && mayNavigate(portal, url, true) && !isSignInPage(portal, url);
    },
    logger: deps.logger,
    ...(deps.onSessionsRunning ? { onRunning: deps.onSessionsRunning } : {}),
  });
  alive.start();
  const storageTimer = setInterval(() => {
    for (const p of INSURER_PORTALS) {
      if (deps.clock.startedAt(p.id) !== null && host.portalOf(p.id)) scheduleSave(p.id);
    }
  }, STORAGE_SAVE_MS);
  storageTimer.unref?.();
  const scheduleSave = (id: string): void => {
    const keeper = deps.keeper;
    if (!keeper || deps.clock.startedAt(id) === null) return;
    clearTimeout(pendingSave.get(id));
    const timer = setTimeout(() => {
      pendingSave.delete(id);
      if (deps.clock.startedAt(id) === null || restoring.has(id)) return;
      const portal = findPortal(id);
      const page = host.portalOf(id);
      const url = page && !page.isDestroyed() ? page.webContents.getURL() : null;
      const onPortal = !!url && !!portal && mayNavigate(portal, url, true);
      const lastUrl = onPortal ? url : (reopenAt.get(id) ?? null);
      void (async () => {
        // The page's session storage, while the page is the portal's (else what was kept).
        const storage =
          onPortal && page
            ? await readSessionStorage(page.webContents)
            : (reopenStorage.get(id) ?? null);
        if (restoring.has(id)) return;
        await keeper.save(id, session.fromPartition(partitionFor(id)).cookies, lastUrl, storage);
      })();
    }, SAVE_DELAY_MS);
    timer.unref?.();
    pendingSave.set(id, timer);
  };
  const forgetKept = (id: string): void => {
    clearTimeout(pendingSave.get(id));
    pendingSave.delete(id);
    reopenAt.delete(id);
    deps.keeper?.forget(id);
  };

  const sessionOf = (id: string): Session => {
    const ses = session.fromPartition(partitionFor(id));
    hardenSession(ses, deps.logger);
    if (!watched.has(ses)) {
      watched.add(ses);
      ses.cookies.on('changed', () => scheduleSave(id));
      alive.watchSession(id, ses);
    }
    const portal = findPortal(id);
    if (portal) {
      // Every page of this session (the portal and its pop-ups) follows the portal's origins;
      // pop-ups within them open in the same signed-in session, locked down like the portal, as
      // tabs of this insurer.
      setSessionPolicy(ses, {
        navigate: (url, isMainFrame) => mayNavigate(portal, url, isMainFrame),
        popup: (url) =>
          mayNavigate(portal, url, true)
            ? {
                width: 1280,
                height: 900,
                title: `${portal.displayName} \u2014 Fiducial Quote Fetcher`,
                webPreferences: { ...LOCKED_DOWN, session: ses },
              }
            : null,
        adopt: (options) => host.adoptPopup(id, options),
        upgrade: (url) => secureUpgrade(portal, url),
        onBlocked: (_kind, url) => {
          const origin = originOf(url) ?? schemeOf(url);
          const list = (blocked.get(id) ?? []).filter((o) => o !== origin);
          blocked.set(id, [...list, origin].slice(-5));
        },
      });
    }
    return ses;
  };

  const record = (portal: InsurerPortal, outcome: FillOutcome): void => {
    lastFill.set(portal.id, outcome);
    deps.logger.log(outcome === 'filled' ? 'info' : 'warn', 'insurer.login-fill', {
      insurer: portal.id,
      fillOutcome: outcome,
    });
  };

  async function endSession(id: string, reason: SessionEnd): Promise<boolean> {
    const hadSession = deps.clock.startedAt(id) !== null || host.portalOf(id) !== null;
    refill.delete(id);
    blocked.delete(id);
    host.closeInsurer(id);
    lastFill.delete(id);
    forgetKept(id);
    alive.forget(id);
    await wipe(sessionOf(id));
    deps.clock.stop(id);
    if (hadSession) {
      lastEnd.set(id, reason);
      deps.logger.info('insurer.session-ended', { insurer: id, sessionEnd: reason });
    }
    return hadSession;
  }

  // Start-up: no session outlives its clock. Expired sessions, and any saved session without a
  // clock (for example if the clock file was lost), are wiped. Running sessions get their kept
  // session cookies back, and their window reopens on the page it was on.
  const startup = (async () => {
    const expired = new Set(deps.clock.expired());
    for (const portal of INSURER_PORTALS) {
      if (expired.has(portal.id)) await endSession(portal.id, 'expired');
      else if (deps.clock.startedAt(portal.id) === null) {
        forgetKept(portal.id);
        await wipe(sessionOf(portal.id));
      } else if (deps.keeper) {
        const kept = await deps.keeper.restore(portal.id, sessionOf(portal.id).cookies);
        if (kept?.lastUrl && mayNavigate(portal, kept.lastUrl, true)) {
          reopenAt.set(portal.id, kept.lastUrl);
          if (kept.storage && new URL(kept.lastUrl).origin === kept.storage.origin) {
            reopenStorage.set(portal.id, kept.storage);
          }
        }
        // How much was put back (counts only): a portal that signs out after a restart shows here
        // whether its session storage was kept.
        if (kept) {
          deps.logger.info('insurer.session-restored', {
            insurer: portal.id,
            keptCookies: kept.cookies,
            keptStorageItems: kept.storage?.items.length ?? 0,
            resumed: !!reopenAt.get(portal.id),
          });
        }
      }
    }
  })().catch(() => undefined);

  const timer = setInterval(() => {
    for (const id of deps.clock.expired()) void endSession(id, 'expired').catch(() => undefined);
  }, EXPIRY_CHECK_MS);
  timer.unref?.();

  function create(portal: InsurerPortal): PortalPage {
    const partition = partitionFor(portal.id);
    sessionOf(portal.id);
    const page = host.openPortal(portal.id, portal.displayName, { ...LOCKED_DOWN, partition });
    const contents = page.webContents;
    setNavigationRule(contents, (url, isMainFrame) => mayNavigate(portal, url, isMainFrame));
    contents.once('destroyed', () => refill.delete(portal.id));

    // Shortcut portals: the advisor clicks into the user ID box and presses Cmd/Ctrl+Shift+L.
    if (portal.automation === 'shortcut') {
      // Typing starts once the advisor has let go of Cmd/Ctrl and Shift, so the page does not
      // read the typed letters as shortcuts (Cmd+A and so on); at the latest after 2 seconds.
      let state: 'idle' | 'waiting' | 'typing' = 'idle';
      let fallback: NodeJS.Timeout | undefined;
      const start = () => {
        if (state !== 'waiting') return;
        clearTimeout(fallback);
        state = 'typing';
        void typeLogin(page, portal).finally(() => {
          state = 'idle';
        });
      };
      contents.on('before-input-event', (event, input) => {
        const isShortcut =
          input.type === 'keyDown' &&
          input.shift &&
          (process.platform === 'darwin' ? input.meta : input.control) &&
          input.key.toLowerCase() === FILL_SHORTCUT_KEY;
        if (isShortcut) {
          event.preventDefault();
          if (state !== 'idle') return;
          state = 'waiting';
          fallback = setTimeout(start, 2000);
          return;
        }
        if (
          state === 'waiting' &&
          input.type === 'keyUp' &&
          !input.meta &&
          !input.control &&
          !input.shift
        ) {
          start();
        }
      });
    }

    let filling = false;
    const tryFill = async (): Promise<void> => {
      if (filling || page.isDestroyed()) return;
      if (!mayFillLogin(portal, contents.getURL())) return;
      filling = true;
      try {
        await fill(page, portal);
      } finally {
        filling = false;
      }
    };
    refill.set(portal.id, tryFill);
    contents.on('did-finish-load', () => void tryFill());
    // The page it is on is kept with the session (to reopen there after a restart).
    contents.on('did-navigate', () => scheduleSave(portal.id));
    contents.on('did-navigate-in-page', (_event, _url, isMainFrame) => {
      if (isMainFrame) scheduleSave(portal.id);
    });
    // Single-page apps change the hash route without a new load (for example after sign-out).
    contents.on('did-navigate-in-page', (_event, _url, isMainFrame) => {
      if (isMainFrame) void tryFill();
    });
    // After a restart, the page it was on (if the portal still allows it); else the start page.
    const resumeAt = reopenAt.get(portal.id);
    reopenAt.delete(portal.id);
    const storage = reopenStorage.get(portal.id);
    reopenStorage.delete(portal.id);
    if (resumeAt && storage && mayNavigate(portal, `${storage.origin}/`, true)) {
      // Session storage belongs to a page of its origin in this tab: a small file of the portal's
      // own origin is opened first, the kept storage put back there, then the page it was on is
      // opened in the same tab, which finds its sign-in (NYSA's tokens) as it left it.
      restoring.add(portal.id);
      void (async () => {
        try {
          await contents.loadURL(`${storage.origin}/favicon.ico`).catch(() => undefined);
          if (!contents.isDestroyed() && contents.getURL().startsWith(`${storage.origin}/`)) {
            await contents
              .executeJavaScriptInIsolatedWorld(STORAGE_WORLD, [
                { code: `(${putSessionStorage.toString()})(${JSON.stringify(storage.items)})` },
              ])
              .catch(() => undefined);
          }
        } finally {
          restoring.delete(portal.id);
        }
        if (!contents.isDestroyed()) await contents.loadURL(resumeAt).catch(() => undefined);
      })();
      return page;
    }
    void contents.loadURL(resumeAt ?? portal.startUrl).catch(() => undefined);
    return page;
  }

  async function typeLogin(win: PortalPage, portal: InsurerPortal): Promise<void> {
    let login;
    try {
      login = await deps.credentials.read(portal.id);
    } catch {
      record(portal, 'login-unreadable');
      return;
    }
    if (!login) {
      record(portal, 'no-login-saved');
      return;
    }
    try {
      const outcome = await keyboardFill(
        keyboardTargetFor(win.webContents, WORLD_ID),
        portal,
        login,
      );
      record(portal, outcome);
    } catch {
      record(portal, 'agent-failed');
    }
  }

  async function fill(win: PortalPage, portal: InsurerPortal): Promise<void> {
    const form = portal.form;
    if (!form) return;
    let login;
    try {
      login = await deps.credentials.read(portal.id);
    } catch {
      record(portal, 'login-unreadable');
      return;
    }
    if (!login) {
      record(portal, 'no-login-saved');
      return;
    }
    const command: FillCommand = {
      op: 'fill',
      expectedOrigin: portal.loginOrigin,
      selectors: {
        username: form.username,
        ...(form.password ? { password: form.password } : {}),
        ...(form.captcha ? { captcha: form.captcha } : {}),
      },
      username: login.username,
      password: login.password,
      waitMs: FORM_WAIT_MS,
      ...(form.usernameFirst ? { usernameFirst: true, nextStepWaitMs: NEXT_STEP_WAIT_MS } : {}),
    };
    let result: FillResult | 'gone';
    try {
      if (win.isDestroyed()) return;
      // Bounded here too: a page that reloads while the agent waits takes the agent with it, and
      // its answer may never come; the next load fills again.
      let timer: ReturnType<typeof setTimeout> | undefined;
      const gone = new Promise<'gone'>((resolve) => {
        timer = setTimeout(
          () => resolve('gone'),
          FORM_WAIT_MS + (command.nextStepWaitMs ?? 0) + 15_000,
        );
      });
      result = await Promise.race([
        win.webContents.executeJavaScriptInIsolatedWorld(WORLD_ID, [
          { code: `(${AGENT_SOURCE})(${JSON.stringify(command)})` },
        ]) as Promise<FillResult>,
        gone,
      ]).finally(() => clearTimeout(timer));
    } catch {
      record(portal, 'agent-failed');
      return;
    }
    if (result === 'gone') return;
    const outcome = fillOutcomeOf(result);
    // An OTP sign-in's later pages (the OTP, the Partner app code) have no ID box, or keep it
    // locked with the ID sent (1 December 2026: Go Digit, after Send OTP; Tata AIG locks its
    // Username box too): nothing to fill there, and nothing wrong with the form.
    if (
      portal.loginMethod === 'otp' &&
      (outcome === 'form-not-found' ||
        outcome === 'field-not-found' ||
        outcome === 'field-wrong-type')
    )
      return;
    record(portal, outcome);
  }

  return {
    open: async (id) => {
      const portal = findPortal(id);
      if (!portal) return;
      await startup;
      // A session past its 12 hours is ended before anything is shown.
      if (deps.clock.expired().includes(id)) await endSession(id, 'expired');
      const page = host.portalOf(id);
      if (page) {
        host.showPortal(id);
        // A tab left off its site (blank, or an error page: a navigation that was refused) goes
        // to the sign-in page, rather than showing nothing.
        if (!page.isDestroyed() && !mayNavigate(portal, page.webContents.getURL(), true)) {
          void page.webContents.loadURL(portal.startUrl).catch(() => undefined);
          return;
        }
        // If the page is on its login page (an earlier fill failed, or the insurer signed the
        // advisor out), try again. Filled or typed boxes are left as they are.
        void refill.get(id)?.();
        return;
      }
      deps.clock.start(id);
      lastEnd.delete(id);
      create(portal);
      deps.logger.info('insurer.portal-opened', { insurer: id });
    },
    state: (id) => {
      return {
        open: host.portalOf(id) !== null,
        lastFill: lastFill.get(id) ?? null,
        sessionEndsAt: deps.clock.endsAt(id),
        onSignInPage: (() => {
          const page = host.portalOf(id);
          const portal = findPortal(id);
          return (
            !!page &&
            !page.isDestroyed() &&
            !!portal &&
            isSignInPage(portal, page.webContents.getURL())
          );
        })(),
        lastSessionEnd: lastEnd.get(id) ?? null,
        blockedOrigins: blocked.get(id) ?? [],
      };
    },
    pagesOf: (id) => host.pagesOf(id),
    signOut: async (id) => {
      if (!findPortal(id)) return false;
      await startup;
      return endSession(id, 'signed-out');
    },
  };
}
