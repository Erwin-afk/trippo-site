'use strict';
/*
 * Átlagfogyasztás kalkulátor (atlagfogyasztas-kalkulator.html): litres and km from a full-to-full fill
 * → l/100 km and fuel cost per km, then compared with the 60/1992. Korm. rendelet norm (LPG = petrol × 1,2).
 * Runs in the browser only.
 */
(() => {
  const $ = (id) => document.getElementById(id);
  if (!$('fc-form')) return;
  const grouped = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const comma = (n, d = 1) => String(Math.round(n * 10 ** d) / 10 ** d).replace('.', ',');

  /** "12,5", "12.5", "1 000" → number; null for anything else. */
  function parse(text) {
    const s = text.replace(/[\s  ]/g, '');
    if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) return Number(s.replace(/\./g, '').replace(',', '.'));
    if (/^\d+(,\d+)?$/.test(s)) return Number(s.replace(',', '.'));
    if (/^\d+\.\d+$/.test(s)) return Number(s);
    return null;
  }
  function field(id, max, hint) {
    const v = parse($(id).value);
    const ok = v !== null && v > 0 && v <= max;
    let note = $(id + '-error');
    if (!note) {
      note = document.createElement('small');
      note.id = id + '-error';
      note.className = 'calc-error';
      $(id).after(note);
      $(id).setAttribute('aria-describedby', note.id);
    }
    note.textContent = ok ? '' : hint;
    $(id).setAttribute('aria-invalid', String(!ok));
    return ok ? v : null;
  }
  const show = (id, text, ok) => ($(id).textContent = ok ? text : '–');

  const petrolNorm = (c) => (c <= 1000 ? 7.6 : c <= 1500 ? 8.6 : c <= 2000 ? 9.5 : c <= 3000 ? 11.4 : 13.3);
  const dieselNorm = (c) => (c <= 1500 ? 5.7 : c <= 2000 ? 6.7 : c <= 3000 ? 7.6 : 9.5);

  function paint() {
    const litres = field('fc-l', 2000, 'A tankolt liter, pl. 42 vagy 41,6.');
    const km = field('fc-km', 100000, 'A két teletankolás között megtett km, pl. 600.');
    const price = field('fc-price', 10000, 'A liter ára forintban, pl. 620.');
    const avg = litres !== null && km !== null ? (litres / km) * 100 : null;
    show('fc-avg', `${comma(avg)} l / 100 km`, avg !== null);
    show('fc-perkm', `${comma(avg !== null && price !== null ? (avg * price) / 100 : 0)} Ft/km`, avg !== null && price !== null);
    show('fc-cost', `${grouped(litres !== null && price !== null ? litres * price : 0)} Ft`, litres !== null && price !== null);

    const ccm = field('fn-ccm', 9999, 'A hengerűrtartalom a forgalmi engedélyben van, pl. 1598.');
    const fuel = $('fn-fuel').value;
    const norm = ccm === null ? null : fuel === 'diesel' ? dieselNorm(ccm) : fuel === 'lpg' ? Math.round(petrolNorm(ccm) * 12) / 10 : petrolNorm(ccm);
    show('fn-norm', `${comma(norm, 2)} l / 100 km`, norm !== null);
    show('fn-avg', `${comma(avg)} l / 100 km`, avg !== null);
    const ok = norm !== null && avg !== null;
    const diff = ok ? avg - norm : 0;
    $('fn-label').textContent = !ok ? 'Különbség' : diff <= 0 ? 'Ennyivel a norma alatt' : 'Ennyivel a norma felett';
    show('fn-diff', `${comma(Math.abs(diff))} l / 100 km (${Math.round((Math.abs(diff) / (norm || 1)) * 100)}%)`, ok);
  }

  for (const f of ['fc-form', 'fn-form']) {
    $(f).addEventListener('input', paint);
    $(f).addEventListener('submit', (e) => e.preventDefault());
  }
  paint();
})();
