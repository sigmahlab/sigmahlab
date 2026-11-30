/* SIGMAH Research Lab: member / RA / admin dashboards (moved unchanged from the old single page).
   Client-side only: the passcode check keeps casual visitors out but is NOT real security.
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
        'Sigmah RA daily report — Anita Tasnim Proma',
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

    // ---------- Admin: tracker, import, attendance ----------
    const LOGS = 'sigmah.ra.anita.logs', RATE = 'sigmah.ra.anita.rate';
    const loadLogs = () => { try { return JSON.parse(store.get(LOGS) || '[]'); } catch { return []; } };
    const saveLogs = (l) => store.set(LOGS, JSON.stringify(l));
    const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const monthInput = $('ra-month'), logForm = $('log-form'), logMsg = $('log-msg');
    const now0 = new Date();
    monthInput.value = isoDate(now0).slice(0, 7);
    logForm.elements.date.value = isoDate(now0);

    function renderTracker() {
      const month = monthInput.value;
      const logs = loadLogs().filter((l) => l.date.startsWith(month)).sort((a, b) => a.date.localeCompare(b.date));
      const byDate = {};
      logs.forEach((l) => { byDate[l.date] = (byDate[l.date] || 0) + l.hours; });
      const total = Object.values(byDate).reduce((s, h) => s + Math.min(RULES.perDay, h), 0);
      const rate = Number(store.get(RATE)) || 0;
      $('rate-form').elements.rate.value = rate || '';

      $('ra-hours').textContent = `${fmtH(total)} / ${RULES.max} h`;
      const hf = $('ra-hours-fill');
      hf.style.width = Math.min(100, total / RULES.max * 100) + '%';
      hf.className = 'fill' + (total > RULES.max ? ' over' : total >= RULES.min ? ' ok' : '');
      $('ra-hours-bar').setAttribute('aria-valuenow', String(Math.round(Math.min(total, RULES.max))));
      const minPct = Math.min(100, total / RULES.min * 100);
      $('ra-min').textContent = Math.round(minPct) + '%';
      $('ra-min-fill').style.width = minPct + '%';
      $('ra-min-fill').className = 'fill' + (minPct >= 100 ? ' ok' : '');
      $('ra-min-bar').setAttribute('aria-valuenow', String(Math.round(minPct)));
      const nDays = Object.keys(byDate).length;
      $('ra-days').textContent = `${nDays} work day${nDays === 1 ? '' : 's'} logged`;
      const billable = Math.min(total, RULES.max);
      $('ra-pay').textContent = rate ? `Pay: ${(billable * rate).toLocaleString('en-US')} BDT (${fmtH(billable)} h × ${rate.toLocaleString('en-US')})` : 'Pay: set the rate to calculate';
      const st = $('ra-status');
      if (total > RULES.max) { st.textContent = `${fmtH(total - RULES.max)} h over the maximum`; st.className = 'status err'; }
      else if (total >= RULES.min) { st.textContent = 'Minimum reached'; st.className = 'status ok'; }
      else { st.textContent = `${fmtH(RULES.min - total)} h to reach the minimum`; st.className = 'status warn'; }

      // Attendance calendar: every scheduled day (Sun–Wed) in the month
      const [y, m] = month.split('-').map(Number);
      const today = isoDate(new Date());
      const cal = $('att-cal'); cal.innerHTML = '';
      let present = 0, absent = 0, due = 0;
      for (let d = 1; d <= new Date(y, m, 0).getDate(); d++) {
        const iso = `${y}-${pad(m)}-${pad(d)}`, dow = dayOf(iso), h = byDate[iso] || 0;
        const scheduled = RULES.days.includes(dow);
        if (!scheduled && !h) continue;
        let cls, label;
        if (h >= RULES.perDay) { cls = 'present'; label = `${fmtH(h)} h`; }
        else if (h > 0) { cls = 'short'; label = `${fmtH(h)} h`; }
        else if (iso < today) { cls = 'absent'; label = 'Absent'; }
        else { cls = ''; label = iso === today ? 'Today' : 'Upcoming'; }
        if (scheduled && iso <= today) { due++; if (h > 0) present++; else if (iso < today) absent++; }
        const li = document.createElement('li');
        li.className = cls + (iso === today ? ' today' : '');
        li.innerHTML = `<b>${DAY[dow].slice(0, 3)} ${d}</b><span>${label}${scheduled ? '' : ' (extra day)'}</span>`;
        cal.appendChild(li);
      }
      $('att-summary').textContent = due ? `Present on ${present} of ${due} scheduled days so far${absent ? `, absent on ${absent}` : ''}.` : 'No scheduled days have passed yet this month.';

      const rows = $('log-rows'); rows.innerHTML = '';
      if (!logs.length) { rows.innerHTML = '<tr><td colspan="7" class="empty">No hours logged for this month yet.</td></tr>'; return; }
      for (const l of logs) {
        const tr = document.createElement('tr');
        const off = !RULES.days.includes(dayOf(l.date));
        tr.innerHTML = '<td></td><td></td><td></td><td class="num"></td><td class="note"></td><td><span class="src"></span></td><td><button class="del" type="button">Delete</button></td>';
        tr.children[0].textContent = l.date;
        tr.children[1].textContent = DAY[dayOf(l.date)] + (off ? ' (off day)' : '');
        tr.children[2].textContent = l.in && l.out ? `${l.in} – ${l.out}` : '—';
        tr.children[3].textContent = fmtH(l.hours);
        tr.children[4].textContent = l.note || '—';
        tr.querySelector('.src').textContent = l.source === 'report' ? 'Report' : 'Manual';
        const del = tr.querySelector('.del');
        del.setAttribute('aria-label', `Delete entry for ${l.date}`);
        del.addEventListener('click', () => { saveLogs(loadLogs().filter((x) => x.id !== l.id)); renderTracker(); logMsg.textContent = `Deleted the entry for ${l.date}.`; logMsg.className = 'form-msg'; });
        rows.appendChild(tr);
      }
    }
    monthInput.addEventListener('change', renderTracker);

    $('rate-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const v = Number(e.target.elements.rate.value), msg = $('rate-msg');
      if (!(v > 0)) { msg.textContent = 'Enter a rate above 0.'; msg.className = 'form-msg err'; return; }
      store.set(RATE, String(v)); msg.textContent = 'Rate saved in this browser.'; msg.className = 'form-msg ok'; renderTracker();
    });

    $('import-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const ta = $('import-text'), msg = $('import-msg');
      const re = /#SIGMAH-RA\s+(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2})\s+(\d{2}:\d{2})\s+([\d.]+)(?:\s*\|\s*(.*))?/g;
      const found = [...ta.value.matchAll(re)];
      if (!found.length) { msg.textContent = 'No report found. Paste the whole message, including the line that starts with #SIGMAH-RA.'; msg.className = 'form-msg err'; ta.focus(); return; }
      let logs = loadLogs(); const added = [];
      for (const [, date, tin, tout, , note] of found) {
        const mins = minsBetween(tin, tout);
        if (mins <= 0) continue;
        const hours = Math.min(RULES.perDay, Math.round(mins / 6) / 10); // recompute from times, don't trust the hours field
        logs = logs.filter((l) => !(l.date === date && l.source === 'report'));
        logs.push({ id: newId(), date, in: tin, out: tout, hours, note: (note || '').trim(), source: 'report' });
        added.push(`${date} (${fmtH(hours)} h)`);
      }
      if (!added.length) { msg.textContent = 'The report’s times don’t make sense (check-out before check-in).'; msg.className = 'form-msg err'; return; }
      saveLogs(logs); ta.value = '';
      monthInput.value = found[found.length - 1][1].slice(0, 7);
      renderTracker();
      msg.textContent = `Added ${added.join(', ')}.`; msg.className = 'form-msg ok';
    });

    logForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const date = logForm.elements.date.value, hours = Number(logForm.elements.hours.value), note = logForm.elements.note.value.trim();
      ['date', 'hours'].forEach((n) => logForm.elements[n].removeAttribute('aria-invalid'));
      const fail = (name, text) => { const f = logForm.elements[name]; f.setAttribute('aria-invalid', 'true'); f.setAttribute('aria-describedby', 'log-msg'); logMsg.textContent = text; logMsg.className = 'form-msg err'; f.focus(); };
      if (!date) return fail('date', 'Choose a date.');
      if (!(hours > 0) || hours > RULES.perDay) return fail('hours', `Enter between 0.5 and ${RULES.perDay} hours.`);
      const logs = loadLogs();
      const same = logs.filter((l) => l.date === date).reduce((s, l) => s + l.hours, 0);
      if (same + hours > RULES.perDay) return fail('hours', `That would make ${fmtH(same + hours)} h on ${date}; the daily limit is ${RULES.perDay} h.`);
      logs.push({ id: newId(), date, hours, note, source: 'manual' });
      if (!saveLogs(logs)) return fail('date', 'This browser blocked saving. Try a normal (not private) window.');
      if (!date.startsWith(monthInput.value)) monthInput.value = date.slice(0, 7);
      logForm.elements.hours.value = ''; logForm.elements.note.value = '';
      renderTracker();
      const off = !RULES.days.includes(dayOf(date));
      logMsg.textContent = `Logged ${fmtH(hours)} h on ${date}.` + (off ? ` ${DAY[dayOf(date)]} is outside the Sunday–Wednesday schedule.` : '');
      logMsg.className = 'form-msg ok';
    });

    // ---------- Show the view for the signed-in role ----------
    const DASH = { member: 'member-view', ra: 'ra-view', admin: 'admin-view' };
    const role = store.get(SG.SESSION);
    const view = DASH[role] || 'signin-view';
    $(view).hidden = false;
    if (view === 'ra-view') renderRA();
    if (view === 'admin-view') renderTracker();
    const h = document.querySelector(`#${view} h1`);
    if (h) h.focus({ preventScroll: true });
})();
