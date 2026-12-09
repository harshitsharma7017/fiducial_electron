// Runs the Go Digit motor automation (bundled real code) against the local copy of Digit Plus's
// motor quick quote (digit-form.cjs): product type, Vehicle with Registration, Individual, Bharat
// series No, the registration number (the run's, else the one saved) and Search, the RTO city and
// pincode from Digit's lists, the previous policy's end date, claim and NCB, Get Quote, the verify
// question answered Yes, and the Final Premium read. A new vehicle: Brand new vehicle, the brand
// (make and model), fuel, variant, chassis and engine numbers and city, then the same. Checks that
// nothing past Get Quote (Proceed) and never No is pressed, that what the vehicle lacks is listed
// and everything else filled (Get Quote left to the advisor then), and that a number Digit does not
// know and a city it does not list hand the form over. Contacts no insurer: the page is served from
// 127.0.0.1. Exits 0 only if every check passes. Started by run.mjs digit
// (npm run test:nia -- digit).
const http = require('node:http');
const { app, BrowserWindow, session } = require('electron');
const FIXTURES = require('./digit-form.cjs');
const { installNavigationPolicy, createLogger, runDigitMotorQuote, setSessionPolicy } = require(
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
  const render = url.pathname === '/' ? FIXTURES['/'] : null;
  res.writeHead(render ? 200 : 404, { 'content-type': 'text/html; charset=utf-8' });
  res.end(render ? render() : 'not found');
});

const DETAILS = { rtoCity: 'PUNE - MAHARASHTRA', previousPolicyEnd: '2026-12-20' };
const CAR = {
  vehicleClass: 'private-car',
  condition: 'pre-owned',
  registrationDate: '2021-06-15',
  zone: 'A',
  idvRupees: 450000,
  claimLastYear: false,
  previousNcbPercent: 20,
  quoteDetails: DETAILS,
};
const BIKE = {
  ...CAR,
  vehicleClass: 'two-wheeler',
  previousNcbPercent: undefined,
  quoteDetails: { ...DETAILS, cover: 'liability' },
};
const RUN = { registrationNumber: 'MH12AB1234', pincode: '411001' };
const NEW_CAR = {
  ...CAR,
  condition: 'new',
  claimLastYear: undefined,
  previousNcbPercent: undefined,
  make: 'Maruti Suzuki',
  model: 'Swift',
  variant: 'VXI',
  fuelType: 'cng',
  chassisNumber: 'MA3TESTCHASSIS01',
  engineNumber: 'K12TESTENGINE',
  quoteDetails: { rtoCity: 'PUNE - MAHARASHTRA', registrationNumber: 'MH12' },
};
const { BASE } = FIXTURES;

const CASES = [
  {
    name: 'a car, comprehensive: city and pincode from the lists, NCB 20, the premium after Yes',
    mode: 'direct',
    vehicle: CAR,
    run: RUN,
    outcome: 'ready',
    premium: {
      label: 'Go Digit motor, MH12AB1234, IDV ₹21,300',
      amount: (BASE['4W'] - 200).toFixed(2),
    },
    expect: {
      product: '4W',
      registration: 'MH12AB1234',
      city: 'Pune',
      pincode: '411001',
      expiry: '2026-12-20',
      ncb: '20',
      verified: true,
      getQuote: 1,
    },
  },
  {
    name: 'a two-wheeler, third party, no pincode: Get Quote pressed again after Yes',
    mode: 'twice',
    vehicle: BIKE,
    run: { registrationNumber: 'MH12AB1234' },
    outcome: 'ready',
    premium: { label: 'Go Digit motor, MH12AB1234, IDV ₹21,300', amount: BASE['2WTP'].toFixed(2) },
    expect: { product: '2WTP', city: 'Pune', pincode: undefined, ncb: undefined, getQuote: 2 },
  },
  {
    name: 'the previous policy boxes shown only after Yes: filled then, and Get Quote again',
    mode: 'late',
    vehicle: CAR,
    run: RUN,
    outcome: 'ready',
    premium: {
      label: 'Go Digit motor, MH12AB1234, IDV ₹21,300',
      amount: (BASE['4W'] - 200).toFixed(2),
    },
    expect: { expiry: '2026-12-20', ncb: '20', getQuote: 2 },
  },
  {
    name: 'a number Digit does not know: the form handed over at Search',
    mode: 'direct',
    vehicle: CAR,
    run: { ...RUN, registrationNumber: 'ZZ01AB1234' },
    outcome: 'handed-over',
    message: 'stopped at "Search"',
    expect: { registration: 'ZZ01AB1234', getQuote: undefined },
  },
  {
    name: 'a city Digit does not list: listed, the rest filled, Get Quote left to the advisor',
    mode: 'direct',
    vehicle: { ...CAR, quoteDetails: { ...DETAILS, rtoCity: 'Atlantis' } },
    run: RUN,
    outcome: 'handed-over',
    toDo: ['City: Digit offers no city reading "Atlantis"'],
    expect: {
      city: undefined,
      pincode: '411001',
      expiry: '2026-12-20',
      ncb: '20',
      getQuote: undefined,
    },
  },
  {
    name: 'the number saved with the vehicle is searched when the run gives none',
    mode: 'direct',
    vehicle: { ...CAR, quoteDetails: { ...DETAILS, registrationNumber: 'MH14CD5678' } },
    run: {},
    outcome: 'ready',
    premium: {
      label: 'Go Digit motor, MH14CD5678, IDV ₹21,300',
      amount: (BASE['4W'] - 200).toFixed(2),
    },
    expect: { registration: 'MH14CD5678', city: 'Pune', getQuote: 1 },
  },
  {
    name: 'no RTO city or previous policy end saved: both listed, the rest filled',
    mode: 'direct',
    vehicle: { ...CAR, quoteDetails: { registrationNumber: 'MH12AB1234' } },
    run: {},
    outcome: 'handed-over',
    toDo: ['City: no RTO city is saved', 'Previous Policy Expiry Date: none is saved'],
    expect: {
      registration: 'MH12AB1234',
      searched: 1,
      ncb: '20',
      expiry: undefined,
      getQuote: undefined,
    },
  },
  {
    name: 'no previous policy end, boxes shown only after Yes: listed then, Get Quote not pressed again',
    mode: 'late',
    vehicle: { ...CAR, quoteDetails: { ...DETAILS, previousPolicyEnd: undefined } },
    run: RUN,
    outcome: 'handed-over',
    toDo: ['Previous Policy Expiry Date: none is saved'],
    expect: { city: 'Pune', verified: true, getQuote: 1 },
  },
  {
    name: 'no registration number at all: the product chosen, handed over at the number',
    mode: 'direct',
    vehicle: { ...CAR, quoteDetails: { rtoCity: 'Pune' } },
    run: {},
    outcome: 'handed-over',
    message: 'stopped at "Registration Number"',
    expect: { product: '4W', registration: undefined, searched: undefined },
  },
  {
    name: 'a Bharat series number: handed over before Search',
    mode: 'direct',
    vehicle: CAR,
    run: { registrationNumber: '22BH1234AB' },
    outcome: 'handed-over',
    message: 'Bharat series',
    expect: { product: '4W', searched: undefined },
  },
  {
    name: 'a new car with everything saved: the Brand new vehicle form filled, the premium read',
    mode: 'direct',
    vehicle: NEW_CAR,
    run: { pincode: '411001' },
    outcome: 'ready',
    premium: {
      label: 'Go Digit motor, Maruti Suzuki Swift, IDV ₹21,300',
      amount: BASE['4W'].toFixed(2),
    },
    expect: {
      product: '4W',
      policyType: 'N',
      registration: 'MH12',
      brand: 'Maruti Suzuki Swift',
      fuel: 'C',
      variant: 'VXI 1197',
      chassis: 'MA3TESTCHASSIS01',
      engine: 'K12TESTENGINE',
      city: 'Pune',
      pincode: '411001',
      searched: undefined,
      verified: true,
      getQuote: 1,
    },
  },
  {
    name: 'a new car without variant, chassis or engine: the brand and city filled, the rest listed',
    mode: 'direct',
    vehicle: {
      ...NEW_CAR,
      variant: undefined,
      chassisNumber: undefined,
      engineNumber: undefined,
      quoteDetails: { rtoCity: 'PUNE - MAHARASHTRA' },
    },
    run: {},
    outcome: 'handed-over',
    toDo: ['Vehicle Variant: no variant', 'Chassis Number: none', 'Engine Number: none'],
    expect: {
      policyType: 'N',
      registration: undefined,
      brand: 'Maruti Suzuki Swift',
      city: 'Pune',
      getQuote: undefined,
    },
  },
  {
    name: 'a new vehicle with no make saved: Brand new vehicle chosen, the brand listed',
    mode: 'direct',
    vehicle: { ...CAR, condition: 'new', quoteDetails: undefined },
    run: {},
    outcome: 'handed-over',
    toDo: ['Vehicle Brand: no make', 'City: no RTO city'],
    expect: { product: '4W', policyType: 'N', registration: undefined, searched: undefined },
  },
];

const REFUSED = [
  [
    'a goods carrier',
    { ...CAR, vehicleClass: 'goods-private' },
    RUN,
    'private cars and two-wheelers only',
  ],
];

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

async function newWindow(origin) {
  const ses = session.fromPartition(`digit-${Math.random()}`);
  setSessionPolicy(ses, { navigate: (url) => url.startsWith(origin + '/'), popup: () => null });
  return new BrowserWindow({
    show: true,
    webPreferences: { session: ses, sandbox: true, contextIsolation: true },
  });
}

app.whenReady().then(async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  installNavigationPolicy(createLogger([]));
  let failures = 0;
  for (const c of CASES) {
    const win = await newWindow(origin);
    await win.loadURL(`${origin}/?mode=${c.mode}#/home`);
    const result = await runDigitMotorQuote({
      windows: () => [win],
      vehicle: c.vehicle,
      run: c.run,
      motorUrl: `${origin}/?mode=${c.mode}#/motor-new`,
    });
    const state = await win.webContents
      .executeJavaScript(`JSON.parse(sessionStorage.getItem('fqf') || '{}')`)
      .catch((e) => ({ error: e.message }));
    const problems = [];
    if (result.outcome !== c.outcome)
      problems.push(
        `outcome ${result.outcome} at ${result.step}: ${result.message} ${JSON.stringify(result.problems)}`,
      );
    for (const t of c.toDo ?? [])
      if (!(result.toDo ?? []).some((d) => d.startsWith(t)))
        problems.push(`to do ${JSON.stringify(result.toDo)} lacks "${t}"`);
    if (c.message && !result.message.includes(c.message))
      problems.push(`message "${result.message}" lacks "${c.message}"`);
    if (c.premium && !same(result.premium, c.premium))
      problems.push(
        `premium ${JSON.stringify(result.premium)} (expected ${JSON.stringify(c.premium)})`,
      );
    if (c.premium && result.premium && Number(result.premium.amount) !== state.premium)
      problems.push(
        `premium ${result.premium.amount} is not what the page shows: ${state.premium}`,
      );
    for (const [k, v] of Object.entries(c.expect))
      if (!same(state[k], v))
        problems.push(`${k}: ${JSON.stringify(state[k])} (expected ${JSON.stringify(v)})`);
    if (state.proceeded) problems.push('Proceed (past the premium) was pressed');
    if (state.saidNo) problems.push('No was pressed on the verify question');
    win.destroy();
    failures += problems.length ? 1 : 0;
    console.log(
      `${problems.length ? 'FAIL' : 'pass'}  Go Digit: ${c.name}${problems.length ? `\n      ${problems.join('\n      ')}` : ''}`,
    );
  }
  for (const [name, vehicle, run, says] of REFUSED) {
    // No page at all: a refusal comes before any page is looked for.
    const result = await runDigitMotorQuote({ windows: () => [], vehicle, run });
    const ok = result.outcome === 'refused' && result.problems.join(' ').includes(says);
    failures += ok ? 0 : 1;
    console.log(
      `${ok ? 'pass' : 'FAIL'}  Go Digit refuses ${name}, before opening anything${ok ? '' : `\n      ${result.outcome}: ${result.message} ${JSON.stringify(result.problems)}`}`,
    );
  }
  server.close();
  console.log(failures ? `${failures} Go Digit check(s) failed` : 'all Go Digit checks passed');
  app.exit(failures ? 1 : 0);
});
