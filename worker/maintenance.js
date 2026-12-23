// Maintenance mode. While "MAINTENANCE" is "on" in wrangler.jsonc, every visitor gets this page (HTTP 503),
// and /api/* (sign-in, sign-up, the chat assistant and everything else) answers 503 and does nothing.
// Nothing is deleted: the database, pages and settings stay as they are.
// To bring the full site back, set "MAINTENANCE" to "off" in wrangler.jsonc (or revert the commit that turned it on).

// Small files the maintenance page itself uses (icons) are still served, and so are robots.txt and sitemap.xml,
// so search engines keep reading them and come back for the pages once maintenance ends.
const KEEP = new Set(['/robots.txt', '/sitemap.xml', '/favicon.ico', '/favicon.svg', '/apple-touch-icon.png', '/icon-192.png', '/icon-512.png',
  '/icon-maskable-512.png', '/site.webmanifest', '/og-image.jpg']);

// The owner's way in while maintenance is on. The only sign of it on the maintenance page is that the "©" in the footer
// links here. It opens a plain sign-in form, and the server (worker/index.js, maintenanceGate and login) refuses every
// account except the platform owner (super admin), so knowing this address alone gets nobody in. After the right
// password, the owner must also enter a 6-digit code emailed to the OWNER_CODE_EMAIL secret.
export const OWNER_DOOR = '/owner-sign-in';

export function maintenanceOn(env) {
  return String(env && env.MAINTENANCE || '').toLowerCase() === 'on';
}

export function maintenanceResponse(request, env, url) {
  const head = { 'Retry-After': '3600', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' };
  if (KEEP.has(url.pathname) && (request.method === 'GET' || request.method === 'HEAD')) return env.ASSETS.fetch(request);
  if (url.pathname.startsWith('/api/')) {
    return new Response(JSON.stringify({ error: 'MizigoHub is under maintenance. Please try again soon.', maintenance: true }), {
      status: 503, headers: { ...head, 'Content-Type': 'application/json; charset=utf-8' }
    });
  }
  return new Response(request.method === 'HEAD' ? null : PAGE, {
    status: 503,
    headers: { ...head, 'Content-Type': 'text/html; charset=utf-8', 'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
      'Referrer-Policy': 'strict-origin-when-cross-origin' }
  });
}

const LOGO = '<svg width="44" height="44" viewBox="0 0 42 42" aria-hidden="true"><rect width="42" height="42" rx="10" fill="#B5461F"/><path d="M5 33L12 10L21 25" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M21 25L30 10L37 33" fill="none" stroke="#10302A" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="21" cy="25" r="4.2" fill="#E9A23B" stroke="#10302A" stroke-width="2.4"/></svg>';

const PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>MizigoHub is under maintenance</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta name="theme-color" content="#10302A">
<style>
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:flex;flex-direction:column;background:#F6F0E6;color:#10302A;font:16px/1.55 Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
header{background:#10302A;color:#fff;padding:14px max(4vw,16px)}
.logo{display:flex;gap:10px;align-items:center;font-family:Archivo,Inter,system-ui,sans-serif;font-weight:800;font-size:20px}
main{flex:1;display:flex;align-items:center;justify-content:center;padding:32px 16px}
.card{background:#fff;border:1px solid #E6DCCD;border-radius:16px;max-width:620px;width:100%;padding:28px;box-shadow:0 8px 30px rgba(16,48,42,.08)}
.tag{display:inline-block;background:#F8E6DD;color:#963819;font-weight:700;font-size:13px;padding:4px 10px;border-radius:999px}
h1{font-family:Archivo,Inter,system-ui,sans-serif;font-size:clamp(26px,4vw,34px);line-height:1.15;margin:14px 0 8px}
h2{font-family:Archivo,Inter,system-ui,sans-serif;font-size:20px;margin:22px 0 6px}
p{margin:0 0 8px;color:#334155}
hr{border:0;border-top:1px solid #E6DCCD;margin:22px 0}
.contact{display:grid;gap:10px;margin-top:6px}
.contact a{display:flex;gap:10px;align-items:center;text-decoration:none;color:#10302A;font-weight:600;border:1px solid #E6DCCD;border-radius:12px;padding:12px 14px;background:#FBF7F0}
.contact a:hover{border-color:#B5461F}
.contact span{color:#64748B;font-weight:500;font-size:14px}
footer{text-align:center;color:#64748B;font-size:13px;padding:16px}
footer .c{color:inherit;text-decoration:none;cursor:default}
</style>
</head>
<body>
<header><div class="logo">${LOGO}<span>MizigoHub</span></div></header>
<main>
<div class="card">
<section lang="en">
<span class="tag">Under maintenance</span>
<h1>We'll be back soon</h1>
<p>MizigoHub is down for maintenance while we make some improvements. Your account and details are safe. Please check back soon.</p>
</section>
<section lang="sw">
<h2>Tutarudi hivi karibuni</h2>
<p>MizigoHub iko kwenye matengenezo tunapofanya maboresho. Akaunti yako na taarifa zako ziko salama. Tafadhali rudi baadaye.</p>
</section>
<hr>
<section lang="en">
<h2>Who are we?</h2>
<p>MizigoHub is a freight marketplace for Kenya and East Africa, where shippers and transporters meet. Businesses and traders with cargo, from a few bags to a full trailer, find verified truck owners and drivers, with trucks from 1-ton pickups to 30-ton trailers. Our pilot starts on the Nairobi to Mombasa route.</p>
</section>
<section lang="sw">
<h2>Sisi ni nani?</h2>
<p>MizigoHub ni soko la usafirishaji wa mizigo Kenya na Afrika Mashariki, mahali wenye mizigo na wasafirishaji hukutana. Biashara na wafanyabiashara wenye mizigo, kuanzia mifuko michache hadi trela nzima, hupata wamiliki wa malori na madereva waliothibitishwa, kwa malori kuanzia pickup za tani 1 hadi trela za tani 30. Majaribio yetu yanaanza kwenye njia ya Nairobi hadi Mombasa.</p>
</section>
<hr>
<p><strong>Need help now? / Unahitaji msaada sasa?</strong></p>
<div class="contact">
<a href="https://wa.me/254732300366" rel="noopener">WhatsApp <span>0732 300 366</span></a>
<a href="tel:+254732300366">Call / Piga simu <span>0732 300 366</span></a>
<a href="mailto:info@mizigohub.africa">Email / Barua pepe <span>info@mizigohub.africa</span></a>
</div>
</div>
</main>
<footer><a class="c" href="/owner-sign-in">&copy;</a> MizigoHub</footer>
</body>
</html>`;


// ---------- the owner's sign-in form (maintenance only) ----------
const DOOR_HEAD = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer' };

export function ownerDoorPage(request) {
  return new Response(request.method === 'HEAD' ? null : DOOR, {
    status: 200,
    headers: { ...DOOR_HEAD, 'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': "default-src 'none'; script-src 'self'; connect-src 'self'; img-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'" }
  });
}
export function ownerDoorScript() {
  return new Response(DOOR_JS, { status: 200, headers: { ...DOOR_HEAD, 'Content-Type': 'text/javascript; charset=utf-8' } });
}

const DOOR = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>MizigoHub</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<style>
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#F6F0E6;color:#10302A;font:16px/1.5 Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;padding:16px}
form{background:#fff;border:1px solid #E6DCCD;border-radius:16px;max-width:380px;width:100%;padding:26px;box-shadow:0 8px 30px rgba(16,48,42,.08)}
.logo{display:flex;gap:10px;align-items:center;font-weight:800;font-size:19px;margin-bottom:14px}
h1{font-size:20px;margin:0 0 14px}
label{display:block;font-weight:600;font-size:14px;margin:12px 0 4px}
input{width:100%;font:inherit;padding:11px 12px;border:1px solid #D6CBBB;border-radius:10px}
input:focus{outline:2px solid #B5461F;border-color:#B5461F}
button{margin-top:18px;width:100%;font:inherit;font-weight:700;padding:12px;border:0;border-radius:10px;background:#10302A;color:#fff;cursor:pointer}
button[disabled]{opacity:.6;cursor:wait}
.err{color:#963819;font-size:14px;margin:12px 0 0;min-height:1em}
.note{color:#334155;font-size:14px;margin:0}
[hidden]{display:none!important}
</style>
</head>
<body>
<form id="f" method="post" action="/owner-sign-in" novalidate>
<div class="logo">${LOGO}<span>MizigoHub</span></div>
<h1>Owner sign-in</h1>
<label for="e">Email</label>
<input id="e" name="email" type="email" autocomplete="username" required>
<label for="p">Password</label>
<input id="p" name="password" type="password" autocomplete="current-password" required>
<button type="submit">Sign in</button>
<p class="err" id="m" role="alert"></p>
</form>
<form id="c" method="post" action="/owner-sign-in" novalidate hidden>
<div class="logo">${LOGO}<span>MizigoHub</span></div>
<h1>Check your email</h1>
<p class="note">We emailed you a 6-digit code. It works once, for 10 minutes.</p>
<label for="k">Code</label>
<input id="k" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]*" maxlength="6" required>
<button type="submit">Confirm</button>
<p class="err" id="n" role="alert"></p>
</form>
<script src="/owner-sign-in.js"></script>
</body>
</html>`;

const DOOR_JS = `var f = document.getElementById('f'), c = document.getElementById('c');
async function post(path, body) {
  var r = await fetch(path, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  var d = {}; try { d = await r.json(); } catch (x) {}
  return { ok: r.ok, d: d };
}
f.addEventListener('submit', async function (ev) {
  ev.preventDefault();
  var e = document.getElementById('e').value.trim(), p = document.getElementById('p').value;
  var m = document.getElementById('m'), b = f.querySelector('button');
  m.textContent = '';
  if (!e || !p) { m.textContent = 'Enter your email and password.'; return; }
  b.disabled = true;
  try {
    var r = await post('/api/login', { login: e, password: p });
    if (r.ok && r.d.step === 'code') {
      document.getElementById('p').value = '';
      f.hidden = true; c.hidden = false; document.getElementById('k').focus();
    } else if (r.ok && r.d.user && r.d.user.role === 'SUPER_ADMIN') { location.replace('/'); return; }
    else m.textContent = r.d.error || 'Sign-in didn’t work. Please try again.';
  } catch (x) { m.textContent = 'We couldn’t reach MizigoHub. Check your connection and try again.'; }
  b.disabled = false;
});
c.addEventListener('submit', async function (ev) {
  ev.preventDefault();
  var k = document.getElementById('k').value.replace(/\\D/g, ''), n = document.getElementById('n'), b = c.querySelector('button');
  n.textContent = '';
  if (k.length !== 6) { n.textContent = 'Enter the 6-digit code from your email.'; return; }
  b.disabled = true;
  try {
    var r = await post('/api/login/code', { code: k });
    if (r.ok && r.d.user && r.d.user.role === 'SUPER_ADMIN') { location.replace('/'); return; }
    if (r.d.restart) { c.hidden = true; f.hidden = false; document.getElementById('k').value = ''; document.getElementById('m').textContent = r.d.error; }
    else n.textContent = r.d.error || 'That didn’t work. Please try again.';
  } catch (x) { n.textContent = 'We couldn’t reach MizigoHub. Check your connection and try again.'; }
  b.disabled = false;
});
`;
