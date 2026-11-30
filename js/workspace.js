/* SIGMAH Research Lab: private member workspaces.
   Each workspace (data/private/<lab-id>.json) is AES-256-GCM encrypted; its key is locked with the member's
   password and, separately, with the admin passcode (tools/seal_workspaces.py). Only those two can open it.
   This file decrypts in the browser and draws the workspace; it is used by the member dashboard and the admin panel. */
(function () {
  'use strict';
  const SG = window.SG;
  const { esc, icon, fmtDate, url, data } = SG;
  const WS_KEY = 'sigmah.ws'; // sessionStorage: { lab_id, k } — the workspace key for this browser session only

  // ---------- Crypto ----------
  const enc = new TextEncoder(), dec = new TextDecoder();
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const unhex = (h) => new Uint8Array(h.match(/../g).map((x) => parseInt(x, 16)));
  const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
  async function kek(secret, saltHex, iterations) {
    const base = await crypto.subtle.importKey('raw', enc.encode(secret), 'PBKDF2', false, ['deriveBits']);
    return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: unhex(saltHex), iterations, hash: 'SHA-256' }, base, 256));
  }
  async function aesOpen(keyBytes, ivB64, ctB64, aad) {
    const k = await crypto.subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['decrypt']);
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(ivB64), additionalData: enc.encode(aad) }, k, unb64(ctB64)));
  }
  const b64 = (u8) => btoa(String.fromCharCode(...new Uint8Array(u8)));
  async function aesSeal(keyBytes, plain, aad) {
    const k = await crypto.subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['encrypt']);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(aad) }, k, plain);
    return { iv: b64(iv), key: b64(ct) };
  }
  const randHex = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));

  // ---------- Temporary access (data/temp-access.json; created in the admin panel) ----------
  /* Strong temporary password: upper, lower, digit and symbol guaranteed; no look-alike characters. */
  function tempPassword(len) {
    const sets = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnopqrstuvwxyz', '23456789', '!@#$%&*?-_+='];
    const all = sets.join(''), n = Math.max(12, len || 16);
    const pick = (s) => { const r = new Uint32Array(1); let x; do { crypto.getRandomValues(r); x = r[0]; } while (x >= 4294967296 - (4294967296 % s.length)); return s[x % s.length]; };
    const out = sets.map(pick);
    while (out.length < n) out.push(pick(all));
    for (let i = out.length - 1; i > 0; i--) { const r = new Uint32Array(1); crypto.getRandomValues(r); const j = r[0] % (i + 1); [out[i], out[j]] = [out[j], out[i]]; }
    return out.join('');
  }
  async function verifierFor(pw, iterations) { const salt = randHex(16); return { salt, hash: hex(await kek(pw, salt, iterations)) }; }
  const verify = async (pw, entry, iterations) => hex(await kek(pw, entry.salt, iterations)) === entry.hash;
  /* Admin side: give a temporary password its own copy of a member's workspace key (needs the admin workspace key). */
  async function wrapMemberKey(adminKeyHex, labId, pw, entryId, iterations) {
    const rec = await fileOf(labId);
    const dk = await aesOpen(unhex(adminKeyHex), rec.admin.iv, rec.admin.key, `admin|${labId}`);
    const salt = randHex(16);
    return { salt, ...(await aesSeal(await kek(pw, salt, iterations), dk, `temp|${labId}|${entryId}`)) };
  }
  /* Admin side: let a temporary admin passcode open the member workspaces (wraps the admin workspace key itself). */
  async function wrapAdminKey(adminKeyHex, pw, entryId, iterations) {
    const salt = randHex(16);
    return { salt, ...(await aesSeal(await kek(pw, salt, iterations), unhex(adminKeyHex), `temp|ADMIN|${entryId}`)) };
  }
  async function unlockWithTemp(entry, pw, iterations) {
    if (!entry.ws) return false;
    const k = await aesOpen(await kek(pw, entry.ws.salt, iterations), entry.ws.iv, entry.ws.key, `temp|${entry.lab_id}|${entry.id}`);
    const rec = await fileOf(entry.lab_id);
    await aesOpen(k, rec.iv, rec.data, entry.lab_id); // throws if the workspace was re-sealed since
    try { sessionStorage.setItem(WS_KEY, JSON.stringify({ lab_id: entry.lab_id, k: hex(k) })); } catch (e) { /* blocked */ }
    return true;
  }
  async function adminKeyFromTemp(entry, pw, iterations) {
    if (!entry.akey) return null;
    return hex(await aesOpen(await kek(pw, entry.akey.salt, iterations), entry.akey.iv, entry.akey.key, `temp|ADMIN|${entry.id}`));
  }
  async function tempEntries() {
    try {
      const r = await fetch(url(`data/temp-access.json?t=${Date.now()}`), { cache: 'no-store' });
      return r.ok ? await r.json() : { entries: [] };
    } catch (e) { return { entries: [] }; }
  }

  async function index() {
    try { return await data('private/index'); } catch (e) { return { members: [] }; }
  }
  const fileOf = (labId) => data(`private/${labId.toLowerCase()}`);
  /* Member: derive the key from the password once at login; keep only the workspace key for this session. */
  async function unlockForMember(labId, password) {
    const idx = await index();
    if (!(idx.members || []).includes(labId)) return false;
    const rec = await fileOf(labId);
    const k = await aesOpen(await kek(password, rec.member.salt, idx.iterations || 600000), rec.member.iv, rec.member.key, `member|${labId}`);
    try { sessionStorage.setItem(WS_KEY, JSON.stringify({ lab_id: labId, k: hex(k) })); } catch (e) { /* blocked */ }
    return true;
  }
  async function openForMember(labId) {
    let s = null;
    try { s = JSON.parse(sessionStorage.getItem(WS_KEY)); } catch (e) { s = null; }
    if (!s || s.lab_id !== labId) return null;
    const rec = await fileOf(labId);
    return JSON.parse(dec.decode(await aesOpen(unhex(s.k), rec.iv, rec.data, labId)));
  }
  const forgetMember = () => { try { sessionStorage.removeItem(WS_KEY); } catch (e) { /* blocked */ } };
  /* Admin: one key from the admin passcode opens every workspace. */
  async function adminKey(passcode) {
    const idx = await index();
    return idx.admin_salt ? hex(await kek(passcode, idx.admin_salt, idx.iterations || 600000)) : null;
  }
  async function openForAdmin(adminKeyHex, labId) {
    const rec = await fileOf(labId);
    const k = await aesOpen(unhex(adminKeyHex), rec.admin.iv, rec.admin.key, `admin|${labId}`);
    return JSON.parse(dec.decode(await aesOpen(k, rec.iv, rec.data, labId)));
  }

  // ---------- Links ----------
  const digits = (n) => String(n || '').replace(/[^\d]/g, '');
  const meetNew = 'https://meet.google.com/new';
  const calLink = (title, guests) => `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}` +
    `&details=${encodeURIComponent('Google Meet: add a Meet link with "Add Google Meet video conferencing".')}` +
    (guests.length ? `&add=${encodeURIComponent(guests.join(','))}` : '');
  const ext = (href, label, ic, cls) => `<a class="btn ${cls || 'btn-secondary'} btn-sm" href="${esc(href)}" target="_blank" rel="noopener">${icon(ic)}${esc(label)}</a>`;

  // ---------- Rendering ----------
  const STATUS_BADGE = { done: ['b-green', 'Completed'], current: ['b-orange', 'In progress'], next: ['b-blue', 'Next'], planned: ['b-grey', 'Planned'] };
  const MS_BADGE = { done: ['b-green', 'Done'], 'in-progress': ['b-orange', 'In progress'], upcoming: ['b-blue', 'Upcoming'] };
  const pct = (n) => Math.max(0, Math.min(100, Math.round(Number(n) || 0)));
  const bar = (p, label) => `<div class="ws-bar" role="progressbar" aria-label="${esc(label)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${p}"><i style="width:${p}%"${p >= 100 ? ' class="done"' : ''}></i></div>`;
  const empty = (t) => `<p class="ws-empty">${esc(t)}</p>`;

  function notificationsHTML(list, labId) {
    let dismissed = [];
    try { dismissed = JSON.parse(localStorage.getItem(`sigmah.dismiss.${labId}`)) || []; } catch (e) { dismissed = []; }
    const items = (list || []).map((n, i) => ({ ...n, key: `${n.date}|${n.text}`.slice(0, 160), i })).filter((n) => n.text && !dismissed.includes(n.key));
    if (!items.length) return '';
    return `<div class="ws-notes" role="region" aria-label="Notifications">${items.map((n) =>
      `<div class="ws-note ${esc(n.level || 'info')}" data-key="${esc(n.key)}">${icon(n.level === 'warning' ? 'bell' : n.level === 'success' ? 'check' : 'bell')}
        <p>${n.date ? `<time>${fmtDate(n.date)}</time> ` : ''}${esc(n.text)}</p>
        <button type="button" class="ws-x" data-dismiss aria-label="Dismiss this notification">${icon('x')}</button></div>`).join('')}</div>`;
  }
  function projectHTML(p, k) {
    const tl = p.timeline || [];
    const done = tl.filter((s) => s.status === 'done'), cur = tl.find((s) => s.status === 'current'), nxt = tl.find((s) => s.status === 'next') || tl.find((s) => s.status === 'planned');
    const prop = p.proposal || {};
    const pr = pct(p.progress != null ? p.progress : (tl.length ? (done.length / tl.length) * 100 : 0));
    return `<article class="ws-project">
      <div class="ws-ph">
        <div><h4>${p.title ? esc(p.title) : '<span class="muted">Title not added yet</span>'}</h4>
          <p class="small muted">${p.start || p.end ? `${p.start ? fmtDate(p.start) : '…'} – ${p.end ? fmtDate(p.end) : '…'}` : ''}</p></div>
        <span class="badge ${p.status === 'completed' ? 'b-green' : 'b-orange'}">${p.status === 'completed' ? 'Completed' : 'Ongoing'}</span>
      </div>
      <div class="ws-prog"><span>Overall progress</span><b>${pr}%</b></div>${bar(pr, `${p.title} progress`)}
      ${tl.length ? `<div class="ws-stage-sum">
        <div><span>Completed stage</span><b>${done.length ? esc(done[done.length - 1].stage) : '—'}</b><small>${done.length} of ${tl.length} done</small></div>
        <div class="cur"><span>Current stage</span><b>${cur ? esc(cur.stage) : '—'}</b>${cur && cur.date ? `<small>due ${fmtDate(cur.date)}</small>` : ''}</div>
        <div class="nxt"><span>Next stage</span><b>${nxt ? esc(nxt.stage) : '—'}</b>${nxt && nxt.date ? `<small>${fmtDate(nxt.date)}</small>` : ''}</div>
      </div>
      <h5>Project timeline</h5>
      <ol class="ws-timeline">${tl.map((s) => { const [c, l] = STATUS_BADGE[s.status] || STATUS_BADGE.planned; return `<li class="${esc(s.status || 'planned')}">
        <div><b>${esc(s.stage)}</b> <span class="badge ${c}">${l}</span>${s.date ? ` <time class="small muted">${fmtDate(s.date)}</time>` : ''}${s.note ? `<p class="small muted">${esc(s.note)}</p>` : ''}</div></li>`; }).join('')}</ol>` : ''}
      ${prop.summary || (prop.objectives || []).length ? `<details class="ws-proposal"${k === 0 ? '' : ''}><summary>${icon('file')}Proposal details${icon('chev', 'ico chev')}</summary><div>
        ${prop.summary ? `<p>${esc(prop.summary)}</p>` : ''}
        ${(prop.objectives || []).length ? `<h6>Objectives</h6><ul>${prop.objectives.map((o) => `<li>${esc(o)}</li>`).join('')}</ul>` : ''}
        ${prop.methods ? `<h6>Methods</h6><p>${esc(prop.methods)}</p>` : ''}
        ${prop.dataset ? `<h6>Data</h6><p>${esc(prop.dataset)}</p>` : ''}
        ${prop.expected_outcomes ? `<h6>Expected outcomes</h6><p>${esc(prop.expected_outcomes)}</p>` : ''}
      </div></details>` : ''}
      <div class="btn-row ws-actions">
        ${p.overleaf ? ext(p.overleaf, 'Open in Overleaf', 'pen', 'btn-primary') : ''}
        ${p.meeting ? ext(p.meeting, 'Project meeting', 'play') : ''}
      </div>
    </article>`;
  }
  // ---------- Performance evaluation (research assistant) ----------
  /* Standard monthly evaluation. Each criterion scores 0-100; missing criteria are left out and the
     remaining weights are rescaled. Figures come from the workspace's "evaluations" list. */
  const RA_RULES = { minHours: 80, maxHours: 100 };
  const CRITERIA = [
    { key: 'attendance', label: 'Attendance', weight: 20, how: 'Days present ÷ scheduled work days (Sunday–Wednesday).',
      score: (e) => (e.scheduled_days ? (100 * (e.days_present || 0)) / e.scheduled_days : null), raw: (e) => `${e.days_present ?? '–'} / ${e.scheduled_days ?? '–'} days` },
    { key: 'hours', label: 'Working hours', weight: 20, how: `Monthly hours against the ${RA_RULES.minHours} h minimum (counted up to ${RA_RULES.maxHours} h).`,
      score: (e) => (e.hours != null ? (100 * Math.min(e.hours, RA_RULES.maxHours)) / RA_RULES.minHours : null), raw: (e) => `${e.hours ?? '–'} h of ${RA_RULES.minHours}–${RA_RULES.maxHours} h` },
    { key: 'reports', label: 'Daily reports', weight: 10, how: 'Daily check-out reports sent ÷ days worked.',
      score: (e) => (e.days_worked ? (100 * (e.reports_submitted || 0)) / e.days_worked : null), raw: (e) => `${e.reports_submitted ?? '–'} / ${e.days_worked ?? '–'} reports` },
    { key: 'deliverables', label: 'Deliverables on time', weight: 20, how: 'Milestones and tasks met on time ÷ those due this month.',
      score: (e) => (e.milestones_due ? (100 * (e.milestones_on_time || 0)) / e.milestones_due : null), raw: (e) => `${e.milestones_on_time ?? '–'} / ${e.milestones_due ?? '–'} on time` },
    { key: 'quality', label: 'Quality of work', weight: 15, how: 'Supervisor rating, 1–5: accuracy, thoroughness, results that can be reproduced.', rating: true },
    { key: 'communication', label: 'Communication & teamwork', weight: 5, how: 'Rating 1–5: clear updates, asks early, helps others.', rating: true },
    { key: 'initiative', label: 'Initiative & learning', weight: 5, how: 'Rating 1–5: takes ownership, learns new tools and methods.', rating: true },
    { key: 'integrity', label: 'Integrity & confidentiality', weight: 5, how: 'Rating 1–5: honest reporting, follows the NDA and data rules.', rating: true },
  ];
  const BANDS = [[90, 'Outstanding', 'b-green'], [80, 'Exceeds expectations', 'b-green'], [65, 'Meets expectations', 'b-blue'], [50, 'Needs improvement', 'b-yellow'], [0, 'Unsatisfactory', 'b-red']];
  const band = (s) => BANDS.find(([min]) => s >= min);
  function evaluate(e) {
    const rows = CRITERIA.map((c) => {
      const r = c.rating ? ((e.ratings || {})[c.key] != null ? Math.max(0, Math.min(5, Number(e.ratings[c.key]))) : null) : null;
      const s = c.rating ? (r != null ? r * 20 : null) : c.score(e);
      return { ...c, s: s == null || Number.isNaN(s) ? null : Math.max(0, Math.min(100, s)), raw: c.rating ? (r != null ? `${r} / 5` : 'Not rated') : c.raw(e) };
    });
    const used = rows.filter((r) => r.s != null);
    const w = used.reduce((t, r) => t + r.weight, 0);
    const total = w ? Math.round(used.reduce((t, r) => t + r.s * r.weight, 0) / w) : null;
    return { rows, total, coverage: w };
  }
  const monthName = (p) => fmtDate(p);
  function evaluationHTML(list) {
    if (!Array.isArray(list)) return '';
    const evs = list.slice().sort((a, b) => String(b.period).localeCompare(String(a.period)));
    const head = '<h2>Performance evaluation</h2><p class="panel-sub">Monthly evaluation for the research assistant role, using the lab’s standard criteria below.</p>';
    const rules = `<details class="ws-proposal ev-rules"><summary>${icon('file')}How the evaluation works${icon('chev', 'ico chev')}</summary><div>
      <table class="ev-table"><thead><tr><th>Criterion</th><th class="num">Weight</th><th>Measured by</th></tr></thead><tbody>${CRITERIA.map((c) =>
        `<tr><td>${esc(c.label)}</td><td class="num">${c.weight}%</td><td>${esc(c.how)}</td></tr>`).join('')}</tbody></table>
      <p class="small muted" style="margin-top:10px">Overall score = weighted average of the criteria that apply that month (out of 100). Ratings: ${BANDS.map(([m, l]) => `${l}${m ? ` (${m}+)` : ''}`).join(' · ')}.
      Working rules: Sunday–Wednesday, 5 hours a day, ${RA_RULES.minHours}–${RA_RULES.maxHours} hours a month, a daily check-out report every work day.</p></div></details>`;
    if (!evs.length) return `<section class="panel ws-eval">${head}<p class="ws-empty">No evaluation yet. The first monthly evaluation appears here after the month is reviewed.</p>${rules}</section>`;
    const cur = evs[0], r = evaluate(cur), [, bLabel, bCls] = band(r.total ?? 0);
    const prev = evs[1] ? evaluate(evs[1]).total : null;
    const delta = prev != null && r.total != null ? r.total - prev : null;
    const C = 2 * Math.PI * 52, off = C * (1 - (r.total || 0) / 100);
    const flags = [];
    if (cur.hours != null && cur.hours > RA_RULES.maxHours) flags.push(`${cur.hours} h is above the ${RA_RULES.maxHours} h monthly maximum.`);
    if (cur.hours != null && cur.hours < RA_RULES.minHours) flags.push(`${RA_RULES.minHours - cur.hours} h short of the ${RA_RULES.minHours} h monthly minimum.`);
    return `<section class="panel ws-eval">${head}
      <div class="ev-top">
        <div class="ev-gauge">
          <svg viewBox="0 0 120 120" role="img" aria-label="Overall score ${r.total ?? 'not available'} out of 100">
            <circle cx="60" cy="60" r="52" class="bg"/><circle cx="60" cy="60" r="52" class="fg ${bCls}" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}"/>
            <text x="60" y="62" text-anchor="middle" class="big">${r.total ?? '–'}</text><text x="60" y="80" text-anchor="middle" class="sm">out of 100</text>
          </svg>
          <span class="badge ${bCls}">${bLabel}</span>
        </div>
        <div class="ev-meta">
          <p class="ev-period">${esc(monthName(cur.period))}</p>
          ${delta != null ? `<p class="small ${delta >= 0 ? 'form-msg ok' : 'form-msg err'}">${delta >= 0 ? '▲' : '▼'} ${Math.abs(delta)} points vs ${esc(monthName(evs[1].period))}</p>` : ''}
          ${cur.evaluator ? `<p class="small muted">Reviewed by ${esc(cur.evaluator)}${cur.reviewed ? ` on ${fmtDate(cur.reviewed)}` : ''}</p>` : ''}
          ${flags.map((f) => `<p class="small form-msg err">${icon('bell')} ${esc(f)}</p>`).join('')}
          ${evs.length > 1 ? `<div class="ev-trend" aria-label="Score history">${evs.slice(0, 6).reverse().map((e) => { const t = evaluate(e).total ?? 0; return `<span title="${esc(monthName(e.period))}: ${t}"><i style="height:${Math.max(6, t)}%"></i><small>${esc(String(e.period).slice(5, 7) || e.period)}</small></span>`; }).join('')}</div>` : ''}
        </div>
      </div>
      <ul class="ev-rows">${r.rows.map((c) => `<li${c.s == null ? ' class="na"' : ''}>
        <div class="ws-prog"><span>${esc(c.label)} <small class="muted">· ${c.weight}%</small></span><b>${c.s == null ? 'n/a' : Math.round(c.s)}</b></div>
        ${bar(c.s == null ? 0 : Math.round(c.s), c.label)}<p class="small muted">${esc(c.raw)}</p></li>`).join('')}</ul>
      ${cur.strengths || cur.improve || cur.comments || (cur.goals || []).length ? `<div class="ev-notes">
        ${cur.strengths ? `<div><h6>Strengths</h6><p>${esc(cur.strengths)}</p></div>` : ''}
        ${cur.improve ? `<div><h6>To improve</h6><p>${esc(cur.improve)}</p></div>` : ''}
        ${cur.comments ? `<div><h6>Supervisor comments</h6><p>${esc(cur.comments)}</p></div>` : ''}
        ${(cur.goals || []).length ? `<div><h6>Goals for next month</h6><ul>${cur.goals.map((g) => `<li>${esc(g)}</li>`).join('')}</ul></div>` : ''}
      </div>` : ''}
      ${rules}
    </section>`;
  }

  /* opts: { who: 'member' | 'admin', labId, name, labEmail, labWhatsapp } */
  function render(box, w, opts) {
    const o = opts || {};
    const c = w.contact || {};
    const projects = w.projects || [], ach = w.achievements || [], ms = (w.milestones || []).slice().sort((a, b) => String(a.due || '').localeCompare(String(b.due || '')));
    const allStages = projects.flatMap((p) => p.timeline || []);
    const overall = projects.length ? Math.round(projects.reduce((s, p) => s + pct(p.progress), 0) / projects.length) : 0;
    const contactRows = [
      ['mail', 'Email', c.email, c.email && `mailto:${c.email}`],
      ['phone', 'Phone', c.phone, c.phone && `tel:+${digits(c.phone)}`],
      ['wa', 'WhatsApp', c.whatsapp, c.whatsapp && `https://wa.me/${digits(c.whatsapp)}`],
      ['facebook', 'Facebook', c.facebook && c.facebook.replace(/^https?:\/\/(www\.|m\.)?/, ''), c.facebook],
    ];
    const guests = o.who === 'admin' ? [c.email].filter(Boolean) : [o.labEmail].filter(Boolean);
    const quick = o.who === 'admin'
      ? [c.email && ext(`mailto:${c.email}`, 'Email', 'mail'), c.phone && ext(`tel:+${digits(c.phone)}`, 'Call', 'phone'), c.whatsapp && ext(`https://wa.me/${digits(c.whatsapp)}`, 'WhatsApp', 'wa'),
        c.facebook && ext(c.facebook, 'Facebook', 'facebook')]
      : [o.labEmail && ext(`mailto:${o.labEmail}`, 'Email the lab', 'mail'), o.labWhatsapp && ext(`https://wa.me/${digits(o.labWhatsapp)}`, 'WhatsApp the lab', 'wa')];
    quick.push(ext(meetNew, 'Start a Google Meet', 'play', 'btn-primary'), ext(calLink(`SIGMAH meeting: ${o.name || ''}`.trim(), guests), 'Schedule a meeting', 'cal'));

    box.innerHTML = `
      ${notificationsHTML(w.notifications, o.labId)}
      <div class="ws-grid">
        <section class="panel ws-me">
          <h2>${o.who === 'admin' ? 'Contact details' : 'My details'}</h2>
          <p class="panel-sub">${icon('lock')} Private: visible only to ${o.who === 'admin' ? 'this member and you' : 'you and the lab admin'}.</p>
          <ul class="ws-contact">${contactRows.map(([ic, l, v, href]) => `<li>${icon(ic)}<span>${l}</span>${v ? `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(v)}</a>` : '<em>Not added yet</em>'}</li>`).join('')}</ul>
          <h3>Quick actions</h3>
          <div class="btn-row ws-quick">${quick.filter(Boolean).join('')}</div>
        </section>
        <section class="panel ws-over">
          <h2>Progress overview</h2>
          <div class="ws-stats">
            <div><b>${projects.length}</b><span>Assigned projects</span></div>
            <div><b>${allStages.filter((s) => s.status === 'done').length}/${allStages.length}</b><span>Stages completed</span></div>
            <div><b>${ms.filter((m) => m.status === 'done').length}/${ms.length}</b><span>Milestones done</span></div>
          </div>
          <div class="ws-prog"><span>Overall project progress</span><b>${overall}%</b></div>${bar(overall, 'Overall project progress')}
          ${ach.length ? `<h3>Achievement progress</h3><ul class="ws-ach">${ach.map((a) => { const p = pct((Number(a.current) / (Number(a.target) || 1)) * 100); return `<li>
            <div class="ws-prog"><span>${esc(a.title)}</span><b>${esc(a.current)} / ${esc(a.target)}${a.unit ? ' ' + esc(a.unit) : ''}</b></div>${bar(p, a.title)}</li>`; }).join('')}</ul>` : ''}
        </section>
      </div>
      ${evaluationHTML(w.evaluations)}
      <section class="panel">
        <h2>Assigned projects</h2>
        ${projects.length ? projects.map(projectHTML).join('') : empty('No projects assigned yet. The lab admin will add your projects, proposal and timeline here.')}
      </section>
      <div class="ws-grid">
        <section class="panel">
          <h2>Milestones</h2>
          ${ms.length ? `<ul class="ws-ms">${ms.map((m) => { const [cl, l] = MS_BADGE[m.status] || MS_BADGE.upcoming; return `<li class="${esc(m.status || 'upcoming')}">
            <span class="ws-dot" aria-hidden="true">${m.status === 'done' ? icon('check') : ''}</span>
            <div><b>${esc(m.title)}</b> <span class="badge ${cl}">${l}</span>${m.due ? `<p class="small muted">Due ${fmtDate(m.due)}</p>` : ''}${m.note ? `<p class="small muted">${esc(m.note)}</p>` : ''}</div></li>`; }).join('')}</ul>` : empty('No milestones yet.')}
        </section>
        <section class="panel">
          <h2>Notices</h2>
          ${(w.notices || []).length ? `<ul class="ws-notices">${w.notices.slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))).map((n) =>
            `<li>${n.date ? `<time>${fmtDate(n.date)}</time>` : ''}<b>${esc(n.title || 'Notice')}</b>${n.text ? `<p>${esc(n.text)}</p>` : ''}</li>`).join('')}</ul>` : empty('No notices for you right now.')}
        </section>
      </div>`;
    box.querySelectorAll('[data-dismiss]').forEach((b) => b.addEventListener('click', () => {
      const note = b.closest('.ws-note'), key = `sigmah.dismiss.${o.labId}`;
      let d = [];
      try { d = JSON.parse(localStorage.getItem(key)) || []; } catch (e) { d = []; }
      d.push(note.dataset.key);
      try { localStorage.setItem(key, JSON.stringify(d.slice(-100))); } catch (e) { /* blocked */ }
      note.remove();
    }));
  }

  SG.ws = { index, unlockForMember, openForMember, forgetMember, adminKey, openForAdmin, render, evaluate, CRITERIA,
    temp: { tempPassword, verifierFor, verify, wrapMemberKey, wrapAdminKey, unlockWithTemp, adminKeyFromTemp, entries: tempEntries } };
})();
