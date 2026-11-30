// Renders a Sigmah member profile from assets/people.json.
// Each people/<id>/index.html sets <body data-person="<id>"> and loads this file.
(function () {
  const ROOT = new URL('../', document.currentScript.src); // site root (…/sigmahlab/)
  const DATA = new URL('assets/people.json', ROOT);
  const id = document.body.dataset.person;

  // Theme: same choice as the main site
  const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
  let theme = store.get('sigmah.theme');
  if (theme !== 'dark' && theme !== 'light') theme = window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', theme);

  const ICONS = {
    github: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2C6.5 2 2 6.6 2 12.2c0 4.5 2.9 8.3 6.8 9.6.5.1.7-.2.7-.5v-1.8c-2.8.6-3.4-1.2-3.4-1.2-.4-1.2-1.1-1.5-1.1-1.5-.9-.6.1-.6.1-.6 1 .1 1.5 1 1.5 1 .9 1.6 2.4 1.1 2.9.8.1-.7.4-1.1.6-1.4-2.2-.3-4.6-1.1-4.6-5 0-1.1.4-2 1-2.7-.1-.3-.4-1.3.1-2.7 0 0 .8-.3 2.8 1a9.4 9.4 0 0 1 5 0c1.9-1.3 2.7-1 2.7-1 .6 1.4.2 2.4.1 2.7.6.7 1 1.6 1 2.7 0 3.9-2.3 4.7-4.6 5 .4.3.7.9.7 1.9v2.8c0 .3.2.6.7.5A10.2 10.2 0 0 0 22 12.2C22 6.6 17.5 2 12 2z"/></svg>',
    linkedin: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="2.5" width="19" height="19" rx="3" fill="#0A66C2"/><path fill="#fff" d="M7 10h2.3v7H7zm1.15-3.6a1.3 1.3 0 1 1 0 2.6 1.3 1.3 0 0 1 0-2.6zM11 10h2.2v1c.4-.7 1.2-1.2 2.4-1.2 2.2 0 2.6 1.4 2.6 3.3V17H16v-3.4c0-.9 0-1.9-1.2-1.9s-1.4.9-1.4 1.8V17H11z"/></svg>',
    orcid: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#A6CE39"/><path fill="#fff" d="M8.2 9.6h1.4v7.1H8.2zm.7-2.7a.9.9 0 1 1 0 1.8.9.9 0 0 1 0-1.8zm2.4 2.7h3c2.6 0 3.8 1.9 3.8 3.6 0 1.8-1.4 3.6-3.8 3.6h-3zm1.4 1.2v4.8h1.5c2.1 0 2.5-1.6 2.5-2.4 0-1.3-.8-2.4-2.6-2.4z"/></svg>',
    scholar: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M12 3 1.5 10.5 5 13v4.5c0 2.2 3.1 4 7 4s7-1.8 7-4V13l3.5-2.5z"/><circle cx="12" cy="15" r="3.6" fill="#fff"/><circle cx="12" cy="15" r="2.2" fill="#4285F4"/></svg>',
    researchgate: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="2.5" width="19" height="19" rx="3" fill="#00CCBB"/><text x="12" y="16.4" text-anchor="middle" font-family="Georgia,serif" font-size="10" font-weight="700" fill="#fff">R<tspan font-size="6.5" dy="-3.5">G</tspan></text></svg>',
  };
  const LINKS = [
    ['github', 'GitHub', (v) => `https://github.com/${v}`],
    ['linkedin', 'LinkedIn', (v) => /^https?:/.test(v) ? v : `https://www.linkedin.com/in/${v}`],
    ['orcid', 'ORCID', (v) => `https://orcid.org/${v}`],
    ['scholar', 'Google Scholar', (v) => /^https?:/.test(v) ? v : `https://scholar.google.com/citations?user=${v}`],
    ['researchgate', 'ResearchGate', (v) => /^https?:/.test(v) ? v : `https://www.researchgate.net/profile/${v}`],
  ];
  const PERSON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>';

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const app = document.getElementById('app');
  const home = ROOT.href;
  const people = ROOT.href + '#/people';

  function shell(inner) {
    return `
      <a class="skip" href="#main">Skip to content</a>
      <header class="top"><div class="wrap">
        <a class="brand" href="${home}"><b>Sigmah</b> Research Lab</a>
        <div class="top-right">
          <a class="top-link" href="${people}"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>People</a>
          <button class="icon-btn" type="button" id="theme" aria-label="Switch colour theme">
            <svg class="i-moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>
            <svg class="i-sun" viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></g></svg>
          </button>
        </div>
      </div></header>
      <main id="main"><div class="wrap">${inner}</div></main>
      <footer class="foot"><div class="wrap"><span>© 2026 Sigmah Research Lab. All rights reserved.</span><a href="${home}">sigmahlab.github.io/sigmahlab</a></div></footer>`;
  }
  function wireTheme() {
    const b = document.getElementById('theme');
    const label = () => b.setAttribute('aria-label', theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
    label();
    b.addEventListener('click', () => { theme = theme === 'dark' ? 'light' : 'dark'; document.documentElement.setAttribute('data-theme', theme); store.set('sigmah.theme', theme); label(); });
  }

  function render(p, groups) {
    const group = groups.find((g) => g.id === p.group);
    const links = LINKS.filter(([k]) => p.links && p.links[k]).map(([k, label, url]) =>
      `<li><a href="${esc(url(p.links[k]))}" rel="noopener me">${ICONS[k]}${label}</a></li>`).join('');
    const progress = p.progress || [];
    const progressHtml = progress.length
      ? `<ul class="progress">${progress.map((w) => {
          const pct = Math.max(0, Math.min(100, Number(w.percent) || 0));
          return `<li>
            <div class="p-top"><b>${esc(w.title)}</b><span>${pct}%</span></div>
            <div class="track" role="progressbar" aria-label="${esc(w.title)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><div class="fill${pct >= 100 ? ' done' : ''}" data-pct="${pct}"></div></div>
            ${w.note || w.updated ? `<p class="p-note">${w.note ? esc(w.note) : ''}${w.note && w.updated ? ' · ' : ''}${w.updated ? 'Updated ' + esc(w.updated) : ''}</p>` : ''}
          </li>`; }).join('')}</ul>`
      : '<p class="empty">No work in progress listed yet.</p>';
    const initials = p.initials || p.name.split(' ').map((w) => w[0]).slice(0, 2).join('');
    const avatar = p.photo ? `<div class="avatar"><img src="${esc(new URL(p.photo, ROOT).href)}" alt=""></div>`
      : p.vacant ? `<div class="avatar avatar-vacant">${PERSON}</div>`
      : `<div class="avatar" aria-hidden="true">${esc(initials)}</div>`;

    document.title = `${p.vacant ? p.role : p.name} · Sigmah Research Lab`;
    app.innerHTML = shell(`
      <article class="hero" aria-labelledby="name">
        ${avatar}
        <div>
          ${p.vacant
            ? `<h1 id="name">${esc(p.role)}</h1>
               <p class="meta"><span>Name to be announced</span><span class="dot" aria-hidden="true">•</span><span>Sigmah Research Lab</span></p>
               ${group && group.note ? `<p class="affil">${esc(group.note)}</p>` : ''}`
            : `<h1 id="name">${esc(p.name)}</h1>
               <p class="meta"><span>${esc(p.role)}</span><span class="dot" aria-hidden="true">•</span><span>${group && group.id === 'haven' ? esc(group.name) + ', ' : ''}Sigmah Research Lab</span></p>
               ${p.university ? `<p class="affil"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9l9-5 9 5-9 5z"/><path d="M7 11.5V16c0 1.4 2.2 3 5 3s5-1.6 5-3v-4.5"/></svg><span>${p.department ? esc(p.department) + ', ' : ''}${esc(p.university)}</span></p>` : ''}`}
          ${links ? `<ul class="links" aria-label="Profiles">${links}</ul>` : '<p class="links-empty">Profile links coming soon.</p>'}
        </div>
      </article>

      ${p.bio ? `<section class="block" aria-labelledby="about"><h2 id="about">about</h2><p class="bio">${esc(p.bio)}</p></section>` : ''}

      <div class="grid2-wrap">
        <section class="block" aria-labelledby="work">
          <h2 id="work">work in progress</h2>
          <p class="block-sub">Current work and how far along it is.</p>
          ${progressHtml}
        </section>
        <section class="block" aria-labelledby="skills">
          <h2 id="skills">skills</h2>
          ${p.skills && p.skills.length ? `<ul class="skills">${p.skills.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>` : '<p class="empty">Skills coming soon.</p>'}
        </section>
      </div>

      <div class="actions">
        <button class="btn" type="button" id="share"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>Copy profile link</button>
        <button class="btn" type="button" id="print"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 9V3h10v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/></svg>Save as PDF</button>
        <span class="btn-msg" id="msg" role="status" aria-live="polite"></span>
      </div>`);
    wireTheme();

    requestAnimationFrame(() => requestAnimationFrame(() => {
      document.querySelectorAll('.fill[data-pct]').forEach((f) => { f.style.width = f.dataset.pct + '%'; });
    }));
    document.getElementById('print').addEventListener('click', () => window.print());
    document.getElementById('share').addEventListener('click', async () => {
      const msg = document.getElementById('msg');
      try { await navigator.clipboard.writeText(location.href.split('#')[0]); msg.textContent = 'Link copied.'; }
      catch { msg.textContent = location.href.split('#')[0]; }
    });
  }

  fetch(DATA, { cache: 'no-cache' })
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then((d) => {
      const p = d.people.find((x) => x.id === id);
      if (!p) throw new Error('missing');
      render(p, d.groups);
    })
    .catch(() => {
      app.innerHTML = shell(`<div class="notfound"><h1>Profile not found</h1><p>This profile may have moved.</p><a class="btn" href="${people}">See all people</a></div>`);
      wireTheme();
    });
})();
