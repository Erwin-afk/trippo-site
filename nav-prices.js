'use strict';
/*
 * NAV's monthly fuel prices. First from /nav-prices.json, a copy that scripts/nav-page-month.mjs writes
 * and the CDN serves, so page views never reach the database. Only if that copy doesn't have the current
 * month yet (the first days of a month, before the site is republished) does the page read the live table
 * the app uses (filled daily from nav.gov.hu). Pages keep their printed numbers as a fallback.
 * window.navPrices resolves to months newest first, { month: '2026-11', petrol, diesel, lpg,
 * petrolProtected?, dieselProtected? }, or to null when both reads fail.
 */
const NAV_LIVE_URL = 'https://rudnmzhfgnynlmjdrwoy.supabase.co/rest/v1/nav_fuel_prices?select=month,fuel,price_huf_per_l,protected_price_huf_per_l&order=month.desc';
const navMonths = (rows) => {
  if (!Array.isArray(rows)) return null;
  const byMonth = new Map();
  for (const r of rows) {
    const month = r.month.slice(0, 7);
    const row = byMonth.get(month) || { month };
    row[r.fuel] = Number(r.price_huf_per_l);
    if (r.protected_price_huf_per_l != null) row[r.fuel + 'Protected'] = Number(r.protected_price_huf_per_l);
    byMonth.set(month, row);
  }
  const months = [...byMonth.values()].filter((m) => m.petrol && m.diesel).sort((a, b) => b.month.localeCompare(a.month));
  return months.length ? months : null;
};
const navThisMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
const navLive = () =>
  fetch(NAV_LIVE_URL, { headers: { apikey: 'sb_publishable_Tyxe0cP-kh_mCvH5oCEcsw_qDRYTL8X' } })
    .then((r) => (r.ok ? r.json() : null))
    .then(navMonths);
window.navPrices = fetch('/nav-prices.json')
  .then((r) => (r.ok ? r.json() : null))
  .then(navMonths)
  .catch(() => null)
  .then((copy) => (copy && copy[0].month >= navThisMonth() ? copy : navLive().then((live) => live || copy)))
  .catch(() => null);

/** The price an allowance uses: the protected one where NAV published it. */
window.navApplied = (m, fuel) => (m[fuel + 'Protected'] != null ? m[fuel + 'Protected'] : m[fuel]);

const NAV_MONTH = {
  name: ['január', 'február', 'március', 'április', 'május', 'június', 'július', 'augusztus', 'szeptember', 'október', 'november', 'december'],
  // "novemberi árral"
  adjective: ['januári', 'februári', 'márciusi', 'áprilisi', 'májusi', 'júniusi', 'júliusi', 'augusztusi', 'szeptemberi', 'októberi', 'novemberi', 'decemberi'],
  // "2026 novemberében"
  inside: ['januárjában', 'februárjában', 'márciusában', 'áprilisában', 'májusában', 'júniusában', 'júliusában', 'augusztusában', 'szeptemberében', 'októberében', 'novemberében', 'decemberében'],
};
window.navMonth = (month, form) => NAV_MONTH[form][Number(month.slice(5)) - 1];
