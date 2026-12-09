// Local copies of Tata AIG's motor pages, built from the recording
// tata-aig-2026-12-09T06-12-17-809Z (structure only):
//   Two Wheeler (createProposal): special and Bharat registration checkboxes, the number in four
//     boxes (#enterRegistrationNumber1-4), Fetch vehicle details; a moment later the boxes lock,
//     a toast says "Vehicle data is fetched" (not a pop-up), and the vehicle shows (#engineNo and
//     the like, read-only), with Get IDV and Premium, which shows "Policy Premium: 1630";
//   Private Car (singlecarjourney): one box (#register_number) and Fetch Details; a number of
//     another class of vehicle (here, starting UP19) gets "Invalid vehicle class, please check
//     your registration no." as a toast;
//   Standalone CPA (plan-details/new): New Business chosen, the start date (read-only), "do you
//     hold a personal accident policy?" No chosen, and Proceed.
// window.__pressed lists the buttons pressed (other than the look-ups), to check none was.
const head = `<!doctype html><html><head><meta charset="utf-8"><title>Tata AIG</title>
<style>.hidden{display:none}.toast{position:fixed;top:0;right:0;border:1px solid #888;padding:6px}</style></head><body>
<script>window.__pressed = []; window.__fetched = 0;</script>`;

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
  '/ipdsv2/motor/sacpa/': sacpa,
};
