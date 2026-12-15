'use strict';
/*
 * "Mennyit ér az üzleti km-ed?" (mennyit-er-az-uzleti-km.html): the month's tax-free allowance for a
 * rendelvény (norm × NAV price + 15 Ft/km, rounded like the app), set against Trippo's price. The yearly
 * plan costs under 2 500 Ft a month at both the old and the new price, so that is the bound used.
 */
(() => {
  const $ = (id) => document.getElementById(id);
  if (!$('meg-form')) return;
  const PRICE = { p: 644, d: 723 }; // printed fallback: December 2026
  const RATE = 15;
  const TRIPPO_MONTH = 2500;
  const money = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

  function paint() {
    const text = $('meg-km').value.replace(/\s/g, '');
    const kms = /^\d{1,5}$/.test(text) ? Number(text) : null;
    const ok = kms !== null && kms >= 1 && kms <= 20000;
    $('meg-km').setAttribute('aria-invalid', String(!ok));
    if (!ok) {
      for (const id of ['meg-month', 'meg-year', 'meg-times', 'meg-share']) $(id).textContent = '–';
      return;
    }
    const [norm, fuel] = $('meg-car').value.split(':');
    const month = Math.floor((kms * Number(norm) * PRICE[fuel] * 100 + 50000) / 100000) + kms * RATE;
    $('meg-month').textContent = `${money(month)} Ft`;
    $('meg-year').textContent = `${money(month * 12)} Ft`;
    const times = Math.floor(month / TRIPPO_MONTH);
    $('meg-times').textContent = times >= 1 ? `több mint ${times}-szerese` : 'kevesebb nála';
    const share = Math.ceil((TRIPPO_MONTH / month) * 100);
    $('meg-share').textContent = share < 100 ? `kevesebb, mint ${share}%` : 'több, mint az egész';
  }

  $('meg-form').addEventListener('input', paint);
  $('meg-form').addEventListener('change', paint);
  $('meg-form').addEventListener('submit', (e) => e.preventDefault());
  paint();
  if (!window.navPrices) return;
  window.navPrices.then((months) => {
    if (!months) return;
    PRICE.p = window.navApplied(months[0], 'petrol');
    PRICE.d = window.navApplied(months[0], 'diesel');
    const label = $('meg-price-month');
    if (label) label.textContent = `${months[0].month.slice(0, 4)}. ${window.navMonth(months[0].month, 'adjective')}`;
    paint();
  });
})();
