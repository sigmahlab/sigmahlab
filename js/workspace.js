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
        <div><h4>${esc(p.title || 'Project')}</h4>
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

  SG.ws = { index, unlockForMember, openForMember, forgetMember, adminKey, openForAdmin, render };
})();
