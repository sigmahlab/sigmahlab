/* SIGMAH Research Lab: member and RA dashboards.
   Opened with a personal Lab ID + password (js/layout.js, data/accounts.json); checked in the browser.
   Attendance data stays in the browser's localStorage. All RA times are Bangladesh time (Asia/Dhaka, UTC+6),
   whatever the device clock's time zone; a shift may run past midnight; breaks are left out of worked hours. */
(function () {
    'use strict';
    const SG = window.SG;
    const $ = (id) => document.getElementById(id);
    const store = SG.store;
    const pad = (n) => String(n).padStart(2, '0');
    const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const fmtH = (h) => (Math.round(h * 10) / 10).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const fmtMin = (m) => `${Math.round(m)} min`;
    const RULES = { min: 80, max: 100, perDay: 5, days: [0, 1, 2, 3] };

    // ---------- Bangladesh time (the lab's working time zone) ----------
    const LAB_TZ = 'Asia/Dhaka', LAB_UTC = 6; // Bangladesh has no daylight saving
    const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: LAB_TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    const bd = (d) => Object.fromEntries(fmt.formatToParts(d).map((p) => [p.type, p.value]));
    const bdDate = (d) => { const p = bd(d); return `${p.year}-${p.month}-${p.day}`; };
    const bdTime = (d) => { const p = bd(d); return `${p.hour}:${p.minute}`; };
    const dayOf = (iso) => new Date(iso + 'T00:00:00Z').getUTCDay();
    const tsOf = (date, hhmm) => { const [y, m, d] = date.split('-').map(Number), [h, mi] = hhmm.split(':').map(Number); return Date.UTC(y, m - 1, d, h - LAB_UTC, mi); };
    const longDate = (iso) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });

    // ---------- RA: daily check-in / check-out ----------
    // Record per Bangladesh date of check-in: { in:'HH:MM', inTs, out:'HH:MM'|null, outTs, breaks:[{s, e}], breakMin?, tasks }
    const SELF = 'sigmah.ra.self.days';
    const loadSelf = () => { try { return JSON.parse(store.get(SELF) || '{}'); } catch { return {}; } };
    const saveSelf = (d) => store.set(SELF, JSON.stringify(d));
    let tick = null;

    const inTsOf = (date, r) => r.inTs || tsOf(date, r.in);
    function outTsOf(date, r) {
      if (!r.out) return null;
      if (r.outTs) return r.outTs;
      let t = tsOf(date, r.out);
      if (t < inTsOf(date, r)) t += 864e5; // checked out after midnight
      return t;
    }
    const onBreak = (r) => !!(r && r.breaks && r.breaks.some((b) => !b.e));
    function breakMs(r, now) {
      if (r.breakMin != null) return r.breakMin * 60000;
      return (r.breaks || []).reduce((s, b) => s + Math.max(0, (b.e || now) - b.s), 0);
    }
    function workedMs(date, r, now) {
      if (!r || !r.in) return 0;
      const end = outTsOf(date, r) || now;
      return Math.max(0, end - inTsOf(date, r) - breakMs(r, now));
    }
    const dayHours = (date, r) => workedMs(date, r, Date.now()) / 36e5;
    /* The shift on screen: an open one (even from yesterday, past midnight), else today's (Bangladesh date). */
    function currentShift() {
      const all = loadSelf(), today = bdDate(new Date());
      const open = Object.keys(all).sort().reverse().find((d) => all[d] && all[d].in && !all[d].out);
      const date = open || today;
      return { all, date, rec: all[date], today };
    }

    function reportText(date, r) {
      const now = Date.now(), hours = Math.min(RULES.perDay, workedMs(date, r, now) / 36e5), brk = Math.round(breakMs(r, now) / 60000);
      const tasks = (r.tasks || '').replace(/\s+/g, ' ').trim();
      const me = SG.getSession() || {};
      const nextDay = outTsOf(date, r) && bdDate(new Date(outTsOf(date, r))) !== date;
      return [
        `Sigmah RA daily report — ${me.name || 'Research Assistant'} (${me.lab_id || ''})`,
        `Date: ${date} (${DAY[dayOf(date)]})`,
        `Check-in: ${r.in}   Check-out: ${r.out}${nextDay ? ' (next day)' : ''}   Bangladesh time (UTC+6)`,
        `Break: ${brk} min`,
        `Hours worked: ${fmtH(hours)}`,
        `Work: ${tasks}`,
        `#SIGMAH-RA ${date} ${r.in} ${r.out} ${fmtH(hours)} B${brk}m | ${tasks}`,
      ].join('\n');
    }

    function renderRA() {
      const now = new Date(), { date, rec, today } = currentShift();
      const sched = RULES.days.includes(dayOf(today));
      $('ra-today-line').textContent = `${DAY[dayOf(today)]}, ${longDate(today)} · ${sched ? 'Scheduled work day (5 h)' : 'Not a scheduled work day'} · Bangladesh time ${bdTime(now)}`;

      const state = !rec ? 'idle' : rec.out ? 'done' : onBreak(rec) ? 'break' : 'working';
      const st = $('ra-state');
      st.className = 'state' + (state === 'working' ? ' working' : state === 'done' ? ' done' : state === 'break' ? ' paused' : '');
      $('ra-state-text').textContent = { idle: 'Not checked in', working: 'Working now', break: 'On break', done: 'Checked out' }[state];
      $('ra-in').textContent = rec?.in ? rec.in + (date !== today && !rec.out ? ` (${date.slice(5)})` : '') : '—';
      $('ra-out').textContent = rec?.out || '—';
      $('ra-brk').textContent = rec ? fmtMin(breakMs(rec, now.getTime()) / 60000) : '0 min';

      const mainBtn = $('ra-main-btn');
      mainBtn.hidden = state === 'done';
      mainBtn.innerHTML = state === 'idle'
        ? '<svg class="ico" aria-hidden="true"><use href="#i-play"/></svg>Check in'
        : '<svg class="ico" aria-hidden="true"><use href="#i-flag"/></svg>Finish day';
      mainBtn.className = 'btn btn-lg ' + (state === 'idle' ? 'btn-ok' : 'btn-primary');
      const brkBtn = $('ra-break-btn');
      brkBtn.hidden = !(state === 'working' || state === 'break');
      brkBtn.querySelector('span').textContent = state === 'break' ? 'End break' : 'Start break';
      brkBtn.className = 'btn ' + (state === 'break' ? 'btn-ok' : 'btn-secondary');
      $('ra-day-form').hidden = !(state === 'working' || state === 'break');
      $('ra-report-box').hidden = state !== 'done';

      updateClock();
      clearInterval(tick);
      if (state === 'working' || state === 'break') tick = setInterval(updateClock, 1000);

      if (state === 'done') {
        const text = reportText(date, rec);
        $('ra-report').textContent = text;
        $('ra-wa').href = 'https://wa.me/?text=' + encodeURIComponent(text);
        const f = $('ra-edit');
        f.elements.in.value = rec.in; f.elements.out.value = rec.out; f.elements.brk.value = Math.round(breakMs(rec, Date.now()) / 60000);
      }
      renderSelfMonth();
    }
    function updateClock() {
      const now = Date.now(), { date, rec } = currentShift();
      const secs = Math.floor(workedMs(date, rec, now) / 1000);
      $('ra-clock').textContent = `${Math.floor(secs / 3600)}:${pad(Math.floor(secs / 60) % 60)}:${pad(secs % 60)}`;
      const hrs = secs / 3600, frac = Math.min(1, hrs / RULES.perDay);
      const ring = $('ra-ring');
      ring.style.strokeDashoffset = String(477.5 * (1 - frac));
      ring.classList.toggle('ok', frac >= 1);
      $('ra-ring-text').textContent = `${fmtH(Math.min(hrs, 99))} h`;
      if (rec) $('ra-brk').textContent = fmtMin(breakMs(rec, now) / 60000);
      const brkOpen = rec && (rec.breaks || []).find((b) => !b.e);
      $('ra-clock-sub').textContent = !rec ? 'Check in when you start work. The timer runs until you check out; breaks are not counted.'
        : rec.out ? 'Done for today. Send the report below to the admin.'
        : brkOpen ? `On break since ${bdTime(new Date(brkOpen.s))}. The work timer is paused. Tap End break to continue.`
        : frac >= 1 ? 'You’ve reached today’s 5 hours. Write what you did and check out.'
        : `${fmtH(RULES.perDay - hrs)} h left to reach today’s 5 hours.`;
    }
    $('ra-main-btn').addEventListener('click', () => {
      const now = new Date(), { all, date, rec, today } = currentShift();
      if (!rec) {
        all[today] = { in: bdTime(now), inTs: now.getTime(), out: null, outTs: null, breaks: [], tasks: '' };
        if (!saveSelf(all)) { alert('This browser blocked saving. Use a normal (not private) window.'); return; }
        renderRA();
      } else if (!rec.out) {
        $('ra-day-form').elements.tasks.focus();
      }
      void date;
    });
    $('ra-break-btn').addEventListener('click', () => {
      const now = Date.now(), { all, date, rec } = currentShift();
      if (!rec || rec.out) return;
      rec.breaks = rec.breaks || [];
      delete rec.breakMin;
      const open = rec.breaks.find((b) => !b.e);
      if (open) open.e = now; else rec.breaks.push({ s: now, e: null });
      all[date] = rec; saveSelf(all); renderRA();
    });
    $('ra-day-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const t = e.target.elements.tasks, msg = $('ra-day-msg');
      if (!t.value.trim()) { msg.textContent = 'Write a line about what you worked on first.'; msg.className = 'form-msg err'; t.setAttribute('aria-invalid', 'true'); t.setAttribute('aria-describedby', 'ra-day-msg'); t.focus(); return; }
      const now = new Date(), { all, date, rec } = currentShift();
      if (!rec) return;
      (rec.breaks || []).forEach((b) => { if (!b.e) b.e = now.getTime(); }); // finishing ends any open break
      all[date] = { ...rec, out: bdTime(now), outTs: now.getTime(), tasks: t.value.trim() };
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
      const f = e.target, msg = $('ra-report-msg'), { all, date, rec } = currentShift();
      const tin = f.elements.in.value, tout = f.elements.out.value, brk = Number(f.elements.brk.value) || 0;
      if (!rec || !tin || !tout) { msg.textContent = 'Enter both times.'; msg.className = 'form-msg err'; return; }
      const inTs = tsOf(date, tin); let outTs = tsOf(date, tout);
      if (outTs <= inTs) outTs += 864e5; // past midnight
      if (outTs - inTs > 16 * 36e5) { msg.textContent = 'That shift is longer than 16 hours. Check the times.'; msg.className = 'form-msg err'; return; }
      if (brk * 60000 >= outTs - inTs) { msg.textContent = 'The break is longer than the shift.'; msg.className = 'form-msg err'; return; }
      all[date] = { ...rec, in: tin, inTs, out: tout, outTs, breakMin: brk };
      saveSelf(all); f.hidden = true; $('ra-edit-toggle').setAttribute('aria-expanded', 'false');
      renderRA(); msg.textContent = 'Times updated. Send the new report.'; msg.className = 'form-msg ok';
    });
    function renderSelfMonth() {
      const month = bdDate(new Date()).slice(0, 7), all = loadSelf(), now = Date.now();
      const days = Object.keys(all).filter((d) => d.startsWith(month)).sort();
      const total = days.reduce((s, d) => s + Math.min(RULES.perDay, dayHours(d, all[d])), 0);
      $('ra-self-hours').textContent = `${fmtH(total)} / ${RULES.max} h`;
      $('ra-self-fill').style.width = Math.min(100, total / RULES.max * 100) + '%';
      $('ra-self-fill').className = 'fill' + (total >= RULES.min ? ' ok' : '');
      $('ra-self-bar').setAttribute('aria-valuenow', String(Math.round(Math.min(total, RULES.max))));
      $('ra-self-days').textContent = `${days.length} day${days.length === 1 ? '' : 's'} worked`;
      const rows = $('ra-self-rows'); rows.innerHTML = '';
      if (!days.length) { rows.innerHTML = '<tr><td colspan="6" class="empty">Nothing yet this month. Check in to start.</td></tr>'; return; }
      for (const d of days.reverse()) {
        const r = all[d], tr = document.createElement('tr');
        tr.innerHTML = '<td></td><td></td><td></td><td class="num"></td><td class="num"></td><td class="note"></td>';
        tr.children[0].textContent = d; tr.children[1].textContent = DAY[dayOf(d)];
        const nd = r.out && outTsOf(d, r) && bdDate(new Date(outTsOf(d, r))) !== d;
        tr.children[2].textContent = `${r.in} – ${r.out ? r.out + (nd ? ' (+1 day)' : '') : 'now'}`;
        tr.children[3].textContent = fmtMin(breakMs(r, now) / 60000);
        tr.children[4].textContent = fmtH(Math.min(RULES.perDay, dayHours(d, r)));
        tr.children[5].textContent = r.tasks || '—';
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

    // ---------- Temporary login: show the expiry and sign out when it is reached ----------
    if (me && me.temp) {
      const until = new Date(me.exp);
      const bdT = new Intl.DateTimeFormat('en-GB', { timeZone: LAB_TZ, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(until);
      const cnT = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Shanghai', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(until);
      const head = document.querySelector(`#${view} .dash-head > div`);
      if (head) head.insertAdjacentHTML('beforeend', `<p class="temp-note">${SG.icon('clock')} Temporary access until ${bdT} Bangladesh time (${cnT} China time).</p>`);
      const left = me.exp - Date.now();
      if (left > 0 && left < 2 ** 31 - 1) setTimeout(() => { store.del(SG.SESSION); try { sessionStorage.removeItem('sigmah.ws'); } catch (e) { /* blocked */ } location.reload(); }, left + 500);
    }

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
          try { await SG.ws.unlockForMember(me.lab_id, pw); showWorkspace(); return; } catch (err) { /* try a temporary password */ }
          try {
            const tmp = await SG.ws.temp.entries();
            for (const t of (tmp.entries || []).filter((x) => x.lab_id === me.lab_id && x.exp > Date.now())) {
              if (await SG.ws.temp.verify(pw, t, tmp.iterations || 600000)) { await SG.ws.temp.unlockWithTemp(t, pw, tmp.iterations || 600000); showWorkspace(); return; }
            }
          } catch (err) { /* fall through */ }
          m.textContent = 'That password didn’t open your workspace.'; m.className = 'form-msg err';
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
