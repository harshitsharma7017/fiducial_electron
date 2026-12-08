// The in-page login agent: fills an insurer's own sign-in form with the advisor's saved user ID
// and password. It is serialised with Function.prototype.toString and run in an isolated world
// of the portal window, so it must stay self-contained: no imports, no outer variables.
//
// What it does, and does not do:
// - Checks again, inside the page, that the page is on the expected origin: the main process
//   checked the URL, but the page may have navigated since.
// - Waits (bounded) for the form to render, since most of these portals are single-page apps.
// - Needs exactly one visible match for each selector; the password field must be a real
//   password input. Anything else is reported and nothing is filled.
// - A box the page marks read-only gets focus first, as a click would (some portals unlock on
//   focus); if it stays read-only it is refused. The agent never removes the lock itself.
// - Fills a field only if it is empty: whatever the advisor has typed is kept.
// - Sets values the way typing does (native setter, then input and change events), so Angular,
//   AngularJS and Ionic forms see them.
// - With no password box (an OTP sign-in: Go Digit, Tata AIG), fills the ID box only (mobile
//   number or email). It never presses Send OTP or Submit and never sees an OTP.
// - Where the user ID is asked alone first (Royal Sundaram: Username, Sign In, then the Password
//   box on the same page), fills the user ID, then waits (bounded) for the password box the
//   advisor's Sign In brings, and fills it only if the user ID in the page is still the saved
//   one. It stops waiting as soon as the page leaves the sign-in page.
// - Focuses the CAPTCHA box if there is one. It never reads, solves or fills a CAPTCHA, never
//   clicks a button and never submits the form: the advisor signs in.
// - Returns field states only, never values.

export type FieldState = 'filled' | 'kept' | 'not-found' | 'ambiguous' | 'wrong-type';

export interface FillCommand {
  op: 'fill';
  expectedOrigin: string;
  /** No password selector: an OTP sign-in, whose mobile number (the username) is filled alone. */
  selectors: { username: string; password?: string; captcha?: string };
  username: string;
  password: string;
  /** How long to wait for the form to appear, in milliseconds. */
  waitMs: number;
  /** The user ID is asked alone first; the password box comes after the advisor's Sign In. */
  usernameFirst?: boolean;
  /** For usernameFirst: how long to wait for the password box after the user ID, in milliseconds. */
  nextStepWaitMs?: number;
}

export type FillResult =
  | { ok: false; reason: 'wrong-origin' | 'form-not-found' }
  | {
      ok: true;
      username: FieldState;
      /** Absent for an OTP sign-in (no password box). */
      password?: FieldState;
      captchaFocused: boolean;
    };

export async function insurerLoginAgent(command: FillCommand): Promise<FillResult> {
  const visible = (el: Element): boolean => {
    const box = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    return (
      box.width > 0 && box.height > 0 && style.visibility !== 'hidden' && style.display !== 'none'
    );
  };
  const lookup = (selector: string): { el: HTMLInputElement | null; state: FieldState | null } => {
    let matches: Element[];
    try {
      matches = Array.from(document.querySelectorAll(selector)).filter(visible);
    } catch {
      return { el: null, state: 'not-found' };
    }
    if (matches.length === 0) return { el: null, state: 'not-found' };
    if (matches.length > 1) return { el: null, state: 'ambiguous' };
    const el = matches[0];
    // Read-only is checked after unlocking (below): some portals unlock on focus.
    if (!(el instanceof HTMLInputElement) || el.disabled) {
      return { el: null, state: 'wrong-type' };
    }
    return { el, state: null };
  };
  // Some portals (United India) mark the boxes read-only against browser autofill and unlock each
  // one when it receives focus, as a click into it would. Give the page that focus; never remove
  // the lock ourselves. A box that stays read-only is refused.
  const unlock = async (el: HTMLInputElement): Promise<boolean> => {
    if (!el.readOnly) return true;
    el.focus();
    // focus() fires no event while the window itself is not focused: send the one a click would.
    if (el.readOnly) el.dispatchEvent(new FocusEvent('focus'));
    if (el.readOnly) await new Promise((resolve) => setTimeout(resolve, 100));
    return !el.readOnly;
  };
  const sameOrigin = (): boolean => location.origin === command.expectedOrigin;

  if (!sameOrigin()) return { ok: false, reason: 'wrong-origin' };

  // The prototype's setter, as typing would use, rather than one a framework put on the element.
  const valueProperty = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  const fill = (el: HTMLInputElement, value: string): FieldState => {
    if (el.value !== '') return 'kept';
    el.focus();
    if (valueProperty?.set) valueProperty.set.call(el, value);
    else el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.blur();
    return 'filled';
  };
  // Wait for the fields to render (single-page apps draw the form after load).
  const deadline = Date.now() + Math.max(0, Math.min(command.waitMs, 30_000));
  const passwordSelector = command.selectors.password;
  let user = lookup(command.selectors.username);
  if (passwordSelector === undefined) {
    // An OTP sign-in: the mobile number box alone.
    while (user.state === 'not-found' && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      if (!sameOrigin()) return { ok: false, reason: 'wrong-origin' };
      user = lookup(command.selectors.username);
    }
    if (user.state === 'not-found') return { ok: false, reason: 'form-not-found' };
    if (user.el && !['text', 'tel', ''].includes(user.el.getAttribute('type') ?? '')) {
      user = { el: null, state: 'wrong-type' };
    }
    if (user.el && !(await unlock(user.el))) user = { el: null, state: 'wrong-type' };
    if (!user.el) return { ok: true, username: user.state ?? 'kept', captchaFocused: false };
    if (!sameOrigin()) return { ok: false, reason: 'wrong-origin' };
    return { ok: true, username: fill(user.el, command.username), captchaFocused: false };
  }
  if (command.usernameFirst) {
    // The user ID box alone first (the password box may not be drawn yet).
    while (user.state === 'not-found' && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      if (!sameOrigin()) return { ok: false, reason: 'wrong-origin' };
      user = lookup(command.selectors.username);
    }
    if (user.state === 'not-found') return { ok: false, reason: 'form-not-found' };
    if (user.el && !['text', 'email', ''].includes(user.el.getAttribute('type') ?? '')) {
      user = { el: null, state: 'wrong-type' };
    }
    if (!user.el) return { ok: true, username: user.state ?? 'kept', captchaFocused: false };
    let username: FieldState = 'kept';
    if (user.el.value === '') {
      // Unlocked only to fill it: a box that holds the user ID may stay locked (the page locks
      // it once it asks for the CAPTCHA).
      if (!(await unlock(user.el))) {
        return { ok: true, username: 'wrong-type', captchaFocused: false };
      }
      if (!sameOrigin()) return { ok: false, reason: 'wrong-origin' };
      username = fill(user.el, command.username);
    }
    // Then the password box, which the advisor's Sign In brings on this same page.
    const page = location.pathname + location.hash;
    const stillHere = () => sameOrigin() && location.pathname + location.hash === page;
    const until = Date.now() + Math.max(0, Math.min(command.nextStepWaitMs ?? 0, 600_000));
    let pass = lookup(passwordSelector);
    while (pass.state === 'not-found' && Date.now() < until) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      // Signed in another way (an OTP), or left: nothing more to fill.
      if (!stillHere()) return { ok: true, username, captchaFocused: false };
      pass = lookup(passwordSelector);
    }
    if (pass.state === 'not-found') return { ok: true, username, captchaFocused: false };
    if (!stillHere()) return { ok: true, username, captchaFocused: false };
    if (pass.el && pass.el.type !== 'password') pass = { el: null, state: 'wrong-type' };
    if (!pass.el)
      return { ok: true, username, password: pass.state ?? 'kept', captchaFocused: false };
    // Only for the saved user ID: a password is never put under an ID the advisor typed instead.
    const now = lookup(command.selectors.username);
    const saved = (value: string) =>
      value.trim().toUpperCase() === command.username.trim().toUpperCase();
    if (!now.el || !saved(now.el.value)) {
      return { ok: true, username, password: 'kept', captchaFocused: false };
    }
    if (!(await unlock(pass.el))) {
      return { ok: true, username, password: 'wrong-type', captchaFocused: false };
    }
    if (!stillHere()) return { ok: true, username, captchaFocused: false };
    const password = fill(pass.el, command.password);
    let captchaFocused = false;
    if (command.selectors.captcha) {
      const captcha = lookup(command.selectors.captcha);
      if (captcha.el && captcha.el.value === '') {
        captcha.el.focus();
        captchaFocused = document.activeElement === captcha.el;
      }
    }
    return { ok: true, username, password, captchaFocused };
  }
  let pass = lookup(passwordSelector);
  while ((user.state === 'not-found' || pass.state === 'not-found') && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 250));
    if (!sameOrigin()) return { ok: false, reason: 'wrong-origin' };
    user = lookup(command.selectors.username);
    pass = lookup(passwordSelector);
  }
  if (user.state === 'not-found' && pass.state === 'not-found') {
    return { ok: false, reason: 'form-not-found' };
  }
  if (pass.el && pass.el.type !== 'password') pass = { el: null, state: 'wrong-type' };
  if (user.el && !['text', 'email', 'tel', ''].includes(user.el.getAttribute('type') ?? '')) {
    user = { el: null, state: 'wrong-type' };
  }
  if (user.el && pass.el) {
    if (!(await unlock(user.el))) user = { el: null, state: 'wrong-type' };
    if (pass.el && !(await unlock(pass.el))) pass = { el: null, state: 'wrong-type' };
  }
  // Fill both or neither: a half-filled form invites a wrong sign-in attempt.
  if (!user.el || !pass.el) {
    return {
      ok: true,
      username: user.state ?? 'kept',
      password: pass.state ?? 'kept',
      captchaFocused: false,
    };
  }
  if (!sameOrigin()) return { ok: false, reason: 'wrong-origin' };

  const username = fill(user.el, command.username);
  const password = fill(pass.el, command.password);

  let captchaFocused = false;
  if (command.selectors.captcha) {
    const captcha = lookup(command.selectors.captcha);
    if (captcha.el && captcha.el.value === '') {
      captcha.el.focus();
      captchaFocused = document.activeElement === captcha.el;
    }
  }
  return { ok: true, username, password, captchaFocused };
}
