// A local copy of Go Digit's motor quick quote (Digit Plus, #/motor-new), as recorded on
// 1 December 2026 (go-digit-2026-12-01T11-44-49-600Z): the same ids, names and values (Digit's own
// "vehilce_type" spelling), Angular Material's radios, autocomplete lists and mat-select drawn in
// a .cdk-overlay-container, the "Please verify … Do you want to proceed?" question
// (app-quick-quote-verification, Yes / No) and "Final Premium ₹ 2251.20" (#breakdown_amount).
// Behaviour is chosen by the query: ?mode=direct (the premium shows after Yes), twice (Get Quote is
// pressed again after Yes), late (the previous policy boxes appear only after Yes). What the page
// was given is kept in sessionStorage 'fqf' for the harness. Contacts nothing.
const BASE = { '2W': 1750.4, '2WTP': 1366.0, '4W': 2251.2, '4WTP': 3416.0 };

function page() {
  return `<!doctype html><html><head><meta charset="utf-8"><title>Digit Insurance</title>
<style>
  body { font: 14px sans-serif; margin: 16px; }
  .hidden { display: none !important; }
  label { margin-right: 12px; }
  input, select, mat-select { display: inline-block; min-width: 120px; min-height: 20px; margin: 4px; }
  mat-select { border: 1px solid #999; padding: 2px 6px; cursor: pointer; }
  .cdk-overlay-container { position: fixed; top: 40px; right: 16px; background: #fff; border: 1px solid #ccc; }
  mat-option { display: block; padding: 4px 8px; cursor: pointer; }
  app-quick-quote-verification { display: block; border: 2px solid orange; padding: 8px; }
</style></head>
<body>
<div id="home"><fieldset><span><div><a class="forPinnedaTag" href="#/motor-new">Motor Insurance</a></div></span></fieldset></div>
<app-root id="motor" class="hidden"><app-motorinsurance-new><form onsubmit="return false">
  <select id="vehilce_type" name="vehilce_type">
    <option value="2W">Two Wheeler Comprehensive</option><option value="2WOD">Two Wheeler Saod</option>
    <option value="2WTP">Two Wheeler Third Party</option><option value="4W">Four Wheeler Comprehensive</option>
    <option value="4WOD">Four Wheeler Saod</option><option value="4WTP">Four Wheeler Third Party</option>
  </select>
  <div id="policyDetails">
    ${radio('policyType', 'O', 'Vehicle with Registration', true)}
    ${radio('policyType', 'N', 'Brand new vehicle')}
    ${radio('policyType', 'R', 'Renewal')}
    ${radio('ownershipType', 'NATURALPERSON', 'Individual', true)}
    ${radio('ownershipType', 'LEGALPERSON', 'Corporate')}
    ${radio('isBharatRegistrationNumber', 'true', 'Yes')}
    ${radio('isBharatRegistrationNumber', 'false', 'No', true)}
    <div id="withRegistration">
      <input type="text" id="registrationNumber" name="registrationNumber">
      <button type="submit" name="Search" class="regSubmit">Search</button>
    </div>
    <input type="text" id="vehicleBrand" name="vehicleBrand">
  </div>
  <div id="place" class="hidden">
    <input type="text" id="city" name="city" role="combobox" aria-owns="cityList">
    <input type="number" id="pincode" name="pincode" role="combobox" aria-owns="pinList">
  </div>
  <div id="previous" class="hidden">
    <input type="date" id="policyExpiryDate" name="policyExpiryDate">
    ${radio('claimLastYear', 'true', 'Yes')}
    ${radio('claimLastYear', 'false', 'No', true)}
    <mat-select id="ncb" role="combobox"><div class="mat-mdc-select-trigger"><span class="mat-mdc-select-value-text">0</span></div></mat-select>
  </div>
</form>
<app-quick-quote-verification class="hidden"><div><div>Please verify Vehicle Registration Number,Vehicle Brand And Vehicle Variant. Do you want to proceed?.</div>
  <div><div><button class="common_btn floatRight" id="yes">Yes</button></div><div><button id="no">No</button></div></div></div></app-quick-quote-verification>
<div id="quote" class="hidden">
  <app-idv-section><div><div><input type="number" value="21300"></div></div></app-idv-section>
  <div id="breakdown_amount"><p>Final Premium</p><p id="amount"></p></div>
  <button id="proceed">Proceed</button>
</div>
<app-footer><div id="message"></div><div><div><div><button type="submit" class="footer_btn" id="getQuote">Get Quote</button></div></div></div></app-footer>
</app-motorinsurance-new></app-root>
<div class="cdk-overlay-container"><div role="listbox" id="cityList"></div><div role="listbox" id="pinList"></div><div id="ncbPanel" role="listbox" class="mat-mdc-select-panel hidden"></div></div>
<script>
  const params = new URLSearchParams(location.search);
  const mode = params.get('mode') || 'direct';
  const state = {};
  const save = () => sessionStorage.setItem('fqf', JSON.stringify(state));
  save();
  const $ = (s) => document.querySelector(s);
  const show = (s, on) => $(s).classList.toggle('hidden', !on);
  const route = () => {
    const motor = location.hash === '#/motor-new';
    show('#home', !motor);
    // Digit's single-page app draws the form a little after the address changes.
    setTimeout(() => show('#motor', motor), 600);
  };
  addEventListener('hashchange', route);
  route();
  const checked = (name) => document.querySelector('input[name="' + name + '"]:checked')?.value;
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'vehilce_type') state.product = t.value;
    if (t.type === 'radio') state[t.name] = t.value;
    if (t.id === 'policyExpiryDate') state.expiry = t.value;
    save();
  });
  document.addEventListener('input', (e) => {
    if (e.target.id === 'registrationNumber') state.registration = e.target.value;
    if (e.target.id === 'policyExpiryDate') state.expiry = e.target.value;
    save();
  });
  $('button[name="Search"]').addEventListener('click', () => {
    state.searched = (state.searched || 0) + 1;
    save();
    const reg = $('#registrationNumber').value;
    if (reg.startsWith('ZZ')) { $('#message').textContent = 'Vehicle details not found'; return; }
    setTimeout(() => {
      $('#vehicleBrand').value = 'MARUTI SUZUKI';
      show('#place', true);
      if (mode !== 'late') show('#previous', true);
    }, 700);
  });
  // Angular Material autocomplete: the list it owns, drawn as the box is typed in.
  const suggest = (box, list, all, key) => {
    const draw = () => {
      const typed = box.value.toLowerCase();
      list.innerHTML = '';
      for (const item of all.filter((c) => c.toLowerCase().startsWith(typed))) {
        const o = document.createElement('mat-option');
        o.setAttribute('role', 'option');
        o.textContent = item;
        o.addEventListener('click', () => { box.value = item; state[key] = item; save(); list.innerHTML = ''; });
        list.appendChild(o);
      }
    };
    box.addEventListener('input', draw);
    box.addEventListener('keydown', draw);
  };
  suggest($('#city'), $('#cityList'), ['Pune', 'Pune Rural', 'Mumbai', 'Shamli'], 'city');
  suggest($('#pincode'), $('#pinList'), ['411001', '411002'], 'pincode');
  // Angular Material mat-select: its panel in the overlay while open.
  const ncb = $('#ncb');
  ncb.addEventListener('click', () => {
    const panel = $('#ncbPanel');
    panel.innerHTML = '';
    for (const v of ['0', '20', '25', '35', '45', '50']) {
      const o = document.createElement('mat-option');
      o.setAttribute('role', 'option');
      o.textContent = v;
      o.addEventListener('click', (e) => {
        e.stopPropagation();
        ncb.querySelector('.mat-mdc-select-value-text').textContent = v;
        state.ncb = v; save();
        panel.classList.add('hidden'); ncb.removeAttribute('aria-controls');
      });
      panel.appendChild(o);
    }
    panel.classList.remove('hidden');
    ncb.setAttribute('aria-controls', 'ncbPanel');
  });
  const quote = () => {
    const expiry = $('#policyExpiryDate').value;
    if (!expiry) { $('#message').textContent = 'Please enter policy expiry date'; return; }
    const n = Number(ncb.innerText.trim()) || 0;
    const amount = (BASE[state.product || '2W'] - n * 10).toFixed(2);
    state.premium = Number(amount); save();
    $('#amount').textContent = '₹ ' + amount;
    show('#quote', true);
  };
  $('#getQuote').addEventListener('click', () => {
    state.getQuote = (state.getQuote || 0) + 1; save();
    if (!state.verified) { show('app-quick-quote-verification', true); return; }
    quote();
  });
  $('#yes').addEventListener('click', () => {
    state.verified = true; save();
    show('app-quick-quote-verification', false);
    if (mode === 'late') { show('#previous', true); $('#message').textContent = 'Please enter policy expiry date'; return; }
    if (mode === 'direct') quote();
  });
  $('#no').addEventListener('click', () => { state.saidNo = true; save(); });
  $('#proceed').addEventListener('click', () => { state.proceeded = true; save(); });
  const BASE = ${JSON.stringify(BASE)};
</script></body></html>`;
}

function radio(name, value, label, checked = false) {
  const id = `r-${name}-${value}`;
  return `<mat-radio-button><div class="mdc-form-field"><div class="mdc-radio"><input type="radio" class="mdc-radio__native-control" id="${id}" name="${name}" value="${value}"${checked ? ' checked' : ''}></div><label for="${id}">${label}</label></div></mat-radio-button>`;
}

module.exports = { '/': page, BASE };
