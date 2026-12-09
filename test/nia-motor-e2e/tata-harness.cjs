// Runs Tata AIG's motor automation (bundled real code) against local copies of its PC Single Click
// Quote, Private Car, Two Wheeler and Standalone CPA pages (tata-form.cjs), and checks what was entered, that only
// Tata's look-ups were pressed, and how each run ends. Contacts no insurer: the pages are served
// from 127.0.0.1. Exits 0 only if every check passes. Started by `npm run test:nia -- tata`.
const http = require('node:http');
const { app, BrowserWindow, session } = require('electron');
const PAGES = require('./tata-form.cjs');
const { installNavigationPolicy, createLogger, runTataMotorQuote, setSessionPolicy } = require(
  process.env.FQF_LOGIN_E2E_BUNDLE,
);

app.on('window-all-closed', () => {});
for (const event of ['unhandledRejection', 'uncaughtException']) {
  process.on(event, (err) => {
    console.log(`FAIL  harness error: ${err && err.message ? err.message : String(err)}`);
    app.exit(1);
  });
}
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const render = PAGES[url.pathname];
  res.writeHead(render ? 200 : 404, { 'content-type': 'text/html; charset=utf-8' });
  res.end(render ? render() : '<!doctype html><title>Login</title><h1>Login</h1>');
});

const BIKE = {
  vehicleClass: 'two-wheeler',
  condition: 'pre-owned',
  registrationDate: '2022-05-10',
  zone: 'B',
  idvRupees: 45000,
  quoteDetails: { registrationNumber: 'KA05MJ1234' },
};
const CAR = {
  ...BIKE,
  vehicleClass: 'private-car',
  quoteDetails: { registrationNumber: 'UP19AB1234' },
};

const READ = `({
  reg: window.__reg ?? null,
  fetched: window.__fetched ?? null,
  pressed: window.__pressed ?? null,
  engine: !!document.querySelector('#engineNo'),
  newVehicle: window.__new ?? null,
  plan: window.__plan ?? null,
  route: location.pathname,
})`;

const CASES = [
  {
    name: 'Two Wheeler: the number in four boxes, Fetch vehicle details, then handed over for Get IDV and Premium',
    vehicle: BIKE,
    run: { product: 'two-wheeler' },
    outcome: 'handed-over',
    message: 'Get IDV and Premium',
    expect: { reg: 'KA 05 MJ 1234', fetched: 1, pressed: [], engine: true },
    toDo: ['pincode', 'Previous Policy'],
  },
  {
    name: 'Two Wheeler, a new one: "I don\'t have a registration number", then handed over',
    vehicle: { ...BIKE, condition: 'new', quoteDetails: {} },
    run: { product: 'two-wheeler' },
    outcome: 'handed-over',
    message: 'new-vehicle form is open',
    expect: { newVehicle: true, fetched: 0, pressed: [] },
    toDo: ["The new two-wheeler's details"],
  },
  {
    name: 'Two Wheeler, a Bharat series number: the form left open with what to enter, nothing fetched',
    vehicle: { ...BIKE, quoteDetails: { registrationNumber: '22BH1234AA' } },
    run: { product: 'two-wheeler' },
    outcome: 'handed-over',
    expect: { fetched: 0, newVehicle: false, pressed: [] },
    toDo: ['Bharat registration number'],
  },
  {
    name: "PC Single Click Quote: Tata's wrong-class answer to Fetch Details is passed on",
    vehicle: CAR,
    run: { product: 'pc-single-click' },
    outcome: 'handed-over',
    step: 'Fetch Details',
    message: 'Invalid vehicle class',
    expect: { reg: 'UP19AB1234', fetched: 1, pressed: [] },
  },
  {
    name: 'PC Single Click Quote: with no message from Tata, the form is handed over',
    vehicle: { ...CAR, quoteDetails: { registrationNumber: 'MH12AB1234' } },
    run: { product: 'pc-single-click' },
    outcome: 'handed-over',
    message: 'Tata has looked the vehicle up',
    expect: { reg: 'MH12AB1234', fetched: 1, pressed: [] },
  },
  {
    name: 'PC Single Click Quote, a new car: refused before anything is touched',
    vehicle: { ...CAR, condition: 'new' },
    run: { product: 'pc-single-click' },
    outcome: 'refused',
    expect: { fetched: null },
  },
  {
    name: 'Private Car: the number in four boxes and Fetch Vehicle Details, then handed over',
    vehicle: { ...CAR, quoteDetails: { registrationNumber: 'MH 12 AB 1234' } },
    run: { product: 'private-car' },
    outcome: 'handed-over',
    message: 'Get IDV and Premium',
    expect: {
      reg: 'MH 12 AB 1234',
      fetched: 1,
      newVehicle: false,
      pressed: [],
      route: '/ipdsv2/motor/privatecar-fwplan/',
    },
    toDo: ['previous policy'],
  },
  {
    name: 'Private Car, a new car: "I don\'t have registration number", then handed over',
    vehicle: { ...CAR, condition: 'new', quoteDetails: {} },
    run: { product: 'private-car' },
    outcome: 'handed-over',
    message: 'New Business, Individual, Package',
    expect: {
      newVehicle: true,
      fetched: 0,
      pressed: [],
      plan: { business_type: 'New Business', customer_type: 'Individual', policy_plan: 'Package' },
    },
    toDo: ['press Proceed yourself', "The new car's details"],
  },
  {
    name: 'Private Car, a new car on liability cover: Standalone TP',
    vehicle: { ...CAR, condition: 'new', quoteDetails: { cover: 'liability' } },
    run: { product: 'private-car' },
    outcome: 'handed-over',
    expect: {
      pressed: [],
      plan: {
        business_type: 'New Business',
        customer_type: 'Individual',
        policy_plan: 'Standalone TP',
      },
    },
  },
  {
    name: 'Private Car with no registration number saved: the form left open for it',
    vehicle: { ...CAR, quoteDetails: {} },
    run: { product: 'private-car' },
    outcome: 'handed-over',
    expect: { fetched: 0, newVehicle: false },
    toDo: ['Registration number: enter it'],
  },
  {
    name: 'Standalone CPA: Plan Details opened and handed over, Proceed never pressed',
    vehicle: { ...BIKE, condition: 'new' },
    run: { product: 'sacpa' },
    outcome: 'handed-over',
    expect: { pressed: [] },
    message: 'only after the customer, nominee and vehicle pages',
    toDo: ['Tata shows no premium yet', 'creates a quote'],
  },
  {
    name: 'not signed in (the page shows no form): refused',
    vehicle: BIKE,
    run: { product: 'two-wheeler' },
    url: '/ipdsv2/login/',
    outcome: 'refused',
    message: 'not signed in',
  },
  {
    name: 'a two-wheeler on Private Car: refused before anything is touched',
    vehicle: BIKE,
    run: { product: 'private-car' },
    outcome: 'refused',
    expect: { fetched: null },
  },
];

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
app.whenReady().then(async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  installNavigationPolicy(createLogger([]));
  const urls = {
    'two-wheeler': `${origin}/ipdsv2/motor/twowheeler/#/twowheeler/createProposal`,
    'pc-single-click': `${origin}/ipdsv2/motor/privatecar/#/singlecarjourney`,
    'private-car': `${origin}/ipdsv2/customerdiary/#/customerDetails/existing`,
    sacpa: `${origin}/ipdsv2/motor/sacpa/#/motor-sacpa/plan-details/new`,
  };
  let failures = 0;
  for (const c of CASES) {
    const ses = session.fromPartition(`tata-${Math.random()}`);
    setSessionPolicy(ses, { navigate: (url) => url.startsWith(origin + '/'), popup: () => null });
    const win = new BrowserWindow({
      show: true,
      webPreferences: { session: ses, sandbox: true, contextIsolation: true },
    });
    await win.loadURL(`${origin}/ipdsv2/login/#/allapplication`);
    const result = await runTataMotorQuote({
      windows: () => [win],
      vehicle: c.vehicle,
      run: c.run,
      urls: c.url ? { [c.run.product]: origin + c.url } : urls,
    });
    const state = await win.webContents
      .executeJavaScript(READ)
      .catch((e) => ({ error: e.message }));
    win.destroy();
    const problems = [];
    if (result.outcome !== c.outcome)
      problems.push(`outcome ${result.outcome} at ${result.step}: ${result.message}`);
    if (c.step && result.step !== c.step) problems.push(`step ${result.step} (expected ${c.step})`);
    if (c.message && !result.message.includes(c.message))
      problems.push(`message "${result.message}" lacks "${c.message}"`);
    for (const t of c.toDo ?? [])
      if (!(result.toDo ?? []).some((x) => x.includes(t)))
        problems.push(`to do lacks "${t}": ${JSON.stringify(result.toDo)}`);
    for (const [k, v] of Object.entries(c.expect ?? {}))
      if (!same(state[k], v))
        problems.push(`${k}: ${JSON.stringify(state[k])} (expected ${JSON.stringify(v)})`);
    console.log(
      `${problems.length ? 'FAIL' : 'pass'}  Tata AIG motor: ${c.name}${problems.length ? `\n      ${problems.join('\n      ')}` : ''}`,
    );
    failures += problems.length ? 1 : 0;
  }
  console.log(`\n${CASES.length - failures} of ${CASES.length} Tata AIG motor checks passed`);
  server.close();
  app.exit(failures ? 1 : 0);
});
