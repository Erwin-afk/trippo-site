/*
 * Könyvelői portál. Routes live in the URL's #fragment, so nothing secret reaches a server log:
 *   #<64 hex>   a client's link (read-only; a logged-in accountant can add it to their clients)
 *   (empty)     login, or the client list
 *   #c/<id>     one client
 *   #meghivo    the accountant's invite: link, QR code and code for clients, office name, on/off
 *   #demo…      the same screens with made-up data, no login
 * Everything from the server goes through esc(): this page holds a login, and trip purposes,
 * partners and names are typed by clients.
 */
import { formatInviteCode, inviteUrl } from './invite-code.js';
import { setupLogin } from './otp.js';
import { toQR } from './vendor/toqr-0.1.1.js';
import { XLSX_MIME, clientsWorkbook, isShareLog, monthWorkbook, payableOf, yearWorkbook } from './workbook.js';

const BASE = 'https://rudnmzhfgnynlmjdrwoy.supabase.co';
const ANON = 'sb_publishable_Tyxe0cP-kh_mCvH5oCEcsw_qDRYTL8X';
const FN = BASE + '/functions/v1/accountant';

// detectSessionInUrl off: the #fragment here is ours (a client's link), not an auth redirect.
const sb = window.supabase.createClient(BASE, ANON, { auth: { detectSessionInUrl: false, persistSession: true, storageKey: 'trippo-accountant-auth' } });

const app = document.getElementById('app');
const who = document.getElementById('who');

/** Up to five clients' initials, overlapping; they spread on hover (style.css .avatars). */
const avatars = (list) => {
  const names = list.map((c) => (c.name || '').trim()).filter(Boolean);
  if (!names.length) return '';
  const init = (n) => n.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  const shown = names.slice(0, 5).map((n) => `<span title="${esc(n)}">${esc(init(n))}</span>`).join('');
  const more = names.length > 5 ? `<span>+${names.length - 5}</span>` : '';
  return `<span class="avatars" tabindex="0" aria-label="${esc(names.slice(0, 5).join(', '))}${names.length > 5 ? ` és még ${names.length - 5}` : ''}">${shown}${more}</span>`;
};
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** Line icons in SVG (no emoji or symbol characters). */
const ICON_CHECK = '<svg class="ico" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
// Grouped by hand: hu-HU leaves four-digit numbers ungrouped, so 1500 would sit next to 73 518.
const grouped = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
const huf = (n) => (n == null ? '–' : grouped(n) + ' Ft');
const km = (n) => grouped(n ?? 0) + ' km';
const monthName = (m) => new Date(m.slice(0, 7) + '-01T00:00:00').toLocaleDateString('hu-HU', { year: 'numeric', month: 'long' });
const monthShort = (m) => new Date(m.slice(0, 7) + '-01T00:00:00').toLocaleDateString('hu-HU', { month: 'long' });
const show = (html) => {
  app.innerHTML = html;
  window.scrollTo(0, 0);
};
const on = (selector, event, fn) => document.querySelector(selector)?.addEventListener(event, fn);

/** The month accountants wait for: the last full calendar month. */
function lastFullMonth() {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

async function session() {
  const { data } = await sb.auth.getSession();
  return data.session;
}

/** Throws the server's error word ('claimed', 'revoked', …) so screens can explain it. */
async function call(body, auth = true) {
  const headers = { 'Content-Type': 'application/json' };
  const s = auth ? await session() : null;
  if (s) headers.Authorization = 'Bearer ' + s.access_token;
  const res = await fetch(FN, { method: 'POST', headers, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || 'network');
  return json;
}

/* ---------- Export ---------- */

function download(name, bytes) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([bytes], { type: XLSX_MIME }));
  a.download = name + '.xlsx';
  a.click();
  URL.revokeObjectURL(a.href);
}

/* ---------- Months ---------- */

const comma = (n) => String(n ?? '–').replace('.', ',');
const odo = (n) => (n == null ? '–' : km(n));

function monthCard(c, i) {
  const s = c.snapshot || {};
  const people = s.people || {};
  const o = s.odometer || {};
  const money = [
    [`Üzemanyag (${esc(km(s.business_km))} × ${esc(comma(s.norm_l_per_100km))} l/100 km × ${esc(s.price_label)})`, s.fuel_cost_huf],
    ...(s.usage === 'borrowed' ? [] : [[`Normaköltség (${esc(km(s.business_km))} × ${esc(s.general_norm_huf_per_km)} Ft)`, s.amortization_huf]]),
    ...(s.per_diem ? [[`Napidíj, adóköteles (${esc(s.per_diem.days.length)} nap × ${esc(huf(s.per_diem.hufPerDay))})`, s.per_diem.totalHuf]] : []),
    ...((s.expenses || []).length ? [[`Számla alapján (${esc(s.expenses.length)} tétel)`, s.expenses_huf]] : []),
  ];
  return `<div class="card month" data-month="${i}">
    <button class="month-head" aria-expanded="false">
      <span><b>${esc(monthName(c.month))}</b><span class="sub">${esc(c.vehicles?.plate)}${s.usage === 'borrowed' ? ' (nem saját)' : ''} · ${esc(people.driverName)} · ${km(s.business_km)} üzleti</span></span>
      <span class="amount">${isShareLog(s) ? esc(comma(s.business_share_pct)) + ' % üzleti' : huf(payableOf(s))}</span>
    </button>
    <div class="details">
      <div class="facts">
        <div><span>Kiküldött</span><b>${esc(people.driverName || '–')}</b></div>
        <div><span>Kiküldő</span><b>${esc(people.employerName || '–')}</b></div>
        <div><span>Gépkocsi</span><b>${esc(c.vehicles?.plate)}${c.vehicles?.make_model ? ' · ' + esc(c.vehicles.make_model) : ''}</b></div>
        <div><span>Km-óra a hónapban</span><b>${odo(c.start_odometer)} → ${odo(c.end_odometer)}</b></div>
        <div><span>Km-óra január 1-jén</span><b>${odo(o.yearStart)}</b></div>
        <div><span>Magán / munkába járás</span><b>${km(s.personal_km)} / ${km(s.commute_km)}</b></div>
      </div>
      ${
        isShareLog(s)
          ? `<table class="calc"><tbody>
              <tr><td>Üzleti km</td><td class="num">${km(s.business_km)}</td></tr>
              <tr class="sum"><td>Üzleti arány (${s.usage === 'van' ? 'kisteherautó' : 'céges autó'})</td><td class="num">${esc(comma(s.business_share_pct))} %</td></tr>
            </tbody></table>`
          : `<table class="calc"><tbody>
              ${money.map(([label, value]) => `<tr><td>${label}</td><td class="num">${huf(value)}</td></tr>`).join('')}
              <tr class="sum"><td>Kifizetendő összesen</td><td class="num">${huf(payableOf(s))}</td></tr>
            </tbody></table>`
      }
      <h3>Üzleti utak</h3>
      <div class="scroll"><table><thead><tr><th>Dátum</th><th>Honnan → Hová</th><th>Cél / partner</th><th class="num">Km</th></tr></thead><tbody>
      ${(s.lines || [])
        .map((l) => `<tr><td class="nowrap">${esc(l.date)}<span class="sub">${esc(l.time)}</span></td><td>${esc(l.from)} → ${esc(l.to)}</td><td>${esc(l.purpose)}${l.partner ? ' · ' + esc(l.partner) : ''}</td><td class="num">${esc(l.km)}</td></tr>`)
        .join('') || '<tr><td colspan="4" class="muted">Ebben a hónapban nem volt üzleti út.</td></tr>'}
      </tbody></table></div>
      ${
        (s.expenses || []).length
          ? `<h3>Számla alapján</h3>
            <div class="scroll"><table><thead><tr><th>Dátum</th><th>Tétel</th><th>Út / megjegyzés</th><th class="num">Összeg</th></tr></thead><tbody>
            ${s.expenses.map((e) => `<tr><td class="nowrap">${esc(e.date)}</td><td>${esc(e.kind)}</td><td>${esc(e.trip)}${e.note ? ' · ' + esc(e.note) : ''}</td><td class="num">${huf(e.amountHuf)}</td></tr>`).join('')}
            </tbody></table></div>`
          : ''
      }
      <p class="hash">Lezárva: ${esc(new Date(c.closed_at).toLocaleString('hu-HU'))}${c.versions ? ` · Javított változat, ${esc(c.versions)} korábbi lezárás után` : ''}<br>Ellenőrző kód (SHA-256): ${esc(c.snapshot_hash)}</p>
      <div class="actions"><button class="primary" data-xlsx="${i}">Excel letöltése</button></div>
    </div>
  </div>`;
}

function bindMonths(closes, fileBase) {
  document.querySelectorAll('.month-head').forEach((b) =>
    b.addEventListener('click', () => {
      const open = b.parentElement.classList.toggle('open');
      b.setAttribute('aria-expanded', String(open));
    }),
  );
  document.querySelectorAll('[data-xlsx]').forEach((b) =>
    b.addEventListener('click', () => {
      const c = closes[Number(b.dataset.xlsx)];
      download(`${fileBase}-${c.month.slice(0, 7)}`, monthWorkbook(c));
    }),
  );
}

/** Months the client took back to fix: what the accountant has of them may no longer stand. */
function reopenedNote(months) {
  return months?.length ? `<div class="notice warn"><p><b>${esc(months.map(monthName).join(', '))}:</b> az ügyfél javításra újranyitotta. Amint újra lezárja, itt megjelenik.</p></div>` : '';
}

/* ---------- Login ---------- */

function loginForm(title, text) {
  return `<div class="card login">
    <h2>${esc(title)}</h2><p class="muted">${esc(text)}</p>
    <form id="email-form" class="stack">
      <div><label for="email">E-mail-cím</label><input id="email" type="email" autocomplete="email" required></div>
      <button class="primary" type="submit">Belépési kód kérése</button>
    </form>
    <div id="code-step" class="stack code-step hidden"></div>
    <p class="error hidden" id="login-error"></p>
    <p class="muted">A belépéssel elfogadod a <a href="aszf#konyvelo">feltételeket</a>, és hozzájárulsz, hogy a böngésződ a kilépésig megőrizze a belépésedet. <a href="adatvedelem#sutik">Részletek</a></p>
  </div>`;
}

function bindLogin() {
  setupLogin({
    send: async (email) => {
      const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
      return error ? 'Nem sikerült elküldeni a kódot. Próbáld újra pár perc múlva.' : null;
    },
    verify: async (email, token) => {
      const { error } = await sb.auth.verifyOtp({ email, token, type: 'email' });
      return error ? 'Hibás vagy lejárt kód. Ellenőrizd, vagy kérj újat.' : null;
    },
    done: () => route(),
  });
}

function loginView() {
  document.body.classList.add('landing');
  show(`<section class="hero">
      <div>
        <p class="eyebrow">Ingyenes a könyvelőknek</p>
        <h1>Minden ügyfeled útnyilvántartása egy helyen</h1>
        <p class="lead">Ügyfeleid a Trippo appal vezetik a kilométereiket. Te itt látod a lezárt hónapjaikat, készen a könyveléshez.</p>
        <a class="button" href="#demo">Minta megtekintése</a>
      </div>
      ${loginForm('Belépés', 'Nincs jelszó: kódot küldünk e-mailben. Első belépéskor létrejön a fiókod.')}
    </section>
    <figure class="preview">
      <div class="preview-bar"><i></i><i></i><i></i></div>
      <picture>
        <source srcset="images/portal-dark.webp" media="(prefers-color-scheme: dark)">
        <img src="images/portal-light.webp" width="2160" height="1096" alt="A könyvelői portál ügyféllistája: ki zárta le a múlt hónapot, és kire kell még várni">
      </picture>
    </figure>
    <section class="block">
      <h2>Amit nem kell többé megkérdezned</h2>
      <div class="features">
        <div><h3>Ki zárta le a hónapot?</h3><p>Egy pillantásra látod, kitől van meg a múlt hónap, és kire kell még várni.</p></div>
        <div><h3>Minden változás látszik</h3><p>A lezárt hónap befagy. Ha az ügyfél javításra újranyitja, itt látod, és az ellenőrző kód meg a változásnapló megmutatja, mi változott.</p></div>
        <div><h3>Kész az Excelben</h3><p>Havi vagy éves Excel ügyfelenként, és egy fájlban az összes ügyfeled hónapja: kifizetendő összeg, útlista, költségek, NAV-ár és km-óra.</p></div>
        <div><h3>Csak amit megosztanak</h3><p>Kizárólag a lezárt hónapokat látod, és az ügyfeled bármikor visszavonhatja.</p></div>
      </div>
    </section>
    <section class="block">
      <h2>Így kerül hozzád egy ügyfél</h2>
      <ol class="path">
        <li><b>Meghívod</b><span>Belépés után kapsz egy saját meghívó linket és QR-kódot. Add oda papíron, e-mailben, vagy diktáld le a kódot.</span></li>
        <li><b>Elfogadja</b><span>Az ügyfeled beírja a kódot a Trippo appban. Az app megmutatja neki, mit látsz, és csak az ő jóváhagyásával oszt meg bármit.</span></li>
        <li><b>Megjelenik nálad</b><span>Azonnal az ügyfeleid között van, a lezárt hónapjaival együtt. Ha az ügyfeled küld linket, azt is felveheted.</span></li>
      </ol>
    </section>`);
  bindLogin();
}

/* ---------- Client list ---------- */

function statusOf(client, wanted) {
  return client.months.some((m) => m.month.slice(0, 7) === wanted.slice(0, 7));
}

const isReopened = (client, wanted) => (client.reopened || []).some((m) => m.slice(0, 7) === wanted.slice(0, 7));

function dashboardView(clients, demo) {
  const wanted = lastFullMonth();
  const year = new Date().getFullYear() - (new Date().getMonth() === 0 ? 1 : 0);
  const done = clients.filter((c) => statusOf(c, wanted)).length;
  const base = demo ? '#demo/c/' : '#c/';
  let filter = 'all';

  show(`${demo ? '<div class="notice"><p>Ez egy minta, kitalált adatokkal.</p><a class="button" href="#">Belépés</a></div>' : ''}
    <div class="head"><h1>Ügyfelek</h1>${
      clients.length
        ? `<div class="actions"><a class="button" href="${demo ? '#demo/meghivo' : '#meghivo'}">Ügyfél meghívása</a><button class="primary" id="month-xlsx">${esc(monthShort(wanted))}: minden ügyfél Excelben</button></div>`
        : ''
    }</div>
    ${
      clients.length
        ? `<div class="card month-progress">
            <div class="mp-head"><b>${esc(monthShort(wanted))} lezárása</b><span>${avatars(clients)} <b>${done}</b> / ${clients.length} ügyfél</span></div>
            <progress max="${clients.length}" value="${done}" aria-label="${done} / ${clients.length} ügyfél lezárta">${done} / ${clients.length}</progress>
            <p class="muted">${done === clients.length ? 'Mindenki lezárta, minden papír itt van.' : `${clients.length - done} ügyfél még nem zárta le: ők vannak a lista elején.`}</p>
          </div>
          <div class="tools">
            <input id="search" type="search" placeholder="Keresés névre vagy rendszámra" aria-label="Keresés">
            <div class="filter">
              <button data-filter="all" aria-pressed="true">Mind</button>
              <button data-filter="missing" aria-pressed="false">Hiányzik</button>
            </div>
          </div>
          <div class="list"><table>
            <thead><tr><th>Ügyfél</th><th>${esc(monthShort(wanted))}</th><th class="num hide-sm">${year} üzleti km</th><th class="num">${year} kifizetendő</th></tr></thead>
            <tbody id="rows"></tbody>
          </table></div>`
        : `<div class="card empty">
            <h2>Még nincs ügyfeled</h2>
            <p class="muted">Hívd meg őket egy linkkel vagy QR-kóddal: az ügyfeled beírja a kódot a Trippo appban, jóváhagyja, és már itt is van.</p>
            <a class="button primary" href="#meghivo">Meghívó link és QR-kód</a>
            <p class="muted">Ha az ügyfeled küld neked linket a Trippo appból, nyisd meg, és kattints rá: Hozzáadás az ügyfeleimhez.</p>
          </div>`
    }`);
  if (!clients.length) return;

  const row = (c) => {
    const ok = statusOf(c, wanted);
    const months = c.months.filter((m) => m.month.startsWith(String(year)));
    const total = months.reduce((s, m) => s + (m.payable ?? m.total ?? 0), 0);
    const kms = months.reduce((s, m) => s + (m.km || 0), 0);
    return `<tr data-id="${esc(c.id)}"${ok ? '' : ' class="row-wait"'}>
      <td><a class="row-link" href="${base}${esc(c.id)}">${esc(c.name || 'Névtelen ügyfél')}</a><span class="sub">${esc(c.plates.join(', ') || 'Még nincs lezárt hónap')}</span></td>
      <td><span class="pill ${ok ? 'ok' : 'wait'}">${ok ? `${ICON_CHECK} Lezárva` : isReopened(c, wanted) ? 'Javítás alatt' : 'Hiányzik'}</span>${ok || isReopened(c, wanted) ? '' : `<button class="remind" data-remind="${esc(c.id)}" aria-label="Emlékeztető e-mail ${esc(c.name || 'az ügyfélnek')}">Szólok neki</button>`}</td>
      <td class="num hide-sm">${km(kms)}</td>
      <td class="num">${total ? huf(total) : '–'}</td>
    </tr>`;
  };
  const paint = () => {
    const q = document.getElementById('search').value.trim().toLowerCase();
    // Plates match with or without the dash and spaces: "bbb222" finds BBB-222.
    const plain = (s) => s.toLowerCase().replace(/[\s-]/g, '');
    const shown = clients
      .filter((c) => filter === 'all' || !statusOf(c, wanted))
      .filter((c) => !q || (c.name || '').toLowerCase().includes(q) || (plain(q) && c.plates.some((p) => plain(p).includes(plain(q)))))
      .sort((a, b) => statusOf(a, wanted) - statusOf(b, wanted) || (a.name || '').localeCompare(b.name || '', 'hu'));
    const body = document.getElementById('rows');
    body.innerHTML = shown.map(row).join('') || '<tr><td colspan="4" class="muted">Nincs találat.</td></tr>';
    body.querySelectorAll('tr[data-id]').forEach((tr) => tr.addEventListener('click', () => (location.hash = base.slice(1) + tr.dataset.id)));
    body.querySelectorAll('[data-remind]').forEach((b) => b.addEventListener('click', (ev) => remind(ev, b)));
  };
  // "Szólok neki": one e-mail to the client to close the month (at most once a week per client).
  const REMIND_ERRORS = {
    already: 'Ezen a héten már szóltunk neki.',
    closed: 'Közben lezárta.',
    off: 'Kikapcsolta a Trippo e-mailjeit.',
    too_many: 'Mára elérted a napi keretet.',
  };
  const remind = async (ev, b) => {
    ev.stopPropagation();
    if (b.disabled) return;
    b.disabled = true;
    b.textContent = 'Küldöm…';
    try {
      if (!demo) await call({ action: 'remind', id: b.dataset.remind, month: wanted });
      b.textContent = 'Elküldve';
      b.classList.add('remind-done');
    } catch (e) {
      b.textContent = REMIND_ERRORS[e.message] || 'Nem sikerült';
      if (!REMIND_ERRORS[e.message]) b.disabled = false;
    }
  };
  on('#month-xlsx', 'click', async (ev) => {
    const button = ev.currentTarget;
    const label = button.textContent;
    button.disabled = true;
    button.textContent = 'Készül…';
    try {
      const same = (c) => c.month.slice(0, 7) === wanted.slice(0, 7);
      // Each client's own months, a few at a time; the dashboard rows only carry totals.
      const full = [];
      for (let i = 0; i < clients.length; i += 5) {
        const batch = clients.slice(i, i + 5);
        full.push(...(await Promise.all(batch.map((c) => (demo ? { closes: c.closes, reopened: [] } : call({ action: 'client', id: c.id }))))));
      }
      const list = clients
        .map((c, i) => ({ name: c.name || full[i].name || full[i].owner || 'Névtelen ügyfél', plates: c.plates, closes: (full[i].closes || []).filter(same), reopened: isReopened(c, wanted) }))
        .sort((a, b) => a.name.localeCompare(b.name, 'hu'));
      download(`trippo-ugyfelek-${wanted.slice(0, 7)}`, clientsWorkbook(list, wanted));
    } catch {
      window.alert('Nem sikerült elkészíteni a fájlt. Próbáld újra.');
    } finally {
      button.disabled = false;
      button.textContent = label;
    }
  });
  on('#search', 'input', paint);
  document.querySelectorAll('[data-filter]').forEach((b) =>
    b.addEventListener('click', () => {
      filter = b.dataset.filter;
      document.querySelectorAll('[data-filter]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      paint();
    }),
  );
  paint();
}

/* ---------- One client ---------- */

function clientView(id, name, closes, demo, reopened = []) {
  const people = closes[0]?.snapshot?.people || {};
  const title = name || people.driverName || 'Névtelen ügyfél';
  const years = [...new Set(closes.map((c) => c.month.slice(0, 4)))];
  let year = years[0];
  const file = title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'ugyfel';

  const paint = () => {
    const shown = closes.filter((c) => c.month.startsWith(year));
    const sum = (f) => shown.reduce((s, c) => s + (f(c.snapshot || {}) || 0), 0);
    show(`<a class="back" href="${demo ? '#demo' : '#'}">‹ Ügyfelek</a>
      <div class="head">
        <h1>${esc(title)}</h1>
        <div class="actions">
          ${closes.length ? '<button class="primary" id="year-xlsx">Éves Excel</button><button id="print">Nyomtatás / PDF</button>' : ''}
          ${demo ? '' : '<button id="rename">Átnevezés</button><button id="remove" class="danger">Eltávolítás</button>'}
        </div>
      </div>
      ${reopenedNote(reopened)}
      ${
        closes.length
          ? `${years.length > 1 ? `<div class="year-tabs">${years.map((y) => `<button data-year="${esc(y)}" aria-pressed="${y === year}">${esc(y)}</button>`).join('')}</div>` : ''}
            <div class="stats">
              <div class="stat"><b>${huf(sum(payableOf))}</b><span>${esc(year)} kifizetendő</span></div>
              <div class="stat"><b>${km(sum((s) => s.business_km))}</b><span>üzleti km</span></div>
              <div class="stat"><b>${shown.length}</b><span>lezárt hónap</span></div>
            </div>
            ${shown.map(monthCard).join('')}`
          : '<div class="card empty"><h2>Még nincs lezárt hónap</h2><p class="muted">Amint az ügyfeled lezár egy hónapot, itt megjelenik.</p></div>'
      }`);
    bindMonths(shown, file);
    document.querySelectorAll('[data-year]').forEach((b) =>
      b.addEventListener('click', () => {
        year = b.dataset.year;
        paint();
      }),
    );
    on('#year-xlsx', 'click', () => download(`${file}-${year}`, yearWorkbook(shown, year)));
    on('#print', 'click', () => window.print());
    on('#rename', 'click', async () => {
      const next = window.prompt('Az ügyfél neve (csak te látod):', title);
      if (next == null) return;
      await call({ action: 'rename', id, name: next }).catch(() => {});
      route();
    });
    on('#remove', 'click', async () => {
      if (!window.confirm(`Eltávolítod: ${title}? A hozzáférésed megszűnik, új linket az ügyfeledtől kérhetsz.`)) return;
      await call({ action: 'remove', id }).catch(() => {});
      location.hash = '';
    });
  };
  paint();
}

/* ---------- A client's link ---------- */

const LINK_ERRORS = {
  claimed: 'Ezt a linket már egy könyvelő felvette az ügyfelei közé. Ha te voltál, lépj be azzal a fiókkal.',
  // The server says the same for a link that never existed: it doesn't reveal which links exist.
  revoked: 'Ez a link nem érvényes, vagy az ügyfeled visszavonta. Ellenőrizd, hogy teljes-e a link, vagy kérj újat az ügyfeledtől a Trippo appból.',
  'own link': 'Ez a saját linked: az ügyfelek közé csak más fiókjának linkjét lehet felvenni.',
};

async function linkView(token) {
  const s = await session();
  let closes = null;
  let reopened = [];
  let owner = null;
  let problem = null;
  try {
    const shared = await call({ token }, false);
    closes = shared.closes || [];
    reopened = shared.reopened || [];
    owner = shared.owner;
  } catch (e) {
    problem = e.message;
  }
  // Already ours: straight to the client, and the secret leaves the address bar.
  if (problem === 'claimed' && s) {
    try {
      const { id } = await call({ action: 'claim', token });
      location.hash = 'c/' + id;
      return;
    } catch {}
  }
  if (problem) {
    show(`<div class="card empty"><h2>Ez a link nem nyitható meg</h2><p class="muted">${esc(LINK_ERRORS[problem] || 'Nem sikerült betölteni. Ellenőrizd az internetkapcsolatot.')}</p>
      ${s ? '' : loginForm('Belépés', 'Kódot küldünk e-mailben.')}</div>`);
    if (!s) bindLogin();
    return;
  }

  const name = closes[0]?.snapshot?.people?.driverName || owner;
  show(`<div class="notice">
      <p><b>${esc(name || 'Ügyfél')}</b> megosztotta veled a lezárt hónapjait.</p>
      ${s ? '<button class="primary" id="claim">Hozzáadás az ügyfeleimhez</button>' : '<button class="primary" id="want-login">Belépés és hozzáadás</button>'}
    </div>
    <div id="login-slot"></div>
    <p class="error hidden" id="claim-error"></p>
    <div class="head"><h1>${esc(name || 'Lezárt hónapok')}</h1><div class="actions"><button id="print">Nyomtatás / PDF</button></div></div>
    ${reopenedNote(reopened)}
    ${closes.length ? closes.map(monthCard).join('') : '<div class="card empty"><h2>Még nincs lezárt hónap</h2><p class="muted">Amint az ügyfeled lezár egy hónapot, itt megjelenik.</p></div>'}`);
  bindMonths(closes, 'utnyilvantartas');
  on('#print', 'click', () => window.print());
  on('#want-login', 'click', () => {
    document.getElementById('login-slot').innerHTML = loginForm('Belépés', 'Nincs jelszó: kódot küldünk e-mailben. Első belépéskor létrejön a fiókod.');
    bindLogin();
    document.getElementById('email').focus();
  });
  on('#claim', 'click', async (ev) => {
    ev.target.disabled = true;
    ev.target.textContent = 'Hozzáadás…';
    try {
      const { id } = await call({ action: 'claim', token });
      location.hash = 'c/' + id;
    } catch (e) {
      ev.target.disabled = false;
      ev.target.textContent = 'Hozzáadás az ügyfeleimhez';
      const box = document.getElementById('claim-error');
      box.textContent = LINK_ERRORS[e.message] || 'Nem sikerült hozzáadni. Próbáld újra.';
      box.classList.remove('hidden');
    }
  });
}

/* ---------- The accountant's invite ---------- */

const QUIET = 4;

/** Dark modules of the QR code for the text (error correction M: still reads when printed small or creased). */
function qrModules(text) {
  const bits = toQR(text, 0);
  return { bits, size: Math.round(Math.sqrt(bits.length)) };
}

function qrSvg(text) {
  const { bits, size } = qrModules(text);
  let d = '';
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (bits[y * size + x]) d += `M${x + QUIET} ${y + QUIET}h1v1h-1z`;
  const full = size + QUIET * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${full} ${full}" shape-rendering="crispEdges" role="img" aria-label="QR-kód: ${esc(text)}"><rect width="${full}" height="${full}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}

/** A PNG of the QR code, for Word, a newsletter or the office door. */
function qrPng(text, name) {
  const { bits, size } = qrModules(text);
  const full = size + QUIET * 2;
  const scale = Math.ceil(1200 / full);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = full * scale;
  const g = canvas.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = '#000';
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (bits[y * size + x]) g.fillRect((x + QUIET) * scale, (y + QUIET) * scale, scale, scale);
  canvas.toBlob((blob) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name + '.png';
    a.click();
    URL.revokeObjectURL(a.href);
  }, 'image/png');
}

/** The accountant writes to their own clients, so the text is formal; they can change it before sending. */
function inviteMail(invite) {
  const code = formatInviteCode(invite.code);
  return `Tisztelt Ügyfelünk!

Az útnyilvántartását ezentúl a Trippo appal is vezetheti: az app magától rögzíti az utakat, a lezárt hónapokat pedig mi közvetlenül látjuk, így nem kell fájlokat küldenie.

1. Töltse le a Trippót az App Store-ból.
2. Az appban válassza: Beállítások › Könyvelői hozzáférés › Kódom van a könyvelőmtől, és írja be ezt a kódot: ${code}

A telefonján ezt a linket is megnyithatja: ${inviteUrl(invite.code)}

Az app megmutatja, mit látunk: csak a lezárt hónapokat, módosítani nem tudjuk őket. Semmit nem oszt meg az Ön jóváhagyása nélkül, és a hozzáférést bármikor visszavonhatja.

Üdvözlettel:
${invite.office}`;
}

async function copyText(button, text) {
  // The copy icon swaps to a check while "Kimásolva" shows (micro.js); plain text without it.
  const fx = window.Micro?.copyButton(button) ?? button._fx;
  if (fx) button._fx = fx;
  const label = button.textContent;
  try {
    await navigator.clipboard.writeText(text);
    if (button._fx) button._fx.done('Kimásolva');
    else {
      button.textContent = 'Kimásolva';
      setTimeout(() => (button.textContent = label), 2000);
    }
  } catch {
    if (button._fx) button._fx.done('Nem sikerült, jelöld ki kézzel', 3000);
    else {
      button.textContent = 'Nem sikerült, jelöld ki kézzel';
      setTimeout(() => (button.textContent = label), 2000);
    }
  }
}

const INVITE_ERRORS = {
  bad_office: 'Írd be az iroda nevét (legalább 2 karakter).',
  too_many: 'Ma már sokszor módosítottad a meghívót. Próbáld újra holnap.',
};

/** Runs a change on the invite, then shows the result (or what went wrong) on the same screen. */
async function inviteChange(button, body) {
  button.disabled = true;
  try {
    const { invite } = await call(body);
    inviteView(invite);
  } catch (e) {
    button.disabled = false;
    const box = document.getElementById('invite-error');
    box.textContent = INVITE_ERRORS[e.message] || 'Nem sikerült menteni. Próbáld újra.';
    box.classList.remove('hidden');
  }
}

function inviteSetup() {
  show(`<a class="back" href="#">‹ Ügyfelek</a>
    <div class="head"><h1>Meghívó az ügyfeleidnek</h1></div>
    <div class="card invite-setup">
      <p>Kapsz egy saját linket és QR-kódot. Az ügyfeled az appban beírja a kódot, és ha jóváhagyja, megjelenik az ügyfeleid között. Mielőtt jóváhagyja, az app megmutatja neki az iroda nevét és a belépési e-mail-címedet.</p>
      <form id="office-form" class="stack">
        <div><label for="office">Az iroda neve (ezt látják az ügyfeleid)</label><input id="office" maxlength="80" autocomplete="organization" placeholder="pl. Minta Könyvelőiroda Kft." required></div>
        <button class="primary" type="submit">Meghívó készítése</button>
      </form>
      <p class="error hidden" id="invite-error"></p>
    </div>`);
  on('#office-form', 'submit', (ev) => {
    ev.preventDefault();
    inviteChange(ev.target.querySelector('button'), { action: 'invite-save', office: document.getElementById('office').value });
  });
}

/** In the demo: a made-up office and code, the settings swapped for a way to get your own. */
const DEMO_INVITE = { code: 'DEM0K0D123', office: 'Minta Könyvelőiroda Kft.', enabled: true };

function inviteView(invite, demo = false) {
  if (!invite) return inviteSetup();
  const url = inviteUrl(invite.code);
  const code = formatInviteCode(invite.code);
  const file = `trippo-meghivo-${code}`;
  const settings = demo
    ? `<div class="card">
        <h2>Ez egy minta</h2>
        <p class="muted">Belépés után a saját irodád nevével és saját kóddal kapod meg. A kódot bármikor kikapcsolhatod, vagy újat készíthetsz helyette.</p>
        <a class="button primary" href="#">Belépés</a>
      </div>`
    : `<div class="card">
        <h2>Beállítások</h2>
        <form id="office-form" class="stack">
          <div><label for="office">Az iroda neve (ezt látják az ügyfeleid)</label><input id="office" maxlength="80" autocomplete="organization" value="${esc(invite.office)}" required></div>
          <div><button type="submit">Név mentése</button></div>
        </form>
        <div class="setting">
          <div><b>${invite.enabled ? 'A meghívó működik' : 'A meghívó ki van kapcsolva'}</b><span class="sub">${invite.enabled ? 'Bárki csatlakozhat vele, akinek odaadod.' : 'A kód és a link most nem működik.'}</span></div>
          <button id="toggle">${invite.enabled ? 'Kikapcsolás' : 'Bekapcsolás'}</button>
        </div>
        <div class="setting">
          <div><b>Új kód</b><span class="sub">A mostani kód és link azonnal megszűnik. Akik már csatlakoztak, maradnak.</span></div>
          <button id="rotate" class="danger">Új kód készítése</button>
        </div>
        <p class="error hidden" id="invite-error"></p>
      </div>`;
  show(`${demo ? '<div class="notice"><p>Ez egy minta, kitalált irodával és kóddal.</p><a class="button" href="#">Belépés</a></div>' : ''}
    <a class="back" href="${demo ? '#demo' : '#'}">‹ Ügyfelek</a>
    <div class="head"><h1>Meghívó az ügyfeleidnek</h1><div class="actions"><button id="print">Nyomtatás / PDF</button></div></div>
    ${invite.enabled ? '' : '<div class="notice warn"><p><b>A meghívó ki van kapcsolva.</b> Új ügyfél most nem tud csatlakozni vele; akik már csatlakoztak, maradnak.</p></div>'}
    <div class="invite-grid">
      <div class="card qr-card">
        <div class="qr">${qrSvg(url)}</div>
        <p class="invite-code">${esc(code)}</p>
        <p class="invite-url">${esc(url)}</p>
        <div class="actions">
          <button class="primary" id="copy-link">Link másolása</button>
          <button id="copy-code">Kód másolása</button>
          <button id="png">QR-kód letöltése</button>
        </div>
      </div>
      <div class="card">
        <h2>Így használd</h2>
        <ol class="steps">
          <li>Add oda a linket vagy a QR-kódot az ügyfeleidnek: papíron, e-mailben, vagy diktáld le a kódot telefonon.</li>
          <li>Az ügyfeled letölti a Trippót, és az appban beírja a kódot: Beállítások › Könyvelői hozzáférés › Kódom van a könyvelőmtől.</li>
          <li>Az app megmutatja neki: <b>${esc(invite.office)}</b> és a belépési e-mail-címed, valamint hogy csak a lezárt hónapokat látod, módosítani nem tudod. Ha jóváhagyja, megjelenik az ügyfeleid között.</li>
        </ol>
        <label for="mail">Levélszöveg az ügyfeleidnek</label>
        <textarea id="mail" rows="9" readonly>${esc(inviteMail(invite))}</textarea>
        <div class="actions"><button id="copy-mail">Szöveg másolása</button></div>
      </div>
      ${settings}
    </div>
    <section class="print-sheet" aria-hidden="true">
      <p class="print-office">${esc(invite.office)}</p>
      <h1>Vezesse az útnyilvántartását a Trippo appal</h1>
      <div class="qr">${qrSvg(url)}</div>
      <p>Olvassa be a QR-kódot a telefonja kamerájával, vagy nyissa meg: <b>${esc(url)}</b></p>
      <ol>
        <li>Töltse le a Trippót az App Store-ból.</li>
        <li>Az appban: Beállítások › Könyvelői hozzáférés › Kódom van a könyvelőmtől</li>
        <li>Írja be a kódot: <b class="print-code">${esc(code)}</b></li>
      </ol>
      <p>Csak a lezárt hónapjait látjuk, módosítani nem tudjuk őket. Semmit nem osztunk meg az Ön jóváhagyása nélkül, és bármikor visszavonhatja.</p>
    </section>`);
  document.body.classList.add('invite-page');
  on('#print', 'click', () => window.print());
  on('#copy-link', 'click', (ev) => copyText(ev.currentTarget, url));
  on('#copy-code', 'click', (ev) => copyText(ev.currentTarget, code));
  on('#copy-mail', 'click', (ev) => copyText(ev.currentTarget, document.getElementById('mail').value));
  on('#png', 'click', () => qrPng(url, file));
  on('#office-form', 'submit', (ev) => {
    ev.preventDefault();
    inviteChange(ev.target.querySelector('button'), { action: 'invite-save', office: document.getElementById('office').value });
  });
  on('#toggle', 'click', (ev) => inviteChange(ev.currentTarget, { action: 'invite-enable', enabled: !invite.enabled }));
  on('#rotate', 'click', (ev) => {
    if (!window.confirm('Új kódot készítesz? A mostani kód, link és a kinyomtatott QR-kód azonnal megszűnik. Akik már csatlakoztak, maradnak.')) return;
    inviteChange(ev.currentTarget, { action: 'invite-rotate' });
  });
}

/* ---------- Demo (made-up data) ---------- */

const NORM = 8.6;
const PRICE = 605;
const fuelOf = (kms) => Math.round((kms * NORM * PRICE) / 100);
const DAYS = ['vasárnap', 'hétfő', 'kedd', 'szerda', 'csütörtök', 'péntek', 'szombat'];

function demoData() {
  const HOME = 'Budapest, Fő utca 1.';
  const months = (back) => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - back);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  };
  const dayText = (month, day) => {
    const d = new Date(`${month.slice(0, 8)}${String(day).padStart(2, '0')}T12:00:00`);
    const name = DAYS[d.getDay()];
    return `${name[0].toUpperCase()}${name.slice(1)}, ${d.toLocaleDateString('hu-HU', { month: 'long' })} ${day}.`;
  };
  const close = (month, driverName, employerName, plate, scale) => {
    const line = (day, time, from, to, purpose, partner, kms) => ({ date: dayText(month, day), time, from, to, purpose, partner, km: kms, fuelHuf: fuelOf(kms), amortizationHuf: kms * 15 });
    const trip = (day, to, purpose, partner, kms) => [line(day, '08:10–09:45', HOME, to, purpose, partner, kms), line(day, '14:30–16:05', to, HOME, 'Visszaút', partner, kms)];
    const lines = [
      ...trip(4, 'Győr, Baross Gábor út 2.', 'Ügyféltalálkozó', 'Minta Bt.', Math.round(124 * scale)),
      ...trip(12, 'Kecskemét, Rákóczi út 5.', 'Helyszíni felmérés', 'Példa Kft.', Math.round(86 * scale)),
      ...trip(19, 'Szeged, Kárász utca 5.', 'Szerződés aláírása', 'Teszt Zrt.', Math.round(172 * scale)),
      ...trip(26, 'Érd, Budai út 14.', 'Árubemutató', 'Minta Bt.', Math.round(24 * scale)),
    ];
    const businessKm = lines.reduce((s, l) => s + l.km, 0);
    const fuel = fuelOf(businessKm);
    const amortization = businessKm * 15;
    const expenses = [{ date: dayText(month, 19), kind: 'Parkolás', trip: 'Budapest → Szeged', note: 'Kárász utca', amountHuf: 2400 }, { date: dayText(month, 19), kind: 'E-matrica', trip: 'Budapest → Szeged', note: 'M5 megyei', amountHuf: 6460 }];
    return {
      month,
      closed_at: month.slice(0, 8) + '28T17:00:00Z',
      start_odometer: 84210,
      end_odometer: 84210 + businessKm + 240,
      snapshot_hash: 'minta0000000000000000000000000000000000000000000000000000000000',
      vehicles: { plate, make_model: 'Škoda Octavia' },
      snapshot: {
        people: { driverName, employerName },
        odometer: { start: 84210, end: 84210 + businessKm + 240, yearStart: 72350, yearEnd: null },
        fuel: 'petrol',
        engine_ccm: 1498,
        business_km: businessKm,
        personal_km: 180,
        commute_km: 60,
        total_huf: fuel + amortization,
        fuel_cost_huf: fuel,
        amortization_huf: amortization,
        norm_l_per_100km: NORM,
        fuel_price_huf_per_l: PRICE,
        price_label: `${PRICE} Ft/l (NAV)`,
        general_norm_huf_per_km: 15,
        per_diem: { days: [`${month.slice(0, 8)}04`, `${month.slice(0, 8)}19`], hufPerDay: 500, totalHuf: 1000 },
        expenses,
        expenses_huf: 8860,
        lines,
      },
    };
  };
  const people = [
    ['1', 'Kiss Példa Anna', 'Példa Trade Kft.', 'AAA-111', 0.6, 0],
    ['2', 'Minta Építő Kft.', 'Minta Építő Kft.', 'BBB-222', 1, 0],
    ['3', 'Nagy Teszt Péter', 'Teszt Szerviz Bt.', 'CCC-333', 0.4, 1],
  ];
  const clients = people.map(([id, name, employer, plate, scale, skip]) => {
    const closes = [1, 2, 3].slice(skip).map((b) => close(months(b), name, employer, plate, scale));
    return { id, name, plates: [plate], closes, months: closes.map((c) => ({ month: c.month, total: c.snapshot.total_huf, payable: payableOf(c.snapshot), km: c.snapshot.business_km })) };
  });
  return clients;
}

/* ---------- Router ---------- */

async function header(s, demo) {
  who.innerHTML = s && !demo ? `<span>${esc(s.user.email)}</span><button id="logout">Kilépés</button>` : '';
  on('#logout', 'click', async () => {
    await sb.auth.signOut();
    location.hash = '';
    route();
  });
}

async function route() {
  document.body.classList.remove('landing', 'invite-page');
  const hash = location.hash.slice(1);
  const s = await session();
  try {
    if (hash.startsWith('demo')) {
      await header(null, true);
      if (hash === 'demo/meghivo') return inviteView(DEMO_INVITE, true);
      const clients = demoData();
      const one = hash.match(/^demo\/c\/(.+)$/);
      const client = one && clients.find((c) => c.id === one[1]);
      return client ? clientView(client.id, client.name, client.closes, true) : dashboardView(clients, true);
    }
    await header(s, false);
    if (/^[0-9a-f]{64}$/.test(hash)) return await linkView(hash);
    if (!s) return loginView();
    if (hash === 'meghivo') {
      const { invite } = await call({ action: 'invite' });
      return inviteView(invite);
    }
    const one = hash.match(/^c\/(.+)$/);
    if (one) {
      const { name, closes, reopened, owner } = await call({ action: 'client', id: one[1] });
      return clientView(one[1], name || owner, closes, false, reopened);
    }
    const { clients } = await call({ action: 'clients' });
    dashboardView(clients, false);
  } catch {
    show('<div class="card empty"><h2>Nem sikerült betölteni</h2><p class="muted">Ellenőrizd az internetkapcsolatot, és próbáld újra.</p><a class="button" href="#">Vissza az ügyfelekhez</a></div>');
  }
}

window.addEventListener('hashchange', route);
route();
