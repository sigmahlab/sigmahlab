/* SIGMAH Research Lab: restricted admin panel (RA work tracker).
   The page address is not linked anywhere and is excluded from search engines.
   The passcode is checked against a slow salted hash (PBKDF2); the session lives in sessionStorage
   and ends when the browser closes or after 30 minutes idle. All tracker data stays in this browser. */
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
    // Time zones: Anita works in Bangladesh (UTC+6); the admin works in China (UTC+8, 2 h ahead). Neither uses daylight saving.
    // Reports carry Bangladesh times; work days and dates follow Bangladesh.
    const LAB_TZ = 'Asia/Dhaka', ADMIN_TZ = 'Asia/Shanghai', TZ_GAP_MIN = 120;
    const ymdIn = (tz, d) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d || new Date());
    const hmIn = (tz, d) => new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d || new Date());
    const bdToday = () => ymdIn(LAB_TZ);
    function bdToChina(hhmm, plusDays) { // '22:54' (BD) -> '00:54 (+1 day)' (China); plusDays: the BD time is already a later day
      const [h, m] = hhmm.split(':').map(Number), t = h * 60 + m + TZ_GAP_MIN + (plusDays || 0) * 1440, days = Math.floor(t / 1440);
      return `${pad(Math.floor(t / 60) % 24)}:${pad(t % 60)}${days ? ` (+${days} day${days > 1 ? 's' : ''})` : ''}`;
    }
    const shiftMins = (tin, tout) => { let m = minsBetween(tin, tout); if (m <= 0) m += 1440; return m; }; // past midnight

    // ---------- Admin passcode gate ----------
    // PBKDF2-SHA-256 hash of the admin passcode (never the passcode itself). Change it with:
    //   python3 tools/set_admin_passcode.py
    const ADMIN = { salt: 'a96495a5860f83ff962e20f9db9604e7', iterations: 600000, hash: 'd4348b1e517ffe2c14c31fe226c5bab93a355ea050c7f87a4280ac7cbd313f37' };
    const KEY = 'sigmah.admin.until';   // sessionStorage: ends when the browser closes
    const FAIL = 'sigmah.admin.fail';   // failed attempts, for the lockout
    const IDLE = 30 * 60 * 1000;        // sign out after 30 minutes without activity
    const ss = {
      get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
      set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { /* blocked */ } },
      del(k) { try { sessionStorage.removeItem(k); } catch (e) { /* blocked */ } },
    };
    const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
    const unhex = (h) => new Uint8Array((h.match(/../g) || []).map((x) => parseInt(x, 16)));
    async function derive(pass) {
      const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveBits']);
      return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: unhex(ADMIN.salt), iterations: ADMIN.iterations, hash: 'SHA-256' }, key, 256));
    }
    const same = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
    const HARD = 'sigmah.admin.exp', TEMPF = 'sigmah.admin.temp'; // temporary admin passcode: hard expiry, and a flag
    const signedIn = () => Number(ss.get(KEY)) > Date.now() && (!ss.get(HARD) || Number(ss.get(HARD)) > Date.now());
    const touch = () => ss.set(KEY, String(Date.now() + IDLE));
    const fails = () => { try { return JSON.parse(store.get(FAIL)) || { n: 0, until: 0 }; } catch (e) { return { n: 0, until: 0 }; } };
    const gateMsg = $('gate-msg'), gateForm = $('admin-login');
    let tracker = false;
    // ---------- Admin: tracker, import, attendance ----------
    const LOGS = 'sigmah.ra.anita.logs', RATE = 'sigmah.ra.anita.rate';
    const loadLogs = () => { try { return JSON.parse(store.get(LOGS) || '[]'); } catch { return []; } };
    const saveLogs = (l) => store.set(LOGS, JSON.stringify(l));
    const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const monthInput = $('ra-month'), logForm = $('log-form'), logMsg = $('log-msg');
    const now0 = new Date();
    monthInput.value = bdToday().slice(0, 7);
    logForm.elements.date.value = bdToday();
    void now0;
    function tickClocks() {
      const el = $('tz-clocks');
      if (el) el.innerHTML = `<span><b>Bangladesh</b> ${hmIn(LAB_TZ)} · ${ymdIn(LAB_TZ)} <small>(Anita, UTC+6)</small></span><span><b>China</b> ${hmIn(ADMIN_TZ)} · ${ymdIn(ADMIN_TZ)} <small>(you, UTC+8)</small></span>`;
    }
    tickClocks(); setInterval(tickClocks, 30000);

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
      const today = bdToday();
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
      if (!logs.length) { rows.innerHTML = '<tr><td colspan="9" class="empty">No hours logged for this month yet.</td></tr>'; return; }
      for (const l of logs) {
        const tr = document.createElement('tr');
        const off = !RULES.days.includes(dayOf(l.date));
        tr.innerHTML = '<td></td><td></td><td></td><td></td><td class="num"></td><td class="num"></td><td class="note"></td><td><span class="src"></span></td><td><button class="del" type="button">Delete</button></td>';
        tr.children[0].textContent = l.date;
        tr.children[1].textContent = DAY[dayOf(l.date)] + (off ? ' (off day)' : '');
        const nextDay = l.in && l.out && minsBetween(l.in, l.out) <= 0;
        tr.children[2].textContent = l.in && l.out ? `${l.in} – ${l.out}${nextDay ? ' (+1 day)' : ''}` : '—';
        tr.children[3].textContent = l.in && l.out ? `${bdToChina(l.in)} – ${bdToChina(l.out, nextDay ? 1 : 0)}` : '—';
        tr.children[4].textContent = l.brk != null ? `${l.brk} min` : '—';
        tr.children[5].textContent = fmtH(l.hours);
        tr.children[6].textContent = l.note || '—';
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
      // #SIGMAH-RA <BD date> <in> <out> <hours> [B<break>m] | <work>   (times are Bangladesh time; older reports have no break)
      const re = /#SIGMAH-RA\s+(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2})\s+(\d{2}:\d{2})\s+([\d.]+)(?:\s+B(\d+)m)?(?:\s*\|\s*(.*))?/g;
      const found = [...ta.value.matchAll(re)];
      if (!found.length) { msg.textContent = 'No report found. Paste the whole message, including the line that starts with #SIGMAH-RA.'; msg.className = 'form-msg err'; ta.focus(); return; }
      let logs = loadLogs(); const added = [];
      for (const [, date, tin, tout, , brkS, note] of found) {
        const brk = Number(brkS) || 0;
        const mins = shiftMins(tin, tout) - brk; // recompute from times, minus breaks; don't trust the hours field
        if (mins <= 0 || shiftMins(tin, tout) > 16 * 60) continue;
        const hours = Math.min(RULES.perDay, Math.round(mins / 6) / 10);
        logs = logs.filter((l) => !(l.date === date && l.source === 'report'));
        logs.push({ id: newId(), date, in: tin, out: tout, brk, hours, note: (note || '').trim(), source: 'report' });
        added.push(`${date} (${fmtH(hours)} h${brk ? `, ${brk} min break` : ''})`);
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

    // ---------- Monthly evaluation figures from the tracker logs ----------
    $('ev-build').addEventListener('click', () => {
      const month = monthInput.value, [y, m] = month.split('-').map(Number), today = bdToday();
      const logs = loadLogs().filter((l) => l.date.startsWith(month));
      const byDate = {};
      logs.forEach((l) => { byDate[l.date] = (byDate[l.date] || 0) + l.hours; });
      let scheduled = 0, present = 0;
      for (let d = 1; d <= new Date(y, m, 0).getDate(); d++) {
        const iso = `${y}-${pad(m)}-${pad(d)}`;
        if (!RULES.days.includes(dayOf(iso)) || iso > today) continue;
        scheduled++; if (byDate[iso] > 0) present++;
      }
      const hours = Math.round(Object.values(byDate).reduce((s, h) => s + Math.min(RULES.perDay, h), 0) * 10) / 10;
      const ev = {
        period: month, hours, scheduled_days: scheduled, days_present: present, days_worked: Object.keys(byDate).length,
        reports_submitted: new Set(logs.filter((l) => l.source === 'report').map((l) => l.date)).size,
        milestones_due: 0, milestones_on_time: 0,
        ratings: { quality: null, communication: null, initiative: null, integrity: null },
        strengths: '', improve: '', comments: '', goals: [], evaluator: '', reviewed: today,
      };
      const out = $('ev-out');
      out.textContent = JSON.stringify(ev, null, 2) + ',';
      out.hidden = false; $('ev-copy').hidden = false;
      const s = SG.ws.evaluate(ev).total;
      $('ev-msg').textContent = `Figures for ${month}: ${present}/${scheduled} days, ${hours} h. Score so far ${s ?? '–'} (before ratings).`;
      $('ev-msg').className = 'form-msg ok';
    });
    $('ev-copy').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText($('ev-out').textContent); $('ev-msg').textContent = 'Copied.'; }
      catch (e) { const r = document.createRange(); r.selectNodeContents($('ev-out')); getSelection().removeAllRanges(); getSelection().addRange(r); $('ev-msg').textContent = 'Selected: press Ctrl+C.'; }
    });

    // ---------- Selection emails (opened in the admin's mail app; nothing is stored) ----------
    const selForm = $('sel-form'), selMsg = $('sel-msg');
    const SIGN = '\n\nBest regards,\nSIGMAH Research Lab\nsigmahresearchlab@outlook.com\nhttps://sigmahlab.github.io/sigmahlab/';
    const MAILS = {
      interview: { need: ['name', 'email', 'role', 'when', 'where'], subject: (v) => `SIGMAH Research Lab: primary selection and interview (${v.role})`,
        body: (v) => `Dear ${v.name},\n\nThank you for applying to SIGMAH Research Lab for the ${v.role} position. We are pleased to tell you that you have passed the primary selection.\n\nWe would like to invite you to a short interview:\n\nDate and time: ${v.when}\nWhere: ${v.where}\n\nThe interview takes about 20–30 minutes. Please be ready to talk about your background, your CV and the research topics you chose. Kindly reply to this email to confirm that you can attend, or suggest another time.` },
      final: { need: ['name', 'email', 'role', 'labid'], subject: (v) => `SIGMAH Research Lab: final selection — welcome to the lab`,
        body: (v) => `Dear ${v.name},\n\nCongratulations! After reviewing your application and interview, we are delighted to offer you the position of ${v.role} at SIGMAH Research Lab.\n\nYour Lab ID: ${v.labid}\n${v.start ? `Start date: ${v.start}\n` : ''}\nYour password will be sent to you in a separate message. Use your Lab ID and password with "Log in" on our website to open your member dashboard. Please keep your password private and do not share it with anyone.\n\nYour member profile will appear on the People page. Please reply with your photo, a short bio and any profile links you would like us to show.\n\nAs agreed in your application, the lab's Terms & Conditions and Non-Disclosure Agreement apply from your first day.` },
      password: { need: ['name', 'email', 'labid'], subject: () => 'SIGMAH Research Lab: your login password',
        body: (v) => `Dear ${v.name},\n\nHere is the password for your Lab ID ${v.labid}:\n\nPassword: [paste the password from member-credentials.txt here]\n\nLog in at https://sigmahlab.github.io/sigmahlab/ with "Log in". Keep this password private. If you think someone else knows it, tell us and we will reset it.` },
      regret: { need: ['name', 'email', 'role'], subject: (v) => `SIGMAH Research Lab: your application (${v.role})`,
        body: (v) => `Dear ${v.name},\n\nThank you for your interest in SIGMAH Research Lab and for the time you put into your application for the ${v.role} position.\n\nAfter careful review, we are not able to offer you a place at this time. This decision reflects the number of applications and our current needs, not your potential. You are welcome to apply again in the future.\n\nWe wish you every success in your studies and research.` },
    };
    document.addEventListener('click', (e) => {
      const b = e.target.closest('[data-sel]');
      if (!b) return;
      const t = MAILS[b.dataset.sel];
      const v = Object.fromEntries([...selForm.elements].map((el) => [el.name, el.value.trim()]));
      selForm.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
      const missing = t.need.filter((n) => !v[n] || (n === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v[n])));
      if (missing.length) {
        missing.forEach((n) => selForm.elements[n].setAttribute('aria-invalid', 'true'));
        selForm.elements[missing[0]].focus();
        selMsg.textContent = 'Fill in: ' + missing.map((n) => selForm.elements[n].closest('label').firstChild.textContent.trim()).join(', ') + '.';
        selMsg.className = 'form-msg err';
        return;
      }
      if (b.dataset.sel === 'final' && !/^SGM-\d{4}-\d{3,}$/i.test(v.labid)) {
        selForm.elements.labid.setAttribute('aria-invalid', 'true'); selForm.elements.labid.focus();
        selMsg.textContent = 'Lab IDs look like SGM-2026-002. Create the account first with tools/add_account.py.'; selMsg.className = 'form-msg err';
        return;
      }
      location.href = `mailto:${encodeURIComponent(v.email)}?subject=${encodeURIComponent(t.subject(v))}&body=${encodeURIComponent(t.body(v) + SIGN)}`;
      selMsg.textContent = `Opened the “${b.textContent.trim()}” email for ${v.name} in your mail app. Check it, then press Send.`;
      selMsg.className = 'form-msg ok';
    });

    // ---------- Member workspaces (decrypted with a key derived from the admin passcode at login) ----------
    const WSKEY = 'sigmah.admin.wskey'; // sessionStorage, cleared on logout / idle / browser close
    let wsActive = null;
    async function renderWorkspaces() {
      const tabs = $('mws-tabs'), box = $('mws-box');
      const [idx, accD, pd] = await Promise.all([SG.ws.index(), SG.data('accounts'), SG.data('people')]);
      const members = idx.members || [];
      if (!members.length) { tabs.innerHTML = ''; box.innerHTML = '<p class="ws-empty">No member workspaces yet. Create one with <code>python3 tools/seal_workspaces.py --init SGM-…</code>.</p>'; return; }
      const nameOf = (lab) => { const a = (accD.accounts || []).find((x) => x.lab_id === lab); const p = a && pd.people.find((x) => x.id === a.person); return p ? p.name : lab; };
      if (!wsActive || !members.includes(wsActive)) wsActive = members[0];
      tabs.innerHTML = members.map((lab) => `<button type="button" class="chip" role="tab" data-ws-tab="${lab}" aria-selected="${lab === wsActive}" aria-pressed="${lab === wsActive}">${SG.esc(nameOf(lab))} <span>${lab}</span></button>`).join('');
      const key = ss.get(WSKEY);
      if (!key) { box.innerHTML = '<p class="ws-empty">Log out and log in again to open the member workspaces.</p>'; return; }
      box.innerHTML = '<p class="ws-empty">Opening…</p>';
      try {
        const w = await SG.ws.openForAdmin(key, wsActive);
        SG.ws.render(box, w, { who: 'admin', labId: wsActive, name: nameOf(wsActive) });
      } catch (err) {
        box.innerHTML = '<p class="ws-empty">This workspace couldn’t be opened. If the admin passcode changed, run tools/seal_workspaces.py again and push.</p>';
      }
    }
    $('mws-tabs').addEventListener('click', (e) => {
      const b = e.target.closest('[data-ws-tab]');
      if (b) { wsActive = b.dataset.wsTab; renderWorkspaces(); }
    });

    // ---------- Temporary access: create, publish (GitHub), list, revoke ----------
    const fmtWhen = (ms) => {
      const f = (tz) => new Intl.DateTimeFormat('en-GB', { timeZone: tz, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(ms));
      return `${f(LAB_TZ)} Bangladesh · ${f(ADMIN_TZ)} China`;
    };
    const GH = { repo: 'sigmahlab/sigmahlab', path: 'data/temp-access.json', branch: 'main', key: 'sigmah.admin.ghtoken' };
    const ghToken = () => store.get(GH.key);
    const ghHeaders = () => ({ Authorization: `Bearer ${ghToken()}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' });
    const utf8b64 = (s) => { const u = new TextEncoder().encode(s); let b = ''; u.forEach((c) => { b += String.fromCharCode(c); }); return btoa(b); };
    const b64utf8 = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\n/g, '')), (c) => c.charCodeAt(0)));
    async function ghRead() {
      const r = await fetch(`https://api.github.com/repos/${GH.repo}/contents/${GH.path}?ref=${GH.branch}&t=${Date.now()}`, { headers: ghHeaders(), cache: 'no-store' });
      if (!r.ok) throw new Error(r.status === 401 ? 'GitHub rejected the token.' : r.status === 404 ? 'GitHub token can’t see the repository.' : `GitHub error ${r.status}.`);
      const j = await r.json();
      return { sha: j.sha, data: JSON.parse(b64utf8(j.content)) };
    }
    async function ghWrite(dataObj, sha, message) {
      const r = await fetch(`https://api.github.com/repos/${GH.repo}/contents/${GH.path}`, {
        method: 'PUT', headers: { ...ghHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, content: utf8b64(JSON.stringify(dataObj, null, 2) + '\n'), sha, branch: GH.branch }),
      });
      if (!r.ok) throw new Error(r.status === 403 || r.status === 404 ? 'The token can’t write to the repository (needs Contents: Read and write).' : r.status === 409 ? 'The file changed meanwhile. Try again.' : `GitHub error ${r.status}.`);
    }
    /* Read-modify-write the published list; expired entries are dropped on every change. */
    async function ghUpdate(change, message) {
      const { sha, data: d } = await ghRead();
      d.entries = (d.entries || []).filter((e) => e.exp > Date.now());
      change(d);
      await ghWrite(d, sha, message);
      return d;
    }
    let tmpNames = {};
    async function initTemp() {
      const [accD, pd, idx] = await Promise.all([SG.data('accounts'), SG.data('people'), SG.ws.index()]);
      tmpNames = { ADMIN: 'Admin panel (you)' };
      const opts = (accD.accounts || []).filter((a) => a.active !== false).map((a) => {
        const p = pd.people.find((x) => x.id === a.person) || {};
        tmpNames[a.lab_id] = `${p.name || a.person} (${a.lab_id})`;
        return `<option value="${a.lab_id}">${SG.esc(tmpNames[a.lab_id])}${(idx.members || []).includes(a.lab_id) ? '' : ' (no workspace)'}</option>`;
      });
      const sel = $('tmp-form').elements.who, keep = sel.value;
      sel.innerHTML = opts.join('') + `<option value="ADMIN">${tmpNames.ADMIN}</option>`;
      if (keep) sel.value = keep;
      $('gh-state').textContent = ghToken() ? 'GitHub connected: new temporary passwords publish automatically' : 'GitHub not connected: connect to publish from here';
      await renderTempList();
    }
    async function renderTempList() {
      const list = $('tmp-list'), note = $('tmp-list-note');
      let entries = [], fromGh = false;
      try { if (ghToken()) { entries = (await ghRead()).data.entries || []; fromGh = true; } } catch (e) { note.textContent = e.message; }
      if (!fromGh) entries = (await SG.ws.temp.entries()).entries || [];
      note.textContent = fromGh ? 'Read from GitHub just now.' : 'From the published website (may lag a couple of minutes).';
      const now = Date.now();
      list.innerHTML = entries.length ? entries.slice().sort((a, b) => b.created - a.created).map((e) => `<li class="${e.exp > now ? '' : 'gone'}">
        <span><b>${SG.esc(tmpNames[e.lab_id] || e.lab_id)}</b>${e.note ? ` · <span class="muted">${SG.esc(e.note)}</span>` : ''}<br>
        <span class="small muted">${e.exp > now ? 'Valid until' : 'Expired'} ${fmtWhen(e.exp)}</span></span>
        <span class="row-actions"><span class="badge ${e.exp > now ? 'b-green' : 'b-grey'}">${e.exp > now ? 'Active' : 'Expired'}</span>
        ${ghToken() ? `<button type="button" class="btn btn-quiet btn-sm" data-revoke="${SG.esc(e.id)}">${e.exp > now ? 'Revoke' : 'Remove'}</button>` : ''}</span></li>`).join('')
        : '<li class="muted">No temporary passwords.</li>';
    }
    $('tmp-list').addEventListener('click', async (e) => {
      const b = e.target.closest('[data-revoke]');
      if (!b) return;
      b.disabled = true; b.textContent = 'Removing…';
      try {
        await ghUpdate((d) => { d.entries = d.entries.filter((x) => x.id !== b.dataset.revoke); }, 'Revoke temporary access');
        $('tmp-msg').textContent = 'Revoked. It stops working when the website updates (about 1–2 minutes).'; $('tmp-msg').className = 'form-msg ok';
      } catch (err) { $('tmp-msg').textContent = err.message; $('tmp-msg').className = 'form-msg err'; }
      renderTempList();
    });
    $('tmp-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.target, msg = $('tmp-msg'), btn = f.querySelector('button[type="submit"]'), who = f.elements.who.value;
      if (!who) { msg.textContent = 'Choose who it is for.'; msg.className = 'form-msg err'; return; }
      if (ss.get(TEMPF) === '1') return;
      btn.disabled = true; btn.textContent = 'Creating…'; msg.textContent = ''; msg.className = 'form-msg';
      try {
        const iter = (await SG.ws.temp.entries()).iterations || 600000;
        const pw = SG.ws.temp.tempPassword(16);
        const id = Array.from(crypto.getRandomValues(new Uint8Array(6)), (x) => x.toString(16).padStart(2, '0')).join('');
        const now = Date.now(), exp = now + Number(f.elements.hours.value) * 36e5;
        const entry = { id, lab_id: who, created: now, exp, note: f.elements.note.value.trim(), ...(await SG.ws.temp.verifierFor(pw, iter)) };
        const k = ss.get(WSKEY), idx = await SG.ws.index();
        let wsNote = '';
        if (who === 'ADMIN') { if (k) entry.akey = await SG.ws.temp.wrapAdminKey(k, pw, id, iter); else wsNote = ' Member workspaces will stay locked for it (log in again with your passcode first).'; }
        else if ((idx.members || []).includes(who)) { if (k) entry.ws = await SG.ws.temp.wrapMemberKey(k, who, pw, id, iter); else wsNote = ' Her workspace will stay locked for it (log in again with your passcode first).'; }
        let published = false, pubErr = '';
        if (ghToken()) {
          try { await ghUpdate((d) => { d.entries.push(entry); }, `Add temporary access (${who === 'ADMIN' ? 'admin' : who}, ${f.elements.hours.value} h)`); published = true; }
          catch (err) { pubErr = err.message; }
        }
        const name = tmpNames[who] || who, until = fmtWhen(exp);
        const loginUrl = who === 'ADMIN' ? location.href.split('#')[0] : SG.url('');
        const message = who === 'ADMIN'
          ? `SIGMAH admin panel — temporary passcode\nPasscode: ${pw}\nValid until ${until}\n${loginUrl}`
          : `SIGMAH Research Lab — temporary login\nLab ID: ${who}\nTemporary password: ${pw}\nValid until ${until}\nLog in at ${loginUrl} (top right: Log in). It stops working after this time.`;
        const box = $('tmp-result');
        box.hidden = false;
        box.innerHTML = `<div class="tmp-pass"><span class="small muted">Temporary password for <b>${SG.esc(name)}</b>, valid until ${until}:</span>
            <code id="tmp-pw">${SG.esc(pw)}</code>
            <button type="button" class="btn btn-secondary btn-sm" id="tmp-copy">${SG.icon('copy')}Copy password</button>
            <button type="button" class="btn btn-quiet btn-sm" id="tmp-copy-msg">${SG.icon('copy')}Copy message</button>
            ${who !== 'ADMIN' ? `<a class="btn btn-ok btn-sm" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(message)}">${SG.icon('wa')}Send on WhatsApp</a>` : ''}</div>
          ${published ? `<p class="form-msg ok">Published. It works in about 1–2 minutes, once the website updates.${wsNote}</p>`
            : `<p class="form-msg err">${pubErr ? `Not published: ${SG.esc(pubErr)}` : 'Not published: GitHub is not connected.'} Connect GitHub below and create a new one, or send this to the website maintainer to add to data/temp-access.json:</p>
               <pre class="report">${SG.esc(JSON.stringify(entry))}</pre>`}
          <p class="small muted">The password is shown only now. Close this page and it is gone; create a new one if it is lost.</p>`;
        $('tmp-copy').addEventListener('click', async () => { try { await navigator.clipboard.writeText(pw); $('tmp-copy').textContent = 'Copied'; } catch (err) { /* select manually */ } });
        $('tmp-copy-msg').addEventListener('click', async () => { try { await navigator.clipboard.writeText(message); $('tmp-copy-msg').textContent = 'Copied'; } catch (err) { /* select manually */ } });
        f.elements.note.value = '';
        renderTempList();
      } catch (err) { msg.textContent = 'Couldn’t create it: ' + err.message; msg.className = 'form-msg err'; }
      finally { btn.disabled = false; btn.textContent = 'Create temporary password'; }
    });
    $('gh-save').addEventListener('click', async () => {
      const t = $('gh-token').value.trim(), m = $('gh-msg');
      if (!t) { m.textContent = 'Paste the token first.'; m.className = 'form-msg err'; return; }
      store.set(GH.key, t); $('gh-token').value = '';
      try { await ghRead(); m.textContent = 'Connected. The token can read the access list.'; m.className = 'form-msg ok'; }
      catch (err) { store.del(GH.key); m.textContent = err.message + ' Token not saved.'; m.className = 'form-msg err'; }
      initTemp();
    });
    $('gh-forget').addEventListener('click', () => { store.del(GH.key); $('gh-msg').textContent = 'Token removed from this browser.'; $('gh-msg').className = 'form-msg'; initTemp(); });

    // ---------- Show the gate or the tracker ----------
    function show(note) {
      const ok = signedIn();
      $('admin-gate').hidden = ok;
      $('admin-view').hidden = !ok;
      if (ok) {
        touch(); renderTracker(); renderWorkspaces().catch(() => {});
        const isTemp = ss.get(TEMPF) === '1', tn = $('admin-temp-note');
        tn.hidden = !isTemp;
        if (isTemp) tn.innerHTML = `${SG.icon('clock')} Temporary admin access until ${fmtWhen(Number(ss.get(HARD)))}`;
        $('tmp-panel').hidden = isTemp; // a temporary login cannot create more temporary logins
        if (!isTemp) initTemp().catch(() => {});
        $('admin-title').focus({ preventScroll: true });
      } else { ss.del(WSKEY); ss.del(HARD); ss.del(TEMPF); $('mws-box').innerHTML = ''; $('tmp-result').hidden = true; $('tmp-result').innerHTML = ''; gateForm.reset(); gateMsg.textContent = note || ''; gateMsg.className = 'form-msg'; gateForm.elements.passcode.focus(); }
    }
    gateForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = gateForm.elements.passcode, btn = gateForm.querySelector('button[type="submit"]');
      const bad = (m) => { gateMsg.textContent = m; gateMsg.className = 'form-msg err'; f.setAttribute('aria-invalid', 'true'); f.setAttribute('aria-describedby', 'gate-msg'); f.select(); };
      const lock = fails();
      if (Date.now() < lock.until) return bad(`Too many attempts. Try again in ${Math.ceil((lock.until - Date.now()) / 1000)} s.`);
      if (!ADMIN.hash || !ADMIN.salt) return bad('The admin passcode has not been set up.');
      if (!f.value) return bad('Enter the passcode.');
      if (!window.crypto || !crypto.subtle) return bad('This page needs a secure (https) connection.');
      btn.disabled = true; btn.textContent = 'Checking…';
      let ok = false, temp = null, expired = false, tIter = 600000;
      try {
        ok = same(await derive(f.value), ADMIN.hash);
        if (!ok) { // temporary admin passcode from data/temp-access.json
          const tmp = await SG.ws.temp.entries();
          tIter = tmp.iterations || 600000;
          for (const t of (tmp.entries || []).filter((x) => x.lab_id === 'ADMIN')) {
            if (await SG.ws.temp.verify(f.value, t, tIter)) { if (t.exp > Date.now()) { temp = t; ok = true; } else expired = true; break; }
          }
        }
      } finally { btn.disabled = false; btn.textContent = 'Log in'; }
      if (!ok) {
        const n = lock.n + 1;
        store.set(FAIL, JSON.stringify({ n, until: n >= 5 ? Date.now() + 60000 * 2 ** (n - 5) : 0 }));
        if (expired) return bad('This temporary passcode has expired.');
        return bad(n >= 5 ? 'Wrong passcode. The form is locked for a while.' : 'Wrong passcode.');
      }
      store.del(FAIL);
      f.removeAttribute('aria-invalid');
      if (temp) { ss.set(HARD, String(temp.exp)); ss.set(TEMPF, '1'); } else { ss.del(HARD); ss.del(TEMPF); }
      try {
        btn.disabled = true; btn.textContent = 'Opening…';
        const k = temp ? await SG.ws.temp.adminKeyFromTemp(temp, f.value, tIter) : await SG.ws.adminKey(f.value);
        if (k) ss.set(WSKEY, k);
      } catch (err) { /* workspaces stay locked; the tracker still opens */ }
      finally { btn.disabled = false; btn.textContent = 'Log in'; }
      touch();
      show();
    });
    document.addEventListener('click', (e) => {
      const out = e.target.closest('[data-admin-logout]');
      if (!out) return;
      ss.del(KEY); ss.del(WSKEY); ss.del(HARD); ss.del(TEMPF);
      if (out.tagName !== 'A') { e.preventDefault(); show('You are logged out.'); }
    });
    ['click', 'keydown', 'scroll'].forEach((ev) => document.addEventListener(ev, () => { if (!$('admin-view').hidden && signedIn()) touch(); }, { passive: true }));
    setInterval(() => {
      if ($('admin-view').hidden || signedIn()) return;
      const hard = Number(ss.get(HARD));
      show(hard && hard <= Date.now() ? 'Your temporary admin access has expired.' : 'Logged out after 30 minutes without activity.');
    }, 20000);
    show();
})();
