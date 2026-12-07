'use strict';
/*
 * Útiköltség kalkulátor (utikoltseg-kalkulator.html). Everything stays in the browser.
 * 1. What the trip costs: km × own consumption × price, plus tolls and parking, split by people.
 * 2. What may be paid tax-free for a business trip with the own car (kiküldetési rendelvény):
 *    norm of 60/1992. (IV. 1.) Korm. rendelet × NAV price + 15 Ft/km (Szja tv. 3. sz. melléklet II. 6. a)).
 *    LPG = petrol norm × 1,2; plug-in hybrid = 70% of its engine's norm; electric = 3 l/100 km of 95 petrol.
 * 3. Commuting: up to 30 Ft/km tax-free, 18 Ft/km where the employer must pay (39/2010. Korm. rendelet 4. §).
 */
(() => {
  const $ = (id) => document.getElementById(id);
  if (!$('trip-form')) return;

  // NAV price per litre, newest first: month, petrol, diesel (protected where one applied), LPG.
  // Printed fallback; the live list from nav-prices.js replaces it.
  let PRICES = [['2026-12', 644, 723, 387]];
  const MONTHS = ['január', 'február', 'március', 'április', 'május', 'június', 'július', 'augusztus', 'szeptember', 'október', 'november', 'december'];
  const grouped = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const huf = (n) => grouped(n) + ' Ft';
  const comma = (n, d = 2) => String(Math.round(n * 10 ** d) / 10 ** d).replace('.', ',');

  /** "12,5", "12.5", "1 000" or "1.000" → number; empty → 0; anything else → null. */
  function parse(text) {
    const s = text.replace(/[\s  ]/g, '');
    if (!s) return 0;
    if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) return Number(s.replace(/\./g, '').replace(',', '.'));
    if (/^\d+(,\d+)?$/.test(s)) return Number(s.replace(',', '.'));
    if (/^\d+\.\d+$/.test(s)) return Number(s);
    return null;
  }
  function number(id, { min = 0, max = Infinity, required = false, hint }) {
    const input = $(id);
    const value = parse(input.value);
    const bad = value === null || value < min || value > max || (required && !value) ? hint : '';
    let note = $(id + '-error');
    if (bad && !note) {
      note = document.createElement('small');
      note.id = id + '-error';
      note.className = 'calc-error';
      input.after(note);
      input.setAttribute('aria-describedby', note.id);
    }
    if (note) note.textContent = bad;
    input.setAttribute('aria-invalid', String(!!bad));
    return bad ? null : value;
  }
  const show = (id, text, ok) => ($(id).textContent = ok ? text : '–');

  // Trips are priced by the month they happen in: this month's price, or the newest before it.
  const priceRow = () => {
    const d = new Date();
    const now = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    return PRICES.find(([m]) => m <= now) || PRICES[PRICES.length - 1];
  };
  const monthName = (m) => `${m.slice(0, 4)}. ${MONTHS[Number(m.slice(5)) - 1]}`;
  const COLUMN = { petrol: 1, diesel: 2, lpg: 3 };

  /** Total km of the trip, or null. Whole km, as a log counts them. */
  function distance() {
    const oneWay = number('trip-km', { max: 20_000, required: true, hint: 'Írd be a távolságot km-ben, pl. 120 vagy 12,5.' });
    if (oneWay === null) return null;
    return Math.round(oneWay * ($('trip-return').checked ? 2 : 1));
  }

  // 1. What the trip costs.
  let pricedFuel = null; // the fuel whose NAV price is in the price field, while the user hasn't typed over it
  function setDefaultPrice() {
    const fuel = $('trip-fuel').value;
    const electric = fuel === 'electric';
    $('trip-cons-unit').textContent = electric ? 'kWh / 100 km' : 'l / 100 km';
    $('trip-price-unit').textContent = electric ? 'Ft / kWh' : 'Ft / l';
    const row = priceRow();
    if (electric) {
      $('trip-price').value = '';
      $('trip-price-note').textContent = 'Írd be, mennyiért töltesz: otthon a villanyszámládon, töltőn az árlistán látod.';
      pricedFuel = null;
    } else if (row[COLUMN[fuel]] == null) {
      $('trip-price').value = '';
      $('trip-price-note').textContent = 'Írd be, mennyiért tankolsz.';
      pricedFuel = null;
    } else {
      $('trip-price').value = String(row[COLUMN[fuel]]);
      $('trip-price-note').textContent = `A NAV ${monthName(row[0])}i ára. Átírhatod arra, amit a kúton látsz.`;
      pricedFuel = fuel;
    }
    $('trip-cons').value = { petrol: '7', diesel: '6', lpg: '9', electric: '17' }[fuel];
  }

  function paintTrip() {
    const km = distance();
    const fuel = $('trip-fuel').value;
    const cons = number('trip-cons', { min: 0.1, max: 100, required: true, hint: 'Az autó fogyasztása 100 km-en, pl. 6,5.' });
    // An empty electricity price is not an error yet: there is no default to show, so wait quietly.
    const waiting = fuel === 'electric' && !$('trip-price').value.trim();
    const price = waiting ? null : number('trip-price', { max: 10_000, required: true, hint: fuel === 'electric' ? 'Az áram ára Ft/kWh-ban, pl. 120.' : 'Az üzemanyag ára Ft/literben, pl. 620.' });
    if (waiting && $('trip-price-error')) $('trip-price-error').textContent = '';
    $('trip-price').setAttribute('aria-invalid', String(!waiting && price === null));
    $('trip-fuelcost-label').textContent = fuel === 'electric' ? 'Töltés ára' : 'Üzemanyag ára';
    $('trip-amount-label').textContent = fuel === 'electric' ? 'Áram' : 'Üzemanyag';
    const extra = number('trip-extra', { max: 10_000_000, hint: 'Egy nem negatív összeg, pl. 5000.' });
    const people = number('trip-people', { min: 1, max: 9, required: true, hint: '1 és 9 közötti szám.' });
    const okFuel = km !== null && cons !== null && price !== null;
    const amount = okFuel ? (km * cons) / 100 : 0;
    const fuelCost = okFuel ? Math.round(amount * price) : 0;
    const ok = okFuel && extra !== null;
    const total = fuelCost + (extra || 0);
    show('trip-dist', `${grouped(km)} km`, km !== null);
    show('trip-amount', `${comma(amount, 1)} ${fuel === 'electric' ? 'kWh' : 'liter'}`, okFuel);
    show('trip-fuelcost', huf(fuelCost), okFuel);
    show('trip-total', huf(total), ok);
    show('trip-each', huf(total / Math.round(people || 1)), ok && people !== null);
    $('trip-each-row').hidden = !(people > 1);
    paintBusiness(km);
    paintCommute(km);
  }

  // 2. Business trip with the own car: what is tax-free.
  const petrolNorm = (c) => (c <= 1000 ? 7.6 : c <= 1500 ? 8.6 : c <= 2000 ? 9.5 : c <= 3000 ? 11.4 : 13.3);
  const dieselNorm = (c) => (c <= 1500 ? 5.7 : c <= 2000 ? 6.7 : c <= 3000 ? 7.6 : 9.5);
  function paintBusiness(km) {
    const kind = $('biz-fuel').value;
    const electric = kind === 'electric';
    $('biz-ccm').disabled = electric;
    const ccm = electric ? 1 : number('biz-ccm', { min: 1, max: 9999, required: true, hint: 'A hengerűrtartalom a forgalmi engedélyben van, pl. 1498.' });
    const row = priceRow();
    const rules = {
      petrol: () => [petrolNorm(ccm), row[1], 'benzin'],
      diesel: () => [dieselNorm(ccm), row[2], 'dízel'],
      lpg: () => [Math.round(petrolNorm(ccm) * 12) / 10, row[3], 'LPG'],
      plugin_petrol: () => [petrolNorm(ccm) * 0.7, row[1], 'benzin'],
      plugin_diesel: () => [dieselNorm(ccm) * 0.7, row[2], 'dízel'],
      electric: () => [3, row[1], '95-ös benzin'],
    };
    const ok = km !== null && ccm !== null;
    const [norm, price, fuelName] = ccm === null ? [0, 0, ''] : rules[kind]();
    const fuelCost = ok ? Math.round((km * norm * price) / 100) : 0;
    const flat = ok ? km * 15 : 0;
    show('biz-norm', `${comma(norm)} l / 100 km`, ccm !== null);
    $('biz-price').textContent = `${price || row[1]} Ft/l (${fuelName || 'benzin'}, ${monthName(row[0])})`;
    show('biz-fuelcost', huf(fuelCost), ok);
    show('biz-flat', huf(flat), ok);
    show('biz-total', huf(fuelCost + flat), ok);
    if ($('peek-amount') && ok) $('peek-amount').textContent = huf(fuelCost + flat);
  }

  // 3. Commuting.
  function paintCommute(km) {
    const ok = km !== null;
    show('com-max', huf((km || 0) * 30), ok);
    show('com-min', huf((km || 0) * 18), ok);
  }

  $('trip-fuel').addEventListener('change', () => {
    setDefaultPrice();
    paintTrip();
  });
  $('trip-price').addEventListener('input', () => (pricedFuel = null));
  $('trip-form').addEventListener('input', paintTrip);
  $('biz-form').addEventListener('input', paintTrip);
  document.querySelectorAll('.calc-form').forEach((f) => f.addEventListener('submit', (e) => e.preventDefault()));
  setDefaultPrice();
  paintTrip();

  if (window.navPrices) {
    window.navPrices.then((months) => {
      if (!months) return;
      PRICES = months.map((m) => [m.month, window.navApplied(m, 'petrol'), window.navApplied(m, 'diesel'), m.lpg]);
      // Only replace the price field if it still shows the printed NAV price.
      if (pricedFuel && pricedFuel === $('trip-fuel').value) {
        const keepCons = $('trip-cons').value;
        setDefaultPrice();
        $('trip-cons').value = keepCons;
      }
      paintTrip();
    });
  }
})();
