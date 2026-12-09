// New India motor automation against its local copy, in Electron, on its own (kept apart from
// the United India checks in test/insurer-login-e2e). Contacts no insurer: every page is served
// from 127.0.0.1.
// Usage: npm run test:nia (motor), npm run test:nia -- health (health quote forms),
// npm run test:nia -- travel (overseas travel quote forms), npm run test:nia -- rural (rural forms),
// npm run test:nia -- marine (Marine Specific Voyage), npm run test:nia -- pa (Personal Accident),
// npm run test:nia -- fire (the nine fire forms), npm run test:nia -- niva (Niva Bupa's premium
// calculator, and the recorder on its Ionic controls), npm run test:nia -- alive (keeping portals
// signed in: the in-page agent), npm run test:nia -- pie (HDFC ERGO's PIE motor forms and MST),
// npm run test:nia -- icici (ICICI Lombard's NYSA motor quote), npm run test:nia -- bajaj (Bajaj
// Allianz's Personal Accident quote), npm run test:nia -- nysa (ICICI Lombard's NYSA health site:
// Elevate, International Travel, Student Medical Travel), npm run test:nia -- digit (Go Digit's
// Digit Plus motor quick quote), npm run test:nia -- tata (Tata AIG's motor pages)
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(resolve(HERE, '../..'), 'out/nia-motor-e2e');
await build({
  configFile: false,
  logLevel: 'warn',
  root: HERE,
  build: {
    outDir: OUT,
    emptyOutDir: true,
    minify: false,
    target: 'node22',
    ssr: join(HERE, 'entry.ts'),
    rollupOptions: {
      external: ['electron', /^node:/],
      output: { format: 'cjs', entryFileNames: 'agent.cjs' },
    },
  },
  ssr: { noExternal: true },
});
const electron = createRequire(import.meta.url)('electron');
const env = { ...process.env, FQF_LOGIN_E2E_BUNDLE: join(OUT, 'agent.cjs') };
delete env.ELECTRON_RUN_AS_NODE;
delete env.NODE_OPTIONS;
const harness =
  {
    health: 'health-harness.cjs',
    travel: 'travel-harness.cjs',
    rural: 'rural-harness.cjs',
    marine: 'marine-harness.cjs',
    pa: 'pa-harness.cjs',
    fire: 'fire-harness.cjs',
    niva: 'niva-harness.cjs',
    alive: 'alive-harness.cjs',
    pie: 'pie-harness.cjs',
    icici: 'icici-harness.cjs',
    digit: 'digit-harness.cjs',
    bajaj: 'bajaj-harness.cjs',
    nysa: 'nysa-harness.cjs',
    tabs: 'tabs-harness.cjs',
    tata: 'tata-harness.cjs',
  }[process.argv[2]] ?? 'harness.cjs';
const child = spawn(electron, [join(HERE, harness)], { env, stdio: 'inherit' });
child.on('exit', (code) => process.exit(code ?? 1));
