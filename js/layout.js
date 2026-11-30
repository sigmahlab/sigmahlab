/* SIGMAH Research Lab: shared layout (spec section 3).
   Injects the header, page banner, footer, dialogs and login on every page.
   Pages only declare <body data-page="…" data-nav="…" data-title="…" data-crumbs="…">.
   Contact details, socials and tagline come from data/site.json — nothing is hard-coded here. */
(function () {
  'use strict';

  // ---------- Helpers (shared with pages.js through window.SG) ----------
  const ROOT = new URL('..', document.currentScript.src).href; // site root, works under /sigmahlab/
  const body = document.body;
  const PAGE = body.dataset.page || '';
  const NAV = body.dataset.nav || PAGE;
  const SUB = body.dataset.sub || '';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const slugify = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const initials = (name) => { // first + last name: "Anita Tasnim Proma" -> "AP"
    const w = String(name || '').split(/\s+/).filter((x) => /^[A-Za-z]/.test(x));
    return ((w[0] || '?')[0] + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase();
  };
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* storage blocked */ } },
  };
  const icon = (name, cls) => `<svg class="${cls || 'ico'}" aria-hidden="true" focusable="false"><use href="#i-${name}"/></svg>`;
  const url = (path) => ROOT + String(path || '').replace(/^\//, '');
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function fmtDate(d) {
    const m = String(d || '').match(/^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?/);
    if (!m) return esc(d || '');
    if (!m[2]) return m[1];
    return (m[3] ? Number(m[3]) + ' ' : '') + MONTHS[Number(m[2]) - 1] + ' ' + m[1];
  }
  const cache = {};
  function data(name) {
    if (!cache[name]) {
      cache[name] = fetch(url(`data/${name}.json`), { cache: 'no-cache' }).then((r) => {
        if (!r.ok) throw new Error(`${name}.json: ${r.status}`);
        return r.json();
      });
    }
    return cache[name];
  }
  /* Section heading (3.3): first word(s) navy, the rest teal, Σ glyph + gradient bar. */
  function heading(text, opts) {
    const o = opts || {};
    const words = String(text).split(' ');
    const n = o.split || 1;
    const first = words.slice(0, n).join(' '), rest = words.slice(n).join(' ');
    const tag = o.tag || 'h2';
    return `<div class="sg-heading"><${tag}${o.id ? ` id="${o.id}"` : ''}><span class="first">${esc(first)}</span>${rest ? ' ' + esc(rest) : ''}</${tag}>` +
      `<div class="sg-rule" aria-hidden="true"><i>Σ</i><b></b></div>${o.sub ? `<p>${o.sub}</p>` : ''}</div>`;
  }

  // ---------- Icon sprite ----------
  const S = (id, inner, fill) => `<symbol id="i-${id}" viewBox="0 0 24 24">${fill ? inner : `<g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${inner}</g>`}</symbol>`;
  const SPRITE = [
    S('mail', '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6.5l8.5 6.5 8.5-6.5"/>'),
    S('pin', '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'),
    S('phone', '<path d="M5 4h3.5l1.6 4.2-2.2 1.4a11 11 0 0 0 6.5 6.5l1.4-2.2L20 15.5V19a2 2 0 0 1-2.2 2A17 17 0 0 1 3 6.2 2 2 0 0 1 5 4z"/>'),
    S('wa', '<path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4.1-.2 0-.3 0-.5l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.4.8 3.2.7a2.8 2.8 0 0 0 1.8-1.3 2.3 2.3 0 0 0 .2-1.3c-.1-.1-.3-.2-.5-.3z"/>', true),
    S('gh', '<path fill="currentColor" d="M12 2C6.5 2 2 6.6 2 12.2c0 4.5 2.9 8.3 6.8 9.6.5.1.7-.2.7-.5v-1.8c-2.8.6-3.4-1.2-3.4-1.2-.4-1.2-1.1-1.5-1.1-1.5-.9-.6.1-.6.1-.6 1 .1 1.5 1 1.5 1 .9 1.6 2.4 1.1 2.9.8.1-.7.4-1.1.6-1.4-2.2-.3-4.6-1.1-4.6-5 0-1.1.4-2 1-2.7-.1-.3-.4-1.3.1-2.7 0 0 .8-.3 2.8 1a9.4 9.4 0 0 1 5 0c1.9-1.3 2.7-1 2.7-1 .6 1.4.2 2.4.1 2.7.6.7 1 1.6 1 2.7 0 3.9-2.3 4.7-4.6 5 .4.3.7.9.7 1.9v2.8c0 .3.2.6.7.5A10.2 10.2 0 0 0 22 12.2C22 6.6 17.5 2 12 2z"/>', true),
    S('scholar', '<path fill="currentColor" d="M12 3 1.5 10.5 5 13v4.5c0 2.2 3.1 4 7 4s7-1.8 7-4V13l3.5-2.5zm0 15.6a3.6 3.6 0 1 1 0-7.2 3.6 3.6 0 0 1 0 7.2z"/>', true),
    S('linkedin', '<path fill="currentColor" d="M5 3a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM3.3 9h3.4v12H3.3zM9 9h3.3v1.7c.5-.9 1.7-2 3.6-2 3.5 0 4.1 2.3 4.1 5.2V21h-3.4v-6.2c0-1.5 0-3.3-2-3.3s-2.3 1.6-2.3 3.2V21H9z"/>', true),
    S('facebook', '<path fill="currentColor" d="M13.5 22v-8h2.7l.4-3.2h-3.1v-2c0-.9.3-1.6 1.6-1.6h1.7V4.4a22 22 0 0 0-2.5-.1c-2.5 0-4.1 1.5-4.1 4.2v2.3H7.4V14h2.8v8z"/>', true),
    S('youtube', '<path fill="currentColor" d="M21.6 7.2a2.6 2.6 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4a2.6 2.6 0 0 0-1.8 1.8A27 27 0 0 0 2 12a27 27 0 0 0 .4 4.8 2.6 2.6 0 0 0 1.8 1.8C5.8 19 12 19 12 19s6.2 0 7.8-.4a2.6 2.6 0 0 0 1.8-1.8A27 27 0 0 0 22 12a27 27 0 0 0-.4-4.8zM10 15V9l5.2 3z"/>', true),
    S('orcid', '<path fill="currentColor" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM8.9 17H7.3V9.3h1.6zm-.8-8.9a1 1 0 1 1 0-2 1 1 0 0 1 0 2zM14 17h-3.5V9.3H14c2.8 0 4.1 2 4.1 3.9 0 2-1.5 3.8-4.1 3.8zm-.1-6.4h-1.8v5h1.8c1.9 0 2.6-1.4 2.6-2.5 0-1.3-.8-2.5-2.6-2.5z"/>', true),
    S('rg', '<text x="12" y="16.5" text-anchor="middle" font-family="Playfair Display,Georgia,serif" font-size="12" font-weight="700" fill="currentColor">R<tspan font-size="8" dy="-4">G</tspan></text>', true),
    S('sun', '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
    S('moon', '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>'),
    S('menu', '<path d="M4 7h16M4 12h16M4 17h16"/>'),
    S('x', '<path d="M6 6l12 12M18 6L6 18"/>'),
    S('up', '<path d="M6 15l6-6 6 6"/>'),
    S('chev', '<path d="M6 9l6 6 6-6"/>'),
    S('arrow', '<path d="M5 12h14M13 6l6 6-6 6"/>'),
    S('ext', '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>'),
    S('bell', '<path d="M18 9a6 6 0 0 0-12 0c0 6-2.5 7.5-2.5 7.5h17S18 15 18 9"/><path d="M10.3 20a2 2 0 0 0 3.4 0"/>'),
    S('pen', '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>'),
    S('user', '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>'),
    S('users', '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c1-3.6 3.6-5.5 6.5-5.5s5.5 1.9 6.5 5.5"/><path d="M15.5 4.7a3.5 3.5 0 0 1 0 6.6M18 14.8c1.7.8 2.9 2.5 3.5 5.2"/>'),
    S('lock', '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>'),
    S('out', '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 17l-5-5 5-5M5 12h11"/>'),
    S('grid', '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>'),
    S('home', '<path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z"/>'),
    S('play', '<circle cx="12" cy="12" r="9"/><path d="M10 8.5v7l5.5-3.5z" fill="currentColor"/>'),
    S('flag', '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>'),
    S('check', '<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
    S('chat', '<path d="M20 12a8 8 0 0 1-11.7 7.1L4 20l1-4.1A8 8 0 1 1 20 12z"/>'),
    S('copy', '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>'),
    S('clock', '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
    S('search', '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>'),
    S('link', '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
    S('file', '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>'),
    S('quote', '<path d="M7 7h4v4c0 3-1.5 5-4 6M15 7h4v4c0 3-1.5 5-4 6"/>'),
    S('cal', '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
    S('target', '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>'),
    S('layers', '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>'),
    S('shield', '<path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>'),
    S('award', '<circle cx="12" cy="9" r="5.5"/><path d="M8.5 13.5L7 21l5-2.5 5 2.5-1.5-7.5"/>'),
    S('book', '<path d="M4 5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2z"/><path d="M4 20a2 2 0 0 0 2 1h13"/>'),
    S('bulb', '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>'),
    S('globe', '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/>'),
    S('leaf', '<path d="M5 19c0-8 5-13 15-14-1 10-6 15-14 15"/><path d="M5 19c3-4 6-7 10-9"/>'),
    S('heart', '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/><path d="M7.5 11h2l1.2-2.2 2.2 4.4 1.2-2.2h2.4"/>'),
    S('scan', '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><path d="M8 15c1.5-4 3-1 4.5-4S15 8 16 9"/>'),
    S('car', '<path d="M5 16.5h14l-1.6-5.2a2 2 0 0 0-1.9-1.4H8.5a2 2 0 0 0-1.9 1.4z"/><path d="M4 16.5v2M20 16.5v2M3 12h2M19 12h2"/><circle cx="8" cy="16.5" r="1.3"/><circle cx="16" cy="16.5" r="1.3"/>'),
    S('drop', '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/><path d="M9 14.5a3 3 0 0 0 3 3"/>'),
    S('cpu', '<rect x="6" y="6" width="12" height="12" rx="2"/><rect x="9.5" y="9.5" width="5" height="5" rx="1"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>'),
    S('pulse', '<path d="M3 12h4l2-5 4 10 2-5h6"/>'),
    S('hand', '<path d="M7 12l3-3 3 1 4-4 4 4-6 6-2-1-2 2-4-4z"/><path d="M3 9l4 3M17 6l-4-3-3 2"/>'),
    S('spark', '<path d="M12 3v5M12 16v5M3 12h5M16 12h5M6 6l3 3M15 15l3 3M18 6l-3 3M9 15l-3 3"/>'),
    S('send', '<path d="M21 3L10 14M21 3l-7 18-4-7-7-4z"/>'),
    S('rss', '<path d="M5 5a14 14 0 0 1 14 14M5 11a8 8 0 0 1 8 8"/><circle cx="6" cy="18" r="1.5" fill="currentColor"/>'),
  ].join('');
  body.insertAdjacentHTML('afterbegin', `<svg width="0" height="0" style="position:absolute" aria-hidden="true">${SPRITE}</svg>`);

  // ---------- Menu definition ----------
  const ABOUT = [
    ['about', 'About SIGMAH', 'about/'],
    ['vision', 'Vision & Mission', 'about/vision/'],
    ['director', 'Director’s Message', 'about/director/'],
    ['ethics', 'Ethics Committee', 'about/ethics/'],
    ['administration', 'Lab Administration', 'about/administration/'],
    ['achievements', 'Achievements', 'about/achievements/'],
    ['why', 'Why SIGMAH', 'about/why/'],
  ];
  const MENU = [
    ['home', 'Home', ''],
    ['about', 'About', null],
    ['people', 'People', 'people/'],
    ['publications', 'Publications', 'publications/'],
    ['projects', 'Projects', 'projects/'],
    ['research', 'Research Areas', 'research/'],
    ['news', 'News', 'news/'],
    ['join', 'Join Us', 'join/'],
    ['training', 'Training', 'training/'],
    ['contact', 'Contact', 'contact/'],
  ];
  const cur = (key) => (key === NAV ? ' aria-current="page"' : '');
  const menuHTML = MENU.map(([key, label, href]) => {
    if (href === null) {
      return `<li class="has-drop" data-drop>
        <button type="button" class="nav-link${NAV === 'about' ? ' current' : ''}" aria-expanded="false" aria-controls="drop-about" id="about-btn">${label}${icon('chev', 'ico chev')}</button>
        <ul class="drop" id="drop-about" aria-labelledby="about-btn">${ABOUT.map(([k, l, h]) =>
          `<li data-about="${k}"><a href="${url(h)}"${NAV === 'about' && SUB === k ? ' aria-current="page"' : ''}>${l}</a></li>`).join('')}</ul>
      </li>`;
    }
    return `<li><a class="nav-link${key === 'contact' ? ' nav-cta' : ''}" href="${url(href)}"${cur(key)}>${label}</a></li>`;
  }).join('');

  // ---------- Header (3.1) ----------
  body.insertAdjacentHTML('afterbegin', `
  <a class="skip" href="#main">Skip to content</a>
  <div class="sg-util"><div class="container">
    <div class="util-left" id="util-left"></div>
    <div class="util-right" data-util></div>
  </div></div>
  <header class="sg-header" id="sg-header"><div class="container">
    <a class="brand" href="${url('')}" aria-label="SIGMAH Research Lab, home">
      <span class="logo-tile" aria-hidden="true">Σ</span>
      <span class="brand-text"><span class="brand-name" data-site="short">SIGMAH</span><span class="brand-tag" data-site="tagline"></span></span>
    </a>
    <nav class="sg-nav" id="sg-nav" aria-label="Main">
      <div class="nav-close" hidden><button type="button" class="menu-btn" data-close-nav aria-label="Close menu">${icon('x', '')}</button></div>
      <ul>${menuHTML}</ul>
      <div class="panel-extra" data-util></div>
    </nav>
    <button type="button" class="menu-btn" id="menu-btn" aria-controls="sg-nav" aria-expanded="false" aria-label="Open menu">${icon('menu', '')}</button>
  </div></header>
  <div class="nav-scrim" id="nav-scrim"></div>`);
  // The sprite was inserted first, then the header before it; keep the skip link first in tab order.

  // ---------- Banner (3.2): original contour + segmentation-grid pattern ----------
  function patternSVG() {
    let cells = '';
    let seed = 7;
    const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    for (let y = 0; y < 10; y++) {
      for (let x = 0; x < 26; x++) {
        const v = rnd();
        if (v > 0.55) cells += `<rect x="${860 + x * 13}" y="${12 + y * 18}" width="11" height="${v > 0.8 ? 16 : 11}" rx="1.5" fill="currentColor" opacity="${(v * 0.9).toFixed(2)}"/>`;
      }
    }
    const contours = [0, 1, 2, 3, 4, 5, 6].map((i) => {
      const o = i * 22;
      return `<path d="M-20 ${150 - o} C 160 ${100 - o}, 260 ${210 - o}, 430 ${150 - o} S 700 ${60 - o}, 860 ${120 - o}" fill="none" stroke="currentColor" stroke-width="1.4"/>`;
    }).join('');
    const rings = [24, 46, 68, 90].map((r) => `<ellipse cx="560" cy="110" rx="${r * 1.6}" ry="${r}" fill="none" stroke="currentColor" stroke-width="1.2"/>`).join('');
    return `<svg class="pattern" viewBox="0 0 1200 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">${contours}${rings}${cells}</svg>`;
  }
  const crumbsFrom = (spec, title) => {
    const parts = (spec || '').split(';').filter(Boolean).map((s) => s.split('|'));
    const items = [['Home', '']].concat(parts);
    if (title) items.push([title, null]);
    return `<nav class="crumbs" aria-label="Breadcrumb"><ol>${items.map(([l, h], i) =>
      i === items.length - 1 || h == null ? `<li><span aria-current="page">${esc(l)}</span></li>` : `<li><a href="${url(h)}">${esc(l)}</a></li>`).join('')}</ol></nav>`;
  };
  const main = $('main');
  function setBanner(title, crumbs) {
    let b = $('sg-banner');
    if (!b) {
      main.insertAdjacentHTML('beforebegin', `<section class="sg-banner" id="sg-banner">${patternSVG()}<div class="inner"><h1></h1><div class="crumb-slot"></div></div></section>`);
      b = $('sg-banner');
    }
    b.querySelector('h1').textContent = title;
    b.querySelector('.crumb-slot').innerHTML = crumbsFrom(crumbs, title);
  }
  if (body.dataset.title) setBanner(body.dataset.title, body.dataset.crumbs);
  function setTitle(title, crumbs) {
    setBanner(title, crumbs);
    document.title = `${title} — SIGMAH Research Lab`;
  }

  // ---------- Dialogs ----------
  body.insertAdjacentHTML('beforeend', `
  <dialog id="info-dialog" aria-labelledby="info-title">
    <div class="dlg">
      <span class="dlg-icon" id="info-icon">${icon('bell', '')}</span>
      <h2 id="info-title">Notice</h2>
      <div id="info-body"></div>
      <div class="dlg-actions"><button type="button" class="btn btn-primary" data-close>Close</button></div>
    </div>
  </dialog>
  <dialog id="login-dialog" aria-labelledby="login-title">
    <form class="dlg" id="login-form" novalidate>
      <span class="dlg-icon">${icon('lock', '')}</span>
      <h2 id="login-title">Log in</h2>
      <p id="login-help">Use the Lab ID and password the lab sent you.</p>
      <label>Lab ID<input name="labid" autocomplete="username" autocapitalize="characters" spellcheck="false" placeholder="SGM-2026-001" required></label>
      <label>Password<input type="password" name="password" autocomplete="current-password" required></label>
      <p class="form-msg" id="login-msg" role="status" aria-live="polite"></p>
      <p class="small">Not a member yet? <a href="${url('register/')}">Apply to join</a>. Forgot your password? Email the lab to reset it.</p>
      <div class="dlg-actions">
        <button type="button" class="btn btn-quiet" data-close>Cancel</button>
        <button type="submit" class="btn btn-primary">Log in</button>
      </div>
    </form>
  </dialog>
  <button type="button" class="to-top" id="to-top" aria-label="Back to top">${icon('up', '')}</button>`);
  document.querySelectorAll('dialog').forEach((d) => d.addEventListener('click', (e) => {
    if (e.target === d || e.target.closest('[data-close]')) d.close();
  }));

  // ---------- Theme ----------
  function setTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    store.set('sigmah.theme', t);
    document.querySelectorAll('[data-theme-toggle]').forEach((b) => {
      b.setAttribute('aria-label', t === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
      b.innerHTML = icon(t === 'dark' ? 'sun' : 'moon') + '<span class="util-label">' + (t === 'dark' ? 'Light' : 'Dark') + ' theme</span>';
    });
  }

  // ---------- Member login: personal Lab ID + password (accounts in data/accounts.json, made with tools/add_account.py).
  // Passwords are checked against salted PBKDF2 hashes in the browser; the admin panel has its own separate login.
  const SESSION = 'sigmah.session';
  const SESSION_DAYS = 7;
  function getSession() {
    try {
      const s = JSON.parse(store.get(SESSION));
      if (s && s.lab_id && s.role && s.exp > Date.now()) return s;
    } catch (e) { /* old shared-passcode sessions are plain text: drop them */ }
    if (store.get(SESSION)) store.del(SESSION);
    return null;
  }
  const hexOf = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
  async function pbkdf2(pw, saltHex, iterations) {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
    const salt = new Uint8Array(saltHex.match(/../g).map((x) => parseInt(x, 16)));
    return hexOf(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, key, 256));
  }
  const sameHex = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
  function renderUtil() {
    const role = getSession();
    const auth = role
      ? `<a class="util-btn" href="${url('dashboard/')}">${icon('grid')}My dashboard</a><button type="button" class="util-btn solid" data-logout>${icon('out')}Log out</button>`
      : `<a class="util-btn" href="${url('register/')}">${icon('pen')}Register</a><button type="button" class="util-btn solid" data-login>${icon('user')}Log in</button>`;
    const html = `<button type="button" class="util-btn" data-info="notice">${icon('bell')}Notice</button>
      <button type="button" class="util-btn" data-info="blog">${icon('pen')}Blog</button>${auth}
      <button type="button" class="util-btn" data-theme-toggle></button>`;
    document.querySelectorAll('[data-util]').forEach((el) => { el.innerHTML = html; });
    document.querySelectorAll('[data-auth-foot]').forEach((b) => { // footer: one button that is Log in or Log out
      b.textContent = role ? 'Log out' : 'Log in';
      b.toggleAttribute('data-login', !role); b.toggleAttribute('data-logout', !!role);
    });
    setTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light');
  }
  renderUtil();

  const loginForm = $('login-form'), loginMsg = $('login-msg');
  function openLogin() {
    if (getSession()) { location.href = url('dashboard/'); return; } // already signed in
    loginForm.reset(); loginMsg.textContent = ''; loginMsg.className = 'form-msg';
    ['labid', 'password'].forEach((n) => loginForm.elements[n].removeAttribute('aria-invalid'));
    closeNav();
    $('login-dialog').showModal(); loginForm.elements.labid.focus();
  }
  const FAILS = 'sigmah.login.fail';
  const loadWorkspaceJs = () => (window.SG && SG.ws ? Promise.resolve() : new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = url('js/workspace.js'); s.onload = res; s.onerror = rej; document.head.appendChild(s);
  }));
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const idEl = loginForm.elements.labid, pwEl = loginForm.elements.password, btn = loginForm.querySelector('button[type="submit"]');
    const bad = (msg, el) => { loginMsg.textContent = msg; loginMsg.className = 'form-msg err'; (el || pwEl).setAttribute('aria-invalid', 'true'); (el || pwEl).setAttribute('aria-describedby', 'login-msg'); (el || pwEl).focus(); };
    ['labid', 'password'].forEach((n) => loginForm.elements[n].removeAttribute('aria-invalid'));
    const labId = idEl.value.trim().toUpperCase();
    if (!labId) return bad('Enter your Lab ID.', idEl);
    if (!pwEl.value) return bad('Enter your password.');
    if (!window.crypto || !crypto.subtle) return bad('Login needs a secure (https) connection.');
    let lock = { n: 0, until: 0 };
    try { lock = JSON.parse(store.get(FAILS)) || lock; } catch (err) { /* ignore */ }
    if (Date.now() < lock.until) return bad(`Too many attempts. Try again in ${Math.ceil((lock.until - Date.now()) / 1000)} s.`);
    btn.disabled = true; btn.textContent = 'Checking…';
    let ok = false, acct = null, people = [], temp = null, tempExpired = false, tIter = 600000;
    try {
      const [acc, pd] = await Promise.all([data('accounts'), data('people')]);
      people = pd.people;
      acct = (acc.accounts || []).find((a) => a.lab_id.toUpperCase() === labId);
      // Hash even when the ID is unknown, so a wrong ID and a wrong password take the same time
      const h = await pbkdf2(pwEl.value, acct ? acct.salt : '00'.repeat(16), acc.iterations || 600000);
      ok = !!acct && acct.active !== false && sameHex(h, acct.hash);
      if (!ok && acct && acct.active !== false) {
        // Temporary password from the admin panel (data/temp-access.json), valid until its expiry time
        await loadWorkspaceJs();
        const tmp = await SG.ws.temp.entries();
        tIter = tmp.iterations || 600000;
        for (const t of (tmp.entries || []).filter((x) => String(x.lab_id).toUpperCase() === labId)) {
          if (sameHex(await pbkdf2(pwEl.value, t.salt, tIter), t.hash)) {
            if (t.exp > Date.now()) { temp = t; ok = true; } else tempExpired = true;
            break;
          }
        }
      }
    } catch (err) {
      btn.disabled = false; btn.textContent = 'Log in';
      return bad('Login is unavailable right now. Please try again later.');
    }
    btn.disabled = false; btn.textContent = 'Log in';
    if (!ok) {
      const n = lock.n + 1;
      store.set(FAILS, JSON.stringify({ n, until: n >= 5 ? Date.now() + 30000 * 2 ** (n - 5) : 0 }));
      if (acct && acct.active === false) return bad('This Lab ID is disabled. Please contact the lab.', idEl);
      if (tempExpired) return bad('This temporary password has expired. Ask the lab admin for a new one.');
      return bad('That Lab ID or password isn’t right. Try again.');
    }
    store.del(FAILS);
    // Open the member's private workspace key for this browser session (if they have a workspace)
    try {
      await loadWorkspaceJs();
      if (temp) await SG.ws.temp.unlockWithTemp(temp, pwEl.value, tIter); else await SG.ws.unlockForMember(acct.lab_id, pwEl.value);
    } catch (err) { /* dashboard will ask again */ }
    const person = people.find((p) => p.id === acct.person) || {};
    store.set(SESSION, JSON.stringify({ lab_id: acct.lab_id, role: acct.role, person: acct.person, name: person.name || acct.lab_id,
      title: person.title || '', temp: !!temp, exp: temp ? temp.exp : Date.now() + SESSION_DAYS * 864e5 }));
    location.href = url('dashboard/');
  });

  // ---------- Notice / Blog popups (content from data/site.json) ----------
  function openInfo(kind) {
    data('site').catch(() => ({})).then((site) => {
      const items = (site[kind] || []).filter((n) => n && n.title);
      const empty = kind === 'notice' ? 'No new notices at this time.' : 'Blog coming soon.';
      $('info-title').textContent = kind === 'notice' ? 'Notice' : 'Blog';
      $('info-icon').innerHTML = icon(kind === 'notice' ? 'bell' : 'pen', '');
      $('info-body').innerHTML = items.length
        ? `<ul class="dlg-list">${items.map((n) => `<li>${n.date ? `<time>${fmtDate(n.date)}</time>` : ''}<b>${esc(n.title)}</b>${n.text ? `<p>${esc(n.text)}</p>` : ''}${n.link ? ` <a href="${esc(n.link)}">Read more</a>` : ''}</li>`).join('')}</ul>`
        : `<p>${empty}</p>`;
      closeNav();
      $('info-dialog').showModal();
    });
  }

  // ---------- Global clicks ----------
  document.addEventListener('click', (e) => {
    const t = e.target;
    const li = t.closest('[data-login]');
    if (li) { e.preventDefault(); openLogin(); return; }
    const inf = t.closest('[data-info]');
    if (inf) { e.preventDefault(); openInfo(inf.dataset.info); return; }
    if (t.closest('[data-logout]')) {
      store.del(SESSION);
      try { sessionStorage.removeItem('sigmah.ws'); } catch (err) { /* blocked */ } // lock the private workspace again
      if (PAGE === 'dashboard') location.href = url(''); else renderUtil();
      return;
    }
    if (t.closest('[data-theme-toggle]')) { setTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'); return; }
  });

  // ---------- Menu: About dropdown + mobile slide-in panel ----------
  const nav = $('sg-nav'), menuBtn = $('menu-btn'), scrim = $('nav-scrim');
  const drop = nav.querySelector('[data-drop]'), dropBtn = $('about-btn');
  const desktop = window.matchMedia('(min-width: 992px)');
  function setDrop(open) { drop.classList.toggle('open', open); dropBtn.setAttribute('aria-expanded', String(open)); }
  dropBtn.addEventListener('click', () => setDrop(!drop.classList.contains('open')));
  drop.addEventListener('mouseenter', () => { if (desktop.matches) setDrop(true); });
  drop.addEventListener('mouseleave', () => { if (desktop.matches) setDrop(false); });
  drop.addEventListener('focusout', (e) => { if (desktop.matches && !drop.contains(e.relatedTarget)) setDrop(false); });
  document.addEventListener('click', (e) => { if (desktop.matches && !drop.contains(e.target)) setDrop(false); });
  function openNav() {
    nav.classList.add('open'); scrim.classList.add('show'); body.classList.add('nav-open');
    nav.querySelector('.nav-close').hidden = false;
    menuBtn.setAttribute('aria-expanded', 'true');
    if (NAV === 'about') setDrop(true);
    nav.querySelector('.nav-close button').focus();
  }
  function closeNav() {
    if (!nav.classList.contains('open')) return;
    nav.classList.remove('open'); scrim.classList.remove('show'); body.classList.remove('nav-open');
    menuBtn.setAttribute('aria-expanded', 'false');
    menuBtn.focus();
  }
  menuBtn.addEventListener('click', openNav);
  scrim.addEventListener('click', closeNav);
  nav.querySelector('[data-close-nav]').addEventListener('click', closeNav);
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (nav.classList.contains('open')) closeNav();
    else if (drop.classList.contains('open')) { setDrop(false); dropBtn.focus(); }
  });
  desktop.addEventListener('change', () => { closeNav(); setDrop(false); nav.querySelector('.nav-close').hidden = true; });

  // Sticky header: blur + 92% opacity after scrolling; back-to-top button
  const header = $('sg-header'), toTop = $('to-top');
  const onScroll = () => { header.classList.toggle('scrolled', window.scrollY > 8); toTop.classList.toggle('show', window.scrollY > 600); };
  window.addEventListener('scroll', onScroll, { passive: true }); onScroll();
  toTop.addEventListener('click', () => window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));

  // ---------- Site data: tagline, contact strip, footer ----------
  const waLink = (n) => 'https://wa.me/' + String(n).replace(/[^\d]/g, '');
  const telLink = (n) => 'tel:' + String(n).replace(/[^\d+]/g, '');
  const SOCIAL = [['scholar', 'Google Scholar', 'scholar'], ['github', 'GitHub', 'gh'], ['linkedin', 'LinkedIn', 'linkedin'], ['facebook', 'Facebook', 'facebook'], ['youtube', 'YouTube', 'youtube']];
  function footerHTML(site) {
    const contact = [];
    if (site.email) contact.push(`<li>${icon('mail')}<a href="mailto:${esc(site.email)}">${esc(site.email)}</a></li>`);
    if (site.address) contact.push(`<li>${icon('pin')}<span>${esc(site.address)}</span></li>`);
    if (!site.whatsapp && site.phone) contact.push(`<li>${icon('phone')}<a href="${telLink(site.phone)}">${esc(site.phone)}</a></li>`);
    // WhatsApp and the social accounts sit behind icon buttons (number / address shown on hover only)
    const buttons = [];
    if (site.whatsapp) buttons.push([waLink(site.whatsapp), 'WhatsApp', 'wa', `WhatsApp ${site.whatsapp}`]);
    SOCIAL.filter(([k]) => site.socials && site.socials[k]).forEach(([k, label, ic]) =>
      buttons.push([site.socials[k], label, ic, site.socials[k].replace(/^https?:\/\/(www\.)?/, '')]));
    const socials = buttons.map(([href, label, ic, tip]) =>
      `<li><a href="${esc(href)}" rel="noopener" target="_blank" title="${esc(tip)}" aria-label="${esc(label)} (opens in a new tab)"><span class="s-ico">${icon(ic)}</span><small>${label}</small></a></li>`).join('');
    const links = MENU.filter(([, , h]) => h !== null).map(([, l, h]) => `<li><a href="${url(h)}">${l}</a></li>`);
    links.splice(1, 0, `<li><a href="${url('about/')}">About</a></li>`);
    return `<footer class="sg-footer"><div class="container">
      <div class="foot-brand">
        <a class="brand" href="${url('')}"><span class="logo-tile" aria-hidden="true">Σ</span><span class="brand-name">${esc(site.name || 'SIGMAH Research Lab')}</span></a>
        ${site.tagline ? `<p class="tagline">${esc(site.tagline)}</p>` : ''}
      </div>
      ${contact.length ? `<ul class="foot-contact">${contact.join('')}</ul>` : ''}
      ${socials ? `<ul class="socials foot-socials" aria-label="SIGMAH online">${socials}</ul>` : ''}
      <ul class="foot-links" aria-label="Site links">${links.join('')}
        <li><button type="button" data-info="notice">Notice</button></li>
        <li><button type="button" data-info="blog">Blog</button></li>
        <li><a href="${url('register/')}">Register</a></li>
        <li><button type="button" data-login data-auth-foot>Log in</button></li>
      </ul>
      <hr class="foot-rule">
      <div class="foot-base">
        <span>© ${new Date().getFullYear()} ${esc(site.name || 'SIGMAH Research Lab')}. All rights reserved.</span>
      </div>
    </div></footer>`;
  }
  const siteReady = data('site').then((site) => {
    document.querySelectorAll('[data-site]').forEach((el) => { const v = site[el.dataset.site]; if (v) el.textContent = v; });
    const left = [];
    if (site.email) left.push(`<a href="mailto:${esc(site.email)}">${icon('mail')}${esc(site.email)}</a>`);
    if (site.whatsapp) left.push(`<a href="${waLink(site.whatsapp)}" rel="noopener">${icon('wa')}WhatsApp</a>`);
    if (site.socials && site.socials.github) left.push(`<a href="${esc(site.socials.github)}" rel="noopener">${icon('gh')}GitHub</a>`);
    $('util-left').innerHTML = left.join('');
    main.insertAdjacentHTML('afterend', footerHTML(site));
    renderUtil();
    return site;
  }).catch(() => {
    main.insertAdjacentHTML('afterend', footerHTML({ name: 'SIGMAH Research Lab' }));
    return {};
  });

  // ---------- About pages: hide the ones with no data (checklist: no empty pages) ----------
  const aboutAvail = Promise.all([data('people'), data('achievements'), data('about')]).then(([pd, ach, about]) => {
    const people = (pd.people || []).filter((p) => !p.vacant);
    const avail = {
      about: true, vision: !!(about.vision && about.vision.statement), why: !!(about.why && about.why.length),
      director: !!(about.director && about.director.message && about.director.message.length && people.some((p) => p.group === 'director')),
      ethics: people.some((p) => p.committee_role),
      administration: people.some((p) => p.admin_roles && p.admin_roles.length),
      achievements: !!(ach.items && ach.items.length),
    };
    nav.querySelectorAll('[data-about]').forEach((li) => { li.hidden = !avail[li.dataset.about]; });
    return avail;
  }).catch(() => ({ about: true }));

  // ---------- Old single-page links (#/research, #team …) → new pages ----------
  if (PAGE === 'home' && location.hash) {
    const h = location.hash;
    const MAP = { '#/research#projects': 'projects/', '#/research': 'research/', '#/publications': 'publications/', '#/people': 'people/',
      '#/news': 'news/', '#/opportunities': 'join/', '#team': 'people/', '#research': 'research/', '#projects': 'projects/',
      '#publications': 'publications/', '#join': 'join/' };
    const hit = MAP[h] || MAP[h.split('#').slice(0, 2).join('#')];
    if (hit) location.replace(url(hit));
  }

  window.SG = { ROOT, url, data, esc, slugify, initials, icon, fmtDate, heading, store, setTitle, setBanner, siteReady, aboutAvail, PAGE, SESSION, getSession };
})();
