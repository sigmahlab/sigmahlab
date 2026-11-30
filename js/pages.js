/* SIGMAH Research Lab: page renderers (spec section 5).
   Every page reads the data/*.json files; empty sections are not rendered. */
(function () {
  'use strict';
  const SG = window.SG;
  const { url, data, esc, slugify, initials, icon, fmtDate, heading } = SG;
  const main = document.getElementById('main');
  const body = document.body;
  const PAGE = body.dataset.page;

  // ---------- Shared bits ----------
  const STATUS = {
    published: ['b-green', 'Published'], accepted: ['b-green', 'Accepted'], camera: ['b-blue', 'Camera Ready Submitted'],
    review: ['b-yellow', 'Under Review'], submitted: ['b-red', 'Submitted'],
  };
  const TYPE = { journal: 'Journal', conference: 'Conference', chapter: 'Book chapter', preprint: 'Preprint' };
  const COMMITTEE = { head: 'Head of Committee', member: 'Committee Member' };
  const section = (inner, cls) => `<section class="section${cls ? ' ' + cls : ''}"><div class="container">${inner}</div></section>`;
  const arrow = icon('arrow');
  const more = (href, label) => `<a class="more-link" href="${url(href)}">${esc(label)} ${arrow}</a>`;
  const byDateDesc = (a, b) => String(b.date).localeCompare(String(a.date));
  const newsSlug = (n) => slugify(`${n.date} ${n.title}`);
  const withSlug = (areas) => areas.map((a) => ({ ...a, slug: slugify(a.name) }));
  /* Links written in data files are relative to the site root; make them work from any page depth. */
  function fixLinks(root) {
    root.querySelectorAll('a[href]').forEach((a) => {
      const h = a.getAttribute('href');
      if (h && !/^(https?:|mailto:|tel:|#|\/)/.test(h) && !a.dataset.fixed) { a.href = url(h); a.dataset.fixed = '1'; }
    });
  }
  function fail(msg) { main.innerHTML = section(`<p class="none-msg">${msg}</p>`); }
  function notFound(what, back, backLabel) {
    SG.setTitle(`${what} not found`, '');
    main.innerHTML = section(`<div class="notice-box"><span class="dlg-icon">${icon('search', '')}</span><div><h3>We couldn’t find that ${what.toLowerCase()}.</h3><p>It may have moved. <a href="${url(back)}">${esc(backLabel)}</a></p></div></div>`);
  }

  function avatarHTML(p, big) {
    if (p.photo) return `<img src="${esc(url(p.photo))}" alt="${esc(p.vacant ? p.title : p.name)}" loading="lazy">`;
    if (p.vacant) return `<span class="initials vacant" role="img" aria-label="${esc(p.title)}, name to be announced">${icon('user', '')}</span>`;
    return `<span class="initials" role="img" aria-label="${esc(p.name)}"${big ? ' style="font-size:64px"' : ''}>${esc(initials(p.name))}</span>`;
  }
  function roleTags(p) {
    const t = [];
    if (p.committee_role && COMMITTEE[p.committee_role]) t.push(COMMITTEE[p.committee_role]);
    (p.admin_roles || []).forEach((r) => t.push(r));
    return t;
  }
  const ghUser = (v) => String(v || '').replace(/^https?:\/\/(www\.)?github\.com\//i, '').replace(/\/+$/, '');
  /* 3.4 Person card: the whole card opens the profile; the GitHub chip under the photo opens GitHub. */
  function personCard(p, extraTags) {
    const tags = (extraTags || roleTags(p));
    const gh = !p.vacant && p.links && p.links.github ? ghUser(p.links.github) : '';
    return `<li data-areas="${esc((p.areas || []).join(' '))}"${p.vacant ? ' data-vacant' : ''}><article class="person">
      <div class="photo">${avatarHTML(p)}</div>
      ${gh ? `<a class="gh-chip" href="https://github.com/${esc(gh)}" rel="noopener" target="_blank" aria-label="${esc(p.name)} on GitHub (opens in a new tab)" title="github.com/${esc(gh)}">${icon('gh')}<span>${esc(gh)}</span>${icon('ext', 'ico ext')}</a>` : ''}
      <div class="body">
        <h3><a class="stretch" href="${url(`people/${p.id}/`)}">${esc(p.vacant ? p.title : p.name)}</a></h3>
        ${p.vacant ? '<p class="degree">Name to be announced</p>' : `<p class="title">${esc(p.title)}</p>`}
        ${tags.length ? `<ul class="tags">${tags.map((t) => `<li class="tag">${esc(t)}</li>`).join('')}</ul>` : ''}
        ${p.degree ? `<p class="degree">${esc(p.degree)}</p>` : ''}
        ${p.institution ? `<p class="inst">${esc(p.institution)}</p>` : ''}
        <span class="more" aria-hidden="true">View profile ${icon('arrow')}</span>
      </div></article></li>`;
  }

  /* Citation card: one style everywhere. Authors are deliberately not shown. */
  function citeCard(p, opts) {
    const o = opts || {};
    const [cls, label] = STATUS[p.status] || ['b-grey', p.status || ''];
    const where = [`<i>${esc(p.venue)}</i>`];
    if (p.volume) where.push(`vol. ${esc(p.volume)}`);
    if (p.pages) where.push(`pp. ${esc(p.pages)}`);
    if (!String(p.venue).includes(String(p.year))) where.push(esc(p.year));
    const badges = [`<span class="badge ${cls}">${esc(label)}${p.status_note ? ' · ' + esc(p.status_note) : ''}</span>`,
      `<span class="badge b-teal">${esc(TYPE[p.type] || p.type)}</span>`];
    if (p.index) badges.push(`<span class="badge b-grey">${esc(p.index)}</span>`);
    if (p.quartile) badges.push(`<span class="badge b-orange">${esc(p.quartile)}</span>`);
    if (p.impact_factor) badges.push(`<span class="badge b-grey">IF ${esc(p.impact_factor)}</span>`);
    const actions = [];
    if (p.doi) actions.push(`<a class="btn btn-secondary btn-sm" href="https://doi.org/${esc(p.doi)}" rel="noopener">${icon('link')}DOI</a>`);
    if (p.pdf) actions.push(`<a class="btn btn-secondary btn-sm" href="${esc(/^https?:/.test(p.pdf) ? p.pdf : url(p.pdf))}" rel="noopener">${icon('file')}PDF</a>`);
    if (p.bibtex) actions.push(`<button type="button" class="btn btn-secondary btn-sm" data-bibtex="${esc(p.id)}">${icon('quote')}BibTeX</button>`);
    const href = o.link ? url(`publications/#pub-${p.id}`) : null;
    return `<li class="cite"${o.link ? '' : ` id="pub-${esc(p.id)}"`} data-pub="${esc(p.id)}">
      <span class="abbr ${esc(p.type)}">${esc(p.abbr || TYPE[p.type] || '')}</span>
      <div>
        <h3>${href ? `<a href="${href}" style="color:inherit;text-decoration:none">${esc(p.title)}</a>` : esc(p.title)}</h3>
        <p class="venue">${where.join(', ')}.</p>
        <div class="badges">${badges.join('')}</div>
        ${actions.length ? `<div class="actions">${actions.join('')}</div>` : ''}
      </div></li>`;
  }
  function bindBibtex(root, pubs) {
    root.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-bibtex]');
      if (!b) return;
      const p = pubs.find((x) => x.id === b.dataset.bibtex);
      const old = b.innerHTML;
      try { await navigator.clipboard.writeText(p.bibtex); b.innerHTML = `${icon('check')}Copied`; }
      catch (err) { window.prompt('Copy the BibTeX:', p.bibtex); }
      setTimeout(() => { b.innerHTML = old; }, 1800);
    });
  }
  const sortPubs = (list) => list.map((p, i) => [p, i]).sort((a, b) => (b[0].year - a[0].year) || (a[1] - b[1])).map((x) => x[0]);

  /* Original drawn cover: area colour, contour lines, a segmentation grid and the area icon. */
  function coverArt(colour, ic, seedText) {
    let seed = [...String(seedText)].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 233280, 11);
    const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    const id = 'g' + Math.floor(rnd() * 1e6);
    let cells = '';
    for (let y = 0; y < 6; y++) for (let x = 0; x < 9; x++) { const v = rnd(); if (v > 0.5) cells += `<rect x="${196 + x * 13}" y="${16 + y * 13}" width="11" height="11" rx="2" fill="#fff" opacity="${(v * 0.28).toFixed(2)}"/>`; }
    const lines = [0, 1, 2, 3, 4].map((i) => `<path d="M-10 ${150 - i * 18} C 60 ${120 - i * 18}, 120 ${175 - i * 18}, 200 ${140 - i * 18} S 290 ${100 - i * 18}, 330 ${120 - i * 18}" fill="none" stroke="#fff" stroke-opacity=".18" stroke-width="1.3"/>`).join('');
    return `<svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0E3F4B"/><stop offset="1" stop-color="${esc(colour)}"/></linearGradient></defs>
      <rect width="320" height="180" fill="url(#${id})"/>${lines}${cells}
      <circle cx="78" cy="86" r="38" fill="#fff" fill-opacity=".12"/>
      <use href="#i-${esc(ic)}" x="54" y="62" width="48" height="48" style="color:#fff"/></svg>`;
  }
  function heroArt() {
    // Original illustration: an aerial field scene with a segmentation mask drawn over it.
    const strips = [['#2F6B4F', 'M0 40 L170 0 L230 0 L40 80Z'], ['#3D7D57', 'M40 80 L230 0 L300 0 L80 130Z'], ['#4C8B5A', 'M80 130 L300 0 L380 0 L120 190Z'],
      ['#5E9A62', 'M120 190 L380 0 L460 0 L170 250Z'], ['#3B7352', 'M170 250 L460 0 L520 0 L520 40 L220 310Z'], ['#4F8558', 'M220 310 L520 40 L520 140 L280 380Z'],
      ['#63A06A', 'M280 380 L520 140 L520 260 L360 420 L300 420Z'], ['#376C4D', 'M0 40 L40 80 L80 130 L120 190 L170 250 L220 310 L280 380 L300 420 L0 420Z']];
    let px = '';
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) px += `<rect x="${330 + x * 20}" y="${250 + y * 20}" width="18" height="18" rx="2" fill="#E08A3C" opacity="${((x + y) % 3 === 0 ? 0.55 : 0.22).toFixed(2)}"/>`;
    return `<svg class="hero-art" viewBox="0 0 520 420" role="img" aria-label="Illustration: an aerial view of fields with a coloured segmentation mask marking one field and the road">
      <rect width="520" height="420" fill="#1A4A3A"/>${strips.map(([c, d]) => `<path d="${d}" fill="${c}"/>`).join('')}
      <path d="M0 300 C 120 270, 220 330, 520 230" stroke="#C9B48A" stroke-width="16" fill="none"/>
      <path d="M0 300 C 120 270, 220 330, 520 230" stroke="#4FA3A5" stroke-width="22" fill="none" opacity=".45"/>
      <path d="M80 130 L300 0 L380 0 L120 190Z" fill="#E08A3C" opacity=".38" stroke="#F5AC66" stroke-width="3" stroke-dasharray="8 6"/>
      ${px}
      <g font-family="Inter, sans-serif" font-size="13" font-weight="600">
        <rect x="200" y="58" width="74" height="26" rx="13" fill="#0F1E2E" opacity=".85"/><text x="237" y="76" fill="#F5AC66" text-anchor="middle">field 0.97</text>
        <rect x="24" y="250" width="74" height="26" rx="13" fill="#0F1E2E" opacity=".85"/><text x="61" y="268" fill="#8FD3D4" text-anchor="middle">road 0.94</text>
      </g>
      <rect x="1" y="1" width="518" height="418" rx="16" fill="none" stroke="rgba(255,255,255,.25)" stroke-width="2"/></svg>`;
  }
  function aboutArt() {
    // Original illustration: a scan with a vessel-like structure and its segmentation outline.
    return `<div class="art"><svg viewBox="0 0 480 320" role="img" aria-label="Illustration: a scan with thin branching structures outlined by a segmentation model">
      <defs><radialGradient id="scan" cx=".5" cy=".5" r=".6"><stop offset="0" stop-color="#2B5E6B"/><stop offset="1" stop-color="#0E3F4B"/></radialGradient></defs>
      <rect width="480" height="320" fill="url(#scan)"/>
      <circle cx="240" cy="160" r="128" fill="none" stroke="#4FA3A5" stroke-opacity=".35" stroke-width="2"/>
      <g fill="none" stroke="#CFE7E8" stroke-opacity=".55" stroke-width="5" stroke-linecap="round">
        <path d="M150 260 C 190 210, 200 170, 240 150 S 300 100, 330 60"/><path d="M240 150 C 270 170, 300 200, 350 210"/><path d="M200 190 C 170 170, 150 140, 130 100"/><path d="M290 112 C 310 130, 340 130, 370 120"/>
      </g>
      <g fill="none" stroke="#E08A3C" stroke-width="2" stroke-dasharray="6 5" stroke-linecap="round">
        <path d="M150 260 C 190 210, 200 170, 240 150 S 300 100, 330 60"/><path d="M240 150 C 270 170, 300 200, 350 210"/><path d="M200 190 C 170 170, 150 140, 130 100"/><path d="M290 112 C 310 130, 340 130, 370 120"/>
      </g>
      <g font-family="Inter, sans-serif" font-size="12" font-weight="600"><rect x="300" y="226" width="140" height="28" rx="14" fill="#0F1E2E" opacity=".85"/><text x="370" y="245" text-anchor="middle" fill="#F5AC66">uncertainty ±0.03</text></g>
    </svg></div>`;
  }

  function infoCard(o) {
    const tag = o.href ? 'a' : 'div';
    return `<li><${tag} class="info"${o.href ? ` href="${url(o.href)}"` : ''} style="--c:${esc(o.colour || 'var(--sg-teal-500)')}">
      <span class="icon">${icon(o.icon || 'spark', '')}</span>
      <h3>${esc(o.title)}</h3>
      ${o.text ? `<p>${esc(o.text)}</p>` : ''}
      ${o.foot ? `<div class="info-foot">${o.foot}</div>` : ''}
    </${tag}></li>`;
  }
  function areaCard(a, pubs, projs) {
    const np = pubs.filter((p) => (p.areas || []).includes(a.slug)).length;
    const nj = projs.filter((p) => (p.areas || []).includes(a.slug)).length;
    const counts = [np ? `${np} publication${np === 1 ? '' : 's'}` : '', nj ? `${nj} project${nj === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ');
    return infoCard({ href: `research/${a.slug}/`, colour: a.colour, icon: a.icon, title: a.name, text: a.description,
      foot: `${counts ? `<span class="badge b-grey">${counts}</span>` : ''}<span class="go">Explore ${icon('arrow')}</span>` });
  }

  function projectCard(p, ctx) {
    const area = ctx.areas.find((a) => a.slug === (p.areas || [])[0]) || {};
    const members = (p.members || []).map((id) => ctx.people.find((x) => x.id === id)).filter(Boolean);
    const buttons = [];
    if (p.publication && ctx.pubs.some((x) => x.id === p.publication)) buttons.push(`<a class="btn btn-secondary btn-sm" href="${url(`publications/#pub-${p.publication}`)}">${icon('file')}Paper</a>`);
    if (p.links && p.links.code) buttons.push(`<a class="btn btn-secondary btn-sm" href="${esc(p.links.code)}" rel="noopener">${icon('gh')}Code</a>`);
    if (p.links && p.links.demo) buttons.push(`<a class="btn btn-secondary btn-sm" href="${esc(p.links.demo)}" rel="noopener">${icon('play')}Demo</a>`);
    const areaNames = (p.areas || []).map((s) => ctx.areas.find((a) => a.slug === s)).filter(Boolean);
    return `<li><article class="project">
      <div class="cover">${p.cover ? `<img src="${esc(url(p.cover))}" alt="${esc(p.title)}" loading="lazy">` : coverArt(area.colour || '#1F6F7A', area.icon || 'layers', p.title)}</div>
      <div class="body">
        <div class="meta"><span class="badge ${p.status === 'completed' ? 'b-grey' : 'b-green'}">${p.status === 'completed' ? 'Completed' : 'Ongoing'}</span>
          ${areaNames.map((a) => `<a class="badge b-teal" href="${url(`research/${a.slug}/`)}" style="text-decoration:none">${esc(a.name)}</a>`).join('')}</div>
        <h3>${esc(p.title)}</h3>
        <p class="summary">${esc(p.summary)}</p>
        <div class="foot">
          ${members.length ? `<ul class="avatars" aria-label="Team">${members.map((m) => `<li><a href="${url(`people/${m.id}/`)}" title="${esc(m.name)}">${m.photo ? `<img src="${esc(url(m.photo))}" alt="${esc(m.name)}">` : esc(initials(m.name))}</a></li>`).join('')}</ul>` : '<span></span>'}
          ${buttons.length ? `<div class="btn-row" style="gap:8px">${buttons.join('')}</div>` : ''}
        </div>
      </div></article></li>`;
  }
  function newsItem(n) {
    const m = String(n.date).match(/^(\d{4})-(\d{2})(?:-(\d{2}))?/);
    const mon = m ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(m[2]) - 1] : '';
    return `<li class="news-item">
      <time class="date" datetime="${esc(n.date)}"><b>${m && m[3] ? Number(m[3]) : mon}</b><span>${m && m[3] ? mon + ' ' : ''}${m ? m[1] : ''}</span></time>
      <div><h3><a href="${url(`news/${newsSlug(n)}/`)}">${esc(n.title)}</a></h3>${n.summary ? `<p>${esc(n.summary)}</p>` : ''}</div></li>`;
  }

  // ---------- 5.1 Home ----------
  async function home() {
    const [site, about, pd, pubD, areaD, projD, newsD] = await Promise.all(['site', 'about', 'people', 'publications', 'areas', 'projects', 'news'].map(data));
    const people = pd.people.filter((p) => !p.vacant && p.group !== 'alumni');
    const pubs = sortPubs(pubD.items), areas = withSlug(areaD.items), projs = projD.items;
    const unis = new Set(people.map((p) => p.institution).filter(Boolean));
    const stats = [
      [pubs.length, 'Publications'], [pubs.filter((p) => p.quartile === 'Q1').length, 'Q1 papers'], [people.length, 'Members'],
      [(site.partners || []).length, 'Partner institutions'], [areas.length, 'Research areas'], [unis.size, 'Universities represented'],
    ].filter(([n]) => n > 0).slice(0, 4);
    const hero = site.hero || {};
    const news = newsD.items.slice().sort(byDateDesc).slice(0, 3);
    main.innerHTML = `
      <section class="hero"><svg class="pattern" viewBox="0 0 1200 600" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => `<path d="M-40 ${520 - i * 46} C 260 ${420 - i * 46}, 420 ${600 - i * 46}, 700 ${480 - i * 46} S 1050 ${330 - i * 46}, 1260 ${420 - i * 46}" fill="none" stroke="currentColor" stroke-width="1.5"/>`).join('')}</svg>
        <div class="container">
          <div>
            ${hero.eyebrow ? `<span class="eyebrow"><i aria-hidden="true"></i>${esc(hero.eyebrow)}</span>` : ''}
            <h1>${esc(hero.headline || site.name)}</h1>
            <p>${esc(hero.mission || site.tagline)}</p>
            <div class="btn-row"><a class="btn btn-primary" href="${url('research/')}">Our Research ${icon('arrow')}</a><a class="btn btn-light" href="${url('join/')}">Join Us</a></div>
          </div>
          ${heroArt()}
        </div>
      </section>
      ${stats.length ? `<section><div class="container"><ul class="stats" aria-label="SIGMAH in numbers">${stats.map(([n, l]) => `<li class="stat"><b>${n}</b><span>${esc(l)}</span></li>`).join('')}</ul></div></section>` : ''}
      ${section(`<div class="two-col"><div>${heading('About SIGMAH')}<div class="prose"><p>${esc(about.intro[0])}</p></div>${more('about/', 'Read more')}</div>${aboutArt()}</div>`)}
      ${section(`${heading('Research Areas', { sub: `${areas.length} areas, one question: can people trust what the model tells them?` })}<ul class="info-grid three">${areas.map((a) => areaCard(a, pubs, projs)).join('')}</ul>${more('research/', 'All research areas')}`, 'soft')}
      ${pubs.length ? section(`${heading('Latest Publications')}<ol class="cites">${pubs.slice(0, 3).map((p) => citeCard(p, { link: true })).join('')}</ol>${more('publications/', 'All publications')}`) : ''}
      ${news.length ? section(`${heading('Latest News')}<ul class="news-list">${news.map(newsItem).join('')}</ul>${more('news/', 'All news')}`, 'soft') : ''}
      ${(site.partners || []).length ? section(`${heading('Our Partners')}<ul class="partners">${site.partners.map((p) => `<li>${p.url ? `<a href="${esc(p.url)}" rel="noopener">` : ''}<img src="${esc(url(p.logo))}" alt="${esc(p.name)}">${p.url ? '</a>' : ''}</li>`).join('')}</ul>`) : ''}`;
  }

  // ---------- 5.2 About pages ----------
  async function aboutOverview() {
    const [about, avail] = await Promise.all([data('about'), SG.aboutAvail]);
    const PAGES = [['vision', 'Vision & Mission', 'target', 'What we are working toward, and how.'], ['director', 'Director’s Message', 'quote', 'A word from the lab’s director.'],
      ['ethics', 'Ethics Committee', 'shield', 'Who reviews studies that use data about people.'], ['administration', 'Lab Administration', 'users', 'The people who keep the lab running.'],
      ['achievements', 'Achievements', 'award', 'Papers, awards and milestones.'], ['why', 'Why SIGMAH', 'bulb', 'What makes the lab a good place to do research.']];
    main.innerHTML = section(`<div class="two-col">${'<div>' + heading('About SIGMAH') + `<div class="prose">${about.intro.map((p) => `<p>${esc(p)}</p>`).join('')}</div>` +
      (about.vision && about.vision.statement ? `<p class="statement" style="margin-top:28px">“${esc(about.vision.statement)}”</p>` : '') + '</div>'}${aboutArt()}</div>`) +
      section(`${heading('Explore')}<ul class="info-grid three">${PAGES.filter(([k]) => avail[k]).map(([k, t, ic, txt]) => infoCard({ href: `about/${k}/`, icon: ic, title: t, text: txt, foot: `<span class="go">Open ${icon('arrow')}</span>` })).join('')}</ul>`, 'soft');
  }
  async function guard(key) {
    const avail = await SG.aboutAvail;
    if (!avail[key]) { location.replace(url('about/')); return false; }
    return true;
  }
  async function vision() {
    if (!(await guard('vision'))) return;
    const v = (await data('about')).vision;
    main.innerHTML = section(`${heading('Our Vision')}<p class="statement">${esc(v.statement)}</p>`) +
      (v.goals && v.goals.length ? section(`${heading('Our Goals')}<ul class="info-grid">${v.goals.map((g) => infoCard({ icon: g.icon, title: g.title, text: g.text })).join('')}</ul>`, 'soft') : '') +
      (v.mission && v.mission.length ? section(`${heading('Our Mission')}<ol class="numbered">${v.mission.map((m) => `<li><p>${esc(m)}</p></li>`).join('')}</ol>`) : '');
  }
  async function director() {
    if (!(await guard('director'))) return;
    const [about, pd] = await Promise.all([data('about'), data('people')]);
    const d = about.director;
    const p = pd.people.find((x) => x.id === d.person) || pd.people.find((x) => x.group === 'director' && !x.vacant);
    main.innerHTML = section(`<div class="two-col top" style="grid-template-columns:1.4fr .6fr">
      <div class="prose">${d.message.map((m, i) => (i === 1 && d.quote ? `<blockquote class="pull">${esc(d.quote)}</blockquote>` : '') + `<p>${esc(m)}</p>`).join('')}
        <p style="margin-top:28px"><b>${esc(p.name)}</b><br><span class="muted">${esc(p.title)}${d.date ? ' · ' + fmtDate(d.date) : ''}</span></p></div>
      <aside class="card" style="text-align:center"><div class="photo" style="aspect-ratio:1;border-radius:16px;overflow:hidden">${avatarHTML(p, true)}</div>
        <h2 style="margin-top:16px;font:700 22px/1.3 var(--sg-font-display)">${esc(p.name)}</h2><p class="muted">${esc(p.title)}</p>
        <a class="more-link" style="margin-top:12px" href="${url(`people/${p.id}/`)}">Full profile ${arrow}</a></aside></div>`);
  }
  async function ethics() {
    if (!(await guard('ethics'))) return;
    const [about, pd] = await Promise.all([data('about'), data('people')]);
    const members = pd.people.filter((p) => !p.vacant && p.committee_role).sort((a, b) => (a.committee_role === 'head' ? -1 : 0) - (b.committee_role === 'head' ? -1 : 0));
    main.innerHTML = section(`${heading('Our Purpose')}<div class="prose"><p>${esc(about.ethics.purpose)}</p></div>`) +
      section(`${heading('Committee Members')}<ul class="people-grid">${members.map((p) => personCard(p, [COMMITTEE[p.committee_role] || p.committee_role])).join('')}</ul>`, 'soft');
  }
  async function administration() {
    if (!(await guard('administration'))) return;
    const [about, pd] = await Promise.all([data('about'), data('people')]);
    const units = (about.administration.units || []).map((u) => ({ ...u, people: [] }));
    const other = { name: 'Other Roles', roles: [], people: [] };
    pd.people.filter((p) => !p.vacant && p.admin_roles && p.admin_roles.length).forEach((p) => {
      const u = units.find((x) => p.admin_roles.some((r) => x.roles.includes(r))) || other; // each person appears once
      u.people.push(p);
    });
    main.innerHTML = units.concat(other).filter((u) => u.people.length).map((u, i) =>
      section(`${heading(u.name)}<ul class="people-grid">${u.people.map((p) => personCard(p, p.admin_roles)).join('')}</ul>`, i % 2 ? 'soft' : '')).join('');
  }
  async function achievements() {
    if (!(await guard('achievements'))) return;
    const a = (await data('achievements')).items.slice().sort(byDateDesc);
    const count = (t) => a.filter((x) => x.type === t).length;
    const tiles = [[a.length, 'Milestones'], [count('publication'), 'Publication milestones'], [count('award'), 'Awards'], [count('grant'), 'Grants'], [count('event'), 'Events']]
      .filter(([n]) => n > 0).slice(0, 4);
    main.innerHTML = section(`<ul class="stats static">${tiles.map(([n, l]) => `<li class="stat"><b>${n}</b><span>${l}</span></li>`).join('')}</ul>`) +
      section(`${heading('Timeline')}<ol class="timeline">${a.map((x) => `<li><time datetime="${esc(x.date)}">${fmtDate(x.date)}</time><h3>${x.link ? `<a href="${esc(x.link)}">${esc(x.title)}</a>` : esc(x.title)}</h3>${x.text ? `<p class="muted">${esc(x.text)}</p>` : ''}</li>`).join('')}</ol>`, 'soft');
    fixLinks(main);
  }
  async function why() {
    if (!(await guard('why'))) return;
    const w = (await data('about')).why;
    main.innerHTML = section(`${heading('Why SIGMAH', { split: 1, sub: 'Six reasons to do your research with us.' })}<ul class="info-grid three">${w.map((x) => infoCard({ icon: x.icon, title: x.title, text: x.text })).join('')}</ul>
      <div class="btn-row" style="margin-top:36px"><a class="btn btn-primary" href="${url('join/')}">Join Us ${arrow}</a><a class="btn btn-secondary" href="${url('contact/')}">Contact</a></div>`);
  }

  // ---------- 5.3 People ----------
  async function people() {
    const [pd, areaD] = await Promise.all([data('people'), data('areas')]);
    const areas = withSlug(areaD.items);
    const groups = pd.groups.map((g) => ({ ...g, list: pd.people.filter((p) => p.group === g.id) })).filter((g) => g.list.length);
    const real = (g) => g.list.filter((p) => !p.vacant).length;
    const usedAreas = areas.filter((a) => pd.people.some((p) => (p.areas || []).includes(a.slug)));
    main.innerHTML = section(`
      <div class="filters" role="search">
        <div class="filter-row"><b id="f-role">Role</b><div class="chips" role="group" aria-labelledby="f-role">
          <button type="button" class="chip" data-role="all" aria-pressed="true">All <span>${pd.people.filter((p) => !p.vacant).length}</span></button>
          ${groups.map((g) => `<button type="button" class="chip" data-role="${g.id}" aria-pressed="false">${esc(g.chip || g.name)} <span>${real(g)}</span></button>`).join('')}
        </div></div>
        ${usedAreas.length ? `<div class="filter-row"><label for="f-area" style="display:contents"><b>Area</b></label><select id="f-area" style="max-width:320px"><option value="">All research areas</option>${usedAreas.map((a) => `<option value="${a.slug}">${esc(a.name)}</option>`).join('')}</select></div>` : ''}
      </div>
      ${groups.map((g) => `<div class="group" data-group="${g.id}" style="margin-top:48px">${heading(g.name, { id: 'g-' + g.id, sub: g.note ? esc(g.note) : '' })}<ul class="people-grid">${g.list.map((p) => personCard(p)).join('')}</ul></div>`).join('')}
      <p class="none-msg" id="people-none" hidden>No one matches these filters.</p>`);
    main.querySelector('.group').style.marginTop = '0';
    let role = 'all', area = '';
    const apply = () => {
      let shown = 0;
      main.querySelectorAll('.group').forEach((g) => {
        let n = 0;
        g.querySelectorAll('.people-grid > li').forEach((li) => {
          const ok = !area || (!li.hasAttribute('data-vacant') && li.dataset.areas.split(' ').includes(area));
          li.hidden = !ok; if (ok) n++;
        });
        g.hidden = (role !== 'all' && g.dataset.group !== role) || n === 0;
        if (!g.hidden) shown += n;
      });
      const first = [...main.querySelectorAll('.group')].find((g) => !g.hidden);
      main.querySelectorAll('.group').forEach((g) => { g.style.marginTop = g === first ? '0' : '48px'; });
      main.querySelector('#people-none').hidden = shown > 0;
    };
    main.querySelector('.chips').addEventListener('click', (e) => {
      const c = e.target.closest('.chip'); if (!c) return;
      role = c.dataset.role;
      main.querySelectorAll('.chip').forEach((x) => x.setAttribute('aria-pressed', String(x === c)));
      apply();
    });
    const sel = main.querySelector('#f-area');
    if (sel) sel.addEventListener('change', () => { area = sel.value; apply(); });
  }

  const LINKS = [
    ['scholar', 'Google Scholar', 'scholar', '#4285F4', (v) => (/^https?:/.test(v) ? v : `https://scholar.google.com/citations?user=${encodeURIComponent(v)}`)],
    ['orcid', 'ORCID', 'orcid', '#A6CE39', (v) => (/^https?:/.test(v) ? v : `https://orcid.org/${v}`)],
    ['researchgate', 'ResearchGate', 'rg', '#00CCBB', (v) => (/^https?:/.test(v) ? v : `https://www.researchgate.net/profile/${encodeURIComponent(v)}`)],
    ['github', 'GitHub', 'gh', '', (v) => (/^https?:/.test(v) ? v : `https://github.com/${encodeURIComponent(v)}`)],
    ['linkedin', 'LinkedIn', 'linkedin', '#0A66C2', (v) => (/^https?:/.test(v) ? v : `https://www.linkedin.com/in/${encodeURIComponent(v)}`)],
  ];
  async function profile() {
    const id = body.dataset.id;
    const [pd, pubD, projD, areaD] = await Promise.all([data('people'), data('publications'), data('projects'), data('areas')]);
    const p = pd.people.find((x) => x.id === id);
    if (!p) return notFound('Profile', 'people/', 'See everyone on the People page.');
    const group = pd.groups.find((g) => g.id === p.group) || {};
    const areas = withSlug(areaD.items);
    const name = p.vacant ? p.title : p.name;
    SG.setTitle(name, 'People|people/');
    const tags = [group.name].concat(roleTags(p)).filter(Boolean);
    const links = LINKS.filter(([k]) => p.links && p.links[k]).map(([k, label, ic, col, mk]) =>
      `<li><a href="${esc(mk(p.links[k]))}" rel="noopener me">${icon(ic)}<span>${label}</span></a></li>`.replace('<svg class="ico"', `<svg class="ico"${col ? ` style="color:${col}"` : ''}`));
    const pubs = sortPubs(pubD.items.filter((x) => (x.member_slugs || []).includes(p.id)));
    const projs = projD.items.filter((x) => (x.members || []).includes(p.id));
    const myAreas = areas.filter((a) => (p.areas || []).includes(a.slug));
    const sections = [];
    if (p.vacant) sections.push(['about', 'About this role', `<div class="prose"><p>${esc(group.note || 'This role is part of the lab.')}</p><p>The name will be added when this role is filled. Interested? See <a href="${url('join/')}">Join Us</a>.</p></div>`]);
    if (p.bio) sections.push(['bio', 'Bio', `<div class="prose">${String(p.bio).split(/\n\n+/).map((x) => `<p>${esc(x)}</p>`).join('')}</div>`]);
    if (p.education && p.education.length) sections.push(['education', 'Education', `<ul class="edu">${p.education.map((e) => `<li><b>${esc(e.degree)}</b>${e.institution ? `<br>${esc(e.institution)}` : ''}${e.year ? ` <span class="muted">· ${esc(e.year)}</span>` : ''}</li>`).join('')}</ul>`]);
    if ((p.interests && p.interests.length) || myAreas.length) {
      sections.push(['interests', 'Research interests', `<ul class="chips">${myAreas.map((a) => `<li><a class="chip" style="text-decoration:none" href="${url(`research/${a.slug}/`)}">${icon(a.icon)}${esc(a.name)}</a></li>`).join('')}${(p.interests || []).map((t) => `<li><span class="chip static">${esc(t)}</span></li>`).join('')}</ul>`]);
    }
    if (pubs.length) sections.push(['publications', 'Publications', `<ol class="cites">${pubs.map((x) => citeCard(x, { link: true })).join('')}</ol>`]);
    if (projs.length) sections.push(['projects', 'Projects', `<ul class="proj-grid">${projs.map((x) => projectCard(x, { areas, people: pd.people, pubs: pubD.items })).join('')}</ul>`]);
    if (p.progress && p.progress.length) {
      sections.push(['progress', 'Work in progress', `<ul class="progress-list">${p.progress.map((w) => {
        const pct = Math.max(0, Math.min(100, Number(w.percent) || 0));
        return `<li><div class="top"><span>${esc(w.title)}</span><span>${pct}%</span></div>
          <div class="bar" role="progressbar" aria-label="${esc(w.title)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i data-pct="${pct}"${pct >= 100 ? ' class="done"' : ''}></i></div>
          ${w.note || w.updated ? `<p class="note">${esc(w.note || '')}${w.updated ? `${w.note ? ' · ' : ''}Updated ${fmtDate(w.updated)}` : ''}</p>` : ''}</li>`;
      }).join('')}</ul>`]);
    }
    if (p.skills && p.skills.length) sections.push(['skills', 'Skills', `<ul class="chips">${p.skills.map((s) => `<li><span class="chip static">${esc(s)}</span></li>`).join('')}</ul>`]);

    main.innerHTML = section(`
      <div class="profile-head">
        <div class="photo">${avatarHTML(p, true)}</div>
        <div>
          <h2>${esc(p.vacant ? 'Name to be announced' : p.name)}</h2>
          <p class="title">${esc(p.title)}</p>
          ${tags.length ? `<ul class="tags">${tags.map((t) => `<li class="tag">${esc(t)}</li>`).join('')}</ul>` : ''}
          ${p.degree ? `<p class="muted" style="margin-top:10px;font-style:italic">${esc(p.degree)}</p>` : ''}
          ${p.institution ? `<p class="inst">${esc(p.institution)}</p>` : ''}
          ${p.department ? `<p class="dept">${esc(p.department)}</p>` : ''}
          ${p.email ? `<p style="margin-top:10px">${icon('mail')} <a href="mailto:${esc(p.email)}">${esc(p.email)}</a></p>` : ''}
          ${links.length ? `<ul class="link-pills">${links.join('')}</ul>` : ''}
          <div class="btn-row" style="margin-top:18px">
            <button type="button" class="btn btn-quiet btn-sm" id="copy-link">${icon('copy')}Copy profile link</button>
            <button type="button" class="btn btn-quiet btn-sm" onclick="window.print()">${icon('file')}Save as PDF</button>
            <span class="form-msg" id="copy-msg" role="status" aria-live="polite"></span>
          </div>
        </div>
      </div>
      ${sections.length > 1 ? `<nav aria-label="Profile sections"><ul class="profile-tabs">${sections.map(([k, t]) => `<li><a href="#${k}">${t}</a></li>`).join('')}</ul></nav>` : ''}
      ${sections.map(([k, t, html]) => `<section class="p-section" id="${k}" aria-labelledby="h-${k}"><h3 id="h-${k}">${t}</h3>${html}</section>`).join('')}
      ${sections.length ? '' : '<p class="muted" style="margin-top:32px">More about this member will be added soon.</p>'}`);
    requestAnimationFrame(() => setTimeout(() => main.querySelectorAll('.bar i').forEach((i) => { i.style.width = i.dataset.pct + '%'; }), 60));
    main.querySelector('#copy-link').addEventListener('click', async () => {
      const msg = main.querySelector('#copy-msg');
      try { await navigator.clipboard.writeText(location.href.split('#')[0]); msg.textContent = 'Link copied.'; msg.className = 'form-msg ok'; }
      catch (e) { msg.textContent = location.href.split('#')[0]; msg.className = 'form-msg'; }
    });
    const tabs = [...main.querySelectorAll('.profile-tabs a')];
    if (tabs.length && 'IntersectionObserver' in window) {
      const io = new IntersectionObserver((entries) => entries.forEach((en) => {
        if (en.isIntersecting) tabs.forEach((a) => a.classList.toggle('on', a.getAttribute('href') === '#' + en.target.id));
      }), { rootMargin: '-40% 0px -55% 0px' });
      main.querySelectorAll('.p-section').forEach((s) => io.observe(s));
    }
  }

  // ---------- 5.4 Publications ----------
  async function publications() {
    const [pubD, areaD] = await Promise.all([data('publications'), data('areas')]);
    const pubs = sortPubs(pubD.items), areas = withSlug(areaD.items);
    if (!pubs.length) return fail('Publications will be listed here soon.');
    const uniq = (f) => [...new Set(pubs.map(f).filter(Boolean))];
    const rows = [
      ['year', 'Year', uniq((p) => String(p.year)).map((v) => [v, v])],
      ['type', 'Type', uniq((p) => p.type).map((v) => [v, TYPE[v] || v])],
      ['index', 'Index', uniq((p) => p.index).map((v) => [v, v])],
      ['quartile', 'Quartile', uniq((p) => p.quartile).sort().map((v) => [v, v])],
      ['area', 'Area', areas.filter((a) => pubs.some((p) => (p.areas || []).includes(a.slug))).map((a) => [a.slug, a.name])],
    ].filter(([, , opts]) => opts.length > 0 && !(opts.length === 1 && false));
    const years = uniq((p) => p.year).sort((a, b) => b - a);
    main.innerHTML = section(`
      <div class="filters">
        <label class="search"><span class="sr-only">Search publications by title or venue</span>${icon('search')}<input type="search" id="pub-q" placeholder="Search by title or venue" autocomplete="off"></label>
        ${rows.map(([k, label, opts]) => `<div class="filter-row"><b id="fl-${k}">${label}</b><div class="chips" role="group" aria-labelledby="fl-${k}" data-filter="${k}">
          <button type="button" class="chip" data-v="" aria-pressed="true">All</button>${opts.map(([v, l]) => `<button type="button" class="chip" data-v="${esc(v)}" aria-pressed="false">${esc(l)}</button>`).join('')}</div></div>`).join('')}
        <div class="filter-row"><b>Status</b><ul class="key" aria-label="Status colours">${['published', 'camera', 'review', 'submitted'].map((s) => `<li><span class="badge ${STATUS[s][0]}">${s === 'published' ? 'Accepted / Published' : STATUS[s][1]}</span></li>`).join('')}</ul></div>
      </div>
      <div id="pub-groups">${years.map((y, i) => `<details class="year-group" data-year="${y}"${i === 0 ? ' open' : ''}><summary><span>${y}<span class="count"></span></span>${icon('chev', 'chev')}</summary>
        <ol class="cites">${pubs.filter((p) => p.year === y).map((p) => citeCard(p)).join('')}</ol></details>`).join('')}</div>
      <p class="none-msg" id="pub-none" hidden>No publications match these filters. <button type="button" class="btn btn-secondary btn-sm" id="pub-reset" style="margin-left:8px">Clear filters</button></p>`);
    const state = { q: '', year: '', type: '', index: '', quartile: '', area: '' };
    const match = (p) => (!state.q || `${p.title} ${p.venue} ${p.abbr}`.toLowerCase().includes(state.q))
      && (!state.year || String(p.year) === state.year) && (!state.type || p.type === state.type) && (!state.index || p.index === state.index)
      && (!state.quartile || p.quartile === state.quartile) && (!state.area || (p.areas || []).includes(state.area));
    const apply = () => {
      let shown = 0;
      const filtering = Object.values(state).some(Boolean);
      main.querySelectorAll('.year-group').forEach((g) => {
        let n = 0;
        g.querySelectorAll('.cite').forEach((li) => { const ok = match(pubs.find((p) => p.id === li.dataset.pub)); li.hidden = !ok; if (ok) n++; });
        g.hidden = n === 0;
        g.querySelector('.count').textContent = `${n} paper${n === 1 ? '' : 's'}`;
        if (filtering && n) g.open = true;
        shown += n;
      });
      main.querySelector('#pub-none').hidden = shown > 0;
    };
    main.querySelector('#pub-q').addEventListener('input', (e) => { state.q = e.target.value.trim().toLowerCase(); apply(); });
    main.querySelectorAll('[data-filter]').forEach((grp) => grp.addEventListener('click', (e) => {
      const c = e.target.closest('.chip'); if (!c) return;
      state[grp.dataset.filter] = c.dataset.v;
      grp.querySelectorAll('.chip').forEach((x) => x.setAttribute('aria-pressed', String(x === c)));
      apply();
    }));
    main.querySelector('#pub-reset').addEventListener('click', () => {
      Object.keys(state).forEach((k) => { state[k] = ''; });
      main.querySelector('#pub-q').value = '';
      main.querySelectorAll('[data-filter] .chip').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.v === '')));
      apply();
    });
    bindBibtex(main, pubs);
    apply();
    const target = location.hash && document.getElementById(location.hash.slice(1));
    if (target) { const g = target.closest('details'); if (g) g.open = true; target.scrollIntoView(); }
  }

  // ---------- 5.5 Research areas ----------
  async function research() {
    const [areaD, pubD, projD] = await Promise.all([data('areas'), data('publications'), data('projects')]);
    const areas = withSlug(areaD.items);
    main.innerHTML = section(`${heading('Research Areas', { sub: 'Our work sits where machine learning meets real decisions. A risk score is only useful if its numbers mean what they say, and a segmentation is only useful if it finds the thin, small structures that matter.' })}
      <ul class="info-grid">${areas.map((a) => areaCard(a, pubD.items, projD.items)).join('')}</ul>`) +
      section(`<div class="two-col"><div>${heading('What Calibrated Means', { split: 2 })}<div class="prose"><p>When a well-calibrated model predicts 30% risk, about 30% of those cases turn out positive, so its curve follows the dashed line. The shaded band shows the model’s own uncertainty.</p><p class="small muted" style="margin-top:12px">Illustration, not lab data.</p></div></div>
      <figure class="figure"><svg viewBox="0 0 320 250" role="img" aria-label="Calibration curve: predicted risk on the horizontal axis, observed rate on the vertical axis. The curve stays close to the dashed diagonal of perfect calibration.">
        <g class="grid"><line x1="40" y1="170" x2="300" y2="170"/><line x1="40" y1="120" x2="300" y2="120"/><line x1="40" y1="70" x2="300" y2="70"/><line x1="105" y1="20" x2="105" y2="220"/><line x1="170" y1="20" x2="170" y2="220"/><line x1="235" y1="20" x2="235" y2="220"/></g>
        <path class="band" d="M40 212 L105 158 L170 108 L235 58 L300 26 L300 14 L235 42 L170 92 L105 146 L40 206 Z"/>
        <line class="ideal" x1="40" y1="220" x2="300" y2="20"/>
        <path class="curve" d="M40 216 L72 196 L105 152 L137 130 L170 100 L202 78 L235 50 L267 36 L300 20"/>
        <g>${[[72, 196], [105, 152], [137, 130], [170, 100], [202, 78], [235, 50], [267, 36]].map(([x, y]) => `<circle class="dot" cx="${x}" cy="${y}" r="4"/>`).join('')}</g>
        <g class="axis"><line x1="40" y1="220" x2="300" y2="220"/><line x1="40" y1="20" x2="40" y2="220"/></g>
        <text x="40" y="238" text-anchor="middle">0</text><text x="300" y="238" text-anchor="middle">1</text><text x="170" y="246" text-anchor="middle">Predicted risk</text>
        <text x="30" y="224" text-anchor="end">0</text><text x="30" y="24" text-anchor="end">1</text><text x="14" y="120" text-anchor="middle" transform="rotate(-90 14 120)">Observed rate</text>
      </svg></figure></div>`, 'soft');
  }
  async function area() {
    const slug = body.dataset.id;
    const [areaD, pd, pubD, projD] = await Promise.all([data('areas'), data('people'), data('publications'), data('projects')]);
    const areas = withSlug(areaD.items);
    const a = areas.find((x) => x.slug === slug);
    if (!a) return notFound('Research area', 'research/', 'See all research areas.');
    SG.setTitle(a.name, 'Research Areas|research/');
    const lead = a.lead && pd.people.find((p) => p.id === a.lead && !p.vacant);
    const members = pd.people.filter((p) => !p.vacant && (p.areas || []).includes(slug) && (!lead || p.id !== lead.id));
    const pubs = sortPubs(pubD.items.filter((p) => (p.areas || []).includes(slug)));
    const projs = projD.items.filter((p) => (p.areas || []).includes(slug));
    const blocks = [];
    blocks.push(`<div class="two-col top"><div>${heading('Overview')}<div class="prose"><p>${esc(a.description)}</p></div>
      ${a.topics && a.topics.length ? `<h3 style="margin:28px 0 12px;font:600 15px/1 var(--sg-font-body);text-transform:uppercase;letter-spacing:.05em;color:var(--sg-muted)">Focus topics</h3><ul class="chips">${a.topics.map((t) => `<li><span class="chip static">${esc(t)}</span></li>`).join('')}</ul>` : ''}</div>
      <div class="art" style="max-width:460px">${coverArt(a.colour, a.icon, a.name)}</div></div>`);
    let i = 1;
    const add = (html) => { blocks.push(section(html, i++ % 2 ? 'soft' : '')); };
    if (lead) add(`${heading('Area Lead')}<ul class="people-grid">${personCard(lead)}</ul>`);
    if (members.length) add(`${heading('Members')}<ul class="people-grid">${members.map((p) => personCard(p)).join('')}</ul>`);
    if (pubs.length) add(`${heading('Publications')}<ol class="cites">${pubs.map((p) => citeCard(p, { link: true })).join('')}</ol>`);
    if (projs.length) add(`${heading('Projects')}<ul class="proj-grid">${projs.map((p) => projectCard(p, { areas, people: pd.people, pubs: pubD.items })).join('')}</ul>`);
    main.innerHTML = section(blocks[0]) + blocks.slice(1).join('');
  }

  // ---------- 5.6 Projects ----------
  async function projects() {
    const [projD, areaD, pd, pubD] = await Promise.all([data('projects'), data('areas'), data('people'), data('publications')]);
    const areas = withSlug(areaD.items);
    const list = projD.items.slice().sort((a, b) => (a.status === 'ongoing' ? 0 : 1) - (b.status === 'ongoing' ? 0 : 1));
    if (!list.length) return fail('Projects will be listed here soon.');
    main.innerHTML = section(`${heading('Our Projects', { sub: 'What we are building now, and what we have finished.' })}<ul class="proj-grid">${list.map((p) => projectCard(p, { areas, people: pd.people, pubs: pubD.items })).join('')}</ul>`);
  }

  // ---------- 5.7 Join us ----------
  async function join() {
    const [pos, site] = await Promise.all([data('positions'), data('site')]);
    const list = pos.items.slice().sort((a, b) => (b.open ? 1 : 0) - (a.open ? 1 : 0));
    main.innerHTML = section(`${heading('Open Roles', { sub: esc(pos.intro || '') })}
      <ul class="info-grid">${list.map((r) => `<li><article class="role-card">
        <div class="top"><h3>${esc(r.role)}</h3><span class="badge ${r.open ? 'b-green' : 'b-grey'}">${r.open ? 'Open' : 'Closed'}</span></div>
        ${r.summary ? `<p class="muted">${esc(r.summary)}</p>` : ''}
        ${r.requirements && r.requirements.length ? `<ul class="req">${r.requirements.map((q) => `<li>${esc(q)}</li>`).join('')}</ul>` : ''}
        <div class="foot">${r.open
          ? `<a class="btn btn-primary" href="${esc(r.form_url || url(`register/?role=${encodeURIComponent(r.apply_as || r.role)}`))}"${r.form_url ? ' rel="noopener"' : ''}>Apply ${icon(r.form_url ? 'ext' : 'arrow')}</a>`
          : '<span class="btn btn-disabled" aria-disabled="true">Closed</span>'}</div>
      </article></li>`).join('')}</ul>`) +
      (pos.selection_process && pos.selection_process.length ? section(`${heading('Selection Process', { sub: 'What happens after you apply.' })}${processHTML(pos.selection_process)}`) : '') +
      section(`<div class="notice-box"><span class="dlg-icon">${icon('user', '')}</span><div><h3>Want to become a lab member?</h3><p>Fill in the application form. If you are selected, you get your own Lab ID and password to log in to your member dashboard.</p><div class="btn-row" style="margin-top:14px"><a class="btn btn-primary" href="${url('register/')}">Apply to join ${arrow}</a></div></div></div>
        <div class="notice-box" style="margin-top:20px"><span class="dlg-icon">${icon('chat', '')}</span><div><h3>Not sure which role fits?</h3><p>Write to us at <a href="mailto:${esc(site.email)}">${esc(site.email)}</a> with your idea, a little about yourself and links to your work.</p></div></div>`, 'soft');
  }

  /* Selection process: numbered steps from positions.json -> selection_process */
  const processHTML = (steps, compact) => `<ol class="process${compact ? ' compact' : ''}">${(steps || []).map((s, i) =>
    `<li><span class="p-ico" aria-hidden="true">${icon(s.icon || 'check', '')}</span><div><span class="p-step">Step ${i + 1}</span><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p></div></li>`).join('')}</ol>`;

  // ---------- Member registration / application form ----------
  /* Nationality list: data/nationalities.json (built from the open mledoze/countries dataset, ODbL);
     if it can't be loaded, the browser's own list of country names (Intl.DisplayNames) is used instead. */
  async function loadNationalities(sel, note, codeSel) {
    const fill = (items, src) => {
      sel.innerHTML = '<option value="">Select your nationality</option>' +
        items.map((x) => `<option value="${esc(x.value)}"${x.code ? ` data-code="${esc(x.code)}"` : ''}>${esc(x.text)}</option>`).join('') + '<option value="Other / Stateless">Other / Stateless</option>';
      sel.disabled = false;
      note.textContent = src;
    };
    try {
      const list = (await data('nationalities')).items;
      const items = list.map((c) => ({
        value: `${c.nationality} (${c.country})`, code: c.code, text: `${c.flag ? c.flag + '  ' : ''}${c.nationality} (${c.country})` }));
      if (items.length < 100) throw new Error('short list');
      fill(items, '');
      // Country calling codes for the phone field, from the same dataset; Bangladesh (+880) first by default
      if (codeSel) {
        const withDial = list.filter((c) => c.dial).sort((a, b) => a.country.localeCompare(b.country));
        codeSel.innerHTML = withDial.map((c) => `<option value="${esc(c.code)}" data-dial="${esc(c.dial)}"${c.code === 'BD' ? ' selected' : ''}>${esc(`${c.flag} ${c.dial}  ${c.country}`)}</option>`).join('');
        codeSel.disabled = false;
      }
    } catch (err) {
      const dn = new Intl.DisplayNames(['en'], { type: 'region' });
      const skip = new Set(['EU', 'EZ', 'UN', 'QO', 'XA', 'XB', 'ZZ', 'AC', 'CP', 'DG', 'EA', 'IC', 'TA', 'CQ']);
      const items = [];
      for (let a = 65; a <= 90; a++) for (let b = 65; b <= 90; b++) {
        const code = String.fromCharCode(a, b);
        let name = '';
        try { name = dn.of(code); } catch (e) { name = ''; }
        if (name && name !== code && !skip.has(code) && !/Unknown/.test(name)) items.push({ value: name, text: name });
      }
      fill(items.sort((x, y) => x.value.localeCompare(y.value)), 'Showing country names (the nationality list could not be loaded).');
      if (codeSel) { codeSel.innerHTML = '<option value="" data-dial="">Code</option>'; codeSel.disabled = false; codeSel.closest('.phone-field').querySelector('input').placeholder = '+880 1XXXXXXXXX (with country code)'; }
    }
  }
  /* Photo (JPG, JPEG, PNG or SVG): drawn as an image, cropped to a centred square and saved as a 600 × 600 JPEG
     in the browser. An SVG is rasterised the same way, so no SVG markup (or script inside it) is ever sent. */
  async function squarePhoto(file) {
    const src = URL.createObjectURL(file);
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
      const w = img.naturalWidth || 600, h = img.naturalHeight || 600; // an SVG without a size gets a 600 px canvas
      const s = Math.min(w, h), size = /svg/i.test(file.type) || /\.svg$/i.test(file.name) ? 600 : Math.min(600, s);
      const c = document.createElement('canvas');
      c.width = c.height = size;
      const g = c.getContext('2d');
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, size, size); // transparent PNG/SVG backgrounds become white
      g.drawImage(img, (w - s) / 2, (h - s) / 2, s, s, 0, 0, size, size);
      return await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.86));
    } finally { URL.revokeObjectURL(src); }
  }
  const PHOTO_MB = 2, CV_MB = 5; // upload size limits
  const MIN_TOPICS = 3;
  const REQ = '<span class="star" aria-hidden="true">★</span><span class="sr-only"> (required)</span>'; // red required mark
  /* Email: strict format, common-typo hints, then a DNS lookup (Cloudflare DNS-over-HTTPS, domain only)
     to confirm the domain exists and can receive mail. If the lookup itself fails, the format check alone decides. */
  const EMAIL_RE = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,24}$/;
  const TYPOS = { 'gmial.com': 'gmail.com', 'gamil.com': 'gmail.com', 'gmai.com': 'gmail.com', 'gmail.co': 'gmail.com', 'gmail.con': 'gmail.com', 'gnail.com': 'gmail.com',
    'yahoo.con': 'yahoo.com', 'yaho.com': 'yahoo.com', 'yahooo.com': 'yahoo.com', 'hotmial.com': 'hotmail.com', 'hotmail.con': 'hotmail.com',
    'outlok.com': 'outlook.com', 'outloo.com': 'outlook.com', 'outlook.con': 'outlook.com' };
  const dnsCache = {};
  async function domainAcceptsMail(domain) {
    if (domain in dnsCache) return dnsCache[domain];
    const q = async (type) => {
      const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), 5000);
      try {
        const r = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=${type}`, { headers: { accept: 'application/dns-json' }, signal: ctrl.signal });
        if (!r.ok) throw new Error(r.status);
        return await r.json();
      } finally { clearTimeout(t); }
    };
    try {
      const mx = await q('MX');
      if (mx.Status === 3) return (dnsCache[domain] = false); // the domain does not exist
      const recs = (mx.Answer || []).filter((a) => a.type === 15);
      if (recs.length) return (dnsCache[domain] = !recs.every((a) => /^0\s+\.?$/.test(String(a.data).trim()))); // "0 ." = accepts no mail
      const a = await q('A');
      return (dnsCache[domain] = (a.Answer || []).some((x) => x.type === 1));
    } catch (e) { return null; } // couldn't check (offline, blocked): don't block the applicant
  }
  async function checkEmail(value) {
    const v = String(value || '').trim();
    if (!v) return { ok: false, msg: 'Enter your email address.' };
    if (!EMAIL_RE.test(v)) return { ok: false, msg: 'Enter a valid email address, like name@university.edu.' };
    const domain = v.split('@')[1].toLowerCase();
    if (TYPOS[domain]) return { ok: false, msg: `Check the spelling: did you mean ${v.split('@')[0]}@${TYPOS[domain]}?` };
    const live = await domainAcceptsMail(domain);
    if (live === false) return { ok: false, msg: `The domain “${domain}” doesn’t exist or can’t receive email. Please check it.` };
    return { ok: true, msg: live ? `${domain} can receive email.` : '' };
  }
  /* GitHub: username rules, then the public GitHub API confirms the account exists (if GitHub can be reached). */
  const ghName = (v) => String(v || '').trim().replace(/^https?:\/\/(www\.)?github\.com\//i, '').replace(/^@/, '').replace(/[/?#].*$/, '');
  const ghCache = {};
  async function checkGithub(value) {
    const u = ghName(value);
    if (!u) return { ok: false, msg: 'Enter your GitHub username or profile link.' };
    if (!/^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/.test(u)) return { ok: false, msg: 'That isn’t a valid GitHub username (letters, numbers and single hyphens, up to 39 characters).' };
    if (!(u in ghCache)) {
      try {
        const r = await fetch(`https://api.github.com/users/${encodeURIComponent(u)}`, { headers: { Accept: 'application/vnd.github+json' } });
        ghCache[u] = r.status === 200 ? true : r.status === 404 ? false : null;
      } catch (e) { ghCache[u] = null; }
    }
    if (ghCache[u] === false) return { ok: false, msg: `No GitHub account called “${u}” was found.`, user: u };
    return { ok: true, msg: ghCache[u] ? `github.com/${u} found.` : '', user: u };
  }
  const liId = (v) => String(v || '').trim().replace(/^https?:\/\/([a-z]{2,3}\.)?(www\.)?linkedin\.com\/in\//i, '').replace(/[/?#].*$/, '');
  const fmtSize = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
  async function register() {
    const [site, pos, areaD] = await Promise.all([data('site'), data('positions'), data('areas')]);
    const areas = withSlug(areaD.items);
    const roles = pos.application_roles || [];
    const terms = pos.terms || { version: '', items: [] };
    const wanted = new URLSearchParams(location.search).get('role');
    const opt = (list, pick) => list.map((v) => `<option${v === pick ? ' selected' : ''}>${esc(v)}</option>`).join('');
    main.innerHTML = section(`<div class="two-col top apply-layout">
      <div>${heading('Apply to Join', { split: 2, sub: 'Tell us about yourself and the role you want. Read the responsibilities and the terms carefully: you tick each one before you can apply.' })}
        <h3 class="side-title">Selection process</h3>
        ${processHTML(pos.selection_process, true)}
        <p class="small muted" style="margin-top:20px">Applying does not create an account straight away.${pos.items.some((r) => r.open) ? ` See the <a href="${url('join/')}">open roles</a>.` : ''}</p>
      </div>
      <form class="card form-grid" id="reg-form" novalidate>
        <p class="wide small req-note"><span class="star" aria-hidden="true">★</span> Required information</p>
        <div class="wide photo-up">
          <div class="ph-preview" id="ph-prev" aria-hidden="true">${icon('user', '')}</div>
          <div>
            <b class="ph-title">Photo${REQ}</b>
            <div class="btn-row" style="gap:8px;margin-top:8px">
              <label class="btn btn-secondary btn-sm" for="ph-input">${icon('file')}<span id="ph-btn-text">Upload photo</span></label>
              <input class="sr-only" id="ph-input" type="file" accept=".jpg,.jpeg,.png,.svg,image/jpeg,image/png,image/svg+xml">
              <button type="button" class="btn btn-quiet btn-sm" id="ph-remove" hidden>Remove</button>
            </div>
            <p class="small muted" id="ph-note" style="margin-top:6px">JPG, JPEG, PNG or SVG, up to ${PHOTO_MB} MB. A clear, front-facing photo with a plain background. It is used on your profile if you join.</p>
          </div>
        </div>
        <label>Full name${REQ}<input name="name" autocomplete="name" required aria-required="true"></label>
        <label>Email${REQ}<input name="email" type="email" autocomplete="email" required aria-required="true" aria-describedby="email-note"><small class="field-note" id="email-note"></small></label>
        <div class="phone-field" role="group" aria-labelledby="phone-lbl">
          <span class="lbl" id="phone-lbl">Phone / WhatsApp${REQ}</span>
          <div class="phone-row">
            <select name="phone_code" aria-label="Country code" disabled><option>Loading…</option></select>
            <input name="phone" type="tel" inputmode="tel" autocomplete="tel-national" placeholder="1XXXXXXXXX" aria-label="Phone number" required aria-required="true">
          </div>
        </div>
        <label>Nationality${REQ}<select name="nationality" required aria-required="true" disabled><option value="">Loading nationalities…</option></select><small class="muted" id="nat-note"></small></label>
        <label>University / Institution${REQ}<input name="institution" autocomplete="organization" required aria-required="true"></label>
        <label>Department${REQ}<input name="department" required aria-required="true"></label>
        <label>Current status${REQ}<select name="status" required aria-required="true"><option value="">Select your status</option>${opt(['Undergraduate student', 'Master’s student', 'PhD student', 'Graduate', 'Researcher / Faculty', 'Industry', 'Other'])}</select></label>
        <label>Applying position${REQ}<select name="role" required aria-required="true"><option value="">Choose a position</option>${opt(roles.map((r) => r.role), wanted)}</select></label>
        <fieldset class="wide tick-box topics-box" id="topics-box" aria-describedby="topic-count">
          <legend>Research Topics${REQ} <span class="small muted">(choose at least ${MIN_TOPICS})</span></legend>
          <p class="small muted" id="topic-count">0 selected · choose at least ${MIN_TOPICS}</p>
          ${areas.map((a, i) => `<details class="topic-group"${i === 0 ? ' open' : ''}>
            <summary><span>${esc(a.group_label || a.name)}</span><b class="tg-count" hidden></b>${icon('chev', 'ico chev')}</summary>
            <ul class="topic-list">${(a.topics || []).map((t) => `<li><label class="check"><input type="checkbox" name="topic" value="${esc(`${a.group_label || a.name}: ${t}`)}"> <span>${esc(t)}</span></label></li>`).join('')}</ul>
          </details>`).join('')}
          <label>Another topic <small>(optional)</small><input name="topic_other" placeholder="A topic that is not in the list"></label>
        </fieldset>
        <label>GitHub account${REQ}<input name="github" placeholder="username or github.com/username" autocomplete="off" required aria-required="true" aria-describedby="gh-note"><small class="field-note" id="gh-note"></small></label>
        <label>LinkedIn ID${REQ}<input name="linkedin" placeholder="linkedin.com/in/your-id or your-id" autocomplete="off" required aria-required="true"></label>
        <label>Google Scholar ID <small>(optional)</small><input name="scholar" placeholder="user=… value or profile link" autocomplete="off"></label>
        <label>ResearchGate ID <small>(optional)</small><input name="researchgate" placeholder="researchgate.net/profile/Your-Name" autocomplete="off"></label>
        <label>ORCID iD <small>(optional)</small><input name="orcid" placeholder="0000-0000-0000-0000" inputmode="numeric" autocomplete="off"></label>
        <div class="wide cv-up" role="group" aria-labelledby="cv-lbl">
          <span class="lbl" id="cv-lbl">Academic CV or Resume${REQ}</span>
          <div class="cv-drop" id="cv-drop">
            <span class="cv-ico" aria-hidden="true">${icon('file', '')}</span>
            <div class="cv-info">
              <b id="cv-name">No file chosen</b>
              <span class="small muted" id="cv-note">PDF, DOC or DOCX, up to ${CV_MB} MB.</span>
            </div>
            <label class="btn btn-secondary btn-sm" for="cv-input"><span id="cv-btn-text">Upload CV</span></label>
            <input class="sr-only" id="cv-input" name="cvfile" type="file" accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document">
            <button type="button" class="btn btn-quiet btn-sm" id="cv-remove" hidden>Remove</button>
          </div>
        </div>
        <label class="wide">About you and what you want to work on${REQ}<textarea name="about" rows="5" required aria-required="true"></textarea></label>

        <fieldset class="wide tick-box" id="resp-box" hidden>
          <legend>Job Responsibilities${REQ}</legend>
          <details class="terms-acc resp-acc" id="resp-acc">
            <summary>${icon('check')}<span>Read the job responsibilities for <b id="resp-role"></b></span><b class="resp-pill" id="resp-pill"></b>${icon('chev', 'ico chev')}</summary>
            <div class="resp-body">
              <p class="small muted">Read each one carefully and tick it to accept. All of them must be ticked.</p>
              <ul class="tick-list" id="resp-list"></ul>
            </div>
          </details>
          <p class="small" id="resp-count"></p>
        </fieldset>

        <fieldset class="wide tick-box">
          <legend>Terms &amp; Conditions</legend>
          <details class="terms-acc" id="terms-acc">
            <summary>${icon('file')}<span>Read the Terms &amp; Conditions${terms.nda ? ' and Non-Disclosure Agreement (NDA)' : ''}</span>${icon('chev', 'ico chev')}</summary>
            <div class="terms-box" id="terms-box" tabindex="0" role="region" aria-label="Terms and conditions, scroll to read">
              <h4>Terms &amp; Conditions</h4>
              <ol>${terms.items.map((t) => `<li>${esc(t)}</li>`).join('')}</ol>
              ${terms.nda ? `<h4>${esc(terms.nda.title)}</h4>${terms.nda.intro ? `<p>${esc(terms.nda.intro)}</p>` : ''}<ol>${terms.nda.items.map((t) => `<li>${esc(t)}</li>`).join('')}</ol>` : ''}
              <p class="small muted">Version ${esc(terms.version)}</p>
            </div>
          </details>
          <p class="small muted" id="terms-hint">${icon('arrow')} Open the terms above and read them to the end to unlock the tick box.</p>
          <label class="check"><input type="checkbox" name="terms" disabled> <span>I have read and agree to the Terms &amp; Conditions${terms.nda ? ' and the Non-Disclosure Agreement (NDA)' : ''}, and I agree that SIGMAH Research Lab may keep these details to review my application.</span></label>
        </fieldset>

        <div class="wide row-actions">
          <button class="btn btn-primary" type="submit" id="apply-btn" aria-disabled="true" aria-describedby="reg-msg">Apply ${icon('send')}</button>
          <span class="form-msg" id="reg-msg" role="status" aria-live="polite"></span>
        </div>
        ${site.registration_form_endpoint ? '' : `<p class="wide small muted">Apply opens your email app with your application ready to send to ${esc(site.email)}.</p>`}
      </form></div>`);

    const f = main.querySelector('#reg-form'), msg = main.querySelector('#reg-msg'), btn = main.querySelector('#apply-btn');
    const codeSel = f.elements.phone_code;
    loadNationalities(f.elements.nationality, main.querySelector('#nat-note'), codeSel);
    // The country code follows the chosen nationality until the applicant picks a code themselves
    let codeTouched = false;
    codeSel.addEventListener('change', () => { codeTouched = true; });
    f.elements.nationality.addEventListener('change', () => {
      const c = f.elements.nationality.selectedOptions[0];
      if (!codeTouched && c && c.dataset.code && codeSel.querySelector(`option[value="${c.dataset.code}"]`)) codeSel.value = c.dataset.code;
    });
    const phoneValue = () => {
      const raw = f.elements.phone.value.trim();
      if (!raw) return '';
      if (raw.startsWith('+')) return raw.replace(/[^\d+]/g, ''); // already a full international number
      const dial = (codeSel.selectedOptions[0] && codeSel.selectedOptions[0].dataset.dial) || '';
      return `${dial} ${raw.replace(/[^\d]/g, '').replace(/^0+/, '')}`.trim(); // drop the national leading 0
    };
    const phoneOk = () => {
      const digits = f.elements.phone.value.replace(/[^\d]/g, '');
      return digits.length >= 6 && digits.length <= 15;
    };
    // Live checks as the applicant leaves the email and GitHub fields
    const note = (id, res) => { const n = main.querySelector(id); n.textContent = res.msg; n.className = 'field-note ' + (res.ok ? 'ok' : 'err'); };
    f.elements.email.addEventListener('change', async () => {
      if (!f.elements.email.value.trim()) return;
      main.querySelector('#email-note').textContent = 'Checking the email domain…'; main.querySelector('#email-note').className = 'field-note';
      const res = await checkEmail(f.elements.email.value); note('#email-note', res);
      f.elements.email.toggleAttribute('aria-invalid', !res.ok);
    });
    f.elements.github.addEventListener('change', async () => {
      if (!f.elements.github.value.trim()) return;
      main.querySelector('#gh-note').textContent = 'Checking GitHub…'; main.querySelector('#gh-note').className = 'field-note';
      const res = await checkGithub(f.elements.github.value); note('#gh-note', res);
      f.elements.github.toggleAttribute('aria-invalid', !res.ok);
    });
    // Research topics: count per group and overall (at least MIN_TOPICS)
    const topicBoxes = () => [...f.querySelectorAll('input[name="topic"]')];
    const topicCount = main.querySelector('#topic-count');
    function updateTopics() {
      const n = topicBoxes().filter((c) => c.checked).length;
      topicCount.textContent = `${n} selected · ${n >= MIN_TOPICS ? 'thank you' : `choose at least ${MIN_TOPICS}`}`;
      topicCount.className = 'small ' + (n >= MIN_TOPICS ? 'form-msg ok' : 'muted');
      main.querySelectorAll('.topic-group').forEach((g) => {
        const k = g.querySelectorAll('input:checked').length, b = g.querySelector('.tg-count');
        b.hidden = !k; b.textContent = k;
      });
    }
    f.addEventListener('change', (e) => { if (e.target.name === 'topic') updateTopics(); });

    // Photo upload with preview
    let photo = null;
    const prev = main.querySelector('#ph-prev'), phInput = main.querySelector('#ph-input'), phNote = main.querySelector('#ph-note');
    const phNoteText = phNote.textContent;
    phInput.addEventListener('change', async () => {
      const file = phInput.files[0];
      if (!file) return;
      phNote.className = 'small muted';
      if (!/\.(jpe?g|png|svg)$/i.test(file.name) || (file.type && !/^image\/(jpeg|png|svg\+xml)$/.test(file.type))) { phNote.textContent = 'Please choose a JPG, JPEG, PNG or SVG image.'; phNote.className = 'small form-msg err'; phInput.value = ''; return; }
      if (file.size > PHOTO_MB * 1024 * 1024) { phNote.textContent = `That photo is ${fmtSize(file.size)}; the limit is ${PHOTO_MB} MB. Please choose a smaller one.`; phNote.className = 'small form-msg err'; phInput.value = ''; return; }
      try {
        photo = await squarePhoto(file);
        prev.innerHTML = `<img src="${URL.createObjectURL(photo)}" alt="">`;
        prev.classList.add('has');
        main.querySelector('#ph-btn-text').textContent = 'Change photo';
        main.querySelector('#ph-remove').hidden = false;
        phNote.textContent = `${file.name} added (cropped to a square).`;
      } catch (e) { phNote.textContent = 'That image couldn’t be read. Please try another one.'; phNote.className = 'small form-msg err'; }
    });
    main.querySelector('#ph-remove').addEventListener('click', () => {
      photo = null; phInput.value = ''; prev.innerHTML = icon('user', ''); prev.classList.remove('has');
      main.querySelector('#ph-btn-text').textContent = 'Upload photo';
      main.querySelector('#ph-remove').hidden = true; phNote.textContent = phNoteText;
    });

    // Academic CV / Resume upload (required): PDF, DOC or DOCX within the size limit
    let cv = null;
    const cvInput = main.querySelector('#cv-input'), cvName = main.querySelector('#cv-name'), cvNote = main.querySelector('#cv-note'), cvDrop = main.querySelector('#cv-drop');
    const cvNoteText = cvNote.textContent;
    const cvErr = (t) => { cv = null; cvInput.value = ''; cvNote.textContent = t; cvNote.className = 'small form-msg err'; cvDrop.classList.add('bad'); };
    function setCv(file) {
      cvDrop.classList.remove('bad', 'ok'); cvNote.className = 'small muted';
      if (!/\.(pdf|docx?)$/i.test(file.name)) return cvErr('Please upload a PDF, DOC or DOCX file.');
      if (file.size > CV_MB * 1024 * 1024) return cvErr(`That file is ${fmtSize(file.size)}; the limit is ${CV_MB} MB. Please upload a smaller file.`);
      if (!file.size) return cvErr('That file is empty. Please choose another one.');
      cv = file;
      cvName.textContent = file.name; cvNote.textContent = `${fmtSize(file.size)} · ready`;
      cvDrop.classList.add('ok');
      main.querySelector('#cv-btn-text').textContent = 'Change file';
      main.querySelector('#cv-remove').hidden = false;
    }
    cvInput.addEventListener('change', () => { if (cvInput.files[0]) setCv(cvInput.files[0]); });
    ['dragover', 'dragenter'].forEach((ev) => cvDrop.addEventListener(ev, (e) => { e.preventDefault(); cvDrop.classList.add('drag'); }));
    ['dragleave', 'drop'].forEach((ev) => cvDrop.addEventListener(ev, () => cvDrop.classList.remove('drag')));
    cvDrop.addEventListener('drop', (e) => { e.preventDefault(); if (e.dataTransfer.files[0]) setCv(e.dataTransfer.files[0]); });
    main.querySelector('#cv-remove').addEventListener('click', () => {
      cv = null; cvInput.value = ''; cvName.textContent = 'No file chosen'; cvNote.textContent = cvNoteText; cvNote.className = 'small muted';
      cvDrop.classList.remove('ok', 'bad'); main.querySelector('#cv-btn-text').textContent = 'Upload CV'; main.querySelector('#cv-remove').hidden = true;
    });

    // Responsibilities for the chosen role
    const respBox = main.querySelector('#resp-box'), respList = main.querySelector('#resp-list'), respCount = main.querySelector('#resp-count');
    const respChecks = () => [...respList.querySelectorAll('input')];
    function showResp() {
      const r = roles.find((x) => x.role === f.elements.role.value);
      respBox.hidden = !r;
      if (!r) { respList.innerHTML = ''; return update(); }
      main.querySelector('#resp-role').textContent = r.role;
      respList.innerHTML = r.responsibilities.map((t, i) => `<li><label class="check"><input type="checkbox" name="resp" value="${i}"> <span>${esc(t)}</span></label></li>`).join('');
      main.querySelector('#resp-acc').open = false; // a new role starts closed, with nothing ticked
      update();
    }
    // Terms: unlock the tick box only after the whole text has been scrolled through
    const tBox = main.querySelector('#terms-box'), tCheck = f.elements.terms, tHint = main.querySelector('#terms-hint');
    const tAcc = main.querySelector('#terms-acc');
    const unlock = () => {
      if (!tCheck.disabled || !tAcc.open) return;
      if (tBox.scrollTop + tBox.clientHeight >= tBox.scrollHeight - 6) {
        tCheck.disabled = false; tHint.innerHTML = `${icon('check')} Thanks for reading. You can now tick the box.`; tHint.className = 'small form-msg ok';
      }
    };
    tBox.addEventListener('scroll', unlock, { passive: true });
    tAcc.addEventListener('toggle', () => {
      if (!tAcc.open) return;
      if (tCheck.disabled) { tHint.innerHTML = `${icon('arrow')} Scroll to the end of the terms to unlock the tick box.`; tHint.className = 'small muted'; }
      requestAnimationFrame(unlock); // nothing to scroll on very tall screens
    });

    function missing() {
      const left = [];
      const rc = respChecks();
      if (!f.elements.role.value) left.push('choose a role');
      else if (rc.some((c) => !c.checked)) left.push(`open the job responsibilities and tick all ${rc.length}`);
      if (!tCheck.checked) left.push(tCheck.disabled ? (tAcc.open ? 'read the terms to the end and tick the box' : 'open the terms, read them to the end and tick the box') : 'tick the terms box');
      return left;
    }
    function update() {
      const rc = respChecks(), n = rc.filter((c) => c.checked).length;
      const all = rc.length && n === rc.length;
      respCount.textContent = !rc.length ? '' : all ? `All ${rc.length} responsibilities ticked.` : `${n} of ${rc.length} ticked. Open the list above and tick every responsibility.`;
      respCount.className = 'small' + (all ? ' form-msg ok' : ' muted');
      const pill = main.querySelector('#resp-pill');
      pill.textContent = rc.length ? `${n}/${rc.length}` : ''; pill.classList.toggle('done', !!all);
      const ready = !missing().length;
      btn.setAttribute('aria-disabled', String(!ready));
      btn.classList.toggle('btn-locked', !ready);
      if (ready && msg.classList.contains('err')) { msg.textContent = ''; msg.className = 'form-msg'; }
    }
    f.elements.role.addEventListener('change', showResp);
    f.addEventListener('change', (e) => { if (e.target.name === 'resp' || e.target.name === 'terms') update(); });
    showResp();

    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const stop = (el, text) => {
        msg.textContent = text; msg.className = 'form-msg err';
        if (el) { el.setAttribute('aria-invalid', 'true'); el.focus(); el.scrollIntoView({ block: 'center' }); }
        return false;
      };
      f.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
      // Checked in the order the fields appear on the form
      if (!photo) { phNote.textContent = `Please upload your photo (JPG, JPEG, PNG or SVG, up to ${PHOTO_MB} MB).`; phNote.className = 'small form-msg err'; return stop(main.querySelector('label[for="ph-input"]'), 'Please upload your photo.'); }
      if (!f.elements.name.value.trim()) return stop(f.elements.name, 'Enter your full name.');
      msg.textContent = 'Checking your email…'; msg.className = 'form-msg';
      const em = await checkEmail(f.elements.email.value);
      note('#email-note', em);
      if (!em.ok) return stop(f.elements.email, em.msg);
      if (!phoneOk()) return stop(f.elements.phone, 'Enter your phone / WhatsApp number (6 to 15 digits).');
      if (!f.elements.nationality.value) return stop(f.elements.nationality, 'Choose your nationality.');
      if (!f.elements.institution.value.trim()) return stop(f.elements.institution, 'Enter your university or institution.');
      if (!f.elements.department.value.trim()) return stop(f.elements.department, 'Enter your department.');
      if (!f.elements.status.value) return stop(f.elements.status, 'Choose your current status.');
      if (!f.elements.role.value) return stop(f.elements.role, 'Choose the position you are applying for.');
      const picked = topicBoxes().filter((c) => c.checked);
      if (picked.length < MIN_TOPICS) {
        const firstGroup = main.querySelector('.topic-group'); firstGroup.open = true;
        return stop(firstGroup.querySelector('input'), `Choose at least ${MIN_TOPICS} research topics (${picked.length} selected so far).`);
      }
      msg.textContent = 'Checking your GitHub account…'; msg.className = 'form-msg';
      const gh = await checkGithub(f.elements.github.value);
      note('#gh-note', gh);
      if (!gh.ok) return stop(f.elements.github, gh.msg);
      f.elements.github.value = gh.user;
      const li = liId(f.elements.linkedin.value);
      if (!li) return stop(f.elements.linkedin, 'Enter your LinkedIn ID or profile link.');
      if (!/^[A-Za-z0-9][A-Za-z0-9_%-]{2,99}$/.test(li)) return stop(f.elements.linkedin, 'That doesn’t look like a LinkedIn ID. Use the part after linkedin.com/in/, for example jane-doe-12345.');
      f.elements.linkedin.value = li;
      msg.textContent = ''; msg.className = 'form-msg';
      const orcid = f.elements.orcid, oid = orcid.value.trim().replace(/^https?:\/\/(www\.)?orcid\.org\//i, '');
      orcid.removeAttribute('aria-invalid');
      if (oid && !/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/i.test(oid)) {
        orcid.setAttribute('aria-invalid', 'true'); orcid.focus();
        msg.textContent = 'An ORCID iD looks like 0000-0002-1825-0097 (16 digits in four groups; the last can be X).'; msg.className = 'form-msg err'; return;
      }
      if (oid) orcid.value = oid.toUpperCase();
      if (!cv) { cvErr(`Please upload your Academic CV or Resume (PDF, DOC or DOCX, up to ${CV_MB} MB).`); msg.textContent = 'Please upload your Academic CV or Resume.'; msg.className = 'form-msg err'; main.querySelector('#cv-drop label').focus(); cvDrop.scrollIntoView({ block: 'center' }); return; }
      if (!f.elements.about.value.trim()) return stop(f.elements.about, 'Tell us a little about yourself and what you want to work on.');
      const left = missing();
      if (left.length) {
        msg.textContent = 'Before you apply: ' + left.join(', ') + '.'; msg.className = 'form-msg err';
        const ra = main.querySelector('#resp-acc');
        if (respChecks().some((c) => !c.checked)) { ra.open = true; ra.scrollIntoView({ block: 'start' }); window.scrollBy(0, -90); }
        return;
      }
      const v = (n) => {
        if (n === 'phone') return phoneValue();
        if (n === 'topics') return picked.map((c) => c.value).concat(f.elements.topic_other.value.trim() ? [`Other: ${f.elements.topic_other.value.trim()}`] : []).join('; ');
        if (n === 'github') return `https://github.com/${f.elements.github.value.trim()}`;
        if (n === 'linkedin') return `https://www.linkedin.com/in/${f.elements.linkedin.value.trim()}`;
        return f.elements[n].value.trim();
      };
      const role = roles.find((x) => x.role === v('role'));
      const fields = [['Name', 'name'], ['Email', 'email'], ['Phone / WhatsApp', 'phone'], ['Nationality', 'nationality'], ['Institution', 'institution'],
        ['Department', 'department'], ['Status', 'status'], ['Applying position', 'role'], ['Research topics', 'topics'], ['GitHub', 'github'], ['LinkedIn', 'linkedin'], ['Google Scholar', 'scholar'],
        ['ResearchGate', 'researchgate'], ['ORCID', 'orcid'], ['About', 'about']];
      const accepted = `Accepted all ${role.responsibilities.length} responsibilities for ${role.role}`;
      const agreed = `Agreed to the Terms & Conditions${terms.nda ? ' and the Non-Disclosure Agreement (NDA)' : ''} (version ${terms.version})`;
      const photoName = `photo-${slugify(v('name')) || 'applicant'}.jpg`;
      if (site.registration_form_endpoint) {
        msg.textContent = 'Sending…'; msg.className = 'form-msg';
        const fd = new FormData();
        fields.forEach(([l, n]) => fd.append(l, v(n)));
        fd.append('Responsibilities', accepted); fd.append('Terms', agreed);
        fd.append('_subject', `Application: ${v('role')} — ${v('name')}`);
        if (photo) fd.append('photo', photo, photoName);
        fd.append('cv', cv, cv.name);
        try {
          const r = await fetch(site.registration_form_endpoint, { method: 'POST', headers: { Accept: 'application/json' }, body: fd });
          if (!r.ok) throw new Error(r.status);
          f.reset(); main.querySelector('#ph-remove').click(); main.querySelector('#cv-remove').click(); showResp(); updateTopics();
          msg.textContent = 'Thank you. Your application has been sent; we will reply by email.'; msg.className = 'form-msg ok';
        } catch (err) { msg.innerHTML = `It couldn’t be sent. Please email <a href="mailto:${esc(site.email)}">${esc(site.email)}</a>.`; msg.className = 'form-msg err'; }
        return;
      }
      // No form service yet: open the email app; an email link can't carry files, so the photo is saved for attaching.
      if (photo) {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(photo); a.download = photoName;
        document.body.appendChild(a); a.click(); a.remove();
      }
      const bodyText = fields.map(([l, n]) => `${l}: ${v(n) || '-'}`).join('\n') + `\n\n${accepted}.\n${agreed}.` +
        `\n\nAttached: CV / Resume (${cv.name})` + (photo ? `, photo (${photoName})` : '') + '.';
      setTimeout(() => {
        location.href = `mailto:${site.email}?subject=${encodeURIComponent(`Application: ${v('role')} — ${v('name')}`)}&body=${encodeURIComponent(bodyText)}`;
      }, photo ? 600 : 0);
      msg.textContent = `Your email app should open with the application ready. Attach your CV (${cv.name})` +
        (photo ? ` and your photo (saved as ${photoName})` : '') + ' to the email, then press Send.';
      msg.className = 'form-msg ok';
    });
  }

  // ---------- 5.8 Training ----------
  async function training() {
    const [tr, site] = await Promise.all([data('training'), data('site')]);
    const progs = tr.programmes || [];
    let html = '';
    if (progs.length) {
      html += section(`${heading('Programmes')}<ul class="info-grid">${progs.map((p) => `<li><article class="role-card">
        <div class="top"><h3>${esc(p.title)}</h3>${p.level ? `<span class="badge b-teal">${esc(p.level)}</span>` : ''}</div>
        ${p.summary ? `<p class="muted">${esc(p.summary)}</p>` : ''}
        <dl class="facts">${[['Duration', p.duration], ['Mode', p.mode], ['Dates', p.dates], ['Seats', p.seats], ['Fee', p.fee]].filter(([, v]) => v).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
        <div class="foot">${p.register_url ? `<a class="btn btn-primary" href="${esc(p.register_url)}" rel="noopener">Register ${icon('ext')}</a>` : `<a class="btn btn-primary" href="mailto:${esc(site.email)}?subject=${encodeURIComponent('Training: ' + p.title)}">Register by email ${icon('send')}</a>`}</div>
      </article></li>`).join('')}</ul>`);
    } else {
      html += section(`<div class="notice-box"><span class="dlg-icon">${icon('cal', '')}</span><div><h3>Upcoming programmes</h3><p>No training programme is running right now. Tell us what you would like to learn and we will let you know when a programme opens.</p></div></div>`);
    }
    html += section(`<div class="two-col top"><div>${heading('Register Interest', { split: 2, sub: 'Leave your details and the topic you are interested in.' })}
      ${tr.topics && tr.topics.length ? `<ul class="chips">${tr.topics.map((t) => `<li><span class="chip static">${esc(t)}</span></li>`).join('')}</ul>` : ''}</div>
      ${tr.interest_form_url ? `<div class="card"><p>Fill in the short interest form.</p><a class="btn btn-primary" style="margin-top:16px" href="${esc(tr.interest_form_url)}" rel="noopener">Open the form ${icon('ext')}</a></div>`
        : `<form class="card form-grid" id="interest-form" novalidate>
          <label>Name<input name="name" autocomplete="name" required></label>
          <label>Email<input name="email" type="email" autocomplete="email" required></label>
          <label class="wide">Topic<select name="topic">${(tr.topics || []).map((t) => `<option>${esc(t)}</option>`).join('')}<option>Something else</option></select></label>
          <label class="wide">Message <small>(optional)</small><textarea name="message" rows="4"></textarea></label>
          <div class="wide row-actions"><button class="btn btn-primary" type="submit">Send ${icon('send')}</button><span class="form-msg" id="interest-msg" role="status" aria-live="polite"></span></div>
          <p class="wide small muted">This opens your email app with the message ready to send to ${esc(site.email)}.</p>
        </form>`}</div>`, 'soft');
    main.innerHTML = html;
    const f = main.querySelector('#interest-form');
    if (f) f.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!checkForm(f, ['name', 'email'], main.querySelector('#interest-msg'))) return;
      const v = (n) => f.elements[n].value.trim();
      location.href = `mailto:${site.email}?subject=${encodeURIComponent('Training interest: ' + v('topic'))}&body=${encodeURIComponent(`Name: ${v('name')}\nEmail: ${v('email')}\nTopic: ${v('topic')}\n\n${v('message')}`)}`;
      const m = main.querySelector('#interest-msg'); m.textContent = 'Your email app should open with the message ready.'; m.className = 'form-msg ok';
    });
  }
  function checkForm(f, required, msg) {
    for (const n of required) {
      const el = f.elements[n];
      el.removeAttribute('aria-invalid');
      const bad = !el.value.trim() || (el.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(el.value.trim()));
      if (bad) {
        el.setAttribute('aria-invalid', 'true'); el.setAttribute('aria-describedby', msg.id);
        msg.textContent = el.type === 'email' && el.value.trim() ? 'Enter a valid email address.' : `Enter your ${el.closest('label').firstChild.textContent.trim().toLowerCase()}.`;
        msg.className = 'form-msg err'; el.focus(); return false;
      }
    }
    return true;
  }

  // ---------- 5.9 Contact ----------
  async function contact() {
    const site = await data('site');
    const items = [];
    if (site.email) items.push(['mail', 'Email', `<a href="mailto:${esc(site.email)}">${esc(site.email)}</a>`]);
    if (site.whatsapp) items.push(['wa', 'WhatsApp', `<a href="https://wa.me/${esc(String(site.whatsapp).replace(/[^\d]/g, ''))}" rel="noopener">${esc(site.whatsapp)}</a>`]);
    if (site.phone) items.push(['phone', 'Phone', `<a href="tel:${esc(String(site.phone).replace(/[^\d+]/g, ''))}">${esc(site.phone)}</a>`]);
    const gh = site.socials && site.socials.github;
    if (gh) items.push(['gh', 'GitHub', `<a href="${esc(gh)}" rel="noopener">${esc(gh.replace(/^https?:\/\/(www\.)?/, ''))}</a>`]);
    if (site.address) items.push(['pin', 'Address', `<span>${esc(site.address)}</span>`]);
    if (site.office_hours) items.push(['clock', 'Office hours', `<span>${esc(site.office_hours)}</span>`]);
    main.innerHTML = section(`<div class="two-col top">
      <div>${heading('Send a Message', { split: 2 })}
        <form class="form-grid" id="contact-form" novalidate>
          <label>Name<input name="name" autocomplete="name" required></label>
          <label>Email<input name="email" type="email" autocomplete="email" required></label>
          <label class="wide">Subject<input name="subject" required></label>
          <label class="wide">Message<textarea name="message" rows="6" required></textarea></label>
          <div class="wide row-actions"><button class="btn btn-primary" type="submit">Send message ${icon('send')}</button><span class="form-msg" id="contact-msg" role="status" aria-live="polite"></span></div>
          ${site.contact_form_endpoint ? '' : `<p class="wide small muted">This opens your email app with the message ready to send to ${esc(site.email)}.</p>`}
        </form>
      </div>
      <aside class="card contact-card">
        <h2 style="font:700 24px/1.3 var(--sg-font-display)">Get in touch</h2>
        <ul class="contact-list">${items.map(([ic, label, v]) => `<li><span class="ci">${icon(ic, '')}</span><div><b>${label}</b>${v}</div></li>`).join('')}</ul>
        ${site.map_query ? `<iframe class="map" title="Map: ${esc(site.map_query)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://www.google.com/maps?q=${encodeURIComponent(site.map_query)}&output=embed"></iframe>` : ''}
      </aside></div>`);
    const f = main.querySelector('#contact-form'), msg = main.querySelector('#contact-msg');
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!checkForm(f, ['name', 'email', 'subject', 'message'], msg)) return;
      const v = (n) => f.elements[n].value.trim();
      if (site.contact_form_endpoint) {
        msg.textContent = 'Sending…'; msg.className = 'form-msg';
        try {
          const r = await fetch(site.contact_form_endpoint, { method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: v('name'), email: v('email'), subject: v('subject'), message: v('message') }) });
          if (!r.ok) throw new Error(r.status);
          f.reset(); msg.textContent = 'Thank you. Your message has been sent.'; msg.className = 'form-msg ok';
        } catch (err) { msg.innerHTML = `The message couldn’t be sent. Please email <a href="mailto:${esc(site.email)}">${esc(site.email)}</a>.`; msg.className = 'form-msg err'; }
        return;
      }
      location.href = `mailto:${site.email}?subject=${encodeURIComponent(v('subject'))}&body=${encodeURIComponent(`${v('message')}\n\n${v('name')}\n${v('email')}`)}`;
      msg.textContent = 'Your email app should open with the message ready.'; msg.className = 'form-msg ok';
    });
  }

  // ---------- 5.10 News ----------
  async function news() {
    const list = (await data('news')).items.slice().sort(byDateDesc);
    if (!list.length) return fail('News will appear here soon.');
    main.innerHTML = section(`<div class="head-row">${heading('Latest News')}<a class="btn btn-secondary btn-sm" href="${url('feed.xml')}">${icon('rss')}RSS feed</a></div><ul class="news-list">${list.map(newsItem).join('')}</ul>`);
  }
  async function newsPost() {
    const slug = body.dataset.id;
    const list = (await data('news')).items.slice().sort(byDateDesc);
    const i = list.findIndex((n) => newsSlug(n) === slug);
    if (i < 0) return notFound('News post', 'news/', 'See all news.');
    const n = list[i];
    SG.setTitle(n.title, 'News|news/');
    const prev = list[i + 1], next = list[i - 1];
    main.innerHTML = section(`<article class="prose" style="max-width:760px">
      <p class="small" style="color:var(--sg-orange-ink);font-weight:600;text-transform:uppercase;letter-spacing:.05em">${icon('cal')} <time datetime="${esc(n.date)}">${fmtDate(n.date)}</time></p>
      <div style="margin-top:16px">${(n.body || [n.summary]).map((p) => `<p>${p}</p>`).join('')}</div>
      </article>
      <nav class="btn-row" aria-label="More news" style="margin-top:40px;justify-content:space-between;max-width:760px">
        ${prev ? `<a class="btn btn-secondary btn-sm" href="${url(`news/${newsSlug(prev)}/`)}">← ${esc(prev.title)}</a>` : '<span></span>'}
        ${next ? `<a class="btn btn-secondary btn-sm" href="${url(`news/${newsSlug(next)}/`)}">${esc(next.title)} →</a>` : `<a class="btn btn-secondary btn-sm" href="${url('news/')}">All news</a>`}
      </nav>`);
    fixLinks(main);
  }

  // ---------- 404 ----------
  function notFoundPage() {
    main.innerHTML = section(`<div class="notice-box"><span class="dlg-icon">${icon('search', '')}</span><div><h3>This page doesn’t exist.</h3><p>The address may be mistyped, or the page may have moved.</p>
      <div class="btn-row" style="margin-top:16px"><a class="btn btn-primary" href="${url('')}">Go to the home page</a><a class="btn btn-secondary" href="${url('contact/')}">Contact us</a></div></div></div>`);
  }

  const R = { home, about: aboutOverview, vision, director, ethics, administration, achievements, why, people, profile, publications, research, area,
    projects, join, register, training, contact, news, 'news-post': newsPost, '404': notFoundPage };
  if (R[PAGE]) {
    Promise.resolve().then(R[PAGE]).catch((err) => {
      console.error(err);
      fail('This page couldn’t load its content. Refresh to try again.');
    });
  }
  SG.pages = { personCard, citeCard, coverArt };
})();
