// Runs the bundled login agent in real Electron against a local copy of Royal Sundaram's sign-in
// (iLounge, read-only inspection of 8 December 2026): the Username box (#uName) alone with Sign In;
// after Sign In, on the same page, the Password box (#pWord) with a CAPTCHA box (#captcha) and the
// user ID locked, or for some users an OTP box (#otp). The harness plays the advisor's Sign In
// (window.__advisorSignIn, never a click); the agent must fill the user ID, then the password once
// its box appears, only under the saved user ID, and never click, submit or touch the CAPTCHA or
// OTP. Served from 127.0.0.1. Exits 0 only if every check passes. Started by
// `node test/insurer-login-e2e/run.mjs stepped`.
const http = require('node:http');
const { app, BrowserWindow, session } = require('electron');
const { AGENT_SOURCE } = require(process.env.FQF_LOGIN_E2E_BUNDLE);

const WORLD_ID = 1801;
const USER = 'SYNTHETIC_USER01';
const PASS = 'Synthetic-Pw-9f3a';

app.on('window-all-closed', () => {});
for (const event of ['unhandledRejection', 'uncaughtException']) {
  process.on(event, (err) => {
    console.log(`FAIL  harness error: ${err && err.message ? err.message : String(err)}`);
    app.exit(1);
  });
}

// ?next=password (Password and CAPTCHA), otp (an emailed OTP); ?at=password: already asked for
// the password (the tab reopened there, the user ID locked with the saved one).
const PAGE = (
  next,
  at,
) => `<!doctype html><html><head><meta charset="utf-8"><title>Royal Sundaram</title></head><body>
<script>
  window.__seen = { input: [], submit: 0, click: 0 };
  document.addEventListener('input', (e) => window.__seen.input.push(e.target.id), true);
  document.addEventListener('submit', (e) => { window.__seen.submit += 1; e.preventDefault(); }, true);
  document.addEventListener('click', (e) => { if (e.target.closest('button')) window.__seen.click += 1; }, true);
  window.__model = {};
</script>
<h1>Login</h1>
<form novalidate>
  <div class="txt-field"><label for="uName">Username</label>
    <input type="text" id="uName" formcontrolname="uName" autocomplete="off" placeholder="Username" required class="form-control"${at ? ` value="${USER}" readonly` : ''}></div>
  <div id="step2"></div>
  <button type="submit" id="signIn" class="btn btn-primary">Sign In</button>
</form>
<script>
  const track = (el) => el.addEventListener('input', () => { window.__model[el.getAttribute('formcontrolname')] = el.value; });
  track(document.getElementById('uName'));
  // As Royal Sundaram's own login: its server's answer, a moment after Sign In, decides the step.
  window.__advisorSignIn = () => setTimeout(() => {
    const step2 = document.getElementById('step2');
    if (${JSON.stringify(next)} === 'otp') {
      step2.innerHTML = '<label for="otp">OTP</label><input type="otp" id="otp" formcontrolname="otp" placeholder="otp">';
    } else {
      document.getElementById('uName').readOnly = true;
      step2.innerHTML = '<label for="pWord">Password</label><input type="password" id="pWord" formcontrolname="pWord" placeholder="Password">' +
        '<label>Captcha</label><input id="captcha" type="text" formcontrolname="captcha" placeholder="Captcha" maxlength="4"><canvas id="captcha-canvas" width="220" height="40"></canvas>';
    }
    for (const el of step2.querySelectorAll('input')) track(el);
  }, 600);
  if (${JSON.stringify(at)}) window.__advisorSignIn();
</script></body></html>`;

const writes = [];
const server = http.createServer((req, res) => {
  if (req.method !== 'GET') writes.push(`${req.method} ${req.url}`);
  const url = new URL(req.url, 'http://x');
  const ok = url.pathname === '/iPolicyMotor/login';
  res.writeHead(ok ? 200 : 404, { 'content-type': 'text/html; charset=utf-8' });
  res.end(
    ok ? PAGE(url.searchParams.get('next') ?? 'password', url.searchParams.get('at')) : 'not found',
  );
});

const CASES = [
  {
    name: 'fills the user ID, then the password after Sign In, and focuses the CAPTCHA',
    query: '?next=password',
    signIn: true,
    result: { ok: true, username: 'filled', password: 'filled', captchaFocused: true },
    values: { '#uName': USER, '#pWord': PASS, '#captcha': '' },
    model: { uName: USER, pWord: PASS },
    focused: 'captcha',
  },
  {
    name: 'an OTP user: fills the user ID only, never the OTP, and stops waiting in time',
    query: '?next=otp',
    signIn: true,
    nextStepWaitMs: 2500,
    result: { ok: true, username: 'filled', captchaFocused: false },
    values: { '#uName': USER, '#otp': '', '#pWord': null },
  },
  {
    name: 'a user ID the advisor changed before Sign In: no password filled under it',
    query: '?next=password',
    beforeSignIn: `(() => { const u = document.getElementById('uName'); u.value = 'OTHER_ID'; u.dispatchEvent(new Event('input', { bubbles: true })); })()`,
    signIn: true,
    result: { ok: true, username: 'filled', password: 'kept', captchaFocused: false },
    values: { '#uName': 'OTHER_ID', '#pWord': '' },
  },
  {
    name: 'reopened on the password step: keeps the locked user ID, fills the password',
    query: '?next=password&at=password',
    result: { ok: true, username: 'kept', password: 'filled', captchaFocused: true },
    values: { '#uName': USER, '#pWord': PASS },
    focused: 'captcha',
  },
  {
    name: 'stops waiting as soon as the page leaves the sign-in page',
    query: '?next=password',
    nextStepWaitMs: 60_000,
    beforeSignIn: `history.pushState({}, '', '/iPolicyMotor/home')`,
    result: { ok: true, username: 'filled', captchaFocused: false },
    values: { '#uName': USER },
    within: 5_000,
  },
];

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

app.whenReady().then(async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const ses = session.fromPartition('insurer-login-stepped'); // in memory
  ses.setPermissionRequestHandler((_c, _p, cb) => cb(false));
  let failures = 0;
  for (const c of CASES) {
    const win = new BrowserWindow({
      show: false,
      webPreferences: {
        session: ses,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    await win.loadURL(`${origin}/iPolicyMotor/login${c.query}`);
    const command = {
      op: 'fill',
      expectedOrigin: origin,
      selectors: { username: '#uName', password: '#pWord', captcha: '#captcha' },
      username: USER,
      password: PASS,
      waitMs: 5000,
      usernameFirst: true,
      nextStepWaitMs: c.nextStepWaitMs ?? 20_000,
    };
    const started = Date.now();
    const running = win.webContents.executeJavaScriptInIsolatedWorld(WORLD_ID, [
      { code: `(${AGENT_SOURCE})(${JSON.stringify(command)})` },
    ]);
    const problems = [];
    // The advisor reads the filled user ID, then presses Sign In.
    await new Promise((r) => setTimeout(r, 800));
    const before = await win.webContents.executeJavaScript(
      `({ user: document.getElementById('uName').value, pass: !!document.getElementById('pWord') })`,
    );
    if (!c.query.includes('at=') && (before.user !== USER || before.pass))
      problems.push(`before Sign In: ${JSON.stringify(before)}`);
    if (c.beforeSignIn) await win.webContents.executeJavaScript(c.beforeSignIn);
    if (c.signIn) await win.webContents.executeJavaScript('window.__advisorSignIn()');
    const result = await running;
    const took = Date.now() - started;
    await new Promise((r) => setTimeout(r, 300));
    const page = await win.webContents.executeJavaScript(`(() => {
      const values = {};
      for (const sel of ${JSON.stringify(Object.keys(c.values))}) {
        const el = document.querySelector(sel);
        values[sel] = el ? el.value : null;
      }
      const a = document.activeElement;
      return { values, seen: window.__seen, model: window.__model,
        focused: a ? (a.getAttribute('formcontrolname') || a.id || a.tagName) : null };
    })()`);
    if (!same(result, c.result)) problems.push(`result ${JSON.stringify(result)}`);
    if (JSON.stringify(result).includes(PASS) || JSON.stringify(result).includes(USER))
      problems.push('result carries a value');
    if (!same(page.values, c.values)) problems.push(`values ${JSON.stringify(page.values)}`);
    if (c.model && !same(page.model, c.model)) problems.push(`model ${JSON.stringify(page.model)}`);
    if (c.focused && page.focused !== c.focused) problems.push(`focus on ${page.focused}`);
    if (page.seen.submit || page.seen.click)
      problems.push(`submitted ${page.seen.submit}, clicked ${page.seen.click}`);
    if (c.within && took > c.within) problems.push(`took ${took} ms`);
    failures += problems.length ? 1 : 0;
    console.log(
      `${problems.length ? 'FAIL' : 'pass'}  Royal Sundaram: ${c.name}${problems.length ? `\n      ${problems.join('\n      ')}` : ''}`,
    );
    win.destroy();
  }
  if (writes.length) {
    console.log(`FAIL  requests other than GET reached the server: ${writes.join(', ')}`);
    failures += 1;
  } else console.log('pass  no request other than GET reached the server');
  const total = CASES.length + 1;
  console.log(`\n${total - failures} of ${total} checks passed`);
  server.close();
  app.exit(failures ? 1 : 0);
});
