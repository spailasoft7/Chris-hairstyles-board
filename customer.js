/* Customer app — Spailã Soft */
(function () {
  'use strict';
  const { esc, icon, fmtMoney, fmtDur, hm } = SS;
  const sb = SS.client(false);
  const $ = (s) => document.querySelector(s);

  /* ---- things remembered on THIS phone only (no accounts) ---- */
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage full or blocked */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } }
  };
  const profile = () => LS.get('bb_profile', { name: '', phone: '' });
  const refs = () => LS.get('bb_refs', []);
  const addRef = (r, p) => LS.set('bb_refs', refs().filter((x) => x.r !== r).concat([{ r, p }]));

  const S = { services: [], weekly: [], route: 'home', draft: null, cat: 'All', appts: null, notifs: [], tab: 'upcoming', seen: LS.get('bb_seen', 0), done: null };
  const st = () => SS.settings;
  const svc = (id) => S.services.find((x) => x.id === id);
  const closedDay = (key) => { const w = S.weekly.find((x) => x.weekday === SS.weekdayOf(key)); return !w || !w.is_open; };
  const minKey = () => SS.addDays(SS.todayKey(), 1);
  const maxKey = () => SS.addDays(SS.todayKey(), st().max_days_ahead);
  const cats = () => ['All'].concat([...new Set(S.services.map((x) => x.category))]);

  /* ---------- start up ---------- */
  async function boot() {
    try {
      const [a, b, c] = await Promise.all([
        sb.from('bb_app_settings').select('*').eq('id', 1).single(),
        sb.from('bb_services').select('*').eq('active', true).order('display_order').order('name'),
        sb.from('bb_weekly_schedule').select('*').order('weekday')
      ]);
      for (const r of [a, b, c]) if (r.error) throw r.error;
      SS.setSettings(a.data); S.services = b.data; S.weekly = c.data;
      document.title = st().business_name + ' — Book an appointment';
      chrome(); go('home'); SS.hideBoot();
      refreshPersonal();
    } catch (e) { SS.bootError(SS.errMsg(e), boot); }
  }

  function chrome() {
    const items = [['home', 'Home', 'home'], ['services', 'Services', 'scissors'], ['book', 'Book', 'plus'], ['mine', 'Appointments', 'calendar'], ['profile', 'Profile', 'user']];
    $('#app').innerHTML = `<header class="topbar"><div class="brand"><div class="logo">${icon('scissors', 22)}</div><span>${esc(st().business_name)}</span></div></header><main id="view"></main>
      <nav class="nav" id="nav" aria-label="Main">${items.map((i) => `<button data-go="${i[0]}" aria-label="${i[1]}">${icon(i[2], 24)}<span>${i[1]}</span></button>`).join('')}</nav>`;
    $('#nav').onclick = (e) => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go, b.dataset.go === 'book' ? { keep: true } : {}); };
    $('#view').addEventListener('click', (e) => { const a = e.target.closest('[data-act]'); if (a && ACT[a.dataset.act]) ACT[a.dataset.act](a, e); });
    $('#view').addEventListener('input', (e) => { const b = e.target.dataset.bind; if (b && S.draft) { S.draft[b] = e.target.value; e.target.classList.remove('bad'); } });
  }
  function go(r, o) {
    S.route = r;
    document.querySelectorAll('#nav button').forEach((b) => b.classList.toggle('active', b.dataset.go === (r === 'about' ? 'profile' : r)));
    if (r !== 'book') S.done = null;
    ({ home, services, book, mine, profile: profileView, about })[r](o || {});
    paintDot();
  }
  function paintDot() {
    const n = S.notifs.filter((x) => new Date(x.n_created) > S.seen).length;
    const b = $('#nav [data-go="profile"]'); if (!b) return;
    const old = b.querySelector('.dot'); if (old) old.remove();
    if (n) b.insertAdjacentHTML('beforeend', `<span class="dot">${n > 9 ? '9+' : n}</span>`);
  }

  /* ---------- Home ---------- */
  function hoursList() {
    const today = SS.weekdayOf(SS.todayKey());
    return [1, 2, 3, 4, 5, 6, 0].map((d) => {
      const w = S.weekly.find((x) => x.weekday === d);
      let t = 'Closed';
      if (w && w.is_open) { t = `${hm(w.open_time)} – ${hm(w.close_time)}`; if (w.break_start) t += ` <span class="muted tiny">(break ${hm(w.break_start)}–${hm(w.break_end)})</span>`; }
      return `<div class="hours-row${d === today ? ' today' : ''}"><span>${SS.dayName(d)}</span><span>${t}</span></div>`;
    }).join('');
  }
  function upcomingList() {
    const now = Date.now();
    return (S.appts || []).filter((a) => ['upcoming', 'in_progress'].includes(a.a_status) && new Date(a.a_end) > now).sort((a, b) => new Date(a.a_start) - new Date(b.a_start));
  }
  function nextCard() {
    const a = upcomingList()[0]; if (!a) return '';
    const soon = new Date(a.a_start) - Date.now() < 864e5;
    return `<h2 class="sec">Your next appointment</h2><button class="card tap next-card${soon ? ' soon' : ''}" data-act="go" data-to="mine"><div class="row between"><h3>${esc(a.a_service)}</h3><span class="pill pill-upcoming">${esc(SS.fmtIn(a.a_start))}</span></div><div class="muted small" style="margin-top:6px">${icon('calendar', 15)} ${esc(SS.fmtWhen(a.a_start))}</div></button>`;
  }
  function home() {
    const s = st(), pop = S.services.slice(0, 4);
    SS.view(`<section class="hero"><div class="hero-badge">${icon('scissors', 28)}</div><h1>${esc(s.business_name)}</h1><p>${esc(s.tagline || '')}</p><button class="btn btn-primary btn-block" data-act="start">${icon('calendar', 20)} Book appointment</button></section>
      <div id="nextSlot">${nextCard()}</div>
      <h2 class="sec">Working hours</h2><div class="card">${hoursList()}</div>
      <h2 class="sec">Find us</h2><div class="card">
        <div class="info-row">${icon('scissors', 22)}<b>${esc(s.business_name)}</b></div>
        ${s.address ? `<div class="info-row">${icon('pin', 22)}<span>${esc(s.address)}</span></div>` : ''}
        ${s.phone ? `<div class="info-row">${icon('phone', 22)}<a href="tel:${esc(s.phone)}">${esc(s.phone)}</a></div>` : ''}</div>
      ${pop.length ? `<h2 class="sec">Popular services</h2>${pop.map((x) => svcCard(x)).join('')}<button class="btn btn-secondary btn-block" data-act="go" data-to="services">See all services</button>` : ''}
      <p class="muted small" style="text-align:center;margin-top:22px"><a href="#" data-act="go" data-to="about">About this app</a> · Created by Spailã Soft</p>`);
  }

  /* ---------- Services ---------- */
  function svcCard(x) {
    return `<button class="card tap" data-act="bookService" data-id="${x.id}"><div class="svc">${x.image_url ? `<img src="${esc(x.image_url)}" alt="" loading="lazy">` : `<div class="svc-ph">${icon('scissors', 28)}</div>`}<div class="grow"><h3>${esc(x.name)}</h3>${x.description ? `<div class="muted small">${esc(x.description)}</div>` : ''}<div class="meta"><span class="tag">${icon('clock', 14)} ${fmtDur(x.duration_minutes)}</span><span class="tag price">${fmtMoney(x.price_zar)}</span></div></div></div></button>`;
  }
  function services() {
    const list = S.services.filter((x) => S.cat === 'All' || x.category === S.cat);
    SS.view(`<h1>Services</h1><p class="muted" style="margin:4px 0 14px">Tap a service to book it.</p>
      <div class="chips">${cats().map((c) => `<button class="chip${c === S.cat ? ' on' : ''}" data-act="cat" data-c="${esc(c)}">${esc(c)}</button>`).join('')}</div>
      ${list.length ? list.map(svcCard).join('') : SS.empty({ icon: 'scissors', title: 'No services yet', text: 'The barber has not added any services. Please check back soon.' })}`);
  }

  /* ---------- Booking ---------- */
  const newDraft = () => { const p = profile(); return { step: 1, service: null, dateKey: null, slot: null, name: p.name || '', phone: p.phone || '', note: '', cat: 'All', slots: null, err: '' }; };
  function book(o) {
    if (o.service) { S.done = null; S.draft = newDraft(); S.draft.service = o.service; S.draft.step = 2; }
    else if (!S.draft && !S.done) S.draft = newDraft();
    if (S.done) return renderDone();
    renderBook();
  }
  function head(title) {
    const d = S.draft;
    return `<div class="step-head">${d.step > 1 ? `<button class="icon-btn" data-act="bk-back" aria-label="Back">${icon('back')}</button>` : ''}<div class="grow"><div class="muted small">Step ${d.step} of 5</div><h2>${title}</h2></div></div><div class="progress"><i style="width:${d.step * 20}%"></i></div>`;
  }
  function chosenBar() {
    const d = S.draft, x = svc(d.service); if (!x) return '';
    return `<div class="chosen"><span>${icon('scissors', 16)} <b>${esc(x.name)}</b></span><span>${fmtDur(x.duration_minutes)}</span><span>${fmtMoney(x.price_zar)}</span>${d.dateKey ? `<span>${icon('calendar', 16)} ${esc(SS.fmtDateKey(d.dateKey, { weekday: 'short', day: 'numeric', month: 'short' }))}</span>` : ''}</div>`;
  }
  function renderBook() {
    if (S.route !== 'book') return;
    const d = S.draft;
    if (d.step > 1 && !svc(d.service)) { d.step = 1; d.service = null; }
    if (d.step === 1) {
      const list = S.services.filter((x) => d.cat === 'All' || x.category === d.cat);
      SS.view(head('Choose a haircut') + `<div class="chips">${cats().map((c) => `<button class="chip${c === d.cat ? ' on' : ''}" data-act="bk-cat" data-c="${esc(c)}">${esc(c)}</button>`).join('')}</div>` +
        (list.length ? list.map((x) => `<button class="pick" data-act="bk-service" data-id="${x.id}"><div class="grow"><b>${esc(x.name)}</b><span class="muted small">${fmtDur(x.duration_minutes)}</span></div><span class="tag price">${fmtMoney(x.price_zar)}</span>${icon('chevron', 20)}</button>`).join('') : SS.empty({ icon: 'scissors', title: 'No services available', text: 'Please check back soon.' })));
    } else if (d.step === 2) {
      SS.view(head('Pick a date') + chosenBar() + `<div class="card"><div id="cal"></div></div><p class="muted small">Bookings open from tomorrow, up to ${st().max_days_ahead} days ahead. Greyed-out days are closed.</p>`);
      SS.calendar($('#cal'), { selected: d.dateKey, minKey: minKey(), maxKey: maxKey(), disabled: closedDay, onSelect: (k) => { d.dateKey = k; d.slot = null; d.step = 3; loadSlots(); } });
    } else if (d.step === 3) {
      let body;
      if (d.slots === null) body = SS.skeleton(3);
      else if (!d.slots.length) body = SS.empty({ icon: 'clock', title: d.err ? 'Could not load times' : 'No free times that day', text: d.err || 'Everything is booked or the barber is away. Please try another date.', action: '<button class="btn btn-primary" data-act="bk-back">Pick another date</button>' });
      else body = SS.slotGrid(d.slots, d.slot);
      SS.view(head('Pick a time') + chosenBar() + body);
    } else if (d.step === 4) {
      SS.view(head('Your details') + chosenBar() + `<div class="col gap-m">
        <div class="field"><label for="f-name">Full name</label><input class="input" id="f-name" data-bind="name" autocomplete="name" value="${esc(d.name)}" placeholder="Your name"><div class="err hide" id="e-name">${icon('info', 16)} Please enter your name.</div></div>
        <div class="field"><label for="f-phone">Phone number</label><input class="input" id="f-phone" data-bind="phone" inputmode="tel" autocomplete="tel" value="${esc(d.phone)}" placeholder="082 123 4567"><div class="err hide" id="e-phone">${icon('info', 16)} Please enter a valid phone number.</div></div>
        <div class="field"><label for="f-note">Note for the barber <span class="muted small">(optional)</span></label><textarea class="textarea" id="f-note" data-bind="note" maxlength="500" placeholder="Anything we should know?">${esc(d.note)}</textarea></div>
        <button class="btn btn-primary btn-block" data-act="bk-details">Review booking</button></div>`);
    } else {
      const x = svc(d.service);
      SS.view(head('Review & confirm') + `<div class="card">
        <div class="sumrow"><span>Haircut</span><b>${esc(x.name)}</b></div>
        <div class="sumrow"><span>Date</span><b>${esc(SS.fmtDateKey(d.dateKey, { weekday: 'long', day: 'numeric', month: 'long' }))}</b></div>
        <div class="sumrow"><span>Time</span><b>${esc(SS.fmtTime(d.slot))} (${fmtDur(x.duration_minutes)})</b></div>
        <div class="sumrow"><span>Price</span><b>${fmtMoney(x.price_zar)}</b></div>
        <div class="sumrow"><span>Name</span><b>${esc(d.name)}</b></div>
        <div class="sumrow"><span>Phone</span><b>${esc(d.phone)}</b></div>
        ${d.note ? `<div class="sumrow"><span>Note</span><b>${esc(d.note)}</b></div>` : ''}</div>
        <p class="muted small" style="margin-bottom:14px">Your booking is confirmed straight away. You can cancel or move it up to ${st().cancel_min_hours} hours before.</p>
        <button class="btn btn-primary btn-block" data-act="bk-confirm">${icon('check', 20)} Confirm booking</button>`);
    }
  }
  async function loadSlots() {
    const d = S.draft, tag = d.service + d.dateKey;
    d.slots = null; d.err = ''; renderBook();
    let list = [];
    try {
      const { data, error } = await sb.rpc('bb_get_available_slots', { p_service_id: d.service, p_date: d.dateKey });
      if (error) throw error;
      list = (data || []).map((r) => r.slot_start);
    } catch (e) { d.err = SS.errMsg(e); }
    if (S.draft !== d || d.service + d.dateKey !== tag) return;
    d.slots = list; renderBook();
  }
  function validPhone(p) { const n = String(p || '').replace(/\D/g, '').length; return n >= 9 && n <= 15; }
  function renderDone() {
    const r = S.done;
    SS.view(`<div class="success"><div class="checkball">${icon('check', 52)}</div><h1>You're booked!</h1><p class="muted" style="margin-top:6px">Your appointment is confirmed.</p>
      <div class="refbox"><span class="muted small">Booking reference</span><strong>${esc(r.ref)}</strong></div>
      <div class="card" style="text-align:left"><div class="sumrow"><span>Haircut</span><b>${esc(r.service)}</b></div><div class="sumrow"><span>When</span><b>${esc(SS.fmtWhen(r.start))}</b></div></div>
      <p class="muted small" style="margin-bottom:16px">Keep your reference. It is also saved in My Appointments on this phone.</p>
      <div class="col gap-s"><button class="btn btn-primary btn-block" data-act="go" data-to="mine">View my appointments</button><button class="btn btn-secondary btn-block" data-act="again">Book another</button></div></div>`);
  }

  /* ---------- My appointments ---------- */
  async function loadAppts() {
    const list = refs(); const by = {};
    list.forEach((x) => { (by[x.p] = by[x.p] || []).push(x.r); });
    const out = [];
    await Promise.all(Object.keys(by).map(async (p) => {
      const { data, error } = await sb.rpc('bb_customer_get_appointments', { p_phone: p, p_refs: by[p] });
      if (error) throw error;
      (data || []).forEach((a) => out.push(Object.assign({ _phone: p }, a)));
    }));
    S.appts = out;
  }
  async function loadNotifs() {
    const list = refs(); const by = {}; const out = [];
    list.forEach((x) => { (by[x.p] = by[x.p] || []).push(x.r); });
    await Promise.all(Object.keys(by).map(async (p) => {
      const { data, error } = await sb.rpc('bb_customer_get_notifications', { p_phone: p, p_refs: by[p] });
      if (error) throw error;
      out.push(...(data || []));
    }));
    S.notifs = out.sort((a, b) => new Date(b.n_created) - new Date(a.n_created));
  }
  async function refreshPersonal() {
    try { await Promise.all([loadAppts(), loadNotifs()]); } catch (e) { return; }
    paintDot();
    if (S.route === 'home') { const n = $('#nextSlot'); if (n) n.innerHTML = nextCard(); }
    if (S.route === 'mine' && !document.querySelector('.overlay')) renderMine();
  }
  function mine() {
    if (S.appts) { renderMine(); refreshPersonal(); return; }
    SS.view('<h1>My Appointments</h1><div style="margin-top:16px">' + SS.skeleton(3) + '</div>');
    loadAppts().then(renderMine).catch((e) => { if (S.route === 'mine') SS.view('<h1>My Appointments</h1>' + SS.errorState(SS.errMsg(e), 'retryMine')); });
  }
  function apptCard(a, upcoming) {
    const stayLabel = a.a_status === 'upcoming' && upcoming && !a.a_can_change;
    return `<article class="card appt"><div class="row gap"><h3>${esc(a.a_service)}</h3>${SS.pill(a.a_status, { customer: true })}</div>
      <div class="meta"><span class="tag">${icon('calendar', 14)} ${esc(SS.fmtWhen(a.a_start))}</span><span class="tag">${icon('clock', 14)} ${fmtDur(a.a_duration)}</span><span class="tag price">${fmtMoney(a.a_price)}</span></div>
      <div class="muted small" style="margin-top:8px">Reference ${esc(a.a_reference)}</div>
      ${upcoming && a.a_can_change ? `<div class="actions"><button class="btn btn-secondary btn-sm" data-act="resched" data-r="${esc(a.a_reference)}">${icon('calendar', 16)} Reschedule</button><button class="btn btn-danger btn-sm" data-act="cancel" data-r="${esc(a.a_reference)}">${icon('x', 16)} Cancel</button></div>` : ''}
      ${stayLabel ? `<p class="muted small" style="margin-top:10px">${icon('info', 14)} Changes close ${st().cancel_min_hours} hours before.${st().phone ? ` Call <a href="tel:${esc(st().phone)}">${esc(st().phone)}</a>.` : ''}</p>` : ''}</article>`;
  }
  function renderMine() {
    if (S.route !== 'mine') return;
    const all = S.appts || [], up = upcomingList();
    const hist = all.filter((a) => !up.includes(a)).sort((a, b) => new Date(b.a_start) - new Date(a.a_start));
    const soon = up.find((a) => new Date(a.a_start) - Date.now() < 864e5 && new Date(a.a_start) > Date.now());
    const list = S.tab === 'upcoming' ? up : hist;
    SS.view(`<div class="row between"><h1>My Appointments</h1><button class="icon-btn" data-act="find" aria-label="Find an appointment">${icon('search')}</button></div>
      ${soon ? `<div class="banner" style="margin-top:14px">${icon('bell', 24)}<div><b>Coming up ${esc(SS.fmtIn(soon.a_start))}</b><div class="small">${esc(soon.a_service)} at ${esc(SS.fmtTime(soon.a_start))}</div></div></div>` : ''}
      <div class="chips" style="margin-top:12px"><button class="chip${S.tab === 'upcoming' ? ' on' : ''}" data-act="tab" data-t="upcoming">Upcoming (${up.length})</button><button class="chip${S.tab === 'history' ? ' on' : ''}" data-act="tab" data-t="history">Previous (${hist.length})</button></div>
      ${list.length ? list.map((a) => apptCard(a, S.tab === 'upcoming')).join('') : SS.empty({ icon: 'calendar', title: S.tab === 'upcoming' ? 'No upcoming appointments' : 'Nothing here yet', text: S.tab === 'upcoming' ? 'Book a haircut and it will show up here.' : 'Your past appointments will appear here.', action: S.tab === 'upcoming' ? '<button class="btn btn-primary" data-act="start">Book appointment</button>' : '' })}
      <button class="btn btn-secondary btn-block" data-act="find">${icon('search', 18)} Find an appointment with my reference</button>`);
  }
  function findSheet() {
    const p = profile();
    const s = SS.sheet(`<p class="muted small">Booked on another phone? Enter the reference code and the phone number you booked with.</p>
      <form class="col gap-m" id="ff" novalidate><div class="field"><label for="ff-r">Reference code</label><input class="input" id="ff-r" autocapitalize="characters" maxlength="8" placeholder="A1B2C3D4"></div>
      <div class="field"><label for="ff-p">Phone number</label><input class="input" id="ff-p" inputmode="tel" value="${esc(p.phone)}" placeholder="082 123 4567"></div>
      <button class="btn btn-primary btn-block">Find appointment</button></form>`, { title: 'Find an appointment' });
    s.el.querySelector('#ff').onsubmit = async (e) => {
      e.preventDefault();
      const r = s.el.querySelector('#ff-r').value.trim().toUpperCase(), ph = s.el.querySelector('#ff-p').value.trim();
      if (!r || !validPhone(ph)) return SS.toast('Enter the reference code and your phone number.', 'error');
      await SS.busy(e.target.querySelector('button'), async () => {
        try {
          const { data, error } = await sb.rpc('bb_customer_get_appointments', { p_phone: ph, p_refs: [r] });
          if (error) throw error;
          if (!data || !data.length) return SS.toast('No appointment found. Check the code and phone number.', 'error');
          addRef(r, ph); s.close(); await refreshPersonal(); SS.toast('Appointment found'); if (S.route === 'mine') renderMine();
        } catch (err) { SS.toast(SS.errMsg(err), 'error'); }
      });
    };
  }
  async function cancelAppt(a) {
    const ok = await SS.confirm({ title: 'Cancel appointment?', message: `${a.a_service} on ${SS.fmtWhen(a.a_start)} will be cancelled and the time will open up for others.`, confirmText: 'Yes, cancel', cancelText: 'Keep it', danger: true });
    if (!ok) return;
    try {
      const { error } = await sb.rpc('bb_customer_cancel', { p_phone: a._phone, p_reference: a.a_reference });
      if (error) throw error;
      SS.toast('Appointment cancelled'); await refreshPersonal(); if (S.route === 'mine') renderMine();
    } catch (e) { SS.toast(SS.errMsg(e), 'error'); }
  }
  function reschedule(a) {
    let slot = null;
    const s = SS.sheet(`<p class="muted small">Pick a new date and time for <b>${esc(a.a_service)}</b>.</p><div id="rc"></div><div id="rs"></div><button class="btn btn-primary btn-block" id="rok" disabled>Confirm new time</button>`, { title: 'Reschedule' });
    const rs = s.el.querySelector('#rs'), rok = s.el.querySelector('#rok');
    SS.calendar(s.el.querySelector('#rc'), {
      minKey: minKey(), maxKey: maxKey(), disabled: closedDay,
      onSelect: async (k) => {
        slot = null; rok.disabled = true; rs.innerHTML = SS.skeleton(1);
        try {
          const { data, error } = await sb.rpc('bb_customer_slots_for_appointment', { p_phone: a._phone, p_reference: a.a_reference, p_date: k });
          if (error) throw error;
          const list = (data || []).map((r) => r.slot_start);
          rs.innerHTML = list.length ? SS.slotGrid(list, null) : SS.empty({ icon: 'clock', title: 'No free times', text: 'Please pick another date.' });
        } catch (e) { rs.innerHTML = ''; SS.toast(SS.errMsg(e), 'error'); }
      }
    });
    rs.onclick = (e) => { const b = e.target.closest('.slot'); if (!b) return; slot = b.dataset.iso; rs.querySelectorAll('.slot').forEach((x) => x.classList.toggle('on', x === b)); rok.disabled = false; };
    rok.onclick = () => SS.busy(rok, async () => {
      try {
        const { error } = await sb.rpc('bb_customer_reschedule', { p_phone: a._phone, p_reference: a.a_reference, p_new_start: slot });
        if (error) throw error;
        s.close(); SS.toast('Appointment moved'); await refreshPersonal(); if (S.route === 'mine') renderMine();
      } catch (e) { SS.toast(SS.errMsg(e), 'error'); }
    });
  }

  /* ---------- Profile + About ---------- */
  const NOTE_ICON = { booked: 'check', cancelled: 'x', rescheduled: 'calendar', reminder: 'bell' };
  function profileView() {
    const p = profile();
    const reminders = upcomingList().filter((a) => new Date(a.a_start) - Date.now() < 864e5 && new Date(a.a_start) > Date.now())
      .map((a) => ({ n_type: 'reminder', n_message: `Reminder: ${a.a_service} ${SS.fmtIn(a.a_start)} (${SS.fmtTime(a.a_start)})`, n_created: new Date().toISOString(), live: true }));
    const items = reminders.concat(S.notifs);
    SS.view(`<h1>Profile</h1>
      <div class="card col gap-m" style="margin-top:14px"><div class="field"><label for="p-name">Your name</label><input class="input" id="p-name" value="${esc(p.name)}" autocomplete="name" placeholder="Your name"></div>
      <div class="field"><label for="p-phone">Phone number</label><input class="input" id="p-phone" value="${esc(p.phone)}" inputmode="tel" autocomplete="tel" placeholder="082 123 4567"></div>
      <button class="btn btn-primary" data-act="saveProfile">Save details</button><p class="muted small">Saved on this phone only, so booking is quicker next time.</p></div>
      <h2 class="sec">Notifications</h2><div class="card">${items.length ? items.map((n) => `<div class="notif${n.live || new Date(n.n_created) > S.seen ? ' new' : ''}"><div class="ic-wrap">${icon(NOTE_ICON[n.n_type] || 'bell', 20)}</div><div class="grow"><b>${esc(n.n_message)}</b><div class="muted tiny">${n.live ? 'Now' : esc(SS.fmtAgo(n.n_created))}</div></div></div>`).join('') : SS.empty({ icon: 'bell', title: 'No notifications yet', text: 'You will see updates about your bookings here.' })}</div>
      <button class="card tap row between" data-act="go" data-to="about"><span class="row gap">${icon('info', 22)} <b>About this app</b></span>${icon('chevron', 20)}</button>
      <button class="btn btn-danger btn-block" data-act="forget">${icon('trash', 18)} Remove my details from this phone</button>`);
    if (S.notifs.length) { S.seen = new Date(S.notifs[0].n_created).getTime(); LS.set('bb_seen', S.seen); setTimeout(paintDot, 1500); }
  }
  function about() { SS.view(`<div class="step-head"><button class="icon-btn" data-act="go" data-to="profile" aria-label="Back">${icon('back')}</button><h1>About</h1></div>${SS.aboutHTML()}`); }

  /* ---------- button actions ---------- */
  const ACT = {
    go: (a, e) => { if (e) e.preventDefault(); go(a.dataset.to, a.dataset.to === 'book' ? { keep: true } : {}); },
    start: () => { S.draft = newDraft(); S.done = null; go('book', { keep: true }); },
    again: () => { S.draft = newDraft(); S.done = null; renderBook(); },
    bookService: (a) => go('book', { service: a.dataset.id }),
    cat: (a) => { S.cat = a.dataset.c; services(); },
    retry: () => boot(),
    retryMine: () => mine(),
    tab: (a) => { S.tab = a.dataset.t; renderMine(); },
    find: findSheet,
    cancel: (a) => { const x = (S.appts || []).find((y) => y.a_reference === a.dataset.r); if (x) cancelAppt(x); },
    resched: (a) => { const x = (S.appts || []).find((y) => y.a_reference === a.dataset.r); if (x) reschedule(x); },
    'bk-cat': (a) => { S.draft.cat = a.dataset.c; renderBook(); },
    'bk-service': (a) => { S.draft.service = a.dataset.id; S.draft.dateKey = null; S.draft.slot = null; S.draft.step = 2; renderBook(); },
    'bk-back': () => { const d = S.draft; d.step = Math.max(1, d.step - 1); if (d.step === 3) { loadSlots(); } else renderBook(); },
    'bk-details': () => {
      const d = S.draft, okN = d.name.trim().length >= 2, okP = validPhone(d.phone);
      $('#f-name').classList.toggle('bad', !okN); $('#e-name').classList.toggle('hide', okN);
      $('#f-phone').classList.toggle('bad', !okP); $('#e-phone').classList.toggle('hide', okP);
      if (okN && okP) { d.step = 5; renderBook(); }
    },
    'bk-confirm': (btn) => SS.busy(btn, async () => {
      const d = S.draft;
      try {
        const { data, error } = await sb.rpc('bb_create_booking', { p_service_id: d.service, p_start: d.slot, p_name: d.name.trim(), p_phone: d.phone.trim(), p_note: d.note.trim() || null });
        if (error) throw error;
        const row = Array.isArray(data) ? data[0] : data;
        addRef(row.out_reference, d.phone.trim()); LS.set('bb_profile', { name: d.name.trim(), phone: d.phone.trim() });
        S.done = { ref: row.out_reference, service: svc(d.service).name, start: row.out_starts_at }; S.draft = null;
        renderDone(); refreshPersonal();
      } catch (e) {
        const m = SS.errMsg(e); SS.toast(m, 'error');
        if (/just taken|not available/i.test(m)) { d.slot = null; d.step = 3; loadSlots(); }
      }
    }),
    saveProfile: () => {
      const name = $('#p-name').value.trim(), phone = $('#p-phone').value.trim();
      if (name.length < 2 || !validPhone(phone)) return SS.toast('Please enter your name and a valid phone number.', 'error');
      LS.set('bb_profile', { name, phone }); SS.toast('Details saved');
    },
    forget: async () => {
      const ok = await SS.confirm({ title: 'Remove my details?', message: 'This removes your name, phone number and saved bookings from this phone. Your appointments are not cancelled.', confirmText: 'Remove', danger: true });
      if (!ok) return;
      ['bb_profile', 'bb_refs', 'bb_seen'].forEach(LS.del); S.appts = []; S.notifs = []; S.seen = 0; profileView(); paintDot(); SS.toast('Details removed');
    }
  };
  // slots on the booking screen
  document.addEventListener('click', (e) => {
    const b = e.target.closest('.slot'); if (!b || S.route !== 'book' || !S.draft || S.draft.step !== 3) return;
    S.draft.slot = b.dataset.iso; S.draft.step = 4; renderBook();
  });

  document.addEventListener('visibilitychange', () => { if (!document.hidden && st()) refreshPersonal(); });
  setInterval(() => { if (!document.hidden && st()) refreshPersonal(); }, 60000);
  boot();
})();
