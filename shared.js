/* Spailã Soft — shared helpers used by both the customer app and the barber dashboard */
(function () {
  'use strict';
  const SS = (window.SS = { cfg: window.APP_CONFIG, tz: 'Africa/Johannesburg', settings: null, sb: null });

  /* ---------- Supabase ---------- */
  SS.client = function (persist) {
    SS.sb = supabase.createClient(SS.cfg.SUPABASE_URL, SS.cfg.SUPABASE_KEY, {
      auth: { persistSession: !!persist, autoRefreshToken: !!persist, detectSessionInUrl: false, storageKey: 'bb-auth-barber' }
    });
    return SS.sb;
  };
  SS.setSettings = function (s) { SS.settings = s; SS.tz = s.timezone || SS.tz; };
  SS.errMsg = function (e) {
    const m = (e && e.message) || '';
    if (/bb_no_double_booking|exclusion/i.test(m)) return 'That time was just taken. Please pick another time.';
    if (/fetch|network|load failed/i.test(m)) return 'Connection problem. Please check your internet and try again.';
    return m || 'Something went wrong. Please try again.';
  };

  /* ---------- text + icons ---------- */
  SS.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const P = {
    home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
    scissors: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4L8.1 15.9M14.5 14.5L20 20M8.1 8.1L12 12"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="3"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    check: '<path d="M5 12l5 5 9-10"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z"/>',
    chat: '<path d="M4 5h16v11H9l-5 4V5z"/>',
    bell: '<path d="M6 17v-6a6 6 0 0112 0v6l2 2H4l2-2z"/><path d="M10 21h4"/>',
    settings: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 018 0v4"/>',
    archive: '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v10h14V9M10 13h4"/>',
    restore: '<path d="M3 12a9 9 0 109-9 9 9 0 00-7 3L3 9"/><path d="M3 4v5h5"/>',
    play: '<path d="M7 4l13 8-13 8V4z"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    chevron: '<path d="M9 5l7 7-7 7"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.01"/>',
    pin: '<path d="M12 21s7-6 7-12a7 7 0 10-14 0c0 6 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/>',
    block: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>',
    moon: '<path d="M20 14A8 8 0 1110 4a7 7 0 0010 10z"/>',
    logout: '<path d="M10 4H5v16h5M15 8l5 4-5 4M20 12H9"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    refresh: '<path d="M20 11a8 8 0 10-2 6M20 4v7h-7"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3z"/>'
  };
  SS.icon = (n, size) => `<svg class="ic" width="${size || 22}" height="${size || 22}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || ''}</svg>`;

  /* ---------- dates & times (always in the barber's time zone) ---------- */
  SS.dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  SS.dayName = (i) => SS.dayNames[i];
  SS.dayKey = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: SS.tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(d));
  SS.todayKey = () => SS.dayKey(new Date());
  SS.addDays = (key, n) => { const d = new Date(key + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  SS.weekdayOf = (key) => new Date(key + 'T00:00:00Z').getUTCDay();
  SS.addMonthKey = (key, n) => { const d = new Date(key + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n, 1); return d.toISOString().slice(0, 10); };
  function offsetMs(d) {
    const p = {};
    new Intl.DateTimeFormat('en-US', { timeZone: SS.tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
      .formatToParts(d).forEach((x) => { p[x.type] = x.value; });
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(d.getTime() / 1000) * 1000;
  }
  // 'YYYY-MM-DD' + 'HH:MM' (barber's local time) -> real moment in time
  SS.zonedToUtc = (key, hm) => {
    const [y, m, d] = key.split('-').map(Number), [hh, mm] = hm.split(':').map(Number);
    const guess = Date.UTC(y, m - 1, d, hh, mm);
    let t = guess - offsetMs(new Date(guess));
    t = guess - offsetMs(new Date(t));
    return new Date(t);
  };
  SS.dayRange = (key) => [SS.zonedToUtc(key, '00:00').toISOString(), SS.zonedToUtc(SS.addDays(key, 1), '00:00').toISOString()];
  SS.fmtTime = (iso) => new Intl.DateTimeFormat('en-GB', { timeZone: SS.tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso));
  SS.fmtDateKey = (key, o) => new Intl.DateTimeFormat('en-GB', Object.assign({ timeZone: 'UTC' }, o)).format(new Date(key + 'T12:00:00Z'));
  SS.fmtDay = (iso, o) => SS.fmtDateKey(SS.dayKey(iso), o);
  SS.fmtWhen = (iso) => SS.fmtDay(iso, { weekday: 'short', day: 'numeric', month: 'short' }) + ' · ' + SS.fmtTime(iso);
  SS.hm = (t) => String(t || '').slice(0, 5);
  SS.fmtMoney = (n) => { n = Number(n); return 'R' + (Number.isInteger(n) ? n : n.toFixed(2)); };
  SS.fmtDur = (m) => (m >= 60 ? Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : '') : m + ' min');
  SS.fmtAgo = (iso) => {
    const m = Math.round((Date.now() - new Date(iso)) / 60000);
    if (m < 1) return 'Just now';
    if (m < 60) return m + ' min ago';
    if (m < 1440) return Math.round(m / 60) + ' h ago';
    return SS.fmtDay(iso, { day: 'numeric', month: 'short' });
  };
  SS.fmtIn = (iso) => {
    const m = Math.round((new Date(iso) - Date.now()) / 60000);
    if (m <= 0) return 'now';
    if (m < 60) return 'in ' + m + ' min';
    if (m < 1440) return 'in ' + Math.round(m / 60) + ' h';
    return 'in ' + Math.round(m / 1440) + ' days';
  };
  SS.timeOptions = (sel, o) => {
    o = Object.assign({ step: 15, from: 0, to: 1425, blank: null }, o);
    const vals = [];
    for (let t = o.from; t <= o.to; t += o.step) vals.push(String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'));
    if (sel && !vals.includes(sel)) { vals.push(sel); vals.sort(); }
    return (o.blank !== null ? `<option value="">${SS.esc(o.blank)}</option>` : '') + vals.map((v) => `<option value="${v}"${v === sel ? ' selected' : ''}>${v}</option>`).join('');
  };

  /* ---------- small UI pieces ---------- */
  SS.pill = (status, o) => {
    o = o || {};
    const map = { upcoming: ['pill-upcoming', o.customer ? 'Confirmed' : 'Upcoming'], in_progress: ['pill-progress', 'In progress'], completed: ['pill-done', 'Completed'], cancelled: ['pill-cancel', 'Cancelled'] };
    const m = map[status] || ['', status];
    return `<span class="pill ${m[0]}">${m[1]}</span>${o.archived ? '<span class="pill pill-arch">Archived</span>' : ''}`;
  };
  SS.skeleton = (n) => '<div>' + '<div class="skel"></div>'.repeat(n || 3) + '</div>';
  SS.empty = (o) => `<div class="empty"><div class="bubble">${SS.icon(o.icon || 'info', 34)}</div><h3>${SS.esc(o.title)}</h3><p class="muted">${SS.esc(o.text || '')}</p>${o.action || ''}</div>`;
  SS.errorState = (msg, act) => SS.empty({ icon: 'info', title: 'Could not load', text: msg, action: `<button class="btn btn-primary" data-act="${act || 'retry'}">${SS.icon('refresh', 18)} Try again</button>` });
  SS.view = (html) => {
    const v = document.getElementById('view');
    v.innerHTML = html;
    v.classList.remove('view'); void v.offsetWidth; v.classList.add('view');
    window.scrollTo(0, 0);
    return v;
  };
  SS.hideBoot = () => { const b = document.getElementById('boot'); if (b) { b.classList.add('out'); setTimeout(() => b.remove(), 450); } };
  SS.bootError = (msg, retry) => {
    const b = document.getElementById('boot'); if (!b) return;
    b.innerHTML = `<div class="logo">${SS.icon('scissors', 40)}</div><h1>Oops</h1><p>${SS.esc(msg)}</p><button class="btn btn-secondary" id="bootRetry">Try again</button>`;
    document.getElementById('bootRetry').onclick = retry;
  };
  SS.busy = async (btn, fn) => {
    const old = btn.innerHTML; btn.disabled = true; btn.classList.add('loading'); btn.innerHTML = '<span class="spinner"></span>';
    try { return await fn(); } finally { btn.disabled = false; btn.classList.remove('loading'); btn.innerHTML = old; }
  };
  SS.toast = (msg, type) => {
    let box = document.getElementById('toasts');
    if (!box) { box = document.createElement('div'); box.id = 'toasts'; box.setAttribute('role', 'status'); document.body.appendChild(box); }
    const t = document.createElement('div');
    t.className = 'toast ' + (type || '');
    t.innerHTML = SS.icon(type === 'error' ? 'info' : 'check', 20) + '<span>' + SS.esc(msg) + '</span>';
    box.appendChild(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 320); }, type === 'error' ? 4800 : 2600);
  };
  SS.sheet = (html, o) => {
    o = o || {};
    const ov = document.createElement('div');
    ov.className = 'overlay' + (o.center ? ' center' : '');
    ov.innerHTML = `<div class="${o.center ? 'dialog' : 'sheet'}" role="dialog" aria-modal="true">${o.title ? `<div class="sheet-head"><h2>${SS.esc(o.title)}</h2><button class="icon-btn" data-close aria-label="Close">${SS.icon('x')}</button></div>` : ''}<div class="sheet-body">${html}</div></div>`;
    document.body.appendChild(ov); document.body.classList.add('noscroll');
    let closed = false;
    const api = {
      el: ov.querySelector('.sheet-body'), root: ov,
      close() {
        if (closed) return; closed = true; ov.classList.add('out');
        setTimeout(() => { ov.remove(); if (!document.querySelector('.overlay')) document.body.classList.remove('noscroll'); }, 180);
        if (o.onClose) o.onClose();
      }
    };
    ov.addEventListener('click', (e) => { if (e.target === ov || e.target.closest('[data-close]')) api.close(); });
    return api;
  };
  SS.confirm = (o) => new Promise((res) => {
    let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
    const s = SS.sheet(`<p class="muted">${SS.esc(o.message)}</p><div class="row gap"><button class="btn btn-secondary" data-no>${SS.esc(o.cancelText || 'Cancel')}</button><button class="btn ${o.danger ? 'btn-dark' : 'btn-primary'}" data-yes>${SS.esc(o.confirmText || 'Confirm')}</button></div>`, { title: o.title, center: true, onClose: () => fin(false) });
    s.el.querySelector('[data-yes]').onclick = () => { fin(true); s.close(); };
    s.el.querySelector('[data-no]').onclick = () => s.close();
  });

  /* ---------- calendar ---------- */
  SS.calendar = (host, o) => {
    let selected = o.selected || null;
    let view = (selected || o.minKey || SS.todayKey()).slice(0, 7);
    const disabled = o.disabled || (() => false);
    const shift = (ym, n) => SS.addMonthKey(ym + '-01', n).slice(0, 7);
    function render() {
      const first = view + '-01', startDow = SS.weekdayOf(first);
      const [y, m] = view.split('-').map(Number), days = new Date(Date.UTC(y, m, 0)).getUTCDate();
      const prevOk = !o.minKey || shift(view, -1) >= o.minKey.slice(0, 7);
      const nextOk = !o.maxKey || shift(view, 1) <= o.maxKey.slice(0, 7);
      let cells = '<span></span>'.repeat(startDow);
      for (let d = 1; d <= days; d++) {
        const key = view + '-' + String(d).padStart(2, '0');
        const off = (o.minKey && key < o.minKey) || (o.maxKey && key > o.maxKey) || disabled(key);
        cells += `<button type="button" class="cal-day${key === selected ? ' sel' : ''}${key === SS.todayKey() ? ' today' : ''}" data-key="${key}" ${off ? 'disabled' : ''}>${d}</button>`;
      }
      host.innerHTML = `<div class="cal"><div class="cal-head"><button type="button" class="icon-btn" data-nav="-1" ${prevOk ? '' : 'disabled'} aria-label="Previous month">${SS.icon('back')}</button><strong>${SS.fmtDateKey(first, { month: 'long', year: 'numeric' })}</strong><button type="button" class="icon-btn" data-nav="1" ${nextOk ? '' : 'disabled'} aria-label="Next month">${SS.icon('chevron')}</button></div><div class="cal-dow">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((x) => `<span>${x}</span>`).join('')}</div><div class="cal-grid">${cells}</div></div>`;
    }
    host.onclick = (e) => {
      const n = e.target.closest('[data-nav]');
      if (n) { view = shift(view, +n.dataset.nav); render(); return; }
      const b = e.target.closest('.cal-day');
      if (b && !b.disabled) { selected = b.dataset.key; render(); if (o.onSelect) o.onSelect(selected); }
    };
    render();
    return { get selected() { return selected; } };
  };
  SS.pickDate = (o) => new Promise((res) => {
    let picked = null;
    const s = SS.sheet('<div id="pd"></div>', { title: o.title || 'Pick a date', onClose: () => res(picked) });
    SS.calendar(s.el.querySelector('#pd'), Object.assign({}, o, { onSelect: (k) => { picked = k; s.close(); } }));
  });
  SS.slotGrid = (list, selectedIso) => {
    const groups = [['Morning', []], ['Afternoon', []], ['Evening', []]];
    list.forEach((iso) => { const h = +SS.fmtTime(iso).slice(0, 2); groups[h < 12 ? 0 : h < 17 ? 1 : 2][1].push(iso); });
    return groups.filter((g) => g[1].length).map((g) => `<div class="slot-label">${g[0]}</div><div class="slot-grid">${g[1].map((iso) => `<button type="button" class="slot${iso === selectedIso ? ' on' : ''}" data-iso="${iso}">${SS.fmtTime(iso)}</button>`).join('')}</div>`).join('');
  };

  /* ---------- About (same text in both apps) ---------- */
  SS.aboutHTML = () => {
    const s = SS.settings || {}, name = (s.business_name || 'Barber') + ' Booking';
    return `<div class="card about"><div class="row gap"><div class="logo">${SS.icon('scissors', 22)}</div><div><h2>${SS.esc(name)}</h2><div class="muted small">Version ${SS.esc(s.app_version || '1.0.0')}</div></div></div>
      <p style="margin-top:14px"><b>Created by Spailã Soft.</b></p>
      <p class="muted" style="margin-top:6px">The application is an independent software product developed by Spailã Soft to make barber appointments easier, faster and more organized.</p>
      <dl><dt>Application</dt><dd>${SS.esc(name)}</dd><dt>What it does</dt><dd>Lets customers book a haircut in seconds, and helps the barber manage his schedule, services and appointments.</dd><dt>Creator</dt><dd>Spailã Soft</dd><dt>Version</dt><dd>${SS.esc(s.app_version || '1.0.0')}</dd><dt>Copyright</dt><dd>© ${new Date().getFullYear()} Spailã Soft. All rights reserved.</dd></dl></div>`;
  };

  // hide images that fail to load (old image paths, no internet, ...)
  document.addEventListener('error', (e) => { if (e.target && e.target.tagName === 'IMG') e.target.classList.add('broken'); }, true);
})();
