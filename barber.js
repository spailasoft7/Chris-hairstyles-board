/* Barber dashboard — Spailã Soft */
(function () {
  'use strict';
  const { esc, icon, fmtMoney, fmtDur, hm } = SS;
  const sb = SS.client(true);
  const $ = (s) => document.querySelector(s);

  const S = { user: null, barber: null, services: [], weekly: [], route: 'dashboard', f: { range: 'all', tab: 'upcoming', q: '', from: null, to: null }, rows: [], cache: new Map(), editWeek: null, timer: null };
  const SEL = '*, bb_customers(name,phone)';
  const A = () => sb.from('bb_appointments');
  const must = (r) => { if (r.error) throw r.error; return r; };
  const cnt = async (q) => (must(await q).count || 0);
  const countOf = (q) => cnt(q);
  const overlay = () => !!document.querySelector('.overlay');
  const typing = () => document.activeElement && /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName);
  const paint = (html, silent) => { if (silent) $('#view').innerHTML = html; else SS.view(html); };

  /* ---------- start up + login ---------- */
  async function boot() {
    try {
      const r = must(await sb.from('bb_app_settings').select('*').eq('id', 1).single());
      SS.setSettings(r.data);
      document.title = r.data.business_name + ' — Barber dashboard';
      const { data } = await sb.auth.getSession();
      if (data && data.session) await enter(data.session.user); else { loginView(); SS.hideBoot(); }
    } catch (e) { SS.bootError(SS.errMsg(e), boot); }
  }
  function loginView(msg) {
    clearInterval(S.timer);
    $('#app').innerHTML = `<div class="login"><div class="logo">${icon('lock', 34)}</div><div><h1>Barber login</h1><p class="muted">${esc(SS.settings.business_name)}</p></div>
      ${msg ? `<div class="warn">${icon('info', 20)}<span>${esc(msg)}</span></div>` : ''}
      <form class="col gap-m" id="lf" novalidate><div class="field"><label for="l-e">Email</label><input class="input" id="l-e" type="email" autocomplete="username" inputmode="email" placeholder="you@example.com"></div>
      <div class="field"><label for="l-p">Password</label><input class="input" id="l-p" type="password" autocomplete="current-password" placeholder="Your password"></div>
      <button class="btn btn-primary btn-block">Log in</button></form>
      <p class="muted small" style="text-align:center">Created by Spailã Soft</p></div>`;
    $('#lf').onsubmit = async (e) => {
      e.preventDefault();
      const email = $('#l-e').value.trim(), password = $('#l-p').value;
      if (!email || !password) return SS.toast('Enter your email and password.', 'error');
      await SS.busy(e.target.querySelector('button'), async () => {
        const { data, error } = await sb.auth.signInWithPassword({ email, password });
        if (error) return SS.toast(/network|fetch/i.test(error.message) ? SS.errMsg(error) : 'Wrong email or password.', 'error');
        await enter(data.user);
      });
    };
  }
  async function enter(user) {
    try {
      const r = must(await sb.from('bb_barbers').select('id,name').eq('id', user.id).maybeSingle());
      if (!r.data) { await sb.auth.signOut(); loginView('This account is not set up as the barber account yet.'); SS.hideBoot(); return; }
      S.user = user; S.barber = r.data;
      await loadCore(); chrome(); go('dashboard'); SS.hideBoot(); updateBell(); startPoll();
    } catch (e) { SS.bootError(SS.errMsg(e), boot); }
  }
  async function loadCore() {
    const [a, b, c] = await Promise.all([
      sb.from('bb_services').select('*').order('display_order').order('name'),
      sb.from('bb_weekly_schedule').select('*').order('weekday'),
      sb.from('bb_app_settings').select('*').eq('id', 1).single()
    ]);
    [a, b, c].forEach(must);
    S.services = a.data; S.weekly = b.data; SS.setSettings(c.data);
  }
  function chrome() {
    const items = [['dashboard', 'Dashboard', 'grid'], ['appointments', 'Appointments', 'list'], ['schedule', 'Schedule', 'clock'], ['services', 'Services', 'scissors'], ['settings', 'Settings', 'settings']];
    $('#app').innerHTML = `<header class="topbar"><div class="brand"><div class="logo">${icon('scissors', 22)}</div><span>${esc(SS.settings.business_name)}</span></div>
      <button class="icon-btn" id="bellBtn" data-act="bell" aria-label="Notifications">${icon('bell')}</button></header><main id="view"></main>
      <nav class="nav" id="nav" aria-label="Main">${items.map((i) => `<button data-go="${i[0]}" aria-label="${i[1]}">${icon(i[2], 24)}<span>${i[1]}</span></button>`).join('')}</nav>`;
    $('#nav').onclick = (e) => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); };
    $('#bellBtn').onclick = bell;
    $('#view').addEventListener('click', (e) => { const a = e.target.closest('[data-act]'); if (a && ACT[a.dataset.act]) ACT[a.dataset.act](a, e); });
    $('#view').addEventListener('input', (e) => { if (e.target.id === 'q') { S.f.q = e.target.value; renderList(); } });
    $('#view').addEventListener('change', onViewChange);
  }
  function go(r) {
    S.route = r;
    document.querySelectorAll('#nav button').forEach((b) => b.classList.toggle('active', b.dataset.go === r));
    ({ dashboard, appointments, schedule, services, settings })[r]();
  }
  const refresh = () => { updateBell(); if (S.route === 'dashboard') dashboard(true); else if (S.route === 'appointments') loadList(true); };
  function startPoll() {
    clearInterval(S.timer);
    S.timer = setInterval(() => { if (document.hidden || overlay() || typing() || !S.user) return; refresh(); }, 30000);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && S.user && !overlay() && !typing()) refresh(); });

  /* ---------- notifications ---------- */
  async function updateBell() {
    try {
      const n = await cnt(sb.from('bb_notifications').select('id', { count: 'exact', head: true }).eq('recipient', 'barber').eq('read', false));
      const b = $('#bellBtn'); if (!b) return;
      const old = b.querySelector('.dot'); if (old) old.remove();
      if (n) b.insertAdjacentHTML('beforeend', `<span class="dot">${n > 9 ? '9+' : n}</span>`);
    } catch (e) { /* the badge is not critical */ }
  }
  const NI = { new_booking: 'plus', cancelled: 'x', rescheduled: 'calendar' };
  async function bell() {
    const s = SS.sheet(SS.skeleton(3), { title: 'Notifications' });
    try {
      const r = must(await sb.from('bb_notifications').select('*').eq('recipient', 'barber').order('created_at', { ascending: false }).limit(40));
      s.el.innerHTML = r.data.length ? r.data.map((n) => `<div class="bn${n.read ? '' : ' new'}"><div class="logo" style="width:38px;height:38px;${n.read ? 'background:var(--navy-50);color:var(--navy);box-shadow:none' : ''}">${icon(NI[n.type] || 'bell', 20)}</div><div class="grow"><b>${esc(n.message)}</b><div class="muted tiny">${esc(SS.fmtAgo(n.created_at))}</div></div></div>`).join('') : SS.empty({ icon: 'bell', title: 'No notifications', text: 'New bookings and cancellations will show up here.' });
      if (r.data.some((n) => !n.read)) { await sb.from('bb_notifications').update({ read: true }).eq('recipient', 'barber').eq('read', false); updateBell(); }
    } catch (e) { s.el.innerHTML = SS.errorState(SS.errMsg(e), 'x'); }
  }

  /* ---------- Dashboard ---------- */
  function apptRow(a, showDate) {
    const c = a.bb_customers || {}; S.cache.set(a.id, a);
    return `<button class="arow${a.status === 'cancelled' ? ' cancelled' : ''}" data-act="open" data-id="${a.id}"><div class="t">${showDate ? `<span>${esc(SS.fmtDay(a.starts_at, { day: 'numeric', month: 'short' }))}</span>` : ''}<b>${esc(SS.fmtTime(a.starts_at))}</b><span>${fmtDur(a.duration_minutes)}</span></div><div class="grow"><h3>${esc(c.name || 'Customer')}</h3><div class="muted small">${esc(a.service_name)} · ${fmtMoney(a.price_zar)}</div></div>${SS.pill(a.status, { archived: a.archived })}</button>`;
  }
  async function dashboard(silent) {
    if (!silent) SS.view(SS.skeleton(4));
    const today = SS.todayKey(), [a, b] = SS.dayRange(today), now = new Date().toISOString();
    const base = () => sb.from('bb_appointments').select('id', { count: 'exact', head: true });
    try {
      const [list, up, prog, done, canc, arch] = await Promise.all([
        A().select(SEL).eq('archived', false).gte('starts_at', a).lt('starts_at', b).order('starts_at'),
        countOf(base().eq('archived', false).eq('status', 'upcoming').gte('starts_at', now)),
        countOf(base().eq('archived', false).eq('status', 'in_progress')),
        countOf(base().eq('archived', false).eq('status', 'completed')),
        countOf(base().eq('archived', false).eq('status', 'cancelled')),
        countOf(base().eq('archived', true))
      ]);
      must(list);
      if (S.route !== 'dashboard') return;
      const todayN = list.data.filter((x) => x.status !== 'cancelled').length;
      paint(`<h1>Dashboard</h1><div class="muted small">${esc(SS.fmtDateKey(today, { weekday: 'long', day: 'numeric', month: 'long' }))}</div>
        <div class="stats"><div class="stat dark"><b>${todayN}</b><span>Today</span></div><div class="stat"><b>${up}</b><span>Upcoming</span></div><div class="stat"><b>${prog}</b><span>In progress</span></div>
        <div class="stat"><b>${done}</b><span>Completed</span></div><div class="stat"><b>${canc}</b><span>Cancelled</span></div><div class="stat"><b>${arch}</b><span>Archived</span></div></div>
        <h2 class="sec">Quick actions</h2><div class="qa">
          <button data-act="closeDay"><span class="qi">${icon('moon', 22)}</span>Close a Day</button>
          <button data-act="blockTime"><span class="qi">${icon('block', 22)}</span>Block Time</button>
          <button data-act="changeHours"><span class="qi">${icon('clock', 22)}</span>Change Working Hours</button>
          <button data-act="go" data-to="schedule"><span class="qi">${icon('calendar', 22)}</span>Manage Schedule</button>
          <button data-act="go" data-to="services"><span class="qi">${icon('scissors', 22)}</span>Manage Services</button>
          <button data-act="go" data-to="appointments"><span class="qi">${icon('list', 22)}</span>View Appointments</button></div>
        <h2 class="sec">Today's appointments</h2>${list.data.length ? list.data.map((x) => apptRow(x, false)).join('') : SS.empty({ icon: 'calendar', title: 'No appointments today', text: 'Enjoy the quiet. New bookings appear here.' })}`, silent);
    } catch (e) { if (S.route === 'dashboard') paint(SS.errorState(SS.errMsg(e), 'retryView'), silent); }
  }

  /* ---------- Appointments ---------- */
  const TABS = [['upcoming', 'Upcoming'], ['progress', 'In progress'], ['completed', 'Completed'], ['cancelled', 'Cancelled'], ['archived', 'Archived']];
  const RANGES = [['all', 'All'], ['today', 'Today'], ['tomorrow', 'Tomorrow'], ['week', 'This week'], ['month', 'This month'], ['custom', 'Custom']];
  function rangeKeys() {
    const f = S.f, t = SS.todayKey();
    if (f.range === 'today') return [t, SS.addDays(t, 1)];
    if (f.range === 'tomorrow') return [SS.addDays(t, 1), SS.addDays(t, 2)];
    if (f.range === 'week') { const m = SS.addDays(t, -((SS.weekdayOf(t) + 6) % 7)); return [m, SS.addDays(m, 7)]; }
    if (f.range === 'month') { const first = t.slice(0, 8) + '01'; return [first, SS.addMonthKey(first, 1)]; }
    if (f.range === 'custom' && f.from && f.to) return [f.from, SS.addDays(f.to, 1)];
    return null;
  }
  function appointments() {
    const f = S.f;
    const customLabel = f.range === 'custom' && f.from ? `${SS.fmtDateKey(f.from, { day: 'numeric', month: 'short' })} – ${SS.fmtDateKey(f.to, { day: 'numeric', month: 'short' })}` : 'Custom';
    SS.view(`<h1>Appointments</h1>
      <div class="chips" style="margin-top:10px">${TABS.map((t) => `<button class="chip${f.tab === t[0] ? ' on' : ''}" data-act="tab" data-t="${t[0]}">${t[1]}</button>`).join('')}</div>
      <div class="chips">${RANGES.map((r) => `<button class="chip${f.range === r[0] ? ' on' : ''}" data-act="range" data-r="${r[0]}">${r[0] === 'custom' ? esc(customLabel) : r[1]}</button>`).join('')}</div>
      <div class="searchbox">${icon('search', 20)}<input class="input" id="q" value="${esc(f.q)}" placeholder="Search name, phone, service or reference" autocomplete="off"></div>
      <div id="alist">${SS.skeleton(3)}</div>
      ${f.tab === 'completed' || f.tab === 'cancelled' ? `<button class="btn btn-secondary btn-block" data-act="bulkArchive">${icon('archive', 18)} Archive ${f.tab} older than 7 days</button>` : ''}`);
    loadList();
  }
  async function loadList(silent) {
    const f = S.f; let q = A().select(SEL).limit(500);
    if (f.tab === 'archived') q = q.eq('archived', true);
    else q = q.eq('archived', false).in('status', { upcoming: ['upcoming'], progress: ['in_progress'], completed: ['completed'], cancelled: ['cancelled'] }[f.tab]);
    const rk = rangeKeys();
    if (rk) q = q.gte('starts_at', SS.dayRange(rk[0])[0]).lt('starts_at', SS.dayRange(rk[1])[0]);
    q = q.order('starts_at', { ascending: f.tab === 'upcoming' || f.tab === 'progress' });
    try {
      const r = must(await q);
      S.rows = r.data; renderList();
    } catch (e) { const l = $('#alist'); if (l && !silent) l.innerHTML = SS.errorState(SS.errMsg(e), 'retryView'); }
  }
  function renderList() {
    const l = $('#alist'); if (!l || S.route !== 'appointments') return;
    const k = S.f.q.trim().toLowerCase();
    const rows = !k ? S.rows : S.rows.filter((a) => [a.bb_customers && a.bb_customers.name, a.bb_customers && a.bb_customers.phone, a.service_name, a.reference].some((v) => String(v || '').toLowerCase().includes(k)));
    l.innerHTML = rows.length ? `<div class="muted small" style="margin-bottom:10px">${rows.length} appointment${rows.length === 1 ? '' : 's'}</div>` + rows.map((a) => apptRow(a, true)).join('')
      : SS.empty({ icon: S.f.tab === 'archived' ? 'archive' : 'calendar', title: k ? 'No matches' : 'Nothing here', text: k ? 'Try a different name, phone number or reference.' : S.f.tab === 'archived' ? 'Archived appointments are kept here safely.' : 'No appointments match this filter.' });
  }
  function openAppt(id) {
    const a = S.cache.get(id); if (!a) return;
    const c = a.bb_customers || {}, phone = c.phone || '', wa = phone.startsWith('0') ? '27' + phone.slice(1) : phone;
    const acts = [];
    if (a.archived) acts.push(['restore', 'btn-primary', 'restore', 'Restore']);
    else if (a.status === 'upcoming') { acts.push(['start', 'btn-primary', 'play', 'Start']); if (new Date(a.starts_at) < Date.now()) acts.push(['complete', 'btn-secondary', 'check', 'Mark completed']); acts.push(['cancel', 'btn-danger', 'x', 'Cancel']); }
    else if (a.status === 'in_progress') { acts.push(['complete', 'btn-primary', 'check', 'Complete']); acts.push(['cancel', 'btn-danger', 'x', 'Cancel']); }
    else acts.push(['archive', 'btn-secondary', 'archive', 'Archive']);
    const s = SS.sheet(`<div class="row between"><h3>${esc(a.service_name)}</h3><div>${SS.pill(a.status, { archived: a.archived })}</div></div>
      <div><div class="kv"><span>Date</span><b>${esc(SS.fmtDay(a.starts_at, { weekday: 'long', day: 'numeric', month: 'long' }))}</b></div><div class="kv"><span>Time</span><b>${esc(SS.fmtTime(a.starts_at))} – ${esc(SS.fmtTime(a.ends_at))}</b></div>
      <div class="kv"><span>Price</span><b>${fmtMoney(a.price_zar)}</b></div><div class="kv"><span>Customer</span><b>${esc(c.name || '')}</b></div><div class="kv"><span>Phone</span><b>${esc(phone)}</b></div>
      <div class="kv"><span>Reference</span><b>${esc(a.reference)}</b></div><div class="kv"><span>Booked</span><b>${esc(SS.fmtAgo(a.created_at))}</b></div>
      ${a.cancelled_by ? `<div class="kv"><span>Cancelled by</span><b>${esc(a.cancelled_by)}</b></div>` : ''}</div>
      ${a.customer_note ? `<div class="note-box"><b>Note:</b> ${esc(a.customer_note)}</div>` : ''}
      ${phone ? `<div class="row gap"><a class="btn btn-secondary btn-sm" href="tel:${esc(phone)}">${icon('phone', 16)} Call</a><a class="btn btn-secondary btn-sm" target="_blank" rel="noopener" href="https://wa.me/${esc(wa)}">${icon('chat', 16)} WhatsApp</a></div>` : ''}
      <div class="col gap-s">${acts.map((x) => `<button class="btn ${x[1]} btn-block" data-do="${x[0]}">${icon(x[2], 18)} ${x[3]}</button>`).join('')}</div>`, { title: 'Appointment' });
    s.el.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-do]'); if (!b) return; const d = b.dataset.do;
      if (d === 'cancel' && !(await SS.confirm({ title: 'Cancel this appointment?', message: `${c.name || 'The customer'} will see the cancellation in their app and the time opens up again.`, confirmText: 'Yes, cancel', cancelText: 'Keep it', danger: true }))) return;
      await SS.busy(b, async () => {
        try {
          if (d === 'archive' || d === 'restore') must(await A().update(d === 'archive' ? { archived: true, archived_at: new Date().toISOString() } : { archived: false, archived_at: null }).eq('id', a.id));
          else must(await sb.rpc('bb_barber_set_status', { p_id: a.id, p_status: { start: 'in_progress', complete: 'completed', cancel: 'cancelled' }[d] }));
          s.close(); SS.toast({ start: 'Started', complete: 'Marked completed', cancel: 'Appointment cancelled', archive: 'Archived', restore: 'Restored' }[d]); refresh();
        } catch (err) { SS.toast(SS.errMsg(err), 'error'); }
      });
    });
  }
  async function bulkArchive() {
    const tab = S.f.tab === 'completed' ? 'completed' : 'cancelled';
    const ok = await SS.confirm({ title: 'Archive old records?', message: `All ${tab} appointments older than 7 days move to Archived. Nothing is deleted and you can restore them.`, confirmText: 'Archive' });
    if (!ok) return;
    try {
      const cutoff = new Date(Date.now() - 7 * 864e5).toISOString();
      const r = must(await A().update({ archived: true, archived_at: new Date().toISOString() }).eq('archived', false).eq('status', tab).lt('starts_at', cutoff).select('id'));
      SS.toast(r.data.length ? `${r.data.length} archived` : 'Nothing to archive yet'); loadList();
    } catch (e) { SS.toast(SS.errMsg(e), 'error'); }
  }

  /* ---------- Schedule ---------- */
  function weekDefaults() {
    S.editWeek = {};
    for (let d = 0; d < 7; d++) {
      const w = S.weekly.find((x) => x.weekday === d) || { weekday: d, is_open: false };
      S.editWeek[d] = { weekday: d, is_open: !!w.is_open, open_time: hm(w.open_time) || null, close_time: hm(w.close_time) || null, break_start: hm(w.break_start) || null, break_end: hm(w.break_end) || null };
    }
  }
  function weekRows() {
    return [1, 2, 3, 4, 5, 6, 0].map((d) => {
      const w = S.editWeek[d];
      return `<div class="dayrow" data-d="${d}"><div class="row between"><b>${SS.dayName(d)}</b><label class="switch"><input type="checkbox" data-w="open" ${w.is_open ? 'checked' : ''} aria-label="Open on ${SS.dayName(d)}"><i></i></label></div>
        ${w.is_open ? `<div class="times"><div><label>Opens</label><select class="select" data-w="open_time">${SS.timeOptions(w.open_time)}</select></div><div><label>Closes</label><select class="select" data-w="close_time">${SS.timeOptions(w.close_time)}</select></div>
        <div><label>Break starts</label><select class="select" data-w="break_start">${SS.timeOptions(w.break_start, { blank: 'No break' })}</select></div><div><label>Break ends</label><select class="select" data-w="break_end">${SS.timeOptions(w.break_end, { blank: 'No break' })}</select></div></div>` : '<div class="muted small" style="margin-top:2px">Closed</div>'}</div>`;
    }).join('');
  }
  function onViewChange(e) {
    const w = e.target.dataset.w; if (!w || !S.editWeek) return;
    const d = +e.target.closest('.dayrow').dataset.d, row = S.editWeek[d];
    if (w === 'open') { row.is_open = e.target.checked; if (row.is_open && !row.open_time) { row.open_time = '07:00'; row.close_time = '19:00'; } $('#week').innerHTML = weekRows(); }
    else row[w] = e.target.value || null;
  }
  async function schedule() {
    SS.view(SS.skeleton(4)); weekDefaults();
    try {
      const [ov, bl] = await Promise.all([
        sb.from('bb_schedule_overrides').select('*').gte('day', SS.todayKey()).order('day'),
        sb.from('bb_blocked_periods').select('*').gte('ends_at', new Date().toISOString()).order('starts_at')
      ]);
      must(ov); must(bl);
      if (S.route !== 'schedule') return;
      SS.view(`<h1>Schedule</h1><p class="muted" style="margin:4px 0 14px">Set your normal week once. Customers see free times automatically.</p>
        <div class="card" id="week">${weekRows()}</div>
        <button class="btn btn-primary btn-block" data-act="saveWeek">${icon('check', 20)} Save weekly schedule</button>
        <p class="muted small" style="margin:10px 2px 0">Changing the schedule does not move or cancel appointments that are already booked.</p>
        <h2 class="sec">Special days</h2><div class="card">${ov.data.length ? ov.data.map((o) => `<div class="listrow"><div class="grow"><b>${esc(SS.fmtDateKey(o.day, { weekday: 'short', day: 'numeric', month: 'short' }))}</b><div class="muted small">${o.is_closed ? 'Closed' : 'Open ' + hm(o.open_time) + ' – ' + hm(o.close_time)}${o.reason ? ' · ' + esc(o.reason) : ''}</div></div><button class="icon-btn" data-act="delOv" data-day="${o.day}" aria-label="Remove">${icon('trash', 18)}</button></div>`).join('') : '<p class="muted small">No holidays or special hours set.</p>'}</div>
        <div class="row gap" style="margin-bottom:14px"><button class="btn btn-secondary btn-sm" data-act="closeDay">${icon('moon', 16)} Close a day</button><button class="btn btn-secondary btn-sm" data-act="changeHours">${icon('clock', 16)} Special hours</button></div>
        <h2 class="sec">Blocked time</h2><div class="card">${bl.data.length ? bl.data.map((b) => `<div class="listrow"><div class="grow"><b>${esc(SS.fmtDay(b.starts_at, { weekday: 'short', day: 'numeric', month: 'short' }))}</b><div class="muted small">${esc(SS.fmtTime(b.starts_at))} – ${esc(SS.fmtTime(b.ends_at))}${b.reason ? ' · ' + esc(b.reason) : ''}</div></div><button class="icon-btn" data-act="delBlock" data-id="${b.id}" aria-label="Remove">${icon('trash', 18)}</button></div>`).join('') : '<p class="muted small">Nothing blocked.</p>'}</div>
        <button class="btn btn-secondary btn-block" data-act="blockTime">${icon('block', 18)} Block time</button>`);
    } catch (e) { if (S.route === 'schedule') SS.view(SS.errorState(SS.errMsg(e), 'retryView')); }
  }
  async function saveWeek(btn) {
    for (let d = 0; d < 7; d++) {
      const w = S.editWeek[d]; if (!w.is_open) continue; const n = SS.dayName(d);
      if (!w.open_time || !w.close_time || w.close_time <= w.open_time) return SS.toast(`${n}: closing time must be after opening time.`, 'error');
      if (!!w.break_start !== !!w.break_end) return SS.toast(`${n}: set both break times, or choose No break.`, 'error');
      if (w.break_start && (w.break_end <= w.break_start || w.break_start < w.open_time || w.break_end > w.close_time)) return SS.toast(`${n}: the break must be inside working hours.`, 'error');
    }
    const rows = Object.values(S.editWeek).map((w) => ({ weekday: w.weekday, is_open: w.is_open, open_time: w.is_open ? w.open_time : null, close_time: w.is_open ? w.close_time : null, break_start: w.is_open ? w.break_start : null, break_end: w.is_open ? w.break_end : null }));
    await SS.busy(btn, async () => {
      try { must(await sb.from('bb_weekly_schedule').upsert(rows, { onConflict: 'weekday' })); S.weekly = rows; SS.toast('Schedule saved'); } catch (e) { SS.toast(SS.errMsg(e), 'error'); }
    });
  }

  /* ---------- day / time pop-ups (Close a day, Block time, Special hours) ---------- */
  function closeDay() {
    let key = SS.addDays(SS.todayKey(), 1), n = 0;
    const s = SS.sheet(`<div id="cd"></div><div class="note-box" id="cdInfo"></div>
      <div class="field"><label for="cdr">Reason (optional)</label><input class="input" id="cdr" placeholder="Holiday, sick day…"></div>
      <div class="row between gap"><div class="grow"><b>Also cancel booked appointments</b><div class="muted small">Customers see the cancellation in their app.</div></div><label class="switch"><input type="checkbox" id="cdc"><i></i></label></div>
      <button class="btn btn-dark btn-block" id="cdgo">${icon('moon', 18)} Close this day</button>`, { title: 'Close a day' });
    const info = async () => {
      const [a, b] = SS.dayRange(key);
      try { n = await cnt(sb.from('bb_appointments').select('id', { count: 'exact', head: true }).eq('status', 'upcoming').gte('starts_at', a).lt('starts_at', b)); } catch (e) { n = 0; }
      s.el.querySelector('#cdInfo').textContent = `${SS.fmtDateKey(key, { weekday: 'long', day: 'numeric', month: 'long' })}: ${n} booked appointment${n === 1 ? '' : 's'}. Customers can only book from tomorrow, so pick the day you want to close.`;
    };
    SS.calendar(s.el.querySelector('#cd'), { selected: key, minKey: SS.todayKey(), onSelect: (k) => { key = k; info(); } }); info();
    s.el.querySelector('#cdgo').onclick = (e) => SS.busy(e.currentTarget, async () => {
      const cancel = s.el.querySelector('#cdc').checked;
      if (cancel && n > 0 && !(await SS.confirm({ title: `Cancel ${n} appointment${n === 1 ? '' : 's'}?`, message: 'They will be cancelled and the customers notified in their app.', confirmText: 'Close & cancel', danger: true }))) return;
      try {
        const r = must(await sb.rpc('bb_barber_close_day', { p_date: key, p_reason: s.el.querySelector('#cdr').value.trim() || null, p_cancel_existing: cancel }));
        s.close(); SS.toast(cancel && r.data ? `Day closed. ${r.data} cancelled.` : 'Day closed'); afterChange();
      } catch (err) { SS.toast(SS.errMsg(err), 'error'); }
    });
  }
  function blockTime() {
    let key = SS.todayKey();
    const s = SS.sheet(`<div id="bc"></div><div class="row gap"><div class="field grow"><label for="bs">From</label><select class="select" id="bs">${SS.timeOptions('12:00')}</select></div><div class="field grow"><label for="be">To</label><select class="select" id="be">${SS.timeOptions('13:00')}</select></div></div>
      <div class="field"><label for="br">Reason (optional)</label><input class="input" id="br" placeholder="Lunch, errand, family…"></div>
      <button class="btn btn-primary btn-block" id="bgo">${icon('block', 18)} Block this time</button>`, { title: 'Block time' });
    SS.calendar(s.el.querySelector('#bc'), { selected: key, minKey: SS.todayKey(), onSelect: (k) => { key = k; } });
    s.el.querySelector('#bgo').onclick = (e) => SS.busy(e.currentTarget, async () => {
      const a = s.el.querySelector('#bs').value, b = s.el.querySelector('#be').value;
      if (b <= a) return SS.toast('The end time must be after the start time.', 'error');
      const si = SS.zonedToUtc(key, a).toISOString(), ei = SS.zonedToUtc(key, b).toISOString();
      try {
        const over = await cnt(sb.from('bb_appointments').select('id', { count: 'exact', head: true }).in('status', ['upcoming', 'in_progress']).lt('starts_at', ei).gt('ends_at', si));
        if (over && !(await SS.confirm({ title: 'Appointments overlap', message: `${over} booked appointment${over === 1 ? ' is' : 's are'} inside this time. Blocking does not cancel them. Continue?`, confirmText: 'Block anyway' }))) return;
        must(await sb.from('bb_blocked_periods').insert({ starts_at: si, ends_at: ei, reason: s.el.querySelector('#br').value.trim() || null }));
        s.close(); SS.toast('Time blocked'); afterChange();
      } catch (err) { SS.toast(SS.errMsg(err), 'error'); }
    });
  }
  function changeHours() {
    let key = SS.addDays(SS.todayKey(), 1);
    const normal = () => { const w = S.weekly.find((x) => x.weekday === SS.weekdayOf(key)); return w && w.is_open ? `Normal hours: ${hm(w.open_time)} – ${hm(w.close_time)}` : 'Normally closed on this day'; };
    const s = SS.sheet(`<div id="hc"></div><div class="note-box" id="hcInfo">${esc(normal())}</div><div class="row gap"><div class="field grow"><label for="ho">Opens</label><select class="select" id="ho">${SS.timeOptions('08:00')}</select></div><div class="field grow"><label for="hcl">Closes</label><select class="select" id="hcl">${SS.timeOptions('14:00')}</select></div></div>
      <div class="field"><label for="hr">Reason (optional)</label><input class="input" id="hr" placeholder="Half day, special event…"></div>
      <button class="btn btn-primary btn-block" id="hgo">${icon('check', 18)} Save hours for this day</button>`, { title: 'Change working hours' });
    SS.calendar(s.el.querySelector('#hc'), { selected: key, minKey: SS.todayKey(), onSelect: (k) => { key = k; s.el.querySelector('#hcInfo').textContent = normal(); } });
    s.el.querySelector('#hgo').onclick = (e) => SS.busy(e.currentTarget, async () => {
      const o = s.el.querySelector('#ho').value, c = s.el.querySelector('#hcl').value;
      if (c <= o) return SS.toast('Closing time must be after opening time.', 'error');
      try {
        must(await sb.from('bb_schedule_overrides').upsert({ day: key, is_closed: false, open_time: o, close_time: c, reason: s.el.querySelector('#hr').value.trim() || null }, { onConflict: 'day' }));
        s.close(); SS.toast('Hours saved for that day'); afterChange();
      } catch (err) { SS.toast(SS.errMsg(err), 'error'); }
    });
  }
  const afterChange = () => { if (S.route === 'schedule') schedule(); else refresh(); };

  /* ---------- Services ---------- */
  async function services() {
    SS.view(SS.skeleton(4));
    try { const r = must(await sb.from('bb_services').select('*').order('display_order').order('name')); S.services = r.data; } catch (e) { return SS.view(SS.errorState(SS.errMsg(e), 'retryView')); }
    if (S.route !== 'services') return;
    const groups = {}; S.services.forEach((x) => { (groups[x.category] = groups[x.category] || []).push(x); });
    SS.view(`<div class="row between"><h1>Services</h1><button class="btn btn-primary btn-sm" data-act="addService">${icon('plus', 18)} Add</button></div>
      ${S.services.length ? Object.keys(groups).map((c) => `<h2 class="sec">${esc(c)}</h2>${groups[c].map((x) => `<button class="srow${x.active ? '' : ' off'}" data-act="editService" data-id="${x.id}"><div class="grow"><b>${esc(x.name)}</b><span class="muted small">${fmtDur(x.duration_minutes)}${x.active ? '' : ' · Hidden'}</span></div><span class="tag price" style="background:var(--royal-100);color:var(--royal);border-radius:999px;padding:3px 10px;font-family:var(--font-h);font-weight:600">${fmtMoney(x.price_zar)}</span>${icon('chevron', 18)}</button>`).join('')}`).join('') : SS.empty({ icon: 'scissors', title: 'No services yet', text: 'Add your first haircut so customers can book it.', action: `<button class="btn btn-primary" data-act="addService">Add a service</button>` })}`);
  }
  function serviceForm(x) {
    const isNew = !x; x = x || { name: '', category: 'Haircuts', description: '', price_zar: '', duration_minutes: 30, image_url: '', active: true, display_order: 0 };
    const durs = [...new Set([10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 75, 90, 105, 120, 150, 180, 240, x.duration_minutes])].sort((a, b) => a - b);
    const cats = [...new Set(S.services.map((s) => s.category))];
    const s = SS.sheet(`<div class="field"><label for="s-n">Name</label><input class="input" id="s-n" value="${esc(x.name)}" placeholder="Low cut"></div>
      <div class="field"><label for="s-c">Category</label><input class="input" id="s-c" value="${esc(x.category)}" placeholder="Haircuts">${cats.length ? `<div class="chips" style="padding-bottom:0">${cats.map((c) => `<button type="button" class="chip" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}</div>` : ''}</div>
      <div class="field"><label for="s-d">Description (optional)</label><textarea class="textarea" id="s-d" maxlength="300">${esc(x.description || '')}</textarea></div>
      <div class="row gap"><div class="field grow"><label for="s-p">Price (R)</label><input class="input" id="s-p" inputmode="decimal" value="${esc(x.price_zar)}" placeholder="80"></div><div class="field grow"><label for="s-t">Duration</label><select class="select" id="s-t">${durs.map((d) => `<option value="${d}"${d === x.duration_minutes ? ' selected' : ''}>${fmtDur(d)}</option>`).join('')}</select></div></div>
      <div class="field"><label for="s-i">Image link (optional)</label><input class="input" id="s-i" value="${esc(x.image_url || '')}" placeholder="https://…"></div>
      <div class="field"><label for="s-o">Order in list</label><input class="input" id="s-o" inputmode="numeric" value="${esc(x.display_order)}"></div>
      <div class="row between"><div><b>Visible to customers</b><div class="muted small">Turn off to hide without deleting.</div></div><label class="switch"><input type="checkbox" id="s-a" ${x.active ? 'checked' : ''}><i></i></label></div>
      <button class="btn btn-primary btn-block" id="s-save">${icon('check', 18)} Save service</button>
      ${isNew ? '' : `<button class="btn btn-danger btn-block" id="s-del">${icon('trash', 18)} Delete service</button>`}`, { title: isNew ? 'Add service' : 'Edit service' });
    s.el.addEventListener('click', (e) => { const c = e.target.closest('[data-cat]'); if (c) s.el.querySelector('#s-c').value = c.dataset.cat; });
    s.el.querySelector('#s-save').onclick = (e) => SS.busy(e.currentTarget, async () => {
      const g = (id) => s.el.querySelector(id).value.trim();
      const price = parseFloat(g('#s-p').replace(',', '.')), order = parseInt(g('#s-o') || '0', 10);
      if (!g('#s-n')) return SS.toast('Please enter a name.', 'error');
      if (!(price >= 0)) return SS.toast('Please enter a valid price.', 'error');
      const row = { name: g('#s-n'), category: g('#s-c') || 'General', description: g('#s-d') || null, price_zar: price, duration_minutes: +s.el.querySelector('#s-t').value, image_url: g('#s-i') || null, display_order: Number.isFinite(order) ? order : 0, active: s.el.querySelector('#s-a').checked };
      try {
        must(isNew ? await sb.from('bb_services').insert(row) : await sb.from('bb_services').update(row).eq('id', x.id));
        s.close(); SS.toast('Service saved'); services();
      } catch (err) { SS.toast(SS.errMsg(err), 'error'); }
    });
    const del = s.el.querySelector('#s-del');
    if (del) del.onclick = async () => {
      if (!(await SS.confirm({ title: 'Delete this service?', message: 'Old appointments keep their details. Customers will no longer be able to book it.', confirmText: 'Delete', danger: true }))) return;
      try { must(await sb.from('bb_services').delete().eq('id', x.id)); s.close(); SS.toast('Service deleted'); services(); } catch (err) { SS.toast(SS.errMsg(err), 'error'); }
    };
  }

  /* ---------- Settings ---------- */
  function settings() {
    const s = SS.settings, opt = (list, cur, fmt) => [...new Set(list.concat([cur]))].sort((a, b) => a - b).map((v) => `<option value="${v}"${v === cur ? ' selected' : ''}>${fmt(v)}</option>`).join('');
    SS.view(`<h1>Settings</h1>
      <h2 class="sec">Business</h2><div class="card col gap-m">
        <div class="field"><label for="b-n">Business name</label><input class="input" id="b-n" value="${esc(s.business_name)}"></div>
        <div class="field"><label for="b-t">Tagline</label><input class="input" id="b-t" value="${esc(s.tagline || '')}"></div>
        <div class="field"><label for="b-p">Phone</label><input class="input" id="b-p" inputmode="tel" value="${esc(s.phone || '')}" placeholder="082 123 4567"></div>
        <div class="field"><label for="b-a">Address</label><input class="input" id="b-a" value="${esc(s.address || '')}"></div></div>
      <h2 class="sec">Booking rules</h2><div class="card col gap-m">
        <div class="field"><label for="r-c">Customers can cancel or move up to</label><select class="select" id="r-c">${opt([0, 1, 2, 4, 6, 12, 24, 48], s.cancel_min_hours, (v) => v + ' hours before')}</select></div>
        <div class="field"><label for="r-m">Customers can book up to</label><select class="select" id="r-m">${opt([7, 14, 30, 60, 90, 180], s.max_days_ahead, (v) => v + ' days ahead')}</select></div>
        <div class="field"><label for="r-s">Time slots start every</label><select class="select" id="r-s">${opt([5, 10, 15, 20, 30, 60], s.slot_interval_minutes, (v) => v + ' minutes')}</select></div></div>
      <button class="btn btn-primary btn-block" data-act="saveSettings">${icon('check', 20)} Save settings</button>
      <h2 class="sec">Account</h2><div class="card col gap-m"><div class="muted small">Logged in as <b>${esc(S.user.email)}</b></div>
        <div class="field"><label for="a-p">New password</label><input class="input" id="a-p" type="password" autocomplete="new-password" placeholder="At least 8 characters"></div>
        <button class="btn btn-secondary" data-act="savePwd">${icon('lock', 18)} Change password</button></div>
      <h2 class="sec">About</h2>${SS.aboutHTML()}
      <button class="btn btn-danger btn-block" data-act="logout">${icon('logout', 18)} Log out</button>`);
  }
  async function saveSettings(btn) {
    const g = (id) => $(id).value.trim();
    if (!g('#b-n')) return SS.toast('Please enter the business name.', 'error');
    const row = { business_name: g('#b-n'), tagline: g('#b-t') || null, phone: g('#b-p') || null, address: g('#b-a') || null, cancel_min_hours: +$('#r-c').value, max_days_ahead: +$('#r-m').value, slot_interval_minutes: +$('#r-s').value };
    await SS.busy(btn, async () => {
      try { must(await sb.from('bb_app_settings').update(row).eq('id', 1)); SS.setSettings(Object.assign({}, SS.settings, row)); document.querySelector('.brand span').textContent = row.business_name; SS.toast('Settings saved'); } catch (e) { SS.toast(SS.errMsg(e), 'error'); }
    });
  }

  /* ---------- clicks ---------- */
  const ACT = {
    go: (a) => go(a.dataset.to),
    retryView: () => go(S.route),
    open: (a) => openAppt(a.dataset.id),
    tab: (a) => { S.f.tab = a.dataset.t; appointments(); },
    range: async (a) => {
      const r = a.dataset.r;
      if (r === 'custom') {
        const from = await SS.pickDate({ title: 'Start date' }); if (!from) return;
        const to = await SS.pickDate({ title: 'End date', minKey: from }); if (!to) return;
        Object.assign(S.f, { range: 'custom', from, to });
      } else S.f.range = r;
      appointments();
    },
    bulkArchive, closeDay, blockTime, changeHours,
    saveWeek: (a) => saveWeek(a),
    delOv: async (a) => { if (await SS.confirm({ title: 'Remove this day?', message: 'Normal weekly hours apply again on that date.', confirmText: 'Remove' })) { try { must(await sb.from('bb_schedule_overrides').delete().eq('day', a.dataset.day)); schedule(); } catch (e) { SS.toast(SS.errMsg(e), 'error'); } } },
    delBlock: async (a) => { if (await SS.confirm({ title: 'Remove this block?', message: 'Customers will be able to book that time again.', confirmText: 'Remove' })) { try { must(await sb.from('bb_blocked_periods').delete().eq('id', a.dataset.id)); schedule(); } catch (e) { SS.toast(SS.errMsg(e), 'error'); } } },
    addService: () => serviceForm(null),
    editService: (a) => serviceForm(S.services.find((x) => x.id === a.dataset.id)),
    saveSettings: (a) => saveSettings(a),
    savePwd: async (a) => {
      const p = $('#a-p').value;
      if (p.length < 8) return SS.toast('Use at least 8 characters.', 'error');
      await SS.busy(a, async () => { const { error } = await sb.auth.updateUser({ password: p }); if (error) return SS.toast(error.message, 'error'); $('#a-p').value = ''; SS.toast('Password changed'); });
    },
    logout: async () => { if (!(await SS.confirm({ title: 'Log out?', message: 'You will need your email and password to get back in.', confirmText: 'Log out' }))) return; await sb.auth.signOut(); S.user = null; loginView(); }
  };

  boot();
})();
