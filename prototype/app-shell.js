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
  document.addEventListener('mz:enter', () => { syncAccountButton(); barText(true); pushAfterLogin(); });
  document.addEventListener('mz:logout', () => { syncAccountButton(); barText(false); forgetDevice(); const s = $('mzPushSheet'); if (s) s.remove(); });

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
