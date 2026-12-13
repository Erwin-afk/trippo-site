'use strict';
/*
 * Micro-interactions shared by every page (styles: the "Micro-interactions" part of style.css).
 * Calm on purpose: short eased fades and slides, no overshoot, transform/opacity only. With Reduce Motion
 * everything still works, it just doesn't move: the helpers skip the motion and do the change at once.
 * Page scripts call these through window.Micro at the moment something happens (after every deferred
 * script has run), so the order of the <script> tags doesn't matter.
 */
(() => {
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const svg = (inner, cls = 'ico', box = '0 0 24 24') => `<svg class="${cls}" viewBox="${box}" aria-hidden="true">${inner}</svg>`;
  const ICON = {
    copy: svg('<rect x="9" y="9" width="11" height="11" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M15 9V6.5A2.5 2.5 0 0 0 12.5 4h-6A2.5 2.5 0 0 0 4 6.5v6A2.5 2.5 0 0 0 6.5 15H9" fill="none" stroke="currentColor" stroke-width="2"/>'),
    check: svg('<path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'),
    clear: svg('<path d="M7 7l10 10M17 7L7 17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'),
    heart: svg('<path class="heart" d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" stroke-linejoin="round"/>'),
  };

  /** Puts a self-drawing success check in front of `el`'s text. */
  function success(el) {
    if (!el) return;
    el.querySelector('.done-check')?.remove();
    el.insertAdjacentHTML('afterbegin', '<svg class="done-check" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M7.5 12.5l3 3 6-6.5"/></svg>');
  }

  /** One short shake on `el` (an invalid field). */
  function shake(el) {
    if (!el || still()) return;
    el.classList.remove('shake');
    void el.offsetWidth;
    el.classList.add('shake');
    el.addEventListener('animationend', () => el.classList.remove('shake'), { once: true });
  }

  /** A small confetti burst from the middle of `el`, in the brand colours. */
  function burst(el) {
    if (!el || still()) return;
    const r = el.getBoundingClientRect();
    const box = document.createElement('div');
    box.className = 'burst';
    box.style.left = `${r.left + r.width / 2}px`;
    box.style.top = `${r.top + r.height / 2}px`;
    const colors = ['var(--accent)', 'var(--brand)', 'var(--warn)', 'var(--info)', 'var(--muted)'];
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + Math.random() * 0.4;
      const d = 60 + Math.random() * 70;
      const p = document.createElement('i');
      p.style.setProperty('--c', colors[i % colors.length]);
      p.style.setProperty('--x', `${Math.cos(a) * d}px`);
      p.style.setProperty('--y', `${Math.sin(a) * d - 30}px`);
      p.style.setProperty('--r', `${Math.round(Math.random() * 360)}deg`);
      p.style.setProperty('--d', `${Math.round(Math.random() * 80)}ms`);
      box.append(p);
    }
    document.body.append(box);
    setTimeout(() => box.remove(), 1200);
  }

  /** Changes `el`'s text through a short blur: out, swap, in. */
  function haze(el, text) {
    if (!el || el.textContent === text) return;
    if (still()) return void (el.textContent = text);
    el.classList.add('haze', 'out');
    setTimeout(() => {
      el.textContent = text;
      el.classList.remove('out');
    }, 160);
  }

  /** Copy-to-clipboard button with an icon that swaps to a check while "copied" shows. */
  function copyButton(button) {
    if (!button || button.querySelector('.swap')) return;
    const label = document.createElement('span');
    label.textContent = button.textContent.trim();
    const icons = document.createElement('span');
    icons.className = 'swap';
    icons.innerHTML = ICON.copy + ICON.check;
    button.textContent = '';
    button.append(icons, label);
    button.style.display = 'inline-flex';
    button.style.alignItems = 'center';
    button.style.gap = '8px';
    return {
      done(text, ms = 2000) {
        const before = label.textContent;
        icons.classList.add('on');
        haze(label, text);
        setTimeout(() => {
          icons.classList.remove('on');
          haze(label, before);
        }, ms);
      },
    };
  }

  /** Adds a clear button to a text field: the text dissolves, then the field empties. */
  function clearable(input) {
    if (!input || input.parentElement.classList.contains('clearable')) return;
    const wrap = document.createElement('span');
    wrap.className = 'clearable';
    input.before(wrap);
    wrap.append(input);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'clear-btn';
    button.setAttribute('aria-label', 'Mező törlése');
    button.innerHTML = ICON.clear;
    wrap.append(button);
    const sync = () => wrap.classList.toggle('has-text', !!input.value);
    input.addEventListener('input', sync);
    sync();
    button.addEventListener('click', () => {
      const empty = () => {
        input.value = '';
        input.classList.remove('dissolve');
        sync();
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.focus();
      };
      if (still()) return empty();
      input.classList.add('dissolve');
      setTimeout(empty, 200);
    });
  }

  /** Shows `el` (hidden until now) sliding up; hides it sliding down. */
  function show(el) {
    if (!el) return;
    clearTimeout(el._leave);
    if (still()) return void (el.hidden = false);
    el.classList.add('entering');
    el.hidden = false;
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('entering')));
  }
  function hide(el) {
    if (!el || el.hidden) return;
    if (still()) return void (el.hidden = true);
    el.classList.add('leaving');
    el._leave = setTimeout(() => {
      el.hidden = true;
      el.classList.remove('leaving');
    }, 200);
  }

  /** Skeleton placeholder markup: a title line, a few text lines, and `cards` card blocks. */
  function skeleton(cards = 3) {
    return `<div class="skeleton" aria-busy="true" aria-label="Betöltés"><p class="shimmer-text">Betöltés…</p><div class="sk h"></div><div class="sk w80"></div><div class="sk w60"></div>${'<div class="sk card"></div>'.repeat(cards)}</div>`;
  }

  /** Splits a number's text into digits that slide in one after another (the CSS runs it on reveal). */
  function popNumber(el) {
    if (!el || el.querySelector('.pop-num')) return;
    const text = el.firstChild?.nodeType === 3 ? el.firstChild : null;
    if (!text || !text.textContent.trim()) return;
    const wrap = document.createElement('span');
    wrap.className = 'pop-num';
    wrap.setAttribute('aria-hidden', 'true');
    [...text.textContent].forEach((ch, i) => {
      const s = document.createElement('span');
      s.textContent = ch;
      s.style.setProperty('--i', i);
      wrap.append(s);
    });
    const label = document.createElement('span');
    label.className = 'sr-only';
    label.textContent = text.textContent;
    text.replaceWith(wrap, label);
    return wrap;
  }

  /** Mouse only: the card leans up to 3 degrees toward the pointer, and settles back when it leaves. */
  function tilt(el) {
    if (!el || still() || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      el.style.transition = 'transform .08s linear, box-shadow .2s ease, border-color .2s ease';
      el.style.transform = `perspective(900px) rotateX(${(-y * 6).toFixed(2)}deg) rotateY(${(x * 6).toFixed(2)}deg) translateY(-3px)`;
    });
    el.addEventListener('pointerleave', () => {
      el.style.transition = 'transform .3s cubic-bezier(.22, .61, .36, 1), box-shadow .2s ease, border-color .2s ease';
      el.style.transform = '';
    });
  }

  /** "Hasznos volt?" under a guide: remembered on this device; counted only with analytics consent. */
  function like(main) {
    const anchor = main.querySelector('.app-banner') ?? main.querySelector('.guide-cta') ?? main.querySelector('nav.links');
    if (!anchor || main.querySelector('.like')) return;
    const key = `trippo-like:${location.pathname}`;
    const row = document.createElement('div');
    row.className = 'like-row';
    row.innerHTML = `<p>Hasznos volt ez az útmutató?</p><button type="button" class="like" aria-pressed="false">${ICON.heart}<span>Hasznos</span></button>`;
    const button = row.querySelector('button');
    const set = (on) => {
      button.setAttribute('aria-pressed', String(on));
      button.lastChild.textContent = on ? 'Köszönjük!' : 'Hasznos';
    };
    try {
      set(localStorage.getItem(key) === '1');
    } catch {}
    button.addEventListener('click', () => {
      const on = button.getAttribute('aria-pressed') !== 'true';
      set(on);
      try {
        localStorage.setItem(key, on ? '1' : '0');
      } catch {}
      if (on) {
        burst(button);
        // gtag only exists after the visitor accepted cookies (consent.js); nothing is sent otherwise.
        window.gtag?.('event', 'guide_helpful', { page_path: location.pathname });
      }
    });
    anchor.before(row);
  }

  window.Micro = { success, shake, burst, haze, copyButton, clearable, show, hide, skeleton, popNumber, tilt, like, icon: ICON };

  // Wiring that needs no page script.
  const ready = () => {
    // Guide pages (they carry the tax note): the "Hasznos volt?" row.
    const doc = document.querySelector('main.doc');
    if (doc && doc.querySelector('.tax-note')) like(doc);
    // Search fields get a clear button.
    document.querySelectorAll('input[type="search"]').forEach(clearable);
    // Home: prices and the hero chip pop in digit by digit; price and step cards tilt toward the mouse.
    document.querySelectorAll('.price .amount, .chip b').forEach((el) => {
      const w = popNumber(el);
      // The chip isn't a scroll reveal: it runs once the page is idle.
      if (w && el.closest('.chip')) {
        if (still()) return;
        w.classList.add('wait');
        addEventListener('load', () => setTimeout(() => w.classList.replace('wait', 'go'), 600), { once: true });
      }
    });
    document.querySelectorAll('.price, .steps-home li').forEach(tilt);

    // Pages that draw their content later (the accountant portal, Útjaim): new search fields get the clear
    // button too, and a calculator's error message shakes once when it first appears (not on every keystroke).
    new MutationObserver((records) => {
      for (const r of records) {
        for (const node of r.addedNodes) {
          if (node.nodeType !== 1) continue;
          if (node.matches('input[type="search"]')) clearable(node);
          node.querySelectorAll?.('input[type="search"]').forEach(clearable);
        }
        const note = r.target.nodeType === 3 ? r.target.parentElement : r.target;
        if (note?.classList?.contains('calc-error')) {
          const was = !!note.dataset.shown;
          const now = !!note.textContent.trim();
          note.dataset.shown = now ? '1' : '';
          if (now && !was) shake(note);
        }
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready);
  else ready();
})();
