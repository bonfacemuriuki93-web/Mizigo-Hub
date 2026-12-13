// MizigoHub accounts API.
// Static pages in ./prototype are served by Cloudflare as before. Only /api/* runs this code.
//
// Settings this needs in Cloudflare (none of them live in this repository):
//   DB               D1 database binding (see wrangler.jsonc)
//   OWNER_EMAIL      secret: the one email allowed to become super admin
//   ADMIN_SETUP_KEY  secret: a long key the owner makes up, used once on /owner-setup.html

import { passwordProblem } from './password.js';

const OPEN_ROLES = ['SHIPPER', 'FLEET', 'OWNER_OPERATOR', 'DISPATCHER', 'ACCOUNTANT'];
const OWNER = 'SUPER_ADMIN';
const ITERATIONS = 100000; // the most PBKDF2 rounds Cloudflare Workers allow
const SESSION_SECONDS = 7 * 24 * 3600;
const OWNER_SESSION_SECONDS = 12 * 3600;
const MAX_FAILS = 5;
const LOCK_SECONDS = 15 * 60;
const COOKIE = '__Host-mh_session';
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
  `CREATE TABLE IF NOT EXISTS limits (k TEXT PRIMARY KEY, n INTEGER NOT NULL, until INTEGER NOT NULL)`
];
let schemaReady = false;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    try {
      return await api(request, env, url);
    } catch (e) {
      console.error('api error', e && e.stack || e);
      return json({ error: 'Something went wrong on our side. Please try again.' }, 500);
    }
  }
};

async function api(request, env, url) {
  const path = url.pathname.replace(/\/+$/, '');
  if (!env.DB) return json({ error: 'Accounts aren’t switched on yet. Please try again later.' }, 503);
  if (!schemaReady) { await env.DB.batch(SCHEMA.map((s) => env.DB.prepare(s))); schemaReady = true; }

  if (request.method === 'GET') {
    if (path === '/api/me') { const a = await sessionAccount(request, env); return json({ user: a ? pub(a) : null }); }
    if (path === '/api/admin/accounts') return adminAccounts(request, env);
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

  if (path === '/api/signup') return signup(body, env, ip);
  if (path === '/api/login') return login(body, env, ip);
  if (path === '/api/logout') return logout(request, env);
  if (path === '/api/owner/setup') return ownerSetup(body, env, ip);
  return json({ error: 'Not found.' }, 404);
}

// ---------- sign up ----------
async function signup(b, env, ip) {
  if (!(await allow(env, 'signup:' + ip, 10, 3600))) return json({ error: 'Too many new accounts from this connection. Please try again in an hour.' }, 429);
  const role = String(b.role || '');
  const name = clean(b.name, 120);
  const phone = normPhone(b.phone);
  const email = clean(b.email, 200).toLowerCase();
  const password = typeof b.password === 'string' ? b.password.normalize('NFKC') : '';
  const d = b.details && typeof b.details === 'object' ? b.details : {};
  const details = {};
  if (d.idNo) details.idNo = clean(d.idNo, 12);
  if (d.kra) details.kra = clean(d.kra, 11).toUpperCase();
  if (d.company) details.company = clean(d.company, 40);

  if (!OPEN_ROLES.includes(role)) return json({ error: 'Pick who you are from the list.' }, 400);
  if (name.length < 2) return json({ error: 'Please enter your name.' }, 400);
  // One contact is enough: a phone number or an email address. Whichever they gave is how they log in.
  if (!phone && !email) return json({ error: String(b.phone || '').trim() ? 'Please enter a valid phone number, like 0712 345 678, or an email address.' : 'Enter your phone number or your email address.' }, 400);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return json({ error: 'Please enter a valid email address.' }, 400);
  if (email && env.OWNER_EMAIL && email === String(env.OWNER_EMAIL).trim().toLowerCase()) return json({ error: 'That email can’t be used for a new account.' }, 400);
  if (b.terms !== true) return json({ error: 'Please accept the Terms to continue.' }, 400);
  const weak = passwordProblem(password, { name, email, phone });
  if (weak) return json({ error: weak, field: 'password' }, 400);

  const taken = await env.DB.prepare('SELECT email, phone FROM accounts WHERE (?1 <> \'\' AND phone = ?1) OR (?2 <> \'\' AND email = ?2)').bind(phone, email).first();
  if (taken) return json({ error: phone && taken.phone === phone ? 'That phone number already has an account. Please log in.' : 'That email already has an account. Please log in.' }, 409);

  const salt = randomB64(16);
  const hash = await hashPassword(password, salt, ITERATIONS);
  const id = role.slice(0, 2) + '-' + randomId(8);
  try {
    await env.DB.prepare('INSERT INTO accounts (id, role, name, email, phone, details, pw_hash, pw_salt, pw_iter, created_at) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)')
      .bind(id, role, name, email || null, phone || null, JSON.stringify(details), hash, salt, ITERATIONS, now()).run();
  } catch (e) {
    return json({ error: 'That phone number or email already has an account. Please log in.' }, 409);
  }
  const acc = await env.DB.prepare('SELECT * FROM accounts WHERE id = ?1').bind(id).first();
  return withSession(env, acc, { user: pub(acc) }, 201);
}

// ---------- log in ----------
async function login(b, env, ip) {
  if (!(await allow(env, 'login:' + ip, 30, 900))) return json({ error: 'Too many tries from this connection. Please wait 15 minutes.' }, 429);
  const who = clean(b.login, 200);
  const password = typeof b.password === 'string' ? b.password.normalize('NFKC') : '';
  const generic = 'Wrong phone, email or password.';
  let acc = null;
  if (who.includes('@')) acc = await env.DB.prepare('SELECT * FROM accounts WHERE email = ?1').bind(who.toLowerCase()).first();
  else { const p = normPhone(who); if (p) acc = await env.DB.prepare('SELECT * FROM accounts WHERE phone = ?1').bind(p).first(); }

  if (!acc) { await hashPassword(password || 'x', 'AAAAAAAAAAAAAAAAAAAAAA==', ITERATIONS); return json({ error: generic }, 401); }
  if (acc.locked_until > now()) return json({ error: 'Too many wrong tries. Try again in ' + Math.ceil((acc.locked_until - now()) / 60) + ' minutes.' }, 429);
  if (acc.role === OWNER && !isOwnerEmail(env, acc.email)) return json({ error: generic }, 401);

  const hash = await hashPassword(password, acc.pw_salt, acc.pw_iter);
  if (!same(hash, acc.pw_hash)) {
    const failed = acc.failed + 1;
    const lock = failed >= MAX_FAILS ? now() + LOCK_SECONDS : 0;
    await env.DB.prepare('UPDATE accounts SET failed = ?1, locked_until = ?2 WHERE id = ?3').bind(lock ? 0 : failed, lock, acc.id).run();
    return json({ error: lock ? 'Too many wrong tries. Your account is locked for 15 minutes.' : generic }, 401);
  }
  await env.DB.prepare('UPDATE accounts SET failed = 0, locked_until = 0 WHERE id = ?1').bind(acc.id).run();
  await env.DB.prepare('DELETE FROM sessions WHERE account_id = ?1 AND expires_at < ?2').bind(acc.id, now()).run();
  return withSession(env, acc, { user: pub(acc) }, 200);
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
  const existing = await env.DB.prepare('SELECT id FROM accounts WHERE role = ?1').bind(OWNER).first();
  if (existing) return json({ error: 'The owner account is already set up. Log in on the main page.' }, 409);

  const email = clean(b.email, 200).toLowerCase();
  const name = clean(b.name, 120) || 'Platform owner';
  const password = typeof b.password === 'string' ? b.password.normalize('NFKC') : '';
  const keyOk = same(await sha256(String(b.setupKey || '')), await sha256(key));
  if (!keyOk || email !== ownerEmail) {
    await allow(env, 'setup', 5, 3600); // count the failed try
    return json({ error: 'That email or setup key is not right.' }, 403);
  }
  const weak = passwordProblem(password, { name, email, min: 14 });
  if (weak) return json({ error: weak, field: 'password' }, 400);
  const clash = await env.DB.prepare('SELECT id FROM accounts WHERE email = ?1').bind(email).first();
  if (clash) return json({ error: 'That email already belongs to another account.' }, 409);

  const salt = randomB64(16);
  const hash = await hashPassword(password, salt, ITERATIONS);
  await env.DB.prepare('INSERT INTO accounts (id, role, name, email, phone, details, pw_hash, pw_salt, pw_iter, created_at) VALUES (?1,?2,?3,?4,NULL,\'{}\',?5,?6,?7,?8)')
    .bind('ADMIN', OWNER, name, email, hash, salt, ITERATIONS, now()).run();
  const acc = await env.DB.prepare('SELECT * FROM accounts WHERE id = ?1').bind('ADMIN').first();
  return withSession(env, acc, { user: pub(acc) }, 201);
}

// ---------- owner only: real accounts ----------
async function adminAccounts(request, env) {
  const a = await sessionAccount(request, env);
  if (!a || a.role !== OWNER) return json({ error: 'Only the platform owner can see this.' }, 403);
  const r = await env.DB.prepare('SELECT id, role, name, email, phone, details, created_at FROM accounts WHERE role <> ?1 ORDER BY created_at DESC LIMIT 500').bind(OWNER).all();
  return json({ accounts: (r.results || []).map(pub) });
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
  const row = await env.DB.prepare('SELECT a.* FROM sessions s JOIN accounts a ON a.id = s.account_id WHERE s.token_hash = ?1 AND s.expires_at > ?2')
    .bind(await sha256(t), now()).first();
  if (!row) return null;
  if (row.role === OWNER && !isOwnerEmail(env, row.email)) return null; // owner email changed in Cloudflare: old owner sessions stop working
  return row;
}

function readCookie(request) {
  const c = request.headers.get('Cookie') || '';
  const m = c.match(new RegExp('(?:^|;\\s*)' + COOKIE.replace(/[-_]/g, '\\$&') + '=([A-Za-z0-9_-]{20,})'));
  return m ? m[1] : null;
}

// ---------- simple counters against guessing ----------
async function allow(env, k, limit, windowSec, peek) {
  const t = now();
  const row = await env.DB.prepare('SELECT n, until FROM limits WHERE k = ?1').bind(k).first();
  if (!row || row.until <= t) {
    if (!peek) await env.DB.prepare('INSERT INTO limits (k, n, until) VALUES (?1, 1, ?2) ON CONFLICT(k) DO UPDATE SET n = 1, until = ?2').bind(k, t + windowSec).run();
    return true;
  }
  if (row.n >= limit) return false;
  if (!peek) await env.DB.prepare('UPDATE limits SET n = n + 1 WHERE k = ?1').bind(k).run();
  return true;
}

// ---------- helpers ----------
function pub(a) {
  let details = {};
  try { details = JSON.parse(a.details || '{}'); } catch (e) {}
  return { id: a.id, role: a.role, name: a.name, email: a.email || '', phone: a.phone ? '0' + a.phone : '', details, createdAt: a.created_at };
}
function isOwnerEmail(env, email) {
  const o = String(env.OWNER_EMAIL || '').trim().toLowerCase();
  return !!o && String(email || '').toLowerCase() === o;
}
function normPhone(v) {
  const d = String(v || '').replace(/\D/g, '');
  if (d.length < 9 || d.length > 12) return '';
  return d.slice(-9);
}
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
