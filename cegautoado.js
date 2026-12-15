'use strict';
/*
 * Cégautóadó 2027 (cegautoado.html): the monthly amount from the 2027 table of the 2026. évi LXXX.
 * törvény (3. melléklet), by power and environmental class, times the months. Runs in the browser only.
 */
(() => {
  const $ = (id) => document.getElementById(id);
  if (!$('cad-form')) return;
  // Upper kW bound of each row → monthly Ft for the classes "0–4", "6–10", "5, 5N, 5P, 14–15".
  const TABLE = [
    [50, [39000, 20000, 17500]],
    [90, [51500, 25500, 20000]],
    [120, [77000, 51500, 25500]],
    [140, [116000, 87500, 58500]],
    [180, [131500, 99000, 66500]],
    [250, [172000, 129000, 86500]],
    [Infinity, [204500, 154000, 103000]],
  ];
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

  function show(month, quarter, period) {
    $('cad-month').textContent = month;
    $('cad-quarter').textContent = quarter;
    $('cad-total').textContent = period;
  }

  function paint() {
    const kwText = $('cad-kw').value.replace(/\s/g, '');
    const monthsText = $('cad-months').value.replace(/\s/g, '');
    const kw = /^\d{1,4}$/.test(kwText) ? Number(kwText) : null;
    const months = /^\d{1,2}$/.test(monthsText) ? Number(monthsText) : null;
    const kwOk = kw !== null && kw > 0 && kw < 2000;
    const monthsOk = months !== null && months >= 1 && months <= 12;
    error('cad-kw', kwOk ? '' : 'A teljesítmény kW-ban, a forgalmi engedélyből, pl. 110.');
    error('cad-months', monthsOk ? '' : 'Hány hónapig: 1 és 12 között.');
    $('cad-period').textContent = monthsOk ? `${months} hónapra` : 'A hónapokra';
    if (!kwOk || !monthsOk) return show('–', '–', '–');
    const cls = $('cad-class').value;
    if (cls === 'e') return show('0 Ft', '0 Ft', '0 Ft');
    const monthly = TABLE.find(([max]) => kw <= max)[1][Number(cls)];
    show(`${grouped(monthly)} Ft`, `${grouped(monthly * 3)} Ft`, `${grouped(monthly * months)} Ft`);
  }

  $('cad-form').addEventListener('input', paint);
  $('cad-form').addEventListener('change', paint);
  $('cad-form').addEventListener('submit', (e) => e.preventDefault());
  paint();
})();
