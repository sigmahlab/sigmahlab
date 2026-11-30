/* SIGMAH Research Lab: member and RA dashboards (moved unchanged from the old single page).
   Opened with a personal Lab ID + password (js/layout.js, data/accounts.json); checked in the browser.
   All attendance data stays in the browser's localStorage. */
(function () {
    'use strict';
    const SG = window.SG;
    const $ = (id) => document.getElementById(id);
    const store = SG.store;
    const pad = (n) => String(n).padStart(2, '0');
    const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const hhmm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    const dayOf = (iso) => new Date(iso + 'T00:00:00').getDay();
    const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const fmtH = (h) => (Math.round(h * 10) / 10).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const minsBetween = (a, b) => { const [ah, am] = a.split(':').map(Number); const [bh, bm] = b.split(':').map(Number); return (bh * 60 + bm) - (ah * 60 + am); };
    const RULES = { min: 80, max: 100, perDay: 5, days: [0, 1, 2, 3] };

    // ---------- RA: daily check-in / check-out (Anita's device) ----------
    const SELF = 'sigmah.ra.self.days'; // { 'YYYY-MM-DD': { in:'HH:MM', out:'HH:MM'|null, tasks:'' } }
    const loadSelf = () => { try { return JSON.parse(store.get(SELF) || '{}'); } catch { return {}; } };
    const saveSelf = (d) => store.set(SELF, JSON.stringify(d));
    let tick = null;

    function dayHours(rec) {
      if (!rec || !rec.in) return 0;
      const end = rec.out || hhmm(new Date());
      return Math.max(0, minsBetween(rec.in, end)) / 60;
    }
    function reportText(date, rec) {
      const hours = Math.min(RULES.perDay, dayHours(rec));
      const tasks = (rec.tasks || '').replace(/\s+/g, ' ').trim();
      return [
        `Sigmah RA daily report — ${(SG.getSession() || {}).name || 'Research Assistant'} (${(SG.getSession() || {}).lab_id || ''})`,
        `Date: ${date} (${DAY[dayOf(date)]})`,
        `Check-in: ${rec.in}   Check-out: ${rec.out}`,
        `Hours: ${fmtH(hours)}`,
        `Work: ${tasks}`,
        `#SIGMAH-RA ${date} ${rec.in} ${rec.out} ${fmtH(hours)} | ${tasks}`,
      ].join('\n');
    }

    function renderRA() {
      const now = new Date(), today = isoDate(now), all = loadSelf(), rec = all[today];
      const sched = RULES.days.includes(now.getDay());
      $('ra-today-line').textContent = `${DAY[now.getDay()]}, ${now.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })} · ${sched ? 'Scheduled work day (5 h)' : 'Not a scheduled work day'}`;

      const state = !rec ? 'idle' : rec.out ? 'done' : 'working';
      const st = $('ra-state');
      st.className = 'state' + (state === 'working' ? ' working' : state === 'done' ? ' done' : '');
      $('ra-state-text').textContent = state === 'idle' ? 'Not checked in' : state === 'working' ? 'Working now' : 'Checked out';
      $('ra-in').textContent = rec?.in || '—';
      $('ra-out').textContent = rec?.out || '—';

      const mainBtn = $('ra-main-btn');
      mainBtn.hidden = state === 'done';
      mainBtn.innerHTML = state === 'working'
        ? '<svg class="ico" aria-hidden="true"><use href="#i-flag"/></svg>Finish day'
        : '<svg class="ico" aria-hidden="true"><use href="#i-play"/></svg>Check in';
      mainBtn.className = 'btn btn-lg ' + (state === 'working' ? 'btn-primary' : 'btn-ok');
      $('ra-day-form').hidden = state !== 'working';
      $('ra-report-box').hidden = state !== 'done';

      updateClock();
      clearInterval(tick);
      if (state === 'working') tick = setInterval(updateClock, 1000);

      if (state === 'done') {
        const text = reportText(today, rec);
        $('ra-report').textContent = text;
        $('ra-wa').href = 'https://wa.me/?text=' + encodeURIComponent(text);
        $('ra-edit').elements.in.value = rec.in; $('ra-edit').elements.out.value = rec.out;
      }
      renderSelfMonth();
    }
    function updateClock() {
      const now = new Date(), rec = loadSelf()[isoDate(now)];
      let secs = 0;
      if (rec?.in) {
        const [h, m] = rec.in.split(':').map(Number);
        const start = new Date(now); start.setHours(h, m, 0, 0);
        const end = rec.out ? (() => { const [oh, om] = rec.out.split(':').map(Number); const e = new Date(now); e.setHours(oh, om, 0, 0); return e; })() : now;
        secs = Math.max(0, Math.floor((end - start) / 1000));
      }
      $('ra-clock').textContent = `${Math.floor(secs / 3600)}:${pad(Math.floor(secs / 60) % 60)}:${pad(secs % 60)}`;
      const hrs = secs / 3600, frac = Math.min(1, hrs / RULES.perDay);
      const ring = $('ra-ring');
      ring.style.strokeDashoffset = String(477.5 * (1 - frac));
      ring.classList.toggle('ok', frac >= 1);
      $('ra-ring-text').textContent = `${fmtH(Math.min(hrs, 99))} h`;
      $('ra-clock-sub').textContent = !rec ? 'Check in when you start work. The timer runs until you check out.'
        : rec.out ? 'Done for today. Send the report below to the admin.'
        : frac >= 1 ? 'You’ve reached today’s 5 hours. Write what you did and check out.'
        : `${fmtH(RULES.perDay - hrs)} h left to reach today’s 5 hours.`;
    }
    $('ra-main-btn').addEventListener('click', () => {
      const now = new Date(), today = isoDate(now), all = loadSelf();
      if (!all[today]) {
        all[today] = { in: hhmm(now), out: null, tasks: '' };
        if (!saveSelf(all)) { alert('This browser blocked saving. Use a normal (not private) window.'); return; }
        renderRA();
      } else {
        $('ra-day-form').elements.tasks.focus();
      }
    });
    $('ra-day-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const t = e.target.elements.tasks, msg = $('ra-day-msg');
      if (!t.value.trim()) { msg.textContent = 'Write a line about what you worked on first.'; msg.className = 'form-msg err'; t.setAttribute('aria-invalid', 'true'); t.setAttribute('aria-describedby', 'ra-day-msg'); t.focus(); return; }
      const now = new Date(), today = isoDate(now), all = loadSelf();
      all[today] = { ...all[today], out: hhmm(now), tasks: t.value.trim() };
      saveSelf(all); t.value = ''; msg.textContent = ''; t.removeAttribute('aria-invalid');
      renderRA();
      $('ra-wa').focus();
    });
    $('ra-copy').addEventListener('click', async () => {
      const msg = $('ra-report-msg');
      try { await navigator.clipboard.writeText($('ra-report').textContent); msg.textContent = 'Copied. Paste it in a message to the admin.'; msg.className = 'form-msg ok'; }
      catch { const r = document.createRange(); r.selectNodeContents($('ra-report')); getSelection().removeAllRanges(); getSelection().addRange(r); msg.textContent = 'Selected. Press Ctrl+C (or Copy) to copy it.'; msg.className = 'form-msg'; }
    });
    $('ra-edit-toggle').addEventListener('click', (e) => {
      const f = $('ra-edit'); f.hidden = !f.hidden; e.currentTarget.setAttribute('aria-expanded', String(!f.hidden));
    });
    $('ra-edit').addEventListener('submit', (e) => {
      e.preventDefault();
      const f = e.target, msg = $('ra-report-msg');
      if (!f.elements.in.value || !f.elements.out.value || minsBetween(f.elements.in.value, f.elements.out.value) <= 0) { msg.textContent = 'Check-out must be after check-in.'; msg.className = 'form-msg err'; return; }
      const today = isoDate(new Date()), all = loadSelf();
      all[today] = { ...all[today], in: f.elements.in.value, out: f.elements.out.value };
      saveSelf(all); f.hidden = true; $('ra-edit-toggle').setAttribute('aria-expanded', 'false');
      renderRA(); msg.textContent = 'Times updated. Send the new report.'; msg.className = 'form-msg ok';
    });
    function renderSelfMonth() {
      const month = isoDate(new Date()).slice(0, 7), all = loadSelf();
      const days = Object.keys(all).filter((d) => d.startsWith(month)).sort();
      const total = days.reduce((s, d) => s + Math.min(RULES.perDay, dayHours(all[d])), 0);
      $('ra-self-hours').textContent = `${fmtH(total)} / ${RULES.max} h`;
      $('ra-self-fill').style.width = Math.min(100, total / RULES.max * 100) + '%';
      $('ra-self-fill').className = 'fill' + (total >= RULES.min ? ' ok' : '');
      $('ra-self-bar').setAttribute('aria-valuenow', String(Math.round(Math.min(total, RULES.max))));
      $('ra-self-days').textContent = `${days.length} day${days.length === 1 ? '' : 's'} worked`;
      const rows = $('ra-self-rows'); rows.innerHTML = '';
      if (!days.length) { rows.innerHTML = '<tr><td colspan="5" class="empty">Nothing yet this month. Check in to start.</td></tr>'; return; }
      for (const d of days.reverse()) {
        const r = all[d], tr = document.createElement('tr');
        tr.innerHTML = '<td></td><td></td><td></td><td class="num"></td><td class="note"></td>';
        tr.children[0].textContent = d; tr.children[1].textContent = DAY[dayOf(d)];
        tr.children[2].textContent = `${r.in} – ${r.out || 'now'}`;
        tr.children[3].textContent = fmtH(Math.min(RULES.perDay, dayHours(r)));
        tr.children[4].textContent = r.tasks || '—';
        rows.appendChild(tr);
      }
    }

    // ---------- Show the view for the signed-in role ----------
    const DASH = { member: 'member-view', ra: 'ra-view' };
    const me = SG.getSession(); // { lab_id, role, person, name, title } from the Lab ID login
    const view = (me && DASH[me.role]) || 'signin-view';
    $(view).hidden = false;
    if (me) {
      const first = String(me.name).split(' ')[0];
      document.querySelectorAll('[data-me="first"]').forEach((el) => { el.textContent = first; });
      document.querySelectorAll('[data-me="name"]').forEach((el) => { el.textContent = me.name; });
      document.querySelectorAll('[data-me="labid"]').forEach((el) => { el.textContent = me.lab_id; });
      document.querySelectorAll('[data-me="title"]').forEach((el) => { el.textContent = me.title || (me.role === 'ra' ? 'Research Assistant' : 'Lab member'); });
      document.querySelectorAll('[data-me="profile"]').forEach((el) => { el.href = SG.url(`people/${me.person}/`); });
    }
    if (view === 'ra-view') renderRA();

    // ---------- Private workspace (only this member and the admin can decrypt it) ----------
    const wsBox = me ? document.querySelector(`#${view} [data-ws]`) : null;
    async function showWorkspace() {
      const idx = await SG.ws.index();
      if (!(idx.members || []).includes(me.lab_id)) {
        wsBox.innerHTML = '<div class="panel"><h2>My workspace</h2><p class="panel-sub">Your private workspace has not been set up yet. The lab admin will add your projects, milestones and notices.</p></div>';
        return;
      }
      let w = null;
      try { w = await SG.ws.openForMember(me.lab_id); } catch (e) { w = null; }
      if (!w) {
        wsBox.innerHTML = `<form class="panel ws-unlock" novalidate>
          <h2>${SG.icon('lock', 'ico')} Unlock my workspace</h2>
          <p class="panel-sub">Your workspace is encrypted. Enter your password to open it in this browser session.</p>
          <div class="row-actions" style="margin-top:14px">
            <label class="sr-only" for="ws-pw">Password</label>
            <input id="ws-pw" type="password" autocomplete="current-password" placeholder="Password" style="max-width:320px">
            <button class="btn btn-primary" type="submit">Unlock</button>
            <span class="form-msg" id="ws-msg" role="status" aria-live="polite"></span>
          </div></form>`;
        const fm = wsBox.querySelector('form'), m = wsBox.querySelector('#ws-msg');
        fm.addEventListener('submit', async (e) => {
          e.preventDefault();
          const pw = fm.querySelector('#ws-pw').value;
          if (!pw) { m.textContent = 'Enter your password.'; m.className = 'form-msg err'; return; }
          m.textContent = 'Unlocking…'; m.className = 'form-msg';
          try { await SG.ws.unlockForMember(me.lab_id, pw); showWorkspace(); }
          catch (err) { m.textContent = 'That password didn’t open your workspace.'; m.className = 'form-msg err'; }
        });
        return;
      }
      const site = await SG.data('site').catch(() => ({}));
      SG.ws.render(wsBox, w, { who: 'member', labId: me.lab_id, name: me.name, labEmail: site.email, labWhatsapp: site.whatsapp });
    }
    if (wsBox) showWorkspace().catch(() => { wsBox.innerHTML = '<div class="panel"><p class="panel-sub">Your workspace couldn’t load. Refresh to try again.</p></div>'; });
    const h = document.querySelector(`#${view} h1`);
    if (h) h.focus({ preventScroll: true });
})();
