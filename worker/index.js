// MizigoHub accounts API.
// Static pages in ./prototype are served by Cloudflare as before. Only /api/* runs this code.
//
// Settings this needs in Cloudflare (none of them live in this repository):
//   DB               D1 database binding (see wrangler.jsonc)
//   OWNER_EMAIL      secret: the one email allowed to become super admin
//   ADMIN_SETUP_KEY  secret: a long key the owner makes up, used once on /owner-setup.html
//   AI               Workers AI binding for the help assistant (see wrangler.jsonc; no secret needed)
//
// Companies: a logistics company (FLEET) or a shipper business (SHIPPER) signs up once, with its KRA PIN and BRS
// registration number (each can be registered only once). The person who registers it becomes its company admin.
// Only a company admin can add users to that company, by making a one-time invite link (48 hours); a fleet manager
// can add drivers only. The invited person opens /join and sets their own password. Office staff join with an
// email address, which can be locked to the company's own email domain; drivers may use a phone number.

import { passwordProblem } from './password.js';
import { assistant } from './assistant.js';
import { maintenanceOn, maintenanceResponse, OWNER_DOOR, ownerDoorPage, ownerDoorScript } from './maintenance.js';
import { secure } from './security.js';

const OPEN_ROLES = ['SHIPPER', 'FLEET', 'OWNER_OPERATOR', 'DISPATCHER']; // company staff join only by invite
// What each company role can be, and which screens (app role) it opens.
const CO_ROLES = {
  FLEET: { ADMIN: 'FLEET', MANAGER: 'FLEET', ACCOUNTANT: 'ACCOUNTANT', DRIVER: 'DRIVER' },
  SHIPPER: { ADMIN: 'SHIPPER', STAFF: 'SHIPPER', FINANCE: 'SHIPPER' } // the page shows each shipper role only its own screens
};
const KRA_RE = /^P\d{9}[A-Z]$/; // a company KRA PIN: P, nine digits, a letter
const REG_RE = /^[A-Z0-9][A-Z0-9/-]{3,29}$/; // BRS registration number, e.g. PVT-AB1C2D3E or CPR/2010/12345
const DOMAIN_RE = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/;
const FREE_MAIL = ['gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'live.com', 'icloud.com', 'ymail.com', 'aol.com', 'proton.me', 'protonmail.com'];
const INVITE_SECONDS = 48 * 3600;
const RESET_SECONDS = 24 * 3600;
const OWNER = 'SUPER_ADMIN';
const ITERATIONS = 100000; // the most PBKDF2 rounds Cloudflare Workers allow
const SESSION_SECONDS = 7 * 24 * 3600;
const OWNER_SESSION_SECONDS = 12 * 3600;
const MAX_FAILS = 5;
const LOCK_SECONDS = 15 * 60;
const FAIL_WINDOW = 60 * 60;          // wrong passwords older than this are forgotten, so old typos can't add up to a lock
const COOKIE = '__Host-mh_session';
const CODE_COOKIE = '__Host-mh_code'; // holds the pending emailed-code step, never a login
const CODE_SECONDS = 10 * 60;         // an emailed code works for 10 minutes
const CODE_TRIES = 5;                 // wrong codes allowed before that code stops working
const enc = new TextEncoder();

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS accounts (
    id TEXT PRIMARY KEY, role TEXT NOT NULL, name TEXT NOT NULL,
    email TEXT UNIQUE, phone TEXT UNIQUE, details TEXT NOT NULL DEFAULT '{}',
    pw_hash TEXT NOT NULL, pw_salt TEXT NOT NULL, pw_iter INTEGER NOT NULL,
    created_at INTEGER NOT NULL, failed INTEGER NOT NULL DEFAULT 0, locked_until INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY, account_id TEXT NOT NULL, expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS sessions_account ON sessions(account_id)`,
  `CREATE TABLE IF NOT EXISTS limits (k TEXT PRIMARY KEY, n INTEGER NOT NULL, until INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS companies (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, name_key TEXT NOT NULL UNIQUE, kind TEXT NOT NULL,
    verified INTEGER NOT NULL DEFAULT 0, suspended INTEGER NOT NULL DEFAULT 0, created_by TEXT, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS members (
    account_id TEXT PRIMARY KEY, company_id TEXT NOT NULL, company_role TEXT NOT NULL, added_by TEXT, created_at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS members_company ON members(company_id)`,
  `CREATE TABLE IF NOT EXISTS invites (
    id TEXT PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE, company_id TEXT NOT NULL, company_role TEXT NOT NULL,
    name TEXT NOT NULL, phone TEXT, email TEXT, invited_by TEXT, expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL, used_at INTEGER)`,
  `CREATE INDEX IF NOT EXISTS invites_company ON invites(company_id)`,
  `CREATE TABLE IF NOT EXISTS paused (account_id TEXT PRIMARY KEY, at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS resets (
    id TEXT PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE, account_id TEXT NOT NULL, made_by TEXT,
    expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL, used_at INTEGER)`,
  `CREATE INDEX IF NOT EXISTS resets_account ON resets(account_id)`,
  // Emailed sign-in codes for the owner (second step after the password while maintenance is on).
  `CREATE TABLE IF NOT EXISTS owner_codes (
    id TEXT PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE, account_id TEXT NOT NULL, code_hash TEXT NOT NULL,
    tries INTEGER NOT NULL DEFAULT 0, expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL, used_at INTEGER)`
];
// Columns added after the first release. Added once, if missing.
// Columns added after launch. driver_login: how the company's drivers log in, EMAIL (company email, the default) or PHONE.
// invites.contact_phone: a driver's phone kept for WhatsApp and calls when they log in with email.
const NEW_COLUMNS = {
  accounts: { failed_at: 'INTEGER NOT NULL DEFAULT 0' }, // when the last wrong password was typed
  companies: { kra_pin: 'TEXT', reg_no: 'TEXT', email_domain: 'TEXT', driver_login: "TEXT NOT NULL DEFAULT 'EMAIL'" },
  invites: { contact_phone: 'TEXT' }
};
const AFTER_COLUMNS = [
  `CREATE UNIQUE INDEX IF NOT EXISTS companies_kra ON companies(kra_pin)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS companies_reg ON companies(reg_no)`,
  `UPDATE members SET company_role = 'MANAGER' WHERE company_role = 'DISPATCH'`, // the in-house dispatcher is now the fleet manager
  `UPDATE invites SET company_role = 'MANAGER' WHERE company_role = 'DISPATCH'`
];
async function migrate(env) {
  await env.DB.batch(SCHEMA.map((s) => env.DB.prepare(s)));
  for (const [table, cols] of Object.entries(NEW_COLUMNS)) {
    const have = new Set(((await env.DB.prepare(`SELECT name FROM pragma_table_info('${table}')`).all()).results || []).map((r) => r.name));
    for (const [col, type] of Object.entries(cols)) if (!have.has(col)) await env.DB.prepare('ALTER TABLE ' + table + ' ADD COLUMN ' + col + ' ' + type).run();
  }
  await env.DB.batch(AFTER_COLUMNS.map((s) => env.DB.prepare(s)));
}
// An account with its company, if it has one. Used for login and for every logged-in request.
const ACC = `SELECT a.*, m.company_id, m.company_role, c.name AS company_name, c.kind AS company_kind,
  c.verified AS company_verified, c.suspended AS company_suspended, c.kra_pin AS company_kra, c.reg_no AS company_reg,
  c.email_domain AS company_domain, c.driver_login AS company_driver_login, (p.account_id IS NOT NULL) AS paused
  FROM accounts a LEFT JOIN members m ON m.account_id = a.id LEFT JOIN companies c ON c.id = m.company_id
  LEFT JOIN paused p ON p.account_id = a.id`;
let schemaReady = false;

// The site's one address. Visitors who type any of the other addresses are sent here,
// keeping the page and anything after "?" (so shared links still work).
const MAIN_HOST = 'www.mizigohub.africa';
const OTHER_HOSTS = new Set(['mizigohub.africa', 'mizigohub.co.ke', 'www.mizigohub.co.ke']);

export default {
  // Every answer gets the security headers in worker/security.js.
  async fetch(request, env) { return secure(await handle(request, env)); }
};

async function handle(request, env) {
  {
    const url = new URL(request.url);
    if (OTHER_HOSTS.has(url.hostname)) {
      url.protocol = 'https:';
      url.hostname = MAIN_HOST;
      url.port = '';
      url.hash = ''; // browsers never send it, and they carry it over to the new address themselves
      // 301 for normal page loads; 308 keeps the method for anything else (an old tab posting to /api).
      const code = request.method === 'GET' || request.method === 'HEAD' ? 301 : 308;
      return Response.redirect(url.toString(), code);
    }
    // Maintenance mode (wrangler.jsonc "MAINTENANCE": "on"): the maintenance page for everyone, and /api/* does nothing.
    // The one exception is the platform owner (super admin), who can sign in at OWNER_DOOR and then use the site as usual.
    let ownerIn = false;
    if (maintenanceOn(env)) {
      let gate;
      try { gate = await maintenanceGate(request, env, url); }
      catch (e) { console.error('maintenance gate error', e && e.stack || e); gate = maintenanceResponse(request, env, url); }
      if (gate) return gate;
      ownerIn = true; // a signed-in owner: carry on below, with pages kept out of any cache
    }
    if (!url.pathname.startsWith('/api/')) return ownerIn ? noStore(await page(request, env, url)) : page(request, env, url);
    try {
      return await api(request, env, url);
    } catch (e) {
      console.error('api error', e && e.stack || e);
      return json({ error: 'Something went wrong on our side. Please try again.' }, 500);
    }
  }
}

// Pages. A gate pass QR opens /pass/MZH-1234: serve the app page, which shows the public pass check.
function page(request, env, url) {
  if (/^\/pass\/[A-Za-z0-9-]{3,20}\/?$/.test(url.pathname)) return env.ASSETS.fetch(new Request(new URL('/', url), request));
  return env.ASSETS.fetch(request);
}

// ---------- maintenance: only the owner gets in ----------
// Returns the response to send, or null when the request comes from the signed-in platform owner.
// Everyone else gets the maintenance page (or 503 from /api/*), whatever they send. Sign-up, invites, password resets,
// the owner setup and the chat assistant stay off for everyone, the owner included.
const CLOSED_IN_MAINTENANCE = new Set(['/api/signup', '/api/join', '/api/join/check', '/api/reset', '/api/reset/check', '/api/owner/setup', '/api/assistant']);
async function maintenanceGate(request, env, url) {
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const get = request.method === 'GET' || request.method === 'HEAD';
  if (path === OWNER_DOOR && get) return ownerDoorPage(request);
  if (path === OWNER_DOOR + '.js' && get) return ownerDoorScript();
  // The owner sign-in form posts here. login() refuses every account but the owner while maintenance is on.
  if ((path === '/api/login' || path === '/api/login/code') && request.method === 'POST') {
    try { return await api(request, env, url, { ownerOnly: true }); }
    catch (e) { console.error('api error', e && e.stack || e); return json({ error: 'Something went wrong on our side. Please try again.' }, 500); }
  }
  if (CLOSED_IN_MAINTENANCE.has(path)) return maintenanceResponse(request, env, url);
  // Only a request with a login cookie can be the owner. Others never touch the database.
  if (readCookie(request) && env.DB) {
    if (!schemaReady) { await migrate(env); schemaReady = true; }
    const a = await sessionAccount(request, env);
    if (a && a.role === OWNER && isOwnerEmail(env, a.email)) return null;
  }
  return maintenanceResponse(request, env, url);
}
function noStore(resp) {
  const r = new Response(resp.body, resp);
  r.headers.set('Cache-Control', 'private, no-store');
  r.headers.set('X-Robots-Tag', 'noindex');
  r.headers.append('Vary', 'Cookie');
  return r;
}

async function api(request, env, url, opts = {}) {
  const path = url.pathname.replace(/\/+$/, '');
  if (!env.DB) return json({ error: 'Accounts aren’t switched on yet. Please try again later.' }, 503);
  if (!schemaReady) { await migrate(env); schemaReady = true; }

  if (request.method === 'GET') {
    if (path === '/api/me') { const a = await sessionAccount(request, env); return json({ user: a ? pub(a) : null }); }
    if (path === '/api/admin/accounts') return adminAccounts(request, env);
    if (path === '/api/admin/companies') return adminCompanies(request, env);
    if (path === '/api/team') return team(request, env);
    return json({ error: 'Not found.' }, 404);
  }
  if (request.method !== 'POST') return json({ error: 'Not allowed.' }, 405);

  // Only our own pages may post here, and only JSON.
  const origin = request.headers.get('Origin');
  if (origin && origin !== url.origin) return json({ error: 'Not allowed.' }, 403);
  if (!(request.headers.get('Content-Type') || '').includes('application/json')) return json({ error: 'Send JSON.' }, 415);
  const raw = await request.text();
  if (raw.length > 8000) return json({ error: 'Too much data.' }, 413);
  let body;
  try { body = JSON.parse(raw || '{}'); } catch (e) { return json({ error: 'Send JSON.' }, 400); }
  if (!body || typeof body !== 'object') return json({ error: 'Send JSON.' }, 400);
  const ip = request.headers.get('CF-Connecting-IP') || 'local';

  if (opts.ownerOnly && path !== '/api/login' && path !== '/api/login/code') return json({ error: 'MizigoHub is under maintenance. Please try again soon.', maintenance: true }, 503);
  if (path === '/api/login') return login(body, env, ip, !!opts.ownerOnly, request);
  if (path === '/api/login/code') return opts.ownerOnly ? ownerCode(body, request, env, ip) : json({ error: 'Not found.' }, 404);
  if (path === '/api/assistant') return assistant(body, env, ip, { allow, json });
  if (path === '/api/signup') return signup(body, env, ip);
  if (path === '/api/logout') return logout(request, env);
  if (path === '/api/owner/setup') return ownerSetup(body, env, ip);
  if (path === '/api/join/check') return joinCheck(body, env, ip);
  if (path === '/api/join') return join(body, env, ip);
  if (path === '/api/reset/check') return resetCheck(body, env, ip);
  if (path === '/api/reset') return resetPassword(body, env, ip);
  if (path === '/api/admin/reset') return adminReset(body, request, env, url);
  if (path.startsWith('/api/team/')) return teamAction(path.slice(10), body, request, env, url);
  if (path === '/api/admin/company' || path === '/api/admin/account') return adminAction(path.slice(11), body, request, env);
  return json({ error: 'Not found.' }, 404);
}

// ---------- sign up ----------
async function signup(b, env, ip) {
  if (!(await allow(env, 'signup:' + ip, 10, 3600))) return json({ error: 'Too many new accounts from this connection. Please try again in an hour.' }, 429);
  const role = String(b.role || '');
  const pn = personName(b);
  const name = pn.name || '';
  const phone = normPhone(b.phone);
  const email = clean(b.email, 200).toLowerCase();
  const password = typeof b.password === 'string' ? b.password.normalize('NFKC') : '';
  const d = b.details && typeof b.details === 'object' ? b.details : {};
  const details = {};
  if (d.idNo) details.idNo = clean(d.idNo, 12);
  if (d.kra) details.kra = clean(d.kra, 11).toUpperCase();
  const coName = clean(b.company, 80);
  const coKra = kraPin(b.companyKra), coReg = regNo(b.companyReg);

  if (role === 'ACCOUNTANT' || role === 'DRIVER') return json({ error: 'Company staff are added by their company admin. Ask your admin for an invite link.' }, 400);
  if (!OPEN_ROLES.includes(role)) return json({ error: 'Pick who you are from the list.' }, 400);
  if (pn.error) return json({ error: pn.error, field: 'name' }, 400);
  if (role === 'FLEET' && coName.length < 2) return json({ error: 'Please enter your company name.', field: 'company' }, 400);
  const makeCo = (role === 'FLEET' || role === 'SHIPPER') && coName.length >= 2;
  const coKey = makeCo ? nameKey(coName) : '';
  if (makeCo && coKey.length < 2) return json({ error: 'Please enter your company name.', field: 'company' }, 400);
  const coIdErr = makeCo ? companyIdProblem(coKra, coReg) : null;
  if (coIdErr) return json(coIdErr, 400);
  // One contact is enough: a phone number or an email address. Whichever they gave is how they log in.
  if (!phone && !email) return json({ error: String(b.phone || '').trim() ? 'Please enter a valid phone number, like 0712 345 678, or an email address.' : 'Enter your phone number or your email address.' }, 400);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return json({ error: 'Please enter a valid email address.' }, 400);
  if (email && env.OWNER_EMAIL && email === String(env.OWNER_EMAIL).trim().toLowerCase()) return json({ error: 'That email can’t be used for a new account.' }, 400);
  if (b.terms !== true) return json({ error: 'Please accept the Terms to continue.' }, 400);
  const weak = passwordProblem(password, { name, email, phone });
  if (weak) return json({ error: weak, field: 'password' }, 400);

  const taken = await env.DB.prepare('SELECT email, phone FROM accounts WHERE (?1 <> \'\' AND phone = ?1) OR (?2 <> \'\' AND email = ?2)').bind(phone, email).first();
  if (taken) return json({ error: phone && taken.phone === phone ? 'That phone number already has an account. Please log in.' : 'That email already has an account. Please log in.' }, 409);
  if (await inviteFor(env, phone, email)) return json({ error: 'Your company has already invited you. Open the invite link your company admin sent you.' }, 409);
  if (makeCo) { const dup = await companyTaken(env, coKey, coKra, coReg); if (dup) return json(dup, 409); }

  const salt = randomB64(16);
  const hash = await hashPassword(password, salt, ITERATIONS);
  const id = role.slice(0, 2) + '-' + randomId(8);
  const coId = 'CO-' + randomId(8);
  const steps = [env.DB.prepare('INSERT INTO accounts (id, role, name, email, phone, details, pw_hash, pw_salt, pw_iter, created_at) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)')
    .bind(id, role, name, email || null, phone || null, JSON.stringify(details), hash, salt, ITERATIONS, now())];
  if (makeCo) steps.push(
    env.DB.prepare('INSERT INTO companies (id, name, name_key, kind, created_by, created_at, kra_pin, reg_no) VALUES (?1,?2,?3,?4,?5,?6,?7,?8)').bind(coId, coName, coKey, role, id, now(), coKra, coReg),
    env.DB.prepare('INSERT INTO members (account_id, company_id, company_role, added_by, created_at) VALUES (?1,?2,\'ADMIN\',?1,?3)').bind(id, coId, now()));
  try {
    await env.DB.batch(steps); // all or nothing
  } catch (e) {
    return json({ error: makeCo ? 'That phone number, email, company name, KRA PIN or registration number is already on MizigoHub.' : 'That phone number or email already has an account. Please log in.' }, 409);
  }
  const acc = await accountById(env, id);
  return withSession(env, acc, { user: pub(acc) }, 201);
}

// ---------- log in ----------
// ownerOnly (maintenance mode): only the platform owner can log in. Every other account gets the same answer as a wrong password.
async function login(b, env, ip, ownerOnly, request) {
  if (!(await allow(env, 'login:' + ip, 30, 900))) return json({ error: 'Too many tries from this connection. Please wait 15 minutes.' }, 429);
  if (ownerOnly && !(await allow(env, 'ownerlogin:' + ip, 10, 900))) return json({ error: 'Too many tries from this connection. Please wait 15 minutes.' }, 429);
  const who = clean(b.login, 200);
  const password = typeof b.password === 'string' ? b.password.normalize('NFKC') : '';
  const generic = 'Wrong phone, email or password.';
  let acc = null;
  if (who.includes('@')) acc = await env.DB.prepare(ACC + ' WHERE a.email = ?1').bind(who.toLowerCase()).first();
  else { const p = normPhone(who); if (p) acc = await env.DB.prepare(ACC + ' WHERE a.phone = ?1').bind(p).first(); }

  if (ownerOnly && acc && !(acc.role === OWNER && isOwnerEmail(env, acc.email))) acc = null;
  if (!acc) { await hashPassword(password || 'x', 'AAAAAAAAAAAAAAAAAAAAAA==', ITERATIONS); return json({ error: generic }, 401); }
  if (acc.locked_until > now()) return json({ error: 'Too many wrong tries. Try again in ' + Math.ceil((acc.locked_until - now()) / 60) + ' minutes.' }, 429);
  if (acc.role === OWNER && !isOwnerEmail(env, acc.email)) return json({ error: generic }, 401);

  const hash = await hashPassword(password, acc.pw_salt, acc.pw_iter);
  if (!same(hash, acc.pw_hash)) {
    const failed = ((acc.failed_at || 0) > now() - FAIL_WINDOW ? acc.failed : 0) + 1;
    const lock = failed >= MAX_FAILS ? now() + LOCK_SECONDS : 0;
    await env.DB.prepare('UPDATE accounts SET failed = ?1, locked_until = ?2, failed_at = ?3 WHERE id = ?4').bind(lock ? 0 : failed, lock, now(), acc.id).run();
    return json({ error: lock ? 'Too many wrong tries. Your account is locked for 15 minutes.' : generic }, 401);
  }
  await env.DB.prepare('UPDATE accounts SET failed = 0, locked_until = 0 WHERE id = ?1').bind(acc.id).run();
  if (isPaused(acc)) return json({ error: acc.company_suspended ? 'Your company’s account is paused. Please contact MizigoHub.' : 'Your account is paused. Please contact MizigoHub.' }, 403);
  await env.DB.prepare('DELETE FROM sessions WHERE account_id = ?1 AND expires_at < ?2').bind(acc.id, now()).run();
  if (acc.role === OWNER) await rememberOwnerKey(env, acc);
  // While maintenance is on, the right password only starts the second step: a code emailed to the owner.
  if (ownerOnly) return sendOwnerCode(env, acc, ip, request);
  return withSession(env, acc, { user: pub(acc) }, 200);
}

// ---------- the owner's emailed code (second step while maintenance is on) ----------
// The code goes only to the OWNER_CODE_EMAIL secret, through the EMAIL binding (Cloudflare Email Sending).
// If either is missing, or the email can't be sent, nobody gets in: the owner never gets a login without the code.
async function sendOwnerCode(env, acc, ip, request) {
  const to = String(env.OWNER_CODE_EMAIL || '').trim();
  const from = String(env.CODE_FROM || '').trim();
  if (!env.EMAIL || !to.includes('@') || !from.includes('@')) return json({ error: 'The emailed sign-in code isn’t set up yet, so sign-in is closed during maintenance.' }, 503);
  if (!(await allow(env, 'ownercodesend', 6, 3600))) return json({ error: 'Too many codes sent. Please wait an hour and try again.' }, 429);
  const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
  const token = randomB64(32).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const id = 'OC-' + randomId(10);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM owner_codes WHERE account_id = ?1 OR expires_at < ?2').bind(acc.id, now() - 86400), // only the newest code works
    env.DB.prepare('INSERT INTO owner_codes (id, token_hash, account_id, code_hash, expires_at, created_at) VALUES (?1,?2,?3,?4,?5,?6)')
      .bind(id, await sha256(token), acc.id, await sha256(id + ':' + code), now() + CODE_SECONDS, now())]);
  const country = (request && request.headers.get('CF-IPCountry')) || 'unknown';
  const when = new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
  const text = `Your MizigoHub sign-in code is ${code}\n\nIt works once, for 10 minutes.\n\nRequested ${when} from IP ${ip} (country: ${country}).\n\nIf this wasn’t you, someone has your owner password. Don’t share this code, and change the password.`;
  const html = `<p>Your MizigoHub sign-in code is</p><p style="font-size:28px;font-weight:700;letter-spacing:4px">${code}</p><p>It works once, for 10 minutes.</p><p style="color:#64748B">Requested ${when} from IP ${esc(ip)} (country: ${esc(country)}).</p><p><b>If this wasn’t you,</b> someone has your owner password. Don’t share this code, and change the password.</p>`;
  try {
    await env.EMAIL.send({ from: { email: from, name: 'MizigoHub' }, to, subject: 'Your MizigoHub sign-in code: ' + code, text, html });
  } catch (e) {
    console.error('owner code email failed', e && (e.code || e.message));
    // A code that never left doesn't count toward the 6 an hour, so an email outage can't keep the owner out for an hour.
    await env.DB.batch([
      env.DB.prepare('DELETE FROM owner_codes WHERE id = ?1').bind(id),
      env.DB.prepare("UPDATE limits SET n = n - 1 WHERE k = 'ownercodesend' AND n > 0")]);
    return json({ error: 'We couldn’t send your sign-in code. Please try again later.' }, 502);
  }
  return json({ step: 'code', expiresIn: CODE_SECONDS }, 200, {
    'Set-Cookie': CODE_COOKIE + '=' + token + '; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=' + CODE_SECONDS });
}
async function ownerCode(b, request, env, ip) {
  if (!(await allow(env, 'ownercodetry:' + ip, 15, 900))) return json({ error: 'Too many tries from this connection. Please wait 15 minutes.' }, 429);
  const clear = CODE_COOKIE + '=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0';
  const restart = (msg) => json({ error: msg, restart: true }, 401, { 'Set-Cookie': clear });
  const t = readCookie(request, CODE_COOKIE);
  if (!t) return restart('Your code has run out. Sign in again for a new one.');
  const row = await env.DB.prepare('SELECT * FROM owner_codes WHERE token_hash = ?1').bind(await sha256(t)).first();
  if (!row || row.used_at || row.expires_at <= now() || row.tries >= CODE_TRIES) return restart('Your code has run out. Sign in again for a new one.');
  // Use up one try before comparing, in one statement, so guesses sent at the same moment can't get more than 5 looks.
  const took = await env.DB.prepare('UPDATE owner_codes SET tries = tries + 1 WHERE id = ?1 AND used_at IS NULL AND expires_at > ?2 AND tries < ?3 RETURNING tries')
    .bind(row.id, now(), CODE_TRIES).first();
  if (!took) return restart('Too many wrong codes. Sign in again for a new one.');
  const code = String(b.code || '').replace(/\D/g, '');
  if (code.length !== 6 || !same(await sha256(row.id + ':' + code), row.code_hash)) {
    const left = CODE_TRIES - took.tries;
    if (left <= 0) return restart('Too many wrong codes. Sign in again for a new one.');
    return json({ error: 'That code isn’t right. ' + left + (left === 1 ? ' try' : ' tries') + ' left.' }, 401);
  }
  // Mark it used first, so the same code can't be used twice even by two requests at once.
  const r = await env.DB.prepare('UPDATE owner_codes SET used_at = ?1 WHERE id = ?2 AND used_at IS NULL').bind(now(), row.id).run();
  if (!r.meta || !r.meta.changes) return restart('Your code has run out. Sign in again for a new one.');
  const acc = await accountById(env, row.account_id);
  if (!acc || acc.role !== OWNER || !isOwnerEmail(env, acc.email) || isPaused(acc)) return restart('Sign-in didn’t work. Please try again.');
  const resp = await withSession(env, acc, { user: pub(acc) }, 200);
  resp.headers.append('Set-Cookie', clear);
  return resp;
}
// Remember which setup key goes with the owner account, so the owner password can only be reset after the key is changed.
async function rememberOwnerKey(env, acc) {
  const key = String(env.ADMIN_SETUP_KEY || '');
  let d = {}; try { d = JSON.parse(acc.details || '{}'); } catch (e) {}
  if (d.keyHash || key.length < 16) return;
  d.keyHash = await sha256(key);
  await env.DB.prepare('UPDATE accounts SET details = ?1 WHERE id = ?2').bind(JSON.stringify(d), acc.id).run();
}

async function logout(request, env) {
  const t = readCookie(request);
  if (t) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?1').bind(await sha256(t)).run();
  return json({ ok: true }, 200, { 'Set-Cookie': COOKIE + '=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0' });
}

// ---------- the owner's one-time setup ----------
async function ownerSetup(b, env, ip) {
  const ownerEmail = String(env.OWNER_EMAIL || '').trim().toLowerCase();
  const key = String(env.ADMIN_SETUP_KEY || '');
  if (!ownerEmail || key.length < 16) return json({ error: 'Owner setup isn’t switched on. Add OWNER_EMAIL and a setup key of at least 16 characters in Cloudflare first.' }, 503);
  if (!(await allow(env, 'setup', 5, 3600, true))) return json({ error: 'Too many tries. Owner setup is paused for an hour.' }, 429);
  const existing = await env.DB.prepare('SELECT id, name, details FROM accounts WHERE role = ?1').bind(OWNER).first();
  const email = clean(b.email, 200).toLowerCase();
  const name = clean(b.name, 120) || 'Platform owner';
  const password = typeof b.password === 'string' ? b.password.normalize('NFKC') : '';
  const keyOk = same(await sha256(String(b.setupKey || '')), await sha256(key));
  if (!keyOk || email !== ownerEmail) {
    await allow(env, 'setup', 5, 3600); // count the failed try
    return json({ error: 'That email or setup key is not right.' }, 403);
  }
  const keyHash = await sha256(key);
  if (existing) {
    // A forgotten owner password: the owner changes ADMIN_SETUP_KEY in Cloudflare first, then uses the new key here.
    let d = {}; try { d = JSON.parse(existing.details || '{}'); } catch (e) {}
    if (d.keyHash && same(d.keyHash, keyHash)) return json({ error: 'The owner account is already set up. Log in on the main page. If you forgot the owner password, first change ADMIN_SETUP_KEY in Cloudflare to a new key, then use the new key here.' }, 409);
    const weakR = passwordProblem(password, { name: existing.name, email, min: 14 });
    if (weakR) return json({ error: weakR, field: 'password' }, 400);
    const saltR = randomB64(16);
    const hashR = await hashPassword(password, saltR, ITERATIONS);
    d.keyHash = keyHash;
    await env.DB.batch([
      env.DB.prepare('UPDATE accounts SET pw_hash = ?1, pw_salt = ?2, pw_iter = ?3, failed = 0, locked_until = 0, details = ?4 WHERE id = ?5').bind(hashR, saltR, ITERATIONS, JSON.stringify(d), existing.id),
      env.DB.prepare('DELETE FROM sessions WHERE account_id = ?1').bind(existing.id)]);
    const accR = await accountById(env, existing.id);
    return withSession(env, accR, { user: pub(accR), reset: true }, 200);
  }
  const weak = passwordProblem(password, { name, email, min: 14 });
  if (weak) return json({ error: weak, field: 'password' }, 400);
  const clash = await env.DB.prepare('SELECT id FROM accounts WHERE email = ?1').bind(email).first();
  if (clash) return json({ error: 'That email already belongs to another account.' }, 409);

  const salt = randomB64(16);
  const hash = await hashPassword(password, salt, ITERATIONS);
  await env.DB.prepare('INSERT INTO accounts (id, role, name, email, phone, details, pw_hash, pw_salt, pw_iter, created_at) VALUES (?1,?2,?3,?4,NULL,?9,?5,?6,?7,?8)')
    .bind('ADMIN', OWNER, name, email, hash, salt, ITERATIONS, now(), JSON.stringify({ keyHash })).run();
  const acc = await accountById(env, 'ADMIN');
  return withSession(env, acc, { user: pub(acc) }, 201);
}

// ---------- owner only: real accounts ----------
async function adminAccounts(request, env) {
  const a = await sessionAccount(request, env);
  if (!a || a.role !== OWNER) return json({ error: 'Only the platform owner can see this.' }, 403);
  const r = await env.DB.prepare(ACC + ' WHERE a.role <> ?1 ORDER BY a.created_at DESC LIMIT 500').bind(OWNER).all();
  return json({ accounts: (r.results || []).map(pub) });
}
async function adminCompanies(request, env) {
  const a = await sessionAccount(request, env);
  if (!a || a.role !== OWNER) return json({ error: 'Only the platform owner can see this.' }, 403);
  const r = await env.DB.prepare(`SELECT c.*, (SELECT COUNT(*) FROM members m WHERE m.company_id = c.id) AS users,
    (SELECT group_concat(x.name, ', ') FROM members m JOIN accounts x ON x.id = m.account_id WHERE m.company_id = c.id AND m.company_role = 'ADMIN') AS admins
    FROM companies c ORDER BY c.created_at DESC LIMIT 500`).all();
  return json({ companies: (r.results || []).map((c) => ({ id: c.id, name: c.name, kind: c.kind, verified: !!c.verified, suspended: !!c.suspended, users: c.users, admins: c.admins || '', createdAt: c.created_at,
    kraPin: c.kra_pin || '', regNo: c.reg_no || '', emailDomain: c.email_domain || '' })) });
}
// The owner verifies or pauses a company, or pauses one account. A paused account or company can't log in.
async function adminAction(what, b, request, env) {
  const a = await sessionAccount(request, env);
  if (!a || a.role !== OWNER) return json({ error: 'Only the platform owner can do this.' }, 403);
  const id = clean(b.id, 40), act = String(b.action || '');
  if (what === 'company') {
    const set = { verify: 'verified = 1', unverify: 'verified = 0', suspend: 'suspended = 1', resume: 'suspended = 0' }[act];
    if (!set) return json({ error: 'Unknown action.' }, 400);
    if (act === 'verify') {
      // Companies are checked by registration and KRA PIN, not by a personal M-Pesa line.
      const c = await env.DB.prepare('SELECT kra_pin, reg_no FROM companies WHERE id = ?1').bind(id).first();
      if (c && (!c.kra_pin || !c.reg_no)) return json({ error: 'This company has no ' + (!c.kra_pin ? 'KRA PIN' : 'registration number') + ' yet. Its admin adds it in My team.' }, 400);
    }
    const r = await env.DB.prepare('UPDATE companies SET ' + set + ' WHERE id = ?1').bind(id).run();
    if (!r.meta || !r.meta.changes) return json({ error: 'Company not found.' }, 404);
    if (act === 'suspend') await env.DB.prepare('DELETE FROM sessions WHERE account_id IN (SELECT account_id FROM members WHERE company_id = ?1)').bind(id).run();
    return json({ ok: true });
  }
  const acc = await env.DB.prepare('SELECT id, role FROM accounts WHERE id = ?1').bind(id).first();
  if (!acc || acc.role === OWNER) return json({ error: 'Account not found.' }, 404);
  if (act === 'suspend') await env.DB.batch([
    env.DB.prepare('INSERT OR IGNORE INTO paused (account_id, at) VALUES (?1, ?2)').bind(id, now()),
    env.DB.prepare('DELETE FROM sessions WHERE account_id = ?1').bind(id)]);
  else if (act === 'resume') await env.DB.prepare('DELETE FROM paused WHERE account_id = ?1').bind(id).run();
  else return json({ error: 'Unknown action.' }, 400);
  return json({ ok: true });
}

// ---------- company admin: the team ----------
// A company admin manages everyone. A fleet manager may add drivers and see the drivers, nothing else.
async function companyStaff(request, env) {
  const a = await sessionAccount(request, env);
  if (!a) return { error: json({ error: 'Please log in again.' }, 401) };
  if (a.company_id && a.company_role === 'ADMIN') return { a, admin: true };
  if (a.company_id && a.company_kind === 'FLEET' && a.company_role === 'MANAGER') return { a, admin: false };
  return { error: json({ error: 'Only your company admin can manage users.' }, 403) };
}
async function team(request, env) {
  const a = await sessionAccount(request, env);
  if (!a) return json({ error: 'Please log in again.' }, 401);
  if (!a.company_id) return json({ company: null, canCreate: a.role === 'FLEET' || a.role === 'SHIPPER' });
  const g = await companyStaff(request, env);
  if (g.error) return g.error;
  const only = g.admin ? null : 'DRIVER';
  const m = await env.DB.prepare(`SELECT x.id, x.name, x.email, x.phone, x.details, m.company_role, m.created_at FROM members m JOIN accounts x ON x.id = m.account_id
    WHERE m.company_id = ?1 AND (?2 IS NULL OR m.company_role = ?2) ORDER BY m.created_at`).bind(a.company_id, only).all();
  const inv = await env.DB.prepare(`SELECT id, name, phone, email, contact_phone, company_role, expires_at, created_at FROM invites
    WHERE company_id = ?1 AND used_at IS NULL AND expires_at > ?2 AND (?3 IS NULL OR company_role = ?3) ORDER BY created_at DESC`)
    .bind(a.company_id, now(), only).all();
  const company = { id: a.company_id, name: a.company_name, kind: a.company_kind, verified: !!a.company_verified, emailDomain: a.company_domain || '', driverLogin: driverLogin(a) };
  if (g.admin) Object.assign(company, { kraPin: a.company_kra || '', regNo: a.company_reg || '' }); // only the admin and the owner see these
  return json({
    company, admin: g.admin, myRole: a.company_role,
    roles: g.admin ? Object.keys(CO_ROLES[a.company_kind] || {}) : ['DRIVER'],
    members: (m.results || []).map((x) => ({ id: x.id, name: x.name, email: x.email || '', phone: x.phone ? '0' + x.phone : contactPhoneOf(x.details), role: x.company_role, since: x.created_at, you: x.id === a.id })),
    invites: (inv.results || []).map((x) => ({ id: x.id, name: x.name, email: x.email || '', phone: x.phone ? '0' + x.phone : x.contact_phone ? '0' + x.contact_phone : '', role: x.company_role, expiresAt: x.expires_at }))
  });
}
async function teamAction(what, b, request, env, url) {
  if (what === 'company') return createCompany(b, request, env);
  const g = await companyStaff(request, env);
  if (g.error) return g.error;
  const a = g.a, kindRoles = CO_ROLES[a.company_kind] || {};
  if (what === 'invite') {
    if (!(await allow(env, 'invite:' + a.company_id, 40, 24 * 3600))) return json({ error: 'You’ve made a lot of invites today. Please try again tomorrow.' }, 429);
    const pn = personName(b, true), name = pn.name || '', role = String(b.role || ''), raw = clean(b.contact, 200);
    const email = raw.includes('@') ? raw.toLowerCase() : '', phone = email ? '' : normPhone(raw);
    if (pn.error) return json({ error: pn.error, field: 'name' }, 400);
    if (!kindRoles[role]) return json({ error: 'Pick a role for this person.' }, 400);
    if (!g.admin && role !== 'DRIVER') return json({ error: 'A fleet manager can add drivers only. Ask your company admin to add other staff.' }, 403);
    let contactPhone = '';
    if (role === 'DRIVER' && driverLogin(a) === 'PHONE') {
      if (!phone) return json({ error: 'Enter the driver’s phone number, like 0712 345 678. Your company’s drivers log in with their phone.' }, 400);
    } else if (role === 'DRIVER') {
      // Drivers log in with their company email by default. Their phone is kept only for WhatsApp and calls.
      if (!email) return json({ error: 'Enter the driver’s company email. Your company’s drivers log in with their email. Your company admin can switch drivers to phone login in My team.' }, 400);
      if (a.company_domain && !email.endsWith('@' + a.company_domain)) return json({ error: 'Use the driver’s ' + a.company_domain + ' email address. Your company only allows company emails.' }, 400);
      if (b.phone) { contactPhone = normPhone(b.phone); if (!contactPhone) return json({ error: 'Please check the driver’s phone number, like 0712 345 678, or leave it empty.' }, 400); }
    } else {
      // Office staff log in with an email address, usually their company email.
      if (!email) return json({ error: 'Enter their email address. Office staff log in with their email.' }, 400);
      if (a.company_domain && !email.endsWith('@' + a.company_domain)) return json({ error: 'Use their ' + a.company_domain + ' email address. Your company only allows company emails for office staff.' }, 400);
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return json({ error: 'Please check the email address.' }, 400);
    if (email && isOwnerEmail(env, email)) return json({ error: 'That email can’t be used for a new account.' }, 400);
    const taken = await env.DB.prepare('SELECT id FROM accounts WHERE (?1 <> \'\' AND phone = ?1) OR (?2 <> \'\' AND email = ?2)').bind(phone, email).first();
    if (taken) return json({ error: 'That phone number or email already has a MizigoHub account. Each person can belong to one company.' }, 409);
    // A new invite for the same person replaces the old one, so only the newest link works.
    await env.DB.prepare('DELETE FROM invites WHERE used_at IS NULL AND ((?1 <> \'\' AND phone = ?1) OR (?2 <> \'\' AND email = ?2))').bind(phone, email).run();
    const token = randomB64(32).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const id = 'IN-' + randomId(8);
    await env.DB.prepare('INSERT INTO invites (id, token_hash, company_id, company_role, name, phone, email, contact_phone, invited_by, expires_at, created_at) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11)')
      .bind(id, await sha256(token), a.company_id, role, name, phone || null, email || null, contactPhone || null, a.id, now() + INVITE_SECONDS, now()).run();
    const wa = phone || contactPhone;
    return json({ ok: true, id, link: url.origin + '/join#' + token, expiresAt: now() + INVITE_SECONDS, email, phone: phone ? '0' + phone : '', whatsapp: wa ? '0' + wa : '' }, 201);
  }
  if (what === 'cancel') {
    await env.DB.prepare('DELETE FROM invites WHERE id = ?1 AND company_id = ?2 AND used_at IS NULL AND (?3 = 1 OR company_role = \'DRIVER\')').bind(clean(b.id, 40), a.company_id, g.admin ? 1 : 0).run();
    return json({ ok: true });
  }
  if (!g.admin) return json({ error: 'Only your company admin can do this.' }, 403);
  if (what === 'settings') return companySettings(b, a, env);
  const target = await env.DB.prepare('SELECT m.account_id, m.company_role FROM members m WHERE m.account_id = ?1 AND m.company_id = ?2').bind(clean(b.id, 40), a.company_id).first();
  if (!target) return json({ error: 'That person isn’t in your company.' }, 404);
  const admins = (await env.DB.prepare('SELECT COUNT(*) AS n FROM members WHERE company_id = ?1 AND company_role = \'ADMIN\'').bind(a.company_id).first()).n;
  if (what === 'role') {
    const role = String(b.role || '');
    if (!kindRoles[role]) return json({ error: 'Pick a role.' }, 400);
    if (target.company_role === 'ADMIN' && role !== 'ADMIN' && admins <= 1) return json({ error: 'Your company needs at least one admin. Make someone else an admin first.' }, 400);
    await env.DB.batch([
      env.DB.prepare('UPDATE members SET company_role = ?1 WHERE account_id = ?2').bind(role, target.account_id),
      env.DB.prepare('UPDATE accounts SET role = ?1 WHERE id = ?2').bind(kindRoles[role], target.account_id),
      env.DB.prepare('DELETE FROM sessions WHERE account_id = ?1').bind(target.account_id)]); // they log in again with the new role
    return json({ ok: true });
  }
  if (what === 'reset') {
    if (target.account_id === a.id) return json({ error: 'You can’t reset your own password here. Another admin of your company, or MizigoHub, can send you a reset link.' }, 400);
    if (!(await allow(env, 'reset:' + a.company_id, 40, 24 * 3600))) return json({ error: 'You’ve made a lot of reset links today. Please try again tomorrow.' }, 429);
    return json(await makeReset(env, target.account_id, a.id, url), 201);
  }
  if (what === 'remove') {
    if (target.account_id === a.id) return json({ error: 'You can’t remove yourself. Another admin can.' }, 400);
    if (target.company_role === 'ADMIN' && admins <= 1) return json({ error: 'Your company needs at least one admin.' }, 400);
    await env.DB.batch([
      env.DB.prepare('DELETE FROM sessions WHERE account_id = ?1').bind(target.account_id),
      env.DB.prepare('DELETE FROM members WHERE account_id = ?1').bind(target.account_id),
      env.DB.prepare('DELETE FROM paused WHERE account_id = ?1').bind(target.account_id),
      env.DB.prepare('DELETE FROM accounts WHERE id = ?1').bind(target.account_id)]);
    return json({ ok: true });
  }
  return json({ error: 'Not found.' }, 404);
}
// The admin locks office-staff emails to the company's domain, and adds a KRA PIN or registration number that is
// still missing. Once saved, the PIN and registration number change only through MizigoHub.
async function companySettings(b, a, env) {
  const ups = [];
  if ('emailDomain' in b) {
    const d = String(b.emailDomain || '').trim().toLowerCase().replace(/^@/, '');
    if (d && (!DOMAIN_RE.test(d) || d.length > 100)) return json({ error: 'Enter just the part after the @, like metromovers.co.ke.', field: 'emailDomain' }, 400);
    if (d && FREE_MAIL.includes(d)) return json({ error: d + ' is a free email service, not your company’s own email. Enter your company’s domain, like metromovers.co.ke.', field: 'emailDomain' }, 400);
    ups.push(env.DB.prepare('UPDATE companies SET email_domain = ?1 WHERE id = ?2').bind(d || null, a.company_id));
  }
  if ('driverLogin' in b) {
    const v = String(b.driverLogin || '');
    if (v !== 'EMAIL' && v !== 'PHONE') return json({ error: 'Pick company email or phone for driver login.', field: 'driverLogin' }, 400);
    ups.push(env.DB.prepare('UPDATE companies SET driver_login = ?1 WHERE id = ?2').bind(v, a.company_id)); // new invites only
  }
  if (b.kraPin !== undefined && !a.company_kra) {
    const k = kraPin(b.kraPin);
    if (!KRA_RE.test(k)) return json({ error: 'Enter your company’s KRA PIN, like P051234567X. A company PIN starts with P.', field: 'kraPin' }, 400);
    if (await env.DB.prepare('SELECT id FROM companies WHERE kra_pin = ?1').bind(k).first()) return json({ error: 'That KRA PIN is already registered to another company on MizigoHub. Please contact MizigoHub.', field: 'kraPin' }, 409);
    ups.push(env.DB.prepare('UPDATE companies SET kra_pin = ?1 WHERE id = ?2 AND kra_pin IS NULL').bind(k, a.company_id));
  }
  if (b.regNo !== undefined && !a.company_reg) {
    const r = regNo(b.regNo);
    if (!REG_RE.test(r)) return json({ error: 'Enter the registration number on your BRS certificate, like PVT-AB1C2D3E.', field: 'regNo' }, 400);
    if (await env.DB.prepare('SELECT id FROM companies WHERE reg_no = ?1').bind(r).first()) return json({ error: 'That registration number is already registered to another company on MizigoHub. Please contact MizigoHub.', field: 'regNo' }, 409);
    ups.push(env.DB.prepare('UPDATE companies SET reg_no = ?1 WHERE id = ?2 AND reg_no IS NULL').bind(r, a.company_id));
  }
  if (!ups.length) return json({ error: 'Nothing to save.' }, 400);
  try { await env.DB.batch(ups); } catch (e) { return json({ error: 'That KRA PIN or registration number is already on MizigoHub.' }, 409); }
  return json({ ok: true });
}
// For a fleet or shipper account made before companies existed: register its company now.
async function createCompany(b, request, env) {
  const a = await sessionAccount(request, env);
  if (!a) return json({ error: 'Please log in again.' }, 401);
  if (a.company_id) return json({ error: 'You already belong to a company.' }, 409);
  if (a.role !== 'FLEET' && a.role !== 'SHIPPER') return json({ error: 'Only a logistics company or a shipper business can register a company.' }, 403);
  const coName = clean(b.company, 80), key = nameKey(coName), k = kraPin(b.companyKra), r = regNo(b.companyReg);
  if (coName.length < 2 || key.length < 2) return json({ error: 'Please enter your company name.' }, 400);
  const bad = companyIdProblem(k, r);
  if (bad) return json(bad, 400);
  const dup = await companyTaken(env, key, k, r);
  if (dup) return json(dup, 409);
  const coId = 'CO-' + randomId(8);
  try {
    await env.DB.batch([
      env.DB.prepare('INSERT INTO companies (id, name, name_key, kind, created_by, created_at, kra_pin, reg_no) VALUES (?1,?2,?3,?4,?5,?6,?7,?8)').bind(coId, coName, key, a.role, a.id, now(), k, r),
      env.DB.prepare('INSERT INTO members (account_id, company_id, company_role, added_by, created_at) VALUES (?1,?2,\'ADMIN\',?1,?3)').bind(a.id, coId, now())]);
  } catch (e) { return json({ error: 'A company with that name, KRA PIN or registration number is already on MizigoHub.' }, 409); }
  return json({ user: pub(await accountById(env, a.id)) }, 201);
}
function kraPin(v) { return String(v || '').toUpperCase().replace(/[\s-]+/g, '').slice(0, 20); }
function regNo(v) { return String(v || '').toUpperCase().replace(/\s+/g, '').slice(0, 40); }
function companyIdProblem(k, r) {
  if (!KRA_RE.test(k)) return { error: 'Enter your company’s KRA PIN, like P051234567X. A company PIN starts with P.', field: 'companyKra' };
  if (!REG_RE.test(r)) return { error: 'Enter the registration number on your BRS certificate, like PVT-AB1C2D3E.', field: 'companyReg' };
  return null;
}
// One company per name, per KRA PIN and per registration number.
async function companyTaken(env, key, k, r) {
  const c = await env.DB.prepare('SELECT name_key, kra_pin, reg_no FROM companies WHERE name_key = ?1 OR kra_pin = ?2 OR reg_no = ?3 LIMIT 1').bind(key, k, r).first();
  if (!c) return null;
  if (c.kra_pin === k) return { error: 'A company with that KRA PIN is already on MizigoHub. Ask its admin to add you.', field: 'companyKra' };
  if (c.reg_no === r) return { error: 'A company with that registration number is already on MizigoHub. Ask its admin to add you.', field: 'companyReg' };
  return { error: 'A company with that name is already on MizigoHub. Ask its admin to add you.', field: 'company' };
}

// ---------- joining a company from an invite link ----------
async function openInvite(env, token) {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{20,80}$/.test(token)) return null;
  return env.DB.prepare(`SELECT i.*, c.name AS company_name, c.kind AS company_kind, c.suspended AS company_suspended FROM invites i JOIN companies c ON c.id = i.company_id
    WHERE i.token_hash = ?1 AND i.used_at IS NULL AND i.expires_at > ?2`).bind(await sha256(token), now()).first();
}
async function joinCheck(b, env, ip) {
  if (!(await allow(env, 'join:' + ip, 30, 900))) return json({ error: 'Too many tries from this connection. Please wait 15 minutes.' }, 429);
  const inv = await openInvite(env, b.token);
  if (!inv || inv.company_suspended) return json({ error: 'This invite link has expired or was already used. Ask your company admin for a new one.' }, 404);
  return json({ company: inv.company_name, kind: inv.company_kind, name: inv.name, role: inv.company_role, contact: inv.email || ('0' + inv.phone) });
}
async function join(b, env, ip) {
  if (!(await allow(env, 'join:' + ip, 30, 900))) return json({ error: 'Too many tries from this connection. Please wait 15 minutes.' }, 429);
  const inv = await openInvite(env, b.token);
  if (!inv || inv.company_suspended) return json({ error: 'This invite link has expired or was already used. Ask your company admin for a new one.' }, 404);
  const appRole = (CO_ROLES[inv.company_kind] || {})[inv.company_role];
  if (!appRole) return json({ error: 'This invite link isn’t valid. Ask your company admin for a new one.' }, 400);
  if (b.terms !== true) return json({ error: 'Please accept the Terms to continue.' }, 400);
  const password = typeof b.password === 'string' ? b.password.normalize('NFKC') : '';
  const weak = passwordProblem(password, { name: inv.name, email: inv.email || '', phone: inv.phone || inv.contact_phone || '' });
  if (weak) return json({ error: weak, field: 'password' }, 400);
  const salt = randomB64(16);
  const hash = await hashPassword(password, salt, ITERATIONS);
  // Use the invite up first, so the same link can't make two accounts.
  const used = await env.DB.prepare('UPDATE invites SET used_at = ?1 WHERE id = ?2 AND used_at IS NULL').bind(now(), inv.id).run();
  if (!used.meta || used.meta.changes !== 1) return json({ error: 'This invite link was already used. Please log in.' }, 409);
  const id = appRole.slice(0, 2) + '-' + randomId(8);
  try {
    await env.DB.batch([
      env.DB.prepare('INSERT INTO accounts (id, role, name, email, phone, details, pw_hash, pw_salt, pw_iter, created_at) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)')
        .bind(id, appRole, inv.name, inv.email || null, inv.phone || null, JSON.stringify(inv.contact_phone ? { contactPhone: '0' + inv.contact_phone } : {}), hash, salt, ITERATIONS, now()),
      env.DB.prepare('INSERT INTO members (account_id, company_id, company_role, added_by, created_at) VALUES (?1,?2,?3,?4,?5)').bind(id, inv.company_id, inv.company_role, inv.invited_by, now())]);
  } catch (e) {
    return json({ error: 'That phone number or email already has a MizigoHub account. Please log in.' }, 409);
  }
  const acc = await accountById(env, id);
  return withSession(env, acc, { user: pub(acc) }, 201);
}
async function inviteFor(env, phone, email) {
  return env.DB.prepare('SELECT id FROM invites WHERE used_at IS NULL AND expires_at > ?3 AND ((?1 <> \'\' AND phone = ?1) OR (?2 <> \'\' AND email = ?2))').bind(phone, email, now()).first();
}

// ---------- password reset by one-time link ----------
// The site can't send texts or emails yet, so a company admin or the owner makes the link and sends it themselves.
async function makeReset(env, accountId, byId, url) {
  const acc = await env.DB.prepare('SELECT id, name, email, phone FROM accounts WHERE id = ?1').bind(accountId).first();
  const token = randomB64(32).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  // Only the newest link for a person works.
  await env.DB.batch([
    env.DB.prepare('DELETE FROM resets WHERE account_id = ?1 AND used_at IS NULL').bind(accountId),
    env.DB.prepare('INSERT INTO resets (id, token_hash, account_id, made_by, expires_at, created_at) VALUES (?1,?2,?3,?4,?5,?6)')
      .bind('RS-' + randomId(8), await sha256(token), accountId, byId, now() + RESET_SECONDS, now())]);
  return { ok: true, link: url.origin + '/reset#' + token, expiresAt: now() + RESET_SECONDS, name: acc.name, email: acc.email || '', phone: acc.phone ? '0' + acc.phone : '' };
}
async function adminReset(b, request, env, url) {
  const a = await sessionAccount(request, env);
  if (!a || a.role !== OWNER) return json({ error: 'Only the platform owner can do this.' }, 403);
  const acc = await env.DB.prepare('SELECT id, role FROM accounts WHERE id = ?1').bind(clean(b.id, 40)).first();
  if (!acc || acc.role === OWNER) return json({ error: 'Account not found.' }, 404);
  return json(await makeReset(env, acc.id, a.id, url), 201);
}
async function openReset(env, token) {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{20,80}$/.test(token)) return null;
  return env.DB.prepare(`SELECT r.id AS reset_id, a.id, a.role, a.name, a.email, a.phone FROM resets r JOIN accounts a ON a.id = r.account_id
    WHERE r.token_hash = ?1 AND r.used_at IS NULL AND r.expires_at > ?2`).bind(await sha256(token), now()).first();
}
const RESET_GONE = 'This reset link has expired or was already used. Ask your company admin, or MizigoHub, for a new one.';
async function resetCheck(b, env, ip) {
  if (!(await allow(env, 'resetip:' + ip, 30, 900))) return json({ error: 'Too many tries from this connection. Please wait 15 minutes.' }, 429);
  const r = await openReset(env, b.token);
  if (!r || r.role === OWNER) return json({ error: RESET_GONE }, 404);
  return json({ name: r.name, contact: r.email || ('0' + r.phone) });
}
async function resetPassword(b, env, ip) {
  if (!(await allow(env, 'resetip:' + ip, 30, 900))) return json({ error: 'Too many tries from this connection. Please wait 15 minutes.' }, 429);
  const r = await openReset(env, b.token);
  if (!r || r.role === OWNER) return json({ error: RESET_GONE }, 404);
  const password = typeof b.password === 'string' ? b.password.normalize('NFKC') : '';
  const weak = passwordProblem(password, { name: r.name, email: r.email || '', phone: r.phone || '' });
  if (weak) return json({ error: weak, field: 'password' }, 400);
  const salt = randomB64(16);
  const hash = await hashPassword(password, salt, ITERATIONS);
  // Use the link up first, so it can't be used twice.
  const used = await env.DB.prepare('UPDATE resets SET used_at = ?1 WHERE id = ?2 AND used_at IS NULL').bind(now(), r.reset_id).run();
  if (!used.meta || used.meta.changes !== 1) return json({ error: RESET_GONE }, 404);
  await env.DB.batch([
    env.DB.prepare('UPDATE accounts SET pw_hash = ?1, pw_salt = ?2, pw_iter = ?3, failed = 0, locked_until = 0 WHERE id = ?4').bind(hash, salt, ITERATIONS, r.id),
    env.DB.prepare('DELETE FROM sessions WHERE account_id = ?1').bind(r.id)]); // logged out on every phone
  const acc = await accountById(env, r.id);
  if (!acc || isPaused(acc)) return json({ ok: true, paused: true });
  return withSession(env, acc, { user: pub(acc) }, 200);
}

// ---------- sessions ----------
async function withSession(env, acc, body, status) {
  const token = randomB64(32).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const ttl = acc.role === OWNER ? OWNER_SESSION_SECONDS : SESSION_SECONDS;
  await env.DB.prepare('INSERT INTO sessions (token_hash, account_id, expires_at, created_at) VALUES (?1,?2,?3,?4)')
    .bind(await sha256(token), acc.id, now() + ttl, now()).run();
  return json(body, status, { 'Set-Cookie': COOKIE + '=' + token + '; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=' + ttl });
}

async function sessionAccount(request, env) {
  const t = readCookie(request);
  if (!t) return null;
  const s = await env.DB.prepare('SELECT account_id FROM sessions WHERE token_hash = ?1 AND expires_at > ?2').bind(await sha256(t), now()).first();
  if (!s) return null;
  const row = await accountById(env, s.account_id);
  if (!row || isPaused(row)) return null;
  if (row.role === OWNER && !isOwnerEmail(env, row.email)) return null; // owner email changed in Cloudflare: old owner sessions stop working
  return row;
}

function readCookie(request, name = COOKIE) {
  const c = request.headers.get('Cookie') || '';
  const m = c.match(new RegExp('(?:^|;\\s*)' + name.replace(/[-_]/g, '\\$&') + '=([A-Za-z0-9_-]{20,})'));
  return m ? m[1] : null;
}

// ---------- simple counters against guessing ----------
// One statement counts the try and reads the new count, so many requests at the same moment can't slip past the limit.
async function allow(env, k, limit, windowSec, peek) {
  const t = now();
  if (peek) {
    const row = await env.DB.prepare('SELECT n, until FROM limits WHERE k = ?1').bind(k).first();
    return !row || row.until <= t || row.n < limit;
  }
  const row = await env.DB.prepare(`INSERT INTO limits (k, n, until) VALUES (?1, 1, ?2)
    ON CONFLICT(k) DO UPDATE SET n = CASE WHEN until <= ?3 THEN 1 ELSE n + 1 END, until = CASE WHEN until <= ?3 THEN ?2 ELSE until END
    RETURNING n`).bind(k, t + windowSec, t).first();
  // Now and then, clear counters whose time is up, so the table stays small.
  if (Math.random() < 0.02) await env.DB.prepare('DELETE FROM limits WHERE until <= ?1').bind(t).run();
  return !!row && row.n <= limit;
}

// ---------- helpers ----------
function pub(a) {
  let details = {};
  try { details = JSON.parse(a.details || '{}'); } catch (e) {}
  delete details.keyHash; // server-only
  const u = { id: a.id, role: a.role, name: a.name, email: a.email || '', phone: a.phone ? '0' + a.phone : '', details, createdAt: a.created_at };
  if (a.company_id) u.company = { id: a.company_id, name: a.company_name, kind: a.company_kind, role: a.company_role, verified: !!a.company_verified, suspended: !!a.company_suspended };
  // The company's KRA PIN and BRS number go only to its admin.
  if (a.company_id && a.company_role === 'ADMIN') { u.company.kraPin = a.company_kra || ''; u.company.regNo = a.company_reg || ''; }
  if (a.paused) u.paused = true;
  return u;
}
const driverLogin = (a) => (a.company_driver_login === 'PHONE' ? 'PHONE' : 'EMAIL');
function contactPhoneOf(details) { try { return JSON.parse(details || '{}').contactPhone || ''; } catch (e) { return ''; } }
function accountById(env, id) { return env.DB.prepare(ACC + ' WHERE a.id = ?1').bind(id).first(); }
function isPaused(a) { return !!(a && (a.paused || a.company_suspended)); }
// Company names count as the same when they differ only in case, spacing, punctuation or a "Ltd" / "Limited" ending.
function nameKey(n) { return String(n || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+(ltd|limited|plc|co|company)$/, '').replace(/\s+/g, ''); }
function isOwnerEmail(env, email) {
  const o = String(env.OWNER_EMAIL || '').trim().toLowerCase();
  return !!o && String(email || '').toLowerCase() === o;
}
function normPhone(v) {
  const d = String(v || '').replace(/\D/g, '');
  if (d.length < 9 || d.length > 12) return '';
  return d.slice(-9);
}
// A person gives a first name and a surname; a middle name is optional. Older pages send one name with at least two words.
const NAME_PART = /^[A-Za-z\u00C0-\u024F][A-Za-z\u00C0-\u024F' .-]*$/;
function personName(b, who) {
  const part = (v) => clean(v, 40).replace(/\s+/g, ' ');
  let first, middle, sur;
  if (b.firstName != null || b.surname != null) { first = part(b.firstName); middle = part(b.middleName); sur = part(b.surname); }
  else { const w = clean(b.name, 120).split(/\s+/).filter(Boolean); first = w[0] || ''; sur = w.length > 1 ? w[w.length - 1] : ''; middle = w.slice(1, -1).join(' '); }
  if (first.length < 2 || !NAME_PART.test(first)) return { error: who ? 'Enter the person’s first name.' : 'Enter your first name.' };
  if (sur.length < 2 || !NAME_PART.test(sur)) return { error: who ? 'Enter the person’s surname.' : 'Enter your surname.' };
  if (middle && !NAME_PART.test(middle)) return { error: 'Check the middle name: letters only.' };
  return { name: [first, middle, sur].filter(Boolean).join(' ').slice(0, 120) };
}
function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }
function clean(v, max) { return String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max); }
function now() { return Math.floor(Date.now() / 1000); }
function json(obj, status = 200, headers = {}) {
  return new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers } });
}
function b64(buf) { let s = ''; new Uint8Array(buf).forEach((x) => { s += String.fromCharCode(x); }); return btoa(s); }
function unb64(s) { return Uint8Array.from(atob(s), (c) => c.charCodeAt(0)); }
function randomB64(n) { return b64(crypto.getRandomValues(new Uint8Array(n))); }
function randomId(n) { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; return Array.from(crypto.getRandomValues(new Uint8Array(n)), (x) => a[x % a.length]).join(''); }
async function sha256(s) { return b64(await crypto.subtle.digest('SHA-256', enc.encode(s))); }
async function hashPassword(pw, salt, iter) {
  const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unb64(salt), iterations: iter }, key, 256));
}
function same(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
