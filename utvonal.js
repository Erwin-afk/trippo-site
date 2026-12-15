'use strict';
/*
 * Route pages (km-penz-budapest-*.html, km-penz-utvonalak.html): every <b data-km data-car> shows the
 * tax-free allowance for that many km, worked out like the app (norm × NAV price, rounded, + 15 Ft/km).
 * The printed numbers use the December 2026 price; the latest NAV month replaces them when it loads.
 */
(() => {
  const cells = [...document.querySelectorAll('[data-km][data-car]')];
  if (!cells.length || !window.navPrices) return;
  const money = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
  window.navPrices.then((months) => {
    if (!months) return;
    const price = { p: window.navApplied(months[0], 'petrol'), d: window.navApplied(months[0], 'diesel') };
    for (const el of cells) {
      const km = Number(el.dataset.km);
      const [norm, fuel] = el.dataset.car.split(':');
      el.textContent = `${money(Math.floor((km * Number(norm) * price[fuel] * 100 + 50000) / 100000) + km * 15)} Ft`;
    }
    const label = `${months[0].month.slice(0, 4)}. ${window.navMonth(months[0].month, 'adjective')}`;
    for (const el of document.querySelectorAll('.nav-month')) el.textContent = label;
  });
})();
