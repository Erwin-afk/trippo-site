'use strict';
/* Homepage motion: sections ease in as they scroll into view. Without JS, or with reduced motion, everything is simply there. */
(() => {
  if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.documentElement.classList.add('js');

  document.addEventListener('DOMContentLoaded', () => {
    const groups = ['.steps-home li', '.split > *', '.price', '.ticks li'];
    const single = ['.section .title', '.section .lead', '.band', '.film-wrap', '.saver', '.compare-wrap'];
    const seen = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          e.target.classList.add('in');
          seen.unobserve(e.target);
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
    );
    const watch = (el, i = 0) => {
      el.classList.add('reveal');
      el.style.setProperty('--delay', `${Math.min(i, 4) * 70}ms`);
      seen.observe(el);
    };
    single.forEach((s) => document.querySelectorAll(s).forEach((el) => watch(el)));
    groups.forEach((s) => document.querySelectorAll(s).forEach(watch));

    const bar = document.querySelector('.bar');
    const onScroll = () => bar.classList.toggle('scrolled', window.scrollY > 8);
    addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  });
})();

/* Phone menu: a same-page link (#arak) leaves the page where it is, so close the sheet; Esc closes it too. */
document.addEventListener('DOMContentLoaded', () => {
  const menu = document.querySelector('.menu');
  if (!menu) return;
  menu.querySelectorAll('.sheet a').forEach((a) => a.addEventListener('click', () => (menu.open = false)));
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') menu.open = false;
  });
});

/* Films: each plays silently while in view; the story has music, on a press. With reduced motion they wait for a press on the controls. */
document.addEventListener('DOMContentLoaded', () => {
  const tall = matchMedia('(max-width: 760px)').matches;
  const still = !('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const say = (button, text) => (window.Micro ? window.Micro.haze(button, text) : (button.textContent = text));

  document.querySelectorAll('.film-wrap').forEach((wrap) => {
    const film = wrap.querySelector('.film');
    const buttons = wrap.querySelector('.film-buttons');
    if (!film || !buttons) return;
    if (tall) film.poster = film.dataset.posterTall;
    if (still) return;

    film.controls = false;
    buttons.hidden = false;
    const toggle = buttons.querySelector('.film-pause');
    const sound = buttons.querySelector('.film-sound');
    let paused = false;
    const play = () => film.play().catch(() => {});
    const setPaused = (next) => {
      if (paused === next) return;
      paused = next;
      say(toggle, paused ? 'Lejátszás' : 'Szünet');
    };
    toggle.addEventListener('click', () => {
      setPaused(!paused);
      if (paused) film.pause();
      else play();
    });
    sound?.addEventListener('click', () => {
      film.muted = !film.muted;
      say(sound, film.muted ? 'Zene be' : 'Zene ki');
      if (film.muted) return;
      // The music tells the story too, so it starts with the first scene.
      film.currentTime = 0;
      setPaused(false);
      play();
    });
    new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) film.pause();
        else if (!paused) {
          film.preload = 'auto';
          play();
        }
      },
      { threshold: 0.35 },
    ).observe(film);
  });
});

/* Savings slider: same sum as the app, with the latest NAV price (live from nav-prices.js). */
document.addEventListener('DOMContentLoaded', () => {
  const km = document.getElementById('saver-km');
  const car = document.getElementById('saver-car');
  if (!km || !car) return;
  // Printed fallback until the live prices arrive.
  const PRICE = { p: 644, d: 723 };
  const RATE = 15;
  const money = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
  const result = document.querySelector('.saver-result');
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Counts each sum from what it shows now to the new one; screen readers hear only the end (aria-busy).
  const shown = new Map();
  const frames = new Map();
  const countTo = (id, target) => {
    const el = document.getElementById(id);
    const from = shown.has(id) ? shown.get(id) : target;
    cancelAnimationFrame(frames.get(id));
    if (still || from === target) {
      shown.set(id, target);
      el.textContent = money(target) + ' Ft';
      return;
    }
    result.setAttribute('aria-busy', 'true');
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / 450);
      const value = from + (target - from) * (1 - Math.pow(1 - t, 3));
      shown.set(id, value);
      el.textContent = money(value) + ' Ft';
      if (t < 1) frames.set(id, requestAnimationFrame(step));
      else result.removeAttribute('aria-busy');
    };
    frames.set(id, requestAnimationFrame(step));
  };
  // Átalányadó or KATA: the car's cost isn't booked separately, so no money; the log only proves the km.
  const flat = () => document.querySelector('input[name="saver-mode"]:checked')?.value === 'flat';
  const monthLabel = document.getElementById('saver-month-label');
  const paint = () => {
    const [norm, fuel] = car.value.split(':');
    const kms = Number(km.value);
    const full = Math.floor((kms * Number(norm) * PRICE[fuel] * 100 + 50000) / 100000) + kms * RATE;
    const month = flat() ? 0 : full;
    if (monthLabel) {
      const text = flat() ? 'Havonta, átalányadónál vagy katánál' : 'Havonta';
      window.Micro ? window.Micro.haze(monthLabel, text) : (monthLabel.textContent = text);
    }
    km.style.setProperty('--fill', ((kms - km.min) / (km.max - km.min)) * 100 + '%');
    document.getElementById('saver-km-text').textContent = money(kms) + ' km';
    countTo('saver-month', month);
    countTo('saver-year', month * 12);
  };
  km.addEventListener('input', paint);
  car.addEventListener('change', paint);
  document.querySelectorAll('input[name="saver-mode"]').forEach((r) => r.addEventListener('change', paint));
  paint();
  if (!window.navPrices) return;
  window.navPrices.then((months) => {
    if (!months) return;
    const latest = months[0];
    PRICE.p = window.navApplied(latest, 'petrol');
    PRICE.d = window.navApplied(latest, 'diesel');
    const label = document.getElementById('saver-price-month');
    if (label) label.textContent = `${latest.month.slice(0, 4)}. ${window.navMonth(latest.month, 'adjective')}`;
    paint();
  });
});

/* "Nézz bele az appba": tabs swap the phone screen. Arrow keys move between tabs (WAI-ARIA tabs pattern). */
(() => {
  const init = () => {
    const tabs = [...document.querySelectorAll('.shot-tabs [role="tab"]')];
    const img = document.getElementById('shot-img');
    const panel = document.getElementById('shot-panel');
    if (!tabs.length || !img || !panel) return;
    const select = (tab, focus) => {
      for (const t of tabs) {
        const on = t === tab;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
      }
      panel.setAttribute('aria-labelledby', tab.id);
      const caption = document.getElementById('shot-caption');
      if (caption) window.Micro ? window.Micro.haze(caption, tab.querySelector('span')?.textContent ?? '') : (caption.textContent = tab.querySelector('span')?.textContent ?? '');
      if (img.getAttribute('src') !== tab.dataset.src) {
        img.classList.add('swap');
        const next = new Image();
        next.onload = next.onerror = () => {
          img.src = tab.dataset.src;
          img.alt = tab.dataset.alt;
          requestAnimationFrame(() => img.classList.remove('swap'));
        };
        next.src = tab.dataset.src;
      }
      if (focus) tab.focus();
    };
    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => select(tab, false));
      tab.addEventListener('keydown', (e) => {
        const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
        if (e.key === 'Home' || e.key === 'End') {
          e.preventDefault();
          select(tabs[e.key === 'Home' ? 0 : tabs.length - 1], true);
        } else if (step) {
          e.preventDefault();
          select(tabs[(i + step + tabs.length) % tabs.length], true);
        }
      });
    });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
