// MizigoHub app shell helpers.
// The iPhone and Android apps (the Capacitor project in /app) load this same website, so one site deploy updates
// the website and both apps at once. This file adds what only makes sense on a phone:
//   - Account screen with "Delete my account" (website and apps), and a link to the privacy policy
//   - push alerts offer (asks once, never required), Face ID or fingerprint unlock, native share sheet,
//     native location, and status bar and splash screen handling
// Outside the apps, only the Account screen is used. Native parts run only when window.Capacitor is a native platform.
(function () {
  'use strict';
  const C = window.Capacitor;
  const native = !!(C && C.isNativePlatform && C.isNativePlatform());
  const P = (native && C.Plugins) || {};
  const platform = native && C.getPlatform ? C.getPlatform() : 'web';
  const inApp = document.documentElement.classList.contains('in-app');
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} } };
  const real = () => !!(window.mzApp && window.mzApp.real() && !window.mzApp.owner());
  const say = (m) => (typeof window.toast === 'function' ? window.toast(m) : alert(m));
  async function post(path, body) {
    let r, d = {};
    try { r = await fetch(path, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) }); }
    catch (e) { throw new Error('We couldn’t reach MizigoHub. Check your connection and try again.'); }
    try { d = await r.json(); } catch (e) {}
    if (!r.ok) { const x = new Error(d.error || 'Something went wrong. Please try again.'); x.code = d.code; x.field = d.field; throw x; }
    return d;
  }

  // ---------- home screen inside the app ----------
  if (inApp) {
    const hero = document.querySelector('#landing .lp-hero');
    if (hero && !hero.querySelector('.mz-applinks')) {
      const p = document.createElement('p');
      p.className = 'mz-applinks';
      p.innerHTML = '<a href="/privacy">Privacy policy</a> · <a href="mailto:info@mizigohub.africa">Help: info@mizigohub.africa</a>';
      hero.appendChild(p);
    }
  }

  // ---------- Account screen and account deletion ----------
  function syncAccountButton() {
    const b = $('acctBtn');
    if (b) b.classList.toggle('hidden', !real());
  }
  async function openAccount() {
    window.modal('<div class="mz-acct stack-m"><div class="row between"><h2>Your account</h2><button type="button" class="btn ghost sm" data-act="close">✕</button></div><p class="small mute">Loading…</p></div>');
    let u = null;
    try { const r = await fetch('/api/me', { credentials: 'same-origin' }); u = (await r.json()).user; } catch (e) {}
    const box = document.querySelector('#modalBox .mz-acct');
    if (!box) return;
    if (!u) { box.innerHTML = '<div class="row between"><h2>Your account</h2><button type="button" class="btn ghost sm" data-act="close">✕</button></div><p class="note bad">Please log in again.</p>'; return; }
    const lock = native && P.NativeBiometric ? '<label style="display:flex;gap:10px;align-items:center;font-weight:600"><input type="checkbox" id="mzFaceLock" style="width:22px;min-height:22px"' + (store.get('mzFaceLock') === '1' ? ' checked' : '') + '> Unlock the app with Face ID or fingerprint</label>' : '';
    const alerts = native && P.PushNotifications ? '<button type="button" class="btn ghost sm" data-mz="alerts" style="justify-self:start">Alert settings</button>' : '';
    box.innerHTML = '<div class="row between"><h2>Your account</h2><button type="button" class="btn ghost sm" data-act="close">✕</button></div>' +
      '<dl><dt>Name</dt><dd>' + esc(u.name) + '</dd><dt>Log in with</dt><dd>' + esc(u.email || u.phone) + '</dd>' +
      (u.company ? '<dt>Company</dt><dd>' + esc(u.company.name) + '</dd>' : '') + '</dl>' + lock + alerts +
      '<p class="small"><a href="/privacy">Privacy policy</a>: what we keep and why.</p>' +
      '<section class="card stack-s" style="border-color:#F3C5C5"><h3>Delete my account</h3><p class="small mute">This deletes your account, your logins, your phones registered for alerts and your place in your company. It can’t be undone.' +
      (u.company && u.company.role === 'ADMIN' ? ' If you are the last person in ' + esc(u.company.name) + ', the company is deleted too.' : '') + '</p>' +
      '<button type="button" class="btn ghost sm" data-mz="delstart" style="justify-self:start;color:#B91C1C">Delete my account…</button>' +
      '<form id="mzDelForm" class="stack-s hidden" novalidate><div class="field"><label for="mzDelPw">Type your password to confirm</label><input id="mzDelPw" type="password" autocomplete="current-password"></div>' +
      '<p id="mzDelErr" class="note bad hidden" role="alert"></p><div class="row"><button type="submit" class="btn danger sm">Delete my account for good</button><button type="button" class="btn ghost sm" data-act="close">Cancel</button></div></form></section>';
    const fl = $('mzFaceLock');
    if (fl) fl.addEventListener('change', async () => {
      if (fl.checked) {
        const ok = await biometricCheck('Turn on Face ID unlock for MizigoHub');
        if (!ok) { fl.checked = false; return; }
      }
      store.set('mzFaceLock', fl.checked ? '1' : null);
      say(fl.checked ? 'MizigoHub will ask for Face ID or fingerprint when you open it.' : 'Face ID unlock is off.');
    });
    $('mzDelForm').addEventListener('submit', deleteAccount);
  }
  async function deleteAccount(e) {
    e.preventDefault();
    const err = $('mzDelErr'), pw = $('mzDelPw').value, btn = e.target.querySelector('button[type="submit"]');
    if (!pw) { err.textContent = 'Type your password to confirm.'; err.classList.remove('hidden'); return; }
    btn.disabled = true; err.classList.add('hidden');
    try {
      await post('/api/account/delete', { password: pw });
    } catch (x) {
      err.textContent = x.message; err.classList.remove('hidden'); btn.disabled = false; return;
    }
    // Remove what this phone or browser kept for the account, then start again at the home screen.
    if (window.mzApp && window.mzApp.storeKey) store.set(window.mzApp.storeKey, null);
    store.set('mzFaceLock', null); store.set('mzPushAsked', null);
    stopWatch(); loc.trip = null; remindOff(true).catch(() => {});
    const box = document.querySelector('#modalBox .mz-acct');
    if (box) box.innerHTML = '<h2>Your account is deleted</h2><p>Thank you for using MizigoHub. You can make a new account at any time.</p><button type="button" class="btn pri" data-mz="restart">OK</button>';
  }

  // ---------- Face ID or fingerprint unlock (apps only) ----------
  async function biometricCheck(reason) {
    if (!P.NativeBiometric) return false;
    try {
      const a = await P.NativeBiometric.isAvailable();
      if (!a || !a.isAvailable) { say('Face ID or fingerprint isn’t set up on this phone.'); return false; }
      await P.NativeBiometric.verifyIdentity({ reason, title: 'MizigoHub', subtitle: reason, negativeButtonText: 'Cancel' });
      return true;
    } catch (e) { return false; }
  }
  let locked = false;
  async function lockIfNeeded() {
    if (!native || locked || store.get('mzFaceLock') !== '1' || !real()) return;
    locked = true;
    let el = $('mzLock');
    if (!el) {
      el = document.createElement('div'); el.id = 'mzLock'; el.className = 'mz-lock';
      el.innerHTML = '<h2>MizigoHub is locked</h2><p>Use Face ID or your fingerprint to open it.</p><button type="button" class="btn pri" data-mz="unlock">Unlock</button><button type="button" class="btn lp-out sm" data-mz="lockout">Log out instead</button>';
      document.body.appendChild(el);
    }
    el.hidden = false;
    unlock();
  }
  async function unlock() {
    if (await biometricCheck('Unlock MizigoHub')) { locked = false; const el = $('mzLock'); if (el) el.hidden = true; }
  }

  // ---------- push alerts (apps only; asked once, after logging in, never required) ----------
  let pushReady = false;
  function setUpPush() {
    if (!native || !P.PushNotifications || pushReady) return;
    pushReady = true;
    P.PushNotifications.addListener('registration', (t) => {
      store.set('mzPushToken', t.value);
      post('/api/device', { token: t.value, platform }).catch(() => {});
    });
    P.PushNotifications.addListener('pushNotificationActionPerformed', (a) => {
      const tab = a && a.notification && a.notification.data && a.notification.data.tab;
      if (tab && typeof window.go === 'function') window.go(tab);
    });
  }
  async function pushAfterLogin() {
    if (!native || !P.PushNotifications || !real()) return;
    setUpPush();
    let st = {};
    try { st = await P.PushNotifications.checkPermissions(); } catch (e) {}
    if (st.receive === 'granted') return P.PushNotifications.register();
    if (st.receive === 'denied' || store.get('mzPushAsked')) return;
    offerAlerts();
  }
  function offerAlerts() {
    if ($('mzPushSheet')) return;
    const el = document.createElement('div'); el.id = 'mzPushSheet'; el.className = 'mz-sheet'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Alerts');
    el.innerHTML = '<p><b>Get alerts on this phone?</b></p><p>We tell you about new loads near your trucks, bids, trip updates and payments. You can turn them off at any time in your phone’s Settings.</p><div class="row"><button type="button" class="btn pri sm" data-mz="pushyes">Turn on alerts</button><button type="button" class="btn lp-out sm" data-mz="pushno">Not now</button></div>';
    document.body.appendChild(el);
  }
  async function pushYes() {
    store.set('mzPushAsked', '1');
    const el = $('mzPushSheet'); if (el) el.remove();
    try {
      const r = await P.PushNotifications.requestPermissions();
      if (r.receive === 'granted') { await P.PushNotifications.register(); say('Alerts are on.'); }
      else say('Alerts are off. You can turn them on later in your phone’s Settings.');
    } catch (e) { say('We couldn’t turn on alerts on this phone.'); }
  }
  async function forgetDevice() {
    const t = store.get('mzPushToken');
    if (t) { try { await post('/api/device/remove', { token: t }); } catch (e) {} }
  }

  // ---------- live location during a trip (company drivers) ----------
  // While a trip is open, the driver's phone sends where the truck is to their company, about every 30 seconds
  // when moving. Only the latest point is kept, and it is deleted when the trip ends. Nothing is sent outside a trip.
  const loc = { trip: null, watch: null, timer: null, last: null, sentAt: 0, sentPos: null, err: '' };
  const fmtTime = (ms) => new Date(ms).toLocaleTimeString('en-KE', { hour: '2-digit', minute: '2-digit' });
  function metres(a, b) { const r = Math.PI / 180, x = (b.lng - a.lng) * r * Math.cos((a.lat + b.lat) * r / 2), y = (b.lat - a.lat) * r; return Math.sqrt(x * x + y * y) * 6371000; }
  function paintLoc() {
    const t = window.mzApp && window.mzApp.trip ? window.mzApp.trip() : null;
    document.querySelectorAll('.mz-loc').forEach((el) => {
      let h;
      if (!real() || !window.mzApp || window.mzApp.role() !== 'DRIVER') h = '<p class="xs mute" style="margin:0">\uD83D\uDCCD In the MizigoHub app, a company driver\u2019s location is shared with their company while a trip is open.</p>';
      else if (loc.err) h = '<p class="note warn small" style="margin:0">' + esc(loc.err) + '</p>';
      else if (loc.trip) h = '<p class="note ok small" style="margin:0">\uD83D\uDCCD Your location is shared with ' + esc((t && t.company) || 'your company') + ' until this trip ends.' + (loc.sentAt ? ' Last sent ' + fmtTime(loc.sentAt) + '.' : ' Finding your position\u2026') + (native ? ' Keep MizigoHub open on the screen while you drive.' : '') + '</p>';
      else h = '';
      el.innerHTML = h;
    });
  }
  async function sendLoc(force) {
    const p = loc.last; if (!p || !loc.trip) return;
    const now = Date.now();
    if (!force && loc.sentPos && now - loc.sentAt < 30000 && metres(loc.sentPos, p) < 300) return;
    loc.sentAt = now; loc.sentPos = p;
    try { await post('/api/location', { trip: loc.trip, lat: p.lat, lng: p.lng, acc: p.acc, speed: p.speed, heading: p.heading }); loc.err = ''; }
    catch (e) { loc.err = 'Your location couldn\u2019t be sent: ' + e.message; loc.sentAt = 0; }
    paintLoc();
  }
  function gotPos(c) {
    if (!c) return;
    loc.last = { lat: c.latitude, lng: c.longitude, acc: c.accuracy, speed: c.speed, heading: c.heading };
    loc.err = ''; sendLoc(false);
  }
  function locFailed(e) {
    const denied = e && (e.code === 1 || /denied|permission/i.test(String(e.message || e)));
    loc.err = denied ? (native ? 'Location is off for MizigoHub. Turn it on in Settings, then MizigoHub, then Location, so your company can follow this trip.' : 'Location is blocked in this browser. Allow it for this site so your company can follow this trip.') : 'We can\u2019t find your position right now. We\u2019ll keep trying.';
    paintLoc();
  }
  async function startLoc(trip) {
    stopWatch();
    loc.trip = trip; loc.sentAt = 0; loc.sentPos = null; loc.err = '';
    try {
      if (native && P.Geolocation && P.Geolocation.watchPosition) {
        loc.watch = { native: await P.Geolocation.watchPosition({ enableHighAccuracy: true, timeout: 20000, maximumAge: 10000 }, (pos, err) => (err ? locFailed(err) : gotPos(pos && pos.coords))) };
      } else if (navigator.geolocation) {
        loc.watch = { web: navigator.geolocation.watchPosition((pos) => gotPos(pos.coords), locFailed, { enableHighAccuracy: true, timeout: 20000, maximumAge: 10000 }) };
      }
    } catch (e) { locFailed(e); }
    loc.timer = setInterval(() => sendLoc(true), 120000); // a fresh "last seen" while parked
    paintLoc();
  }
  function stopWatch() {
    if (loc.watch && loc.watch.native != null && P.Geolocation) { try { P.Geolocation.clearWatch({ id: loc.watch.native }); } catch (e) {} }
    if (loc.watch && loc.watch.web != null) navigator.geolocation.clearWatch(loc.watch.web);
    if (loc.timer) clearInterval(loc.timer);
    loc.watch = null; loc.timer = null;
  }
  function stopLoc() {
    const was = loc.trip;
    stopWatch(); loc.trip = null; loc.last = null; loc.sentAt = 0; loc.err = '';
    if (was) post('/api/location/stop', {}).catch(() => {});
  }
  function syncLoc() {
    const t = real() && window.mzApp && window.mzApp.role() === 'DRIVER' && window.mzApp.trip ? window.mzApp.trip() : null;
    if (!t) { if (loc.trip) stopLoc(); }
    else if (loc.trip !== t.pass) startLoc(t.pass);
    paintLoc();
  }

  // ---------- the company sees where its drivers are ----------
  let liveTimer = null;
  const mapsLink = (lat, lng) => (/iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent) ? 'https://maps.apple.com/?q=' + lat + ',' + lng : 'https://www.google.com/maps/search/?api=1&query=' + lat + ',' + lng);
  async function paintLive() {
    const box = $('mzLive');
    if (!box) { if (liveTimer) { clearInterval(liveTimer); liveTimer = null; } return; }
    if (!real() || !window.mzApp || window.mzApp.role() !== 'FLEET') { box.innerHTML = ''; return; }
    let d;
    try { const r = await fetch('/api/locations', { credentials: 'same-origin' }); d = await r.json(); if (!r.ok) throw new Error(d.error || ''); }
    catch (e) { box.innerHTML = ''; return; }
    const ago = (s) => { const m = Math.round((d.now - s) / 60); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : fmtTime(s * 1000); };
    box.innerHTML = '<section class="card stack-s"><div class="row between"><h3>Drivers on a trip</h3><span class="xs mute">Updates every minute</span></div>' +
      (d.drivers.length ? '<div class="list">' + d.drivers.map((x) => '<div class="item"><div class="main"><b>' + esc(x.name) + '</b><span class="small mute">Gate pass ' + esc(x.trip) + ' \u00b7 ' + (x.stale ? 'last seen ' : 'updated ') + ago(x.at) + (x.speed != null && !x.stale ? ' \u00b7 ' + Math.round(x.speed * 3.6) + ' km/h' : '') + '</span>' + (x.stale ? '<span class="xs">No update for a while: the phone may be off, out of signal, or MizigoHub is closed.</span>' : '') + '</div><div class="side"><a class="btn ghost sm" href="' + mapsLink(x.lat, x.lng) + '" target="_blank" rel="noopener">Open in Maps</a></div></div>').join('') + '</div>'
        : '<p class="small mute">No driver is sharing a location right now. Drivers share it from the MizigoHub app while a trip is open.</p>') + '</section>';
    if (!liveTimer) liveTimer = setInterval(paintLive, 60000);
  }

  // ---------- reminders on the phone before papers run out (apps only) ----------
  const LN = P.LocalNotifications;
  function remindIds() { try { return JSON.parse(store.get('mzRemindIds') || '[]'); } catch (e) { return []; } }
  function hashId(s) { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h) % 2000000000 + 1; }
  async function scheduleReminders() {
    if (!LN || store.get('mzRemind') !== '1') return 0;
    const old = remindIds();
    if (old.length) { try { await LN.cancel({ notifications: old.map((id) => ({ id })) }); } catch (e) {} }
    const papers = (window.mzApp && window.mzApp.papers ? window.mzApp.papers() : []) || [], out = [], now = Date.now();
    papers.forEach((p) => [30, 7, 1].forEach((n) => {
      const at = new Date(p.date + 'T09:00:00'); at.setDate(at.getDate() - n);
      if (at.getTime() > now + 60000) out.push({ id: hashId(p.key + ':' + n), title: p.what + (n === 1 ? ' ends tomorrow' : ' ends in ' + n + ' days'), body: p.who + ': renew it before ' + new Date(p.date + 'T00:00:00').toLocaleDateString('en-KE', { day: 'numeric', month: 'short' }) + ' so the truck isn\u2019t blocked.', schedule: { at, allowWhileIdle: true }, extra: { tab: window.mzApp.role() === 'DRIVER' ? 'driver' : 'mytruck' } });
    }));
    if (out.length) await LN.schedule({ notifications: out.slice(0, 60) });
    store.set('mzRemindIds', JSON.stringify(out.slice(0, 60).map((x) => x.id)));
    return out.length;
  }
  async function remindOn() {
    try {
      const pr = await LN.requestPermissions();
      if (pr.display !== 'granted') return say('Reminders are off. You can allow notifications for MizigoHub in your phone\u2019s Settings.');
      store.set('mzRemind', '1');
      const n = await scheduleReminders();
      say(n ? 'Reminders set: 30, 7 and 1 day before each paper ends.' : 'Reminders are on. None are due yet.');
    } catch (e) { say('We couldn\u2019t set reminders on this phone.'); }
    paintRemind();
  }
  async function remindOff(quiet) {
    store.set('mzRemind', null);
    const old = remindIds(); if (old.length && LN) { try { await LN.cancel({ notifications: old.map((id) => ({ id })) }); } catch (e) {} }
    store.set('mzRemindIds', null); paintRemind(); if (!quiet) say('Reminders are off on this phone.');
  }
  function paintRemind() {
    document.querySelectorAll('.mz-remind').forEach((el) => {
      if (!native || !LN) { el.innerHTML = ''; return; }
      el.innerHTML = store.get('mzRemind') === '1'
        ? '<div class="row between"><span class="xs">\u23F0 Reminders on: 30, 7 and 1 day before each paper ends.</span><button type="button" class="btn ghost sm" data-mz="remindoff">Turn off</button></div>'
        : '<button type="button" class="btn ghost sm" data-mz="remindon">Remind me on this phone before papers end</button>';
    });
  }
  if (LN) { try { LN.addListener('localNotificationActionPerformed', (a) => { const tab = a && a.notification && a.notification.extra && a.notification.extra.tab; if (tab && typeof window.go === 'function') window.go(tab); }); } catch (e) {} }
  document.addEventListener('mz:render', () => { syncLoc(); paintLive(); paintRemind(); });

  // ---------- native location (apps only): the page's "use my location" asks the phone directly ----------
  if (native && P.Geolocation && navigator.geolocation) {
    const geo = P.Geolocation;
    const asPos = (p) => ({ coords: p.coords, timestamp: p.timestamp || Date.now() });
    navigator.geolocation.getCurrentPosition = function (ok, fail, opts) {
      geo.getCurrentPosition({ enableHighAccuracy: !!(opts && opts.enableHighAccuracy), timeout: (opts && opts.timeout) || 15000 })
        .then((p) => ok(asPos(p)))
        .catch((e) => { if (fail) fail({ code: /denied|permission/i.test(String(e && e.message)) ? 1 : 2, message: String(e && e.message || e) }); });
    };
  }

  // ---------- clicks ----------
  document.addEventListener('click', async (e) => {
    const el = e.target.closest('[data-mz]'); if (!el) return;
    const a = el.dataset.mz;
    if (a === 'account') return openAccount();
    if (a === 'delstart') { el.classList.add('hidden'); $('mzDelForm').classList.remove('hidden'); return $('mzDelPw').focus(); }
    if (a === 'restart') { if (typeof window.closeModal === 'function') window.closeModal(); return location.replace('/'); }
    if (a === 'pushyes') return pushYes();
    if (a === 'pushno') { store.set('mzPushAsked', '1'); const s = $('mzPushSheet'); if (s) s.remove(); return; }
    if (a === 'alerts') { store.set('mzPushAsked', null); if (typeof window.closeModal === 'function') window.closeModal(); return pushAfterLogin().then(() => say('To turn alerts off, open your phone’s Settings, then MizigoHub, then Notifications.')); }
    if (a === 'remindon') return remindOn();
    if (a === 'remindoff') return remindOff(false);
    if (a === 'unlock') return unlock();
    if (a === 'lockout') { locked = false; const l = $('mzLock'); if (l) l.hidden = true; store.set('mzFaceLock', null); if (typeof window.logout === 'function') window.logout(); return; }
    if (a === 'share') {
      const d = { title: el.dataset.title, text: el.dataset.text, url: el.dataset.url, dialogTitle: el.dataset.title };
      try { if (P.Share) await P.Share.share(d); else if (navigator.share) await navigator.share(d); } catch (x) {}
    }
  });

  // ---------- log in and log out ----------
  // Status bar text: light on the dark home screen, dark on the light app screens.
  const barText = (darkText) => { if (P.StatusBar) { try { P.StatusBar.setStyle({ style: darkText ? 'LIGHT' : 'DARK' }); } catch (e) {} } };
  document.addEventListener('mz:enter', () => { syncAccountButton(); barText(true); pushAfterLogin(); syncLoc(); paintLive(); scheduleReminders().catch(() => {}); });
  document.addEventListener('mz:logout', () => { syncAccountButton(); barText(false); forgetDevice(); stopLoc(); remindOff(true).catch(() => {}); const s = $('mzPushSheet'); if (s) s.remove(); });

  // ---------- app start ----------
  syncAccountButton();
  if (native) {
    barText(!$('app').classList.contains('hidden'));
    if (P.SplashScreen) { try { P.SplashScreen.hide(); } catch (e) {} }
    let awayAt = 0; // lock again only after a minute away, so sharing to WhatsApp and coming back doesn't ask each time
    if (P.App) P.App.addListener('appStateChange', (s) => { if (!s.isActive) awayAt = Date.now(); else if (awayAt && Date.now() - awayAt > 60000) lockIfNeeded(); });
    if (real()) lockIfNeeded(); // a saved login opens behind the lock screen
    if (!$('app').classList.contains('hidden')) pushAfterLogin();
  }
})();
