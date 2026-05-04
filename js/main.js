/* ============================================================
   Delicate Detailing — main script
   ============================================================ */
(function () {
  'use strict';

  /* ---------- Config ---------- */
  const SUPPORTED_LANGS = ['en', 'cs', 'ru', 'uk'];
  const DEFAULT_LANG    = 'en';
  const LS_LANG         = 'dd_lang';
  const LS_THEME        = 'dd_theme';

  const RATE_LOW   = 20;   // CZK/km up to 100 km one-way
  const RATE_HIGH  = 25;   // CZK/km over 100 km one-way
  const KM_BREAK   = 100;

  /* ---------- Tiny helpers ---------- */
  const $  = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  /** Resolve a dotted i18n key against the current dictionary. */
  function getStr(dict, key) {
    return key.split('.').reduce((o, k) => (o && o[k] != null) ? o[k] : null, dict);
  }

  /* ---------- Theme ---------- */
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    const btn = $('#themeToggle');
    if (btn) btn.setAttribute('aria-label', theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
  }
  function initTheme() {
    const saved = localStorage.getItem(LS_THEME);
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const theme = saved || (prefersDark ? 'dark' : 'light');
    applyTheme(theme);

    $('#themeToggle')?.addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      localStorage.setItem(LS_THEME, next);
    });
  }

  /* ---------- Language ---------- */
  function applyLanguage(lang) {
    if (!SUPPORTED_LANGS.includes(lang)) lang = DEFAULT_LANG;
    const dict = window.I18N[lang];
    if (!dict) return;

    document.documentElement.setAttribute('lang', lang);

    // Replace text content for elements with data-i18n
    $$('[data-i18n]').forEach(el => {
      const key = el.getAttribute('data-i18n');
      const val = getStr(dict, key);
      if (typeof val === 'string') el.textContent = val;
    });

    // Replace placeholders for elements with data-i18n-placeholder
    $$('[data-i18n-placeholder]').forEach(el => {
      const key = el.getAttribute('data-i18n-placeholder');
      const val = getStr(dict, key);
      if (typeof val === 'string') el.setAttribute('placeholder', val);
    });

    // Update current language indicator + active row
    const current = $('#langCurrent');
    if (current) current.textContent = lang.toUpperCase();
    $$('#langMenu li').forEach(li => {
      li.classList.toggle('is-active', li.getAttribute('data-lang') === lang);
    });

    // Update calculator placeholder via dictionary string
    const km = $('#kmInput');
    if (km && dict.calc?.placeholder) km.setAttribute('placeholder', dict.calc.placeholder);

    // Re-render calculator if a value is present (units/labels are localized in JS)
    if (km && km.value !== '') runCalc();
  }

  function initLanguage() {
    const saved = localStorage.getItem(LS_LANG);
    const browser = (navigator.language || '').slice(0, 2);
    const initial = saved || (SUPPORTED_LANGS.includes(browser) ? browser : DEFAULT_LANG);
    applyLanguage(initial);

    const wrap = $('#lang');
    const btn  = $('#langBtn');
    const menu = $('#langMenu');
    if (!wrap || !btn || !menu) return;

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = wrap.classList.toggle('is-open');
      btn.setAttribute('aria-expanded', String(open));
    });
    menu.addEventListener('click', (e) => {
      const li = e.target.closest('li[data-lang]');
      if (!li) return;
      const lang = li.getAttribute('data-lang');
      applyLanguage(lang);
      localStorage.setItem(LS_LANG, lang);
      wrap.classList.remove('is-open');
      btn.setAttribute('aria-expanded', 'false');
    });
    document.addEventListener('click', (e) => {
      if (!wrap.contains(e.target)) {
        wrap.classList.remove('is-open');
        btn.setAttribute('aria-expanded', 'false');
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        wrap.classList.remove('is-open');
        btn.setAttribute('aria-expanded', 'false');
      }
    });
  }

  /* ---------- Mobile nav ---------- */
  function initBurger() {
    const burger = $('#burger');
    const nav    = $('#nav');
    if (!burger || !nav) return;

    const close = () => {
      burger.classList.remove('is-open');
      nav.classList.remove('is-open');
      burger.setAttribute('aria-expanded', 'false');
      document.body.style.overflow = '';
    };
    const open = () => {
      burger.classList.add('is-open');
      nav.classList.add('is-open');
      burger.setAttribute('aria-expanded', 'true');
      document.body.style.overflow = 'hidden';
    };

    burger.addEventListener('click', () => {
      burger.classList.contains('is-open') ? close() : open();
    });
    nav.addEventListener('click', (e) => {
      if (e.target.tagName === 'A') close();
    });
    window.addEventListener('resize', () => {
      if (window.innerWidth > 880) close();
    });
  }

  /* ---------- Header scroll state ---------- */
  function initHeaderScroll() {
    const header = $('#header');
    if (!header) return;
    const onScroll = () => header.classList.toggle('is-scrolled', window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  /* ---------- Service tabs ---------- */
  function initTabs() {
    const tabs   = $$('.tab');
    const panels = $$('.cards[data-panel]');
    if (!tabs.length) return;

    tabs.forEach(tab => {
      tab.addEventListener('click', () => {
        const target = tab.getAttribute('data-tab');
        tabs.forEach(t => {
          const active = t === tab;
          t.classList.toggle('is-active', active);
          t.setAttribute('aria-selected', String(active));
        });
        panels.forEach(p => {
          p.classList.toggle('is-active', p.getAttribute('data-panel') === target);
        });
      });
    });
  }

  /* ---------- Calculator ---------- */
  function fmtCZK(n) {
    return new Intl.NumberFormat('cs-CZ').format(Math.round(n)) + ' CZK';
  }
  function fmtKm(n) {
    return new Intl.NumberFormat('cs-CZ').format(n) + ' km';
  }
  function runCalc() {
    const input = $('#kmInput');
    const km = parseFloat(input?.value);
    const oneEl   = $('#rOne');
    const roundEl = $('#rRound');
    const rateEl  = $('#rRate');
    const totalEl = $('#rTotal');
    if (!input || !oneEl) return;

    if (!km || km <= 0 || !isFinite(km)) {
      oneEl.textContent   = '— km';
      roundEl.textContent = '— km';
      rateEl.textContent  = '—';
      totalEl.textContent = '— CZK';
      return;
    }

    const rate  = km > KM_BREAK ? RATE_HIGH : RATE_LOW;
    const round = km * 2;
    const total = round * rate;

    oneEl.textContent   = fmtKm(km);
    roundEl.textContent = fmtKm(round);
    rateEl.textContent  = rate + ' CZK / km';
    totalEl.textContent = fmtCZK(total);
  }
  function initCalculator() {
    const input  = $('#kmInput');
    const button = $('#kmCalc');
    if (!input) return;
    button?.addEventListener('click', runCalc);
    input.addEventListener('input', runCalc);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); runCalc(); }
    });
  }

  /* ---------- Copy address ---------- */
  function initCopyAddress() {
    const btn   = $('#copyAddress');
    const text  = $('#addressText');
    const toast = $('#copyToast');
    if (!btn || !text) return;

    btn.addEventListener('click', async () => {
      const value = text.textContent.trim();
      const copied = window.I18N?.[document.documentElement.lang]?.contact?.copied || 'Copied!';
      try {
        await navigator.clipboard.writeText(value);
      } catch {
        // Fallback for non-secure contexts
        const ta = document.createElement('textarea');
        ta.value = value;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); } catch (_) {}
        document.body.removeChild(ta);
      }
      if (toast) {
        toast.textContent = copied;
        toast.classList.add('is-show');
        setTimeout(() => toast.classList.remove('is-show'), 1800);
      }
    });
  }

  /* ---------- Before/After sliders ---------- */
  function initBeforeAfter() {
    $$('[data-ba]').forEach(box => {
      const before = box.querySelector('[data-ba-before]');
      const handle = box.querySelector('[data-ba-handle]');
      if (!before || !handle) return;

      let dragging = false;

      const setPos = (clientX) => {
        const rect = box.getBoundingClientRect();
        let pct = ((clientX - rect.left) / rect.width) * 100;
        pct = Math.max(0, Math.min(100, pct));
        before.style.clipPath = `inset(0 ${100 - pct}% 0 0)`;
        handle.style.left = pct + '%';
      };

      const onDown = (e) => {
        dragging = true;
        box.style.cursor = 'grabbing';
        const x = e.touches ? e.touches[0].clientX : e.clientX;
        setPos(x);
        e.preventDefault();
      };
      const onMove = (e) => {
        if (!dragging) return;
        const x = e.touches ? e.touches[0].clientX : e.clientX;
        setPos(x);
      };
      const onUp = () => { dragging = false; box.style.cursor = 'ew-resize'; };

      box.addEventListener('mousedown',  onDown);
      box.addEventListener('touchstart', onDown, { passive: false });
      window.addEventListener('mousemove',  onMove);
      window.addEventListener('touchmove',  onMove, { passive: true });
      window.addEventListener('mouseup',    onUp);
      window.addEventListener('touchend',   onUp);

      // Initial 50/50
      before.style.clipPath = 'inset(0 50% 0 0)';
      handle.style.left = '50%';
    });
  }

  /* ---------- Footer year ---------- */
  function initYear() {
    const y = $('#year');
    if (y) y.textContent = String(new Date().getFullYear());
  }

  /* ---------- Boot ---------- */
  document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    initLanguage();
    initBurger();
    initHeaderScroll();
    initTabs();
    initCalculator();
    initCopyAddress();
    initBeforeAfter();
    initYear();
  });
})();
