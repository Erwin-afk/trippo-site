'use strict';
/*
 * Gépjárműadó 2027 for a passenger car (gepjarmuado-2027.html): kW × the 2027 rate by age, as NAV's
 * "Belföldi gépjárműadó 2027. évre valorizált mértéke" table (2026.10.19.). Runs in the browser only.
 */
(() => {
  const $ = (id) => document.getElementById(id);
  if (!$('gja-form')) return;
  const YEAR = 2027;
  // Calendar years after the year of manufacture → Ft/kW.
  const rate = (age) => (age <= 3 ? 380 : age <= 7 ? 330 : age <= 11 ? 255 : age <= 15 ? 205 : 150);
  const grouped = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

  function error(id, text) {
    let note = $(id + '-error');
    if (!note) {
      note = document.createElement('small');
      note.id = id + '-error';
      note.className = 'calc-error';
      $(id).after(note);
      $(id).setAttribute('aria-describedby', note.id);
    }
    note.textContent = text;
    $(id).setAttribute('aria-invalid', String(!!text));
  }

  function paint() {
    const kwText = $('gja-kw').value.replace(/\s/g, '');
    const yearText = $('gja-year').value.replace(/\s/g, '');
    const kw = /^\d{1,4}$/.test(kwText) ? Number(kwText) : null;
    const year = /^\d{4}$/.test(yearText) ? Number(yearText) : null;
    const kwOk = kw !== null && kw > 0 && kw < 2000;
    const yearOk = year !== null && year >= 1900 && year <= YEAR;
    error('gja-kw', kwOk ? '' : 'A teljesítmény kW-ban, a forgalmi engedélyből, pl. 85.');
    error('gja-year', yearOk ? '' : `A gyártási év négy számjeggyel, legfeljebb ${YEAR}.`);
    if (!kwOk || !yearOk) {
      $('gja-rate').textContent = '–';
      $('gja-total').textContent = '–';
      return;
    }
    const r = rate(YEAR - year);
    $('gja-rate').textContent = `${r} Ft/kW`;
    $('gja-total').textContent = `${grouped(kw * r)} Ft`;
  }

  $('gja-form').addEventListener('input', paint);
  $('gja-form').addEventListener('submit', (e) => e.preventDefault());
  paint();
})();
