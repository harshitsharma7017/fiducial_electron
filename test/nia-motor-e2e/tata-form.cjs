// Local copies of Tata AIG's motor pages, built from the recording
// tata-aig-2026-12-09T06-12-17-809Z (structure only):
//   Two Wheeler (createProposal): special and Bharat registration checkboxes, the number in four
//     boxes (#enterRegistrationNumber1-4), Fetch vehicle details; a moment later the boxes lock,
//     a toast says "Vehicle data is fetched" (not a pop-up), and the vehicle shows (#engineNo and
//     the like, read-only), with Get IDV and Premium, which shows "Policy Premium: 1630";
//   PC Single Click Quote (singlecarjourney): one box (#register_number) and Fetch Details; a
//     number of another class of vehicle (here, starting UP19) gets "Invalid vehicle class, please
//     check your registration no." as a toast;
//   Private Car (fwplan): special and Bharat registration checkboxes, the number in four boxes
//     (#register_no1-4), Fetch Vehicle Details, and "I don't have registration number";
//   Standalone CPA (plan-details/new): New Business chosen, the start date (read-only), "do you
//     hold a personal accident policy?" No chosen, and Proceed.
// window.__pressed lists the buttons pressed (other than the look-ups), to check none was.
const head = `<!doctype html><html><head><meta charset="utf-8"><title>Tata AIG</title>
<style>.hidden{display:none}.toast{position:fixed;top:0;right:0;border:1px solid #888;padding:6px}</style></head><body>
<script>window.__pressed = []; window.__fetched = 0; window.__new = false;
  // The new-vehicle switch (Two Wheeler, Private Car): the form for a vehicle without a number.
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b && /^I don't have (a )?registration number$/.test(b.textContent.trim())) window.__new = true;
  });
</script>`;

const twoWheeler = () => `${head}
<h2>TWO WHEELER</h2>
<label><input type="checkbox" id="specialRegistrationNumber" formcontrolname="specialRegistrationNumber"> I have a special registration number</label>
<label><input type="checkbox" id="bharatRegistrationNumber" formcontrolname="bharatRegistrationNumber"> Bharat registration number</label>
<div><label for="enterRegistrationNumber1">Registration Number</label>
${[
  ['MH', 2],
  ['01', 2],
  ['ab', 3],
  ['1111', 4],
]
  .map(
    ([ph, n], i) =>
      `<input type="text" class="form-control text-uppercase" id="enterRegistrationNumber${i + 1}" formcontrolname="enterRegistrationNumber${i + 1}" placeholder="${ph}" maxlength="${n}">`,
  )
  .join('')}</div>
<button type="button">TW EDI Journey</button><button type="button">New Business with Registration Number</button>
<button type="button">I don't have a registration number</button>
<button type="submit" id="fetch" class="btn">Fetch vehicle details</button>
<div id="vehicle"></div>
<div id="toast" class="toast hidden" role="alert"></div>
<script>
  const $ = (s) => document.querySelector(s);
  $('#fetch').addEventListener('click', () => {
    window.__fetched += 1;
    window.__reg = [1, 2, 3, 4].map((i) => $('#enterRegistrationNumber' + i).value).join(' ');
    [1, 2, 3, 4].forEach((i) => { $('#enterRegistrationNumber' + i).disabled = true; });
    setTimeout(() => {
      $('#toast').textContent = 'Vehicle data is fetched';
      $('#toast').classList.remove('hidden');
      $('#vehicle').innerHTML =
        '<input type="text" id="from_date" formcontrolname="dateOfRegistration" placeholder="DD/MM/YYYY" readonly>' +
        '<input type="text" id="ccKW" readonly><input type="text" id="fuelType" readonly>' +
        '<input type="text" id="engineNo" formcontrolname="engineNo" readonly><input type="text" id="chassisNo" readonly>' +
        '<label>Previous Policy Dates and NCB</label><label><input type="radio" id="Y_havePastPolicy" name="p"> Yes</label><label><input type="radio" id="N_havePastPolicy" name="p"> No</label>' +
        '<button type="button" id="getIdv">Get IDV and Premium</button><div id="premium" class="hidden">IDV: <span>20580</span> Policy Premium: <span>1630</span></div>';
      $('#getIdv').addEventListener('click', () => { window.__pressed.push('Get IDV and Premium'); $('#premium').classList.remove('hidden'); });
    }, 1200);
  });
</script></body></html>`;

const privateCar = () => `${head}
<h3>QUOTE DETAILS</h3><h3>REGISTRATION DETAILS</h3>
<label><input type="checkbox" id="spl_reg_num" formcontrolname="specialRegistrationNumber"> Special Registration Number</label>
<input type="text" id="register_number" formcontrolname="register_number" class="sc-reg-input" placeholder="AB12CD3456">
<button type="button">I don't have registration number</button>
<button type="submit" id="fetch" class="btn primary-btn">Fetch Details</button>
<div id="toast" class="toast hidden"><span id="toastText"></span><button type="button">×</button></div>
<script>
  const $ = (s) => document.querySelector(s);
  $('#fetch').addEventListener('click', () => {
    window.__fetched += 1;
    window.__reg = $('#register_number').value;
    setTimeout(() => {
      if (window.__reg.startsWith('UP19')) {
        $('#toastText').textContent = 'Invalid vehicle class, please check your registration no.';
        $('#toast').classList.remove('hidden');
      }
    }, 900);
  });
</script></body></html>`;

const fwPlan = () => `${head}
<h3>PLAN DETAILS</h3>
<label><input type="checkbox" id="spl_reg_num" formcontrolname="specialRegistrationNumber"> Special Registration Number</label>
<label><input type="checkbox" id="bhrt_reg_num" formcontrolname="bharatRegistrationNumber"> Bharat Registration Number</label>
${[
  ['MH', 2],
  ['01', 3],
  ['AR', 3],
  ['8563', 4],
]
  .map(
    ([ph, n], i) =>
      `<input type="text" id="register_no${i + 1}" formcontrolname="register_no${i + 1}" placeholder="${ph}" maxlength="${n}">`,
  )
  .join('')}
<button type="button" id="noReg">I don't have registration number</button>
<button type="submit" id="fetch" class="btn">Fetch Vehicle Details</button>
<div id="newCar" class="hidden">
  <label><input type="radio" id="new_business" name="business_type" formcontrolname="business_type" value="New Business" required> New Business</label>
  <label><input type="radio" id="rollover" name="business_type" value="Roll Over" disabled> Roll Over</label>
  <label><input type="radio" id="used_vehicle" name="business_type" value="Used Vehicle" disabled> Used Vehicle</label>
  <label><input type="radio" id="individual" name="customer_type" value="Individual" required> Individual</label>
  <label><input type="radio" id="organization" name="customer_type" value="Organization"> Organization</label>
  <label><input type="radio" id="package" name="policy_plan" value="Package" required> Package</label>
  <label><input type="radio" id="standalone_tp" name="policy_plan" value="Standalone TP"> Standalone TP</label>
  <label><input type="radio" id="standalone_od" name="policy_plan" value="Standalone OD"> Standalone OD</label>
  <button type="button">I have registration number</button><button type="button" id="proceed">Proceed</button>
</div>
<script>
  const $ = (s) => document.querySelector(s);
  window.__plan = {};
  $('#fetch').addEventListener('click', () => {
    window.__fetched += 1;
    window.__reg = [1, 2, 3, 4].map((i) => $('#register_no' + i).value).join(' ');
  });
  // As Tata: the new-car Plan Details replace the registration boxes, a moment later.
  $('#noReg').addEventListener('click', () => setTimeout(() => {
    document.querySelectorAll('[id^=register_no], #fetch, #noReg').forEach((e) => e.classList.add('hidden'));
    $('#newCar').classList.remove('hidden');
  }, 600));
  document.querySelectorAll('#newCar input[type=radio]').forEach((i) =>
    i.addEventListener('change', () => { window.__plan[i.name] = i.value; }));
  $('#proceed').addEventListener('click', () => window.__pressed.push('Proceed'));
</script></body></html>`;

// Customer Details (customerdiary), where Private Car starts: customer type, names, Customer ID,
// Policy Number; Quick Quote skips the search and opens the plan page; Fetch searches.
const customerDetails = () => `${head}
<h3>CUSTOMER DETAILS</h3>
<label><input type="radio" id="individual" name="customerType" checked> Individual</label>
<label><input type="radio" id="Organization" name="customerType"> Organization</label>
<input type="text" id="firstName" placeholder="First Name"><input type="text" id="lastName" placeholder="Last Name">
<input type="text" id="custId" placeholder="Customer ID"><input type="text" id="policyNumber" placeholder="Policy Number">
<button type="button" id="quick">Quick Quote</button><button type="button" id="search">Fetch</button><button type="button">Clear</button>
<script>
  document.querySelector('#search').addEventListener('click', () => window.__pressed.push('Fetch (customer)'));
  document.querySelector('#quick').addEventListener('click', () => {
    location.href = '/ipdsv2/motor/privatecar-fwplan/#/fwplan';
  });
</script></body></html>`;

const sacpa = () => `${head}
<h3>PLAN DETAILS</h3>
<label><input type="radio" id="newBusiness" name="businessType" checked> New Business</label>
<label><input type="radio" id="rollOver" name="businessType"> Roll Over</label>
<input type="text" id="previousPolicyStartDate" formcontrolname="policyStartDate" placeholder="DD/MM/YYYY" readonly>
<label><input type="radio" id="yes" name="pa"> Yes</label><label><input type="radio" id="no" name="pa" checked> No</label>
<button type="button" id="proceed">Proceed</button>
<script>document.querySelector('#proceed').addEventListener('click', () => window.__pressed.push('Proceed'));</script>
</body></html>`;

module.exports = {
  '/ipdsv2/motor/twowheeler/': twoWheeler,
  '/ipdsv2/motor/privatecar/': privateCar,
  // Private Car's plan page (fwplan) shares the single-click page's address but for its #/route,
  // which never reaches a server: served apart here.
  '/ipdsv2/motor/privatecar-fwplan/': fwPlan,
  '/ipdsv2/customerdiary/': customerDetails,
  '/ipdsv2/motor/sacpa/': sacpa,
};
