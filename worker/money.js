// MizigoHub bookings, M-Pesa payments and payouts (part 2).
//
// Real accounts only. Bookings, trucks, payments and payouts live in D1 next to the accounts.
//
// Money flow:
//   1. A shipper books a listed truck at a fixed price. In a shipper business the logistics officer (STAFF) prepares it,
//      the accountant (FINANCE) approves it, and the company admin must approve it too when the price is above the
//      company's approval limit. The person who made a booking can't approve it.
//   2. FINANCE or ADMIN (or an individual shipper) pays by M-Pesa: an STK push to their phone. One push can't be more than
//      KES 250,000, so a bigger booking is paid in several pushes. The booking is funded once the pushes add up to the price.
//   3. The truck side confirms loading: 70% of the truck's share is released. The shipper confirms delivery: the last 30%.
//      MizigoHub keeps an 8% fee. 5% withholding tax is held back from each payout and recorded for KRA.
//   4. Owner-operators are paid straight to their own M-Pesa number (B2C). Logistics companies are paid to the Paybill, Till or
//      bank Paybill account on file, in the company's name, after the owner has checked that account and the company's
//      accountant or admin approves each payout (B2B).
//
// Settings in Cloudflare, all of type Secret (never in this repository):
//   DARAJA_CONSUMER_KEY, DARAJA_CONSUMER_SECRET  from the app on the Daraja portal
//   DARAJA_SHORTCODE, DARAJA_PASSKEY             the Lipa na M-Pesa (STK push) shortcode and its passkey
//   DARAJA_B2C_SHORTCODE                         the shortcode payouts are sent from
//   DARAJA_INITIATOR_NAME, DARAJA_SECURITY_CREDENTIAL  the API operator and its encrypted password (from the portal)
//   DARAJA_CALLBACK_KEY                          a long random string made up by the owner; it is part of the callback addresses
// Optional plain variable: DARAJA_ENV = "production" switches to Safaricom's live address. Anything else uses the sandbox.

const LIMIT_DEFAULT = 500000; // KES. Above this a shipper company's admin must approve as well.
const STK_MAX = 250000; // KES, the most one M-Pesa STK push can carry
const FEE = 0.08, ADVANCE = 0.70, WHT = 0.05;
const PENDING_CHECK_SECONDS = 45; // after this, ask Safaricom how an unanswered push ended
const BASES = { sandbox: 'https://sandbox.safaricom.co.ke', production: 'https://api.safaricom.co.ke' };

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS trucks (
    id TEXT PRIMARY KEY, reg TEXT NOT NULL, reg_key TEXT NOT NULL UNIQUE, kind TEXT NOT NULL, tons REAL NOT NULL, base TEXT NOT NULL,
    company_id TEXT, owner_account TEXT, active INTEGER NOT NULL DEFAULT 1, added_by TEXT, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS bookings (
    id TEXT PRIMARY KEY, ref TEXT NOT NULL UNIQUE, status TEXT NOT NULL,
    shipper_company TEXT, shipper_account TEXT, created_by TEXT NOT NULL,
    truck_id TEXT NOT NULL, fleet_company TEXT, fleet_account TEXT,
    origin TEXT NOT NULL, dest TEXT NOT NULL, cargo TEXT NOT NULL, tons REAL NOT NULL,
    price INTEGER NOT NULL, fee INTEGER NOT NULL, paid INTEGER NOT NULL DEFAULT 0,
    approved_by TEXT, admin_approved_by TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
    paid_at INTEGER, loaded_at INTEGER, delivered_at INTEGER)`,
  `CREATE INDEX IF NOT EXISTS bookings_shipper ON bookings(shipper_company, shipper_account)`,
  `CREATE INDEX IF NOT EXISTS bookings_fleet ON bookings(fleet_company, fleet_account)`,
  `CREATE TABLE IF NOT EXISTS payments (
    id TEXT PRIMARY KEY, booking_id TEXT NOT NULL, phone TEXT NOT NULL, amount INTEGER NOT NULL,
    merchant_req TEXT, checkout_req TEXT UNIQUE, status TEXT NOT NULL, result_code TEXT, result_desc TEXT,
    receipt TEXT, paid_by TEXT NOT NULL, created_at INTEGER NOT NULL, done_at INTEGER)`,
  `CREATE INDEX IF NOT EXISTS payments_booking ON payments(booking_id)`,
  `CREATE TABLE IF NOT EXISTS payouts (
    id TEXT PRIMARY KEY, booking_id TEXT NOT NULL, part TEXT NOT NULL, payee_company TEXT, payee_account TEXT,
    method TEXT, dest TEXT, dest_ref TEXT, amount INTEGER NOT NULL, wht INTEGER NOT NULL, net INTEGER NOT NULL,
    status TEXT NOT NULL, orig_conv TEXT UNIQUE, conv_id TEXT, receipt TEXT, receiver TEXT, result_desc TEXT,
    approved_by TEXT, created_at INTEGER NOT NULL, sent_at INTEGER, done_at INTEGER, UNIQUE(booking_id, part))`,
  `CREATE TABLE IF NOT EXISTS payout_accounts (
    company_id TEXT PRIMARY KEY, method TEXT NOT NULL, number TEXT NOT NULL, account_ref TEXT, holder TEXT NOT NULL,
    bank TEXT, verified INTEGER NOT NULL DEFAULT 0, verified_by TEXT, updated_by TEXT, updated_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS money_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT, booking_id TEXT, at INTEGER NOT NULL, who TEXT, what TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS money_log_booking ON money_log(booking_id)`,
  `CREATE TABLE IF NOT EXISTS mpesa_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, kind TEXT NOT NULL, body TEXT NOT NULL)`
];
let ready = false;
async function migrate(env) {
  await env.DB.batch(SCHEMA.map((s) => env.DB.prepare(s)));
  const have = new Set(((await env.DB.prepare(`SELECT name FROM pragma_table_info('companies')`).all()).results || []).map((r) => r.name));
  if (!have.has('approve_limit')) await env.DB.prepare('ALTER TABLE companies ADD COLUMN approve_limit INTEGER').run();
}

const TRUCK_KINDS = { PICKUP: 'Pickup (1–3 t)', CANTER: 'Canter (3–5 t)', LORRY: 'Lorry (7–14 t)', TRAILER: 'Trailer (20–30 t)', FLATBED: 'Flatbed', TANKER: 'Tanker', REEFER: 'Refrigerated' };
const ST = {
  AWAITING_APPROVAL: 'Waiting for the accountant to approve', AWAITING_ADMIN: 'Waiting for the company admin to approve',
  AWAITING_PAYMENT: 'Approved, waiting for payment', PAID: 'Paid, money held until loading', LOADED: 'Loaded, 70% released',
  DELIVERED: 'Delivered, 30% released', CANCELLED: 'Cancelled'
};

// h: helpers from index.js (sessionAccount, json, clean, normPhone, now, randomId, same, allow)
export async function moneyApi(request, env, url, path, body, h) {
  if (!ready) { await migrate(env); ready = true; }
  const { json } = h;

  // Safaricom's callbacks. They carry no login, so the address holds the owner's secret key.
  if (path.startsWith('/api/mpesa/cb/')) return callback(request, env, path, body, h);

  const a = await h.sessionAccount(request, env);
  if (!a) return json({ error: 'Please log in again.' }, 401);
  const who = person(a);
  const get = request.method === 'GET';

  if (get && path === '/api/money/summary') return summary(env, who, h);
  if (get && path === '/api/trucks') return listTrucks(env, who, h);
  if (get && path === '/api/market/trucks') return marketTrucks(env, who, h, url);
  if (get && path === '/api/bookings') return listBookings(env, who, h);
  if (get && path === '/api/payouts') return listPayouts(env, who, h);
  if (get && path === '/api/payout-account') return getPayoutAccount(env, who, h, url);
  if (get && path === '/api/pay/status') return payStatus(env, who, h, url);
  if (get) return json({ error: 'Not found.' }, 404);

  switch (path) {
    case '/api/trucks/add': return addTruck(env, who, body, h);
    case '/api/trucks/remove': return removeTruck(env, who, body, h);
    case '/api/bookings/create': return createBooking(env, who, body, h);
    case '/api/bookings/approve': return approveBooking(env, who, body, h);
    case '/api/bookings/cancel': return cancelBooking(env, who, body, h);
    case '/api/bookings/loaded': return markLoaded(env, who, body, h, url);
    case '/api/bookings/delivered': return markDelivered(env, who, body, h, url);
    case '/api/pay/stk': return payStk(env, who, body, h, url);
    case '/api/payouts/approve': return approvePayout(env, who, body, h, url);
    case '/api/payouts/retry': return retryPayout(env, who, body, h, url);
    case '/api/payout-account': return setPayoutAccount(env, who, body, h);
    case '/api/payout-account/verify': return verifyPayoutAccount(env, who, body, h);
    case '/api/company/limit': return setLimit(env, who, body, h);
  }
  return json({ error: 'Not found.' }, 404);
}

// ---------- who is asking ----------
function person(a) {
  const p = { id: a.id, name: a.name, role: a.role, phone: a.phone || '', companyId: a.company_id || null, coRole: a.company_role || null, coKind: a.company_kind || null, verified: !!a.company_verified };
  p.owner = a.role === 'SUPER_ADMIN';
  p.shipper = a.role === 'SHIPPER';
  p.shipCo = p.shipper && p.coKind === 'SHIPPER';
  p.fleetCo = p.coKind === 'FLEET';
  p.ownerOp = a.role === 'OWNER_OPERATOR' && !p.companyId;
  p.canBook = p.shipper && (!p.shipCo || ['ADMIN', 'STAFF'].includes(p.coRole));
  p.canPay = p.shipper && (!p.shipCo || ['ADMIN', 'FINANCE'].includes(p.coRole));
  p.canTrucks = p.ownerOp || (p.fleetCo && ['ADMIN', 'MANAGER'].includes(p.coRole));
  p.canLoad = p.ownerOp || (p.fleetCo && ['ADMIN', 'MANAGER', 'DRIVER'].includes(p.coRole));
  p.canApprovePayout = p.fleetCo && ['ADMIN', 'ACCOUNTANT'].includes(p.coRole);
  return p;
}
// Bookings this person may see: their company's (shipper or fleet side), their own, or all for the owner.
function bookingScope(who) {
  if (who.owner) return ['1=1', []];
  if (who.shipper && who.companyId) return ['b.shipper_company = ?1', [who.companyId]];
  if (who.shipper) return ['b.shipper_account = ?1', [who.id]];
  if (who.fleetCo) return ['b.fleet_company = ?1', [who.companyId]];
  if (who.ownerOp) return ['b.fleet_account = ?1', [who.id]];
  return ['1=0', []];
}
async function bookingFor(env, who, id) {
  const [w, p] = bookingScope(who);
  return env.DB.prepare('SELECT b.* FROM bookings b WHERE b.id = ?' + (p.length + 1) + ' AND (' + w + ')').bind(...p, String(id || '')).first();
}
async function log(env, bookingId, who, what, h) {
  await env.DB.prepare('INSERT INTO money_log (booking_id, at, who, what) VALUES (?1,?2,?3,?4)').bind(bookingId, h.now(), who ? who.name : 'M-Pesa', what).run();
}
const kes = (n) => 'KES ' + Math.round(n).toLocaleString('en-KE');
const shares = (price) => { const fee = Math.round(price * FEE), truck = price - fee, adv = Math.round(truck * ADVANCE); return { fee, truck, adv, bal: truck - adv }; };
const regKey = (r) => String(r || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

// ---------- trucks ----------
async function listTrucks(env, who, h) {
  if (!who.canTrucks && !who.owner && !(who.fleetCo)) return h.json({ trucks: [] });
  const q = who.owner ? ['SELECT * FROM trucks WHERE active = 1 ORDER BY created_at DESC LIMIT 500', []]
    : who.fleetCo ? ['SELECT * FROM trucks WHERE active = 1 AND company_id = ?1 ORDER BY created_at DESC', [who.companyId]]
    : ['SELECT * FROM trucks WHERE active = 1 AND owner_account = ?1 ORDER BY created_at DESC', [who.id]];
  const r = await env.DB.prepare(q[0]).bind(...q[1]).all();
  return h.json({ trucks: (r.results || []).map(truckOut), kinds: TRUCK_KINDS });
}
function truckOut(t) { return { id: t.id, reg: t.reg, kind: t.kind, kindLabel: TRUCK_KINDS[t.kind] || t.kind, tons: t.tons, base: t.base }; }
async function addTruck(env, who, b, h) {
  if (!who.canTrucks) return h.json({ error: 'Only a fleet admin, fleet manager or owner-operator can add trucks.' }, 403);
  const reg = h.clean(b.reg, 12).toUpperCase(), key = regKey(reg), kind = String(b.kind || ''), tons = Number(b.tons), base = h.clean(b.base, 60);
  if (!/^[A-Z]{3}[0-9]{3}[A-Z]?$/.test(key) && !/^[A-Z]{2,3}[0-9]{2,4}[A-Z]{0,2}$/.test(key)) return h.json({ error: 'Enter the number plate, like KDA 123A.' }, 400);
  if (!TRUCK_KINDS[kind]) return h.json({ error: 'Pick the type of truck.' }, 400);
  if (!(tons >= 0.5 && tons <= 60)) return h.json({ error: 'Enter how many tons it carries (0.5 to 60).' }, 400);
  if (base.length < 2) return h.json({ error: 'Enter the town the truck is usually based in.' }, 400);
  const old = await env.DB.prepare('SELECT * FROM trucks WHERE reg_key = ?1').bind(key).first();
  if (old && old.active) return h.json({ error: 'That truck is already listed on MizigoHub.' }, 409);
  const id = old ? old.id : 'TK-' + h.randomId(8);
  await env.DB.prepare(`INSERT INTO trucks (id, reg, reg_key, kind, tons, base, company_id, owner_account, active, added_by, created_at)
    VALUES (?1,?2,?3,?4,?5,?6,?7,?8,1,?9,?10) ON CONFLICT(id) DO UPDATE SET reg=?2, kind=?4, tons=?5, base=?6, company_id=?7, owner_account=?8, active=1, added_by=?9, created_at=?10`)
    .bind(id, reg, key, kind, tons, base, who.fleetCo ? who.companyId : null, who.fleetCo ? null : who.id, who.id, h.now()).run();
  return h.json({ ok: true, id });
}
async function removeTruck(env, who, b, h) {
  if (!who.canTrucks) return h.json({ error: 'Not allowed.' }, 403);
  const t = await env.DB.prepare('SELECT * FROM trucks WHERE id = ?1 AND active = 1').bind(String(b.id || '')).first();
  if (!t || (who.fleetCo ? t.company_id !== who.companyId : t.owner_account !== who.id)) return h.json({ error: 'Truck not found.' }, 404);
  const busy = await env.DB.prepare(`SELECT 1 FROM bookings WHERE truck_id = ?1 AND status IN ('AWAITING_APPROVAL','AWAITING_ADMIN','AWAITING_PAYMENT','PAID','LOADED')`).bind(t.id).first();
  if (busy) return h.json({ error: 'This truck has a booking that isn’t finished.' }, 409);
  await env.DB.prepare('UPDATE trucks SET active = 0 WHERE id = ?1').bind(t.id).run();
  return h.json({ ok: true });
}
// Trucks a shipper can book: from verified logistics companies, and from owner-operators.
async function marketTrucks(env, who, h, url) {
  if (!who.shipper && !who.owner) return h.json({ trucks: [] });
  const r = await env.DB.prepare(`SELECT t.*, c.name AS company_name, a.name AS owner_name FROM trucks t
    LEFT JOIN companies c ON c.id = t.company_id LEFT JOIN accounts a ON a.id = t.owner_account
    LEFT JOIN paused p ON p.account_id = t.owner_account
    WHERE t.active = 1 AND ((t.company_id IS NOT NULL AND c.verified = 1 AND c.suspended = 0) OR (t.owner_account IS NOT NULL AND p.account_id IS NULL))
    ORDER BY t.created_at DESC LIMIT 200`).all();
  return h.json({ trucks: (r.results || []).map((t) => ({ ...truckOut(t), by: t.company_name || t.owner_name || '' })), kinds: TRUCK_KINDS });
}

// ---------- bookings ----------
async function companyLimit(env, companyId) {
  const r = await env.DB.prepare('SELECT approve_limit FROM companies WHERE id = ?1').bind(companyId).first();
  return r && r.approve_limit != null ? r.approve_limit : LIMIT_DEFAULT;
}
async function createBooking(env, who, b, h) {
  if (!who.canBook) return h.json({ error: who.shipCo && who.coRole === 'FINANCE' ? 'The accountant approves and pays bookings. A logistics officer or the admin makes them.' : 'Only shippers can book trucks.' }, 403);
  if (who.shipCo && !who.verified) return h.json({ error: 'MizigoHub hasn’t verified your company yet. You can book once it has.' }, 403);
  const t = await env.DB.prepare(`SELECT t.*, c.verified, c.suspended FROM trucks t LEFT JOIN companies c ON c.id = t.company_id WHERE t.id = ?1 AND t.active = 1`).bind(String(b.truck || '')).first();
  if (!t || (t.company_id && (!t.verified || t.suspended))) return h.json({ error: 'That truck isn’t available.' }, 404);
  const origin = h.clean(b.from, 60), dest = h.clean(b.to, 60), cargo = h.clean(b.cargo, 120), tons = Number(b.tons), price = Math.round(Number(b.price));
  if (origin.length < 2 || dest.length < 2) return h.json({ error: 'Enter where the load is picked up and where it goes.' }, 400);
  if (cargo.length < 2) return h.json({ error: 'Say what the cargo is.' }, 400);
  if (!(tons > 0 && tons <= t.tons)) return h.json({ error: 'The weight must be more than 0 and no more than the truck carries (' + t.tons + ' t).' }, 400);
  if (!(price >= 1000 && price <= 10000000)) return h.json({ error: 'Enter a price between KES 1,000 and KES 10,000,000.' }, 400);
  if (await truckTaken(env, t.id, '')) return h.json({ error: 'That truck already has a paid booking. Pick another truck.' }, 409);
  let status = 'AWAITING_PAYMENT';
  if (who.shipCo && who.coRole === 'STAFF') status = 'AWAITING_APPROVAL';
  if (who.shipCo && who.coRole === 'ADMIN') status = 'AWAITING_PAYMENT';
  const id = 'BK-' + h.randomId(10), ref = 'MZB' + h.randomId(6), n = h.now(), s = shares(price);
  await env.DB.prepare(`INSERT INTO bookings (id, ref, status, shipper_company, shipper_account, created_by, truck_id, fleet_company, fleet_account,
    origin, dest, cargo, tons, price, fee, created_at, updated_at, approved_by, admin_approved_by) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?16,?17,?18)`)
    .bind(id, ref, status, who.companyId, who.companyId ? null : who.id, who.id, t.id, t.company_id, t.owner_account, origin, dest, cargo, tons, price, s.fee, n,
      who.coRole === 'ADMIN' ? who.id : null, who.coRole === 'ADMIN' ? who.id : null).run();
  await log(env, id, who, 'Booked ' + t.reg + ' for ' + kes(price) + (status === 'AWAITING_APPROVAL' ? ', sent for approval' : ''), h);
  return h.json({ ok: true, id, ref, status });
}
// A truck is taken once a booking for it has money in, or a payment waiting on a phone. Other bookings for it can't be paid.
async function truckTaken(env, truckId, exceptBooking) {
  return !!(await env.DB.prepare(`SELECT 1 FROM bookings b WHERE b.truck_id = ?1 AND b.id <> ?2 AND (b.status IN ('PAID','LOADED')
    OR (b.status = 'AWAITING_PAYMENT' AND (b.paid > 0 OR EXISTS (SELECT 1 FROM payments p WHERE p.booking_id = b.id AND p.status = 'PENDING'))))`).bind(truckId, exceptBooking).first());
}
async function approveBooking(env, who, b, h) {
  const bk = await bookingFor(env, who, b.id);
  if (!bk || !who.shipCo) return h.json({ error: 'Booking not found.' }, 404);
  if (bk.created_by === who.id) return h.json({ error: 'Someone other than the person who made the booking must approve it.' }, 403);
  const limit = await companyLimit(env, who.companyId);
  if (bk.status === 'AWAITING_APPROVAL') {
    if (!['FINANCE', 'ADMIN'].includes(who.coRole)) return h.json({ error: 'Only the accountant or the company admin can approve.' }, 403);
    const needAdmin = bk.price > limit && who.coRole !== 'ADMIN';
    const next = needAdmin ? 'AWAITING_ADMIN' : 'AWAITING_PAYMENT';
    await env.DB.prepare('UPDATE bookings SET status = ?2, approved_by = ?3, admin_approved_by = ?4, updated_at = ?5 WHERE id = ?1 AND status = ?6')
      .bind(bk.id, next, who.id, who.coRole === 'ADMIN' ? who.id : null, h.now(), bk.status).run();
    await log(env, bk.id, who, 'Approved' + (needAdmin ? '. Above the ' + kes(limit) + ' limit, so the admin must approve too' : ''), h);
    return h.json({ ok: true, status: next });
  }
  if (bk.status === 'AWAITING_ADMIN') {
    if (who.coRole !== 'ADMIN') return h.json({ error: 'This booking is above the approval limit, so the company admin must approve it.' }, 403);
    await env.DB.prepare('UPDATE bookings SET status = ?2, admin_approved_by = ?3, updated_at = ?4 WHERE id = ?1 AND status = ?5').bind(bk.id, 'AWAITING_PAYMENT', who.id, h.now(), bk.status).run();
    await log(env, bk.id, who, 'Approved by the company admin', h);
    return h.json({ ok: true, status: 'AWAITING_PAYMENT' });
  }
  return h.json({ error: 'This booking doesn’t need approval now.' }, 409);
}
async function cancelBooking(env, who, b, h) {
  const bk = await bookingFor(env, who, b.id);
  if (!bk || !(who.shipper || who.owner)) return h.json({ error: 'Booking not found.' }, 404);
  if (!['AWAITING_APPROVAL', 'AWAITING_ADMIN', 'AWAITING_PAYMENT'].includes(bk.status)) return h.json({ error: 'A booking can be cancelled here only before it is paid. Ask MizigoHub about a paid booking.' }, 409);
  if (bk.paid > 0) return h.json({ error: 'Part of this booking is already paid. Ask MizigoHub to cancel it and refund you.' }, 409);
  const pending = await env.DB.prepare(`SELECT 1 FROM payments WHERE booking_id = ?1 AND status = 'PENDING'`).bind(bk.id).first();
  if (pending) return h.json({ error: 'A payment is waiting on a phone. Wait for it to finish first.' }, 409);
  await env.DB.prepare(`UPDATE bookings SET status = 'CANCELLED', updated_at = ?2 WHERE id = ?1`).bind(bk.id, h.now()).run();
  await log(env, bk.id, who, 'Cancelled before payment', h);
  return h.json({ ok: true });
}
async function listBookings(env, who, h) {
  const [w, p] = bookingScope(who);
  const r = await env.DB.prepare(`SELECT b.*, t.reg, t.kind, sc.name AS shipper_co_name, sa.name AS shipper_name, fc.name AS fleet_co_name, fa.name AS fleet_name,
    cb.name AS created_by_name FROM bookings b LEFT JOIN trucks t ON t.id = b.truck_id
    LEFT JOIN companies sc ON sc.id = b.shipper_company LEFT JOIN accounts sa ON sa.id = b.shipper_account
    LEFT JOIN companies fc ON fc.id = b.fleet_company LEFT JOIN accounts fa ON fa.id = b.fleet_account LEFT JOIN accounts cb ON cb.id = b.created_by
    WHERE ${w} ORDER BY b.created_at DESC LIMIT 200`).bind(...p).all();
  const rows = r.results || [];
  const ids = rows.map((x) => x.id);
  const logs = {}, pays = {};
  if (ids.length) {
    const qs = ids.map((_, i) => '?' + (i + 1)).join(',');
    for (const l of ((await env.DB.prepare(`SELECT booking_id, at, who, what FROM money_log WHERE booking_id IN (${qs}) ORDER BY id`).bind(...ids).all()).results || [])) (logs[l.booking_id] = logs[l.booking_id] || []).push({ at: l.at, who: l.who, what: l.what });
    for (const x of ((await env.DB.prepare(`SELECT id, booking_id, amount, status, receipt, result_desc, created_at FROM payments WHERE booking_id IN (${qs}) ORDER BY created_at`).bind(...ids).all()).results || [])) (pays[x.booking_id] = pays[x.booking_id] || []).push({ id: x.id, amount: x.amount, status: x.status, receipt: x.receipt, note: x.result_desc, at: x.created_at });
  }
  const limit = who.shipCo ? await companyLimit(env, who.companyId) : null;
  return h.json({
    me: { name: who.name, canBook: who.canBook, canPay: who.canPay, canLoad: who.canLoad, canTrucks: who.canTrucks, canPayouts: who.canApprovePayout || who.ownerOp || who.owner || (who.fleetCo && who.coRole === 'ADMIN'), mpesa: (() => { const c = darajaConfig(env); return c.ok ? (c.live ? 'live' : 'sandbox') : 'off'; })(), coRole: who.coRole, shipCo: who.shipCo, fleetCo: who.fleetCo, ownerOp: who.ownerOp, owner: who.owner, id: who.id, limit, phone: who.phone ? '0' + who.phone : '' },
    bookings: rows.map((x) => {
      const s = shares(x.price), shipperSide = who.shipper || who.owner;
      return {
        id: x.id, ref: x.ref, status: x.status, statusLabel: ST[x.status] || x.status, from: x.origin, to: x.dest, cargo: x.cargo, tons: x.tons,
        truck: x.reg, truckKind: TRUCK_KINDS[x.kind] || x.kind, fleet: x.fleet_co_name || x.fleet_name || '', shipper: x.shipper_co_name || x.shipper_name || '',
        price: x.price, paid: x.paid, due: Math.max(0, x.price - x.paid), createdBy: x.created_by_name, mine: x.created_by === who.id, createdAt: x.created_at,
        // The truck side sees what it earns, not the shipper's price or MizigoHub's fee.
        fee: shipperSide ? s.fee : undefined, truckShare: s.truck, advance: s.adv, balance: s.bal,
        log: logs[x.id] || [], payments: shipperSide ? (pays[x.id] || []) : []
      };
    })
  });
}

// ---------- paying in: M-Pesa STK push ----------
async function payStk(env, who, b, h, url) {
  if (!who.canPay) return h.json({ error: who.shipCo ? 'Only the accountant or the company admin can pay.' : 'Only shippers pay for bookings.' }, 403);
  const bk = await bookingFor(env, who, b.id);
  if (!bk) return h.json({ error: 'Booking not found.' }, 404);
  if (bk.status !== 'AWAITING_PAYMENT') return h.json({ error: bk.status === 'PAID' ? 'This booking is already paid.' : 'This booking isn’t ready for payment yet.' }, 409);
  if (await truckTaken(env, bk.truck_id, bk.id)) return h.json({ error: 'Another booking has already paid for this truck. Cancel this booking and pick another truck.' }, 409);
  const cfg = darajaConfig(env);
  if (!cfg.ok) return h.json({ error: 'M-Pesa isn’t set up on this site yet.' }, 503);
  if (!(await h.allow(env, 'stk:' + who.id, 6, 600))) return h.json({ error: 'Too many payment requests. Please wait a few minutes.' }, 429);
  const pending = await env.DB.prepare(`SELECT id, created_at FROM payments WHERE booking_id = ?1 AND status = 'PENDING'`).bind(bk.id).first();
  if (pending) {
    await settlePending(env, pending.id, h);
    const still = await env.DB.prepare(`SELECT 1 FROM payments WHERE id = ?1 AND status = 'PENDING'`).bind(pending.id).first();
    if (still) return h.json({ error: 'A payment request is already waiting on a phone. Finish or cancel it there first.', paymentId: pending.id }, 409);
  }
  const phone = h.normPhone(b.phone || who.phone);
  if (!phone || !/^[17]/.test(phone)) return h.json({ error: 'Enter a Safaricom number, like 0712 345 678.' }, 400);
  const fresh = await env.DB.prepare('SELECT paid, price FROM bookings WHERE id = ?1').bind(bk.id).first();
  const due = fresh.price - fresh.paid;
  let amount = b.amount != null ? Math.round(Number(b.amount)) : Math.min(due, STK_MAX);
  if (!(amount >= 1 && amount <= due)) return h.json({ error: 'Enter an amount between KES 1 and ' + kes(due) + '.' }, 400);
  if (amount > STK_MAX) return h.json({ error: 'One M-Pesa payment can’t be more than ' + kes(STK_MAX) + '. Pay the rest in another payment.' }, 400);
  const pid = 'PM-' + h.randomId(10);
  const ts = timestamp();
  let res;
  try {
    res = await daraja(env, cfg, '/mpesa/stkpush/v1/processrequest', {
      BusinessShortCode: cfg.shortcode, Password: btoa(cfg.shortcode + cfg.passkey + ts), Timestamp: ts,
      TransactionType: 'CustomerPayBillOnline', Amount: amount, PartyA: '254' + phone, PartyB: cfg.shortcode, PhoneNumber: '254' + phone,
      CallBackURL: cbUrl(env, url, cfg, 'stk'), AccountReference: bk.ref, TransactionDesc: 'MizigoHub ' + bk.ref
    });
  } catch (e) {
    console.error('stk push failed', e && e.message);
    return h.json({ error: 'M-Pesa didn’t take the request. Please try again.' }, 502);
  }
  if (String(res.ResponseCode) !== '0' || !res.CheckoutRequestID) return h.json({ error: 'M-Pesa said: ' + h.clean(res.errorMessage || res.ResponseDescription || 'request refused', 160) }, 502);
  await env.DB.prepare(`INSERT INTO payments (id, booking_id, phone, amount, merchant_req, checkout_req, status, paid_by, created_at) VALUES (?1,?2,?3,?4,?5,?6,'PENDING',?7,?8)`)
    .bind(pid, bk.id, phone, amount, res.MerchantRequestID || null, res.CheckoutRequestID, who.id, h.now()).run();
  await log(env, bk.id, who, 'Sent an M-Pesa request for ' + kes(amount) + ' to 0' + phone, h);
  return h.json({ ok: true, paymentId: pid, amount, message: 'Check the phone ending ' + phone.slice(-3) + ' and enter the M-Pesa PIN.' });
}
async function payStatus(env, who, h, url) {
  const id = String(url.searchParams.get('id') || '');
  const p = await env.DB.prepare('SELECT * FROM payments WHERE id = ?1').bind(id).first();
  if (!p || !(await bookingFor(env, who, p.booking_id))) return h.json({ error: 'Payment not found.' }, 404);
  if (p.status === 'PENDING') await settlePending(env, p.id, h);
  const q = await env.DB.prepare('SELECT p.status, p.receipt, p.result_desc, p.amount, b.status AS booking_status, b.paid, b.price FROM payments p JOIN bookings b ON b.id = p.booking_id WHERE p.id = ?1').bind(id).first();
  return h.json({ status: q.status, receipt: q.receipt, note: q.result_desc, amount: q.amount, bookingStatus: q.booking_status, paid: q.paid, due: q.price - q.paid });
}
// A push nobody heard back about: ask Safaricom how it ended.
async function settlePending(env, paymentId, h) {
  const p = await env.DB.prepare(`SELECT * FROM payments WHERE id = ?1 AND status = 'PENDING'`).bind(paymentId).first();
  if (!p || h.now() - p.created_at < PENDING_CHECK_SECONDS) return;
  const cfg = darajaConfig(env);
  if (!cfg.ok) return;
  const ts = timestamp();
  let r;
  try { r = await daraja(env, cfg, '/mpesa/stkpushquery/v1/query', { BusinessShortCode: cfg.shortcode, Password: btoa(cfg.shortcode + cfg.passkey + ts), Timestamp: ts, CheckoutRequestID: p.checkout_req }); }
  catch (e) { return; }
  if (r.ResultCode == null) return; // still being processed
  if (String(r.ResultCode) === '0') {
    // The query has no receipt number. The callback brings it; until then the payment counts once, with no receipt.
    await recordStk(env, p.checkout_req, 0, 'Paid (confirmed by checking with M-Pesa)', null, p.amount, h);
  } else await recordStk(env, p.checkout_req, r.ResultCode, r.ResultDesc || 'Not paid', null, null, h);
}
async function recordStk(env, checkoutReq, code, desc, receipt, amount, h) {
  const p = await env.DB.prepare('SELECT * FROM payments WHERE checkout_req = ?1').bind(checkoutReq).first();
  if (!p) return;
  if (p.status !== 'PENDING') { // already settled: only fill in a missing receipt
    if (p.status === 'PAID' && receipt && !p.receipt) await env.DB.prepare('UPDATE payments SET receipt = ?2 WHERE id = ?1').bind(p.id, receipt).run();
    return;
  }
  const ok = String(code) === '0';
  if (!ok) {
    await env.DB.prepare(`UPDATE payments SET status = 'FAILED', result_code = ?2, result_desc = ?3, done_at = ?4 WHERE id = ?1 AND status = 'PENDING'`).bind(p.id, String(code), h.clean(desc, 160), h.now()).run();
    await log(env, p.booking_id, null, 'M-Pesa payment of ' + kes(p.amount) + ' not made: ' + h.clean(desc, 120), h);
    return;
  }
  if (amount != null && Math.round(Number(amount)) !== p.amount) { // paid a different amount than asked: count what came in, and flag it
    await log(env, p.booking_id, null, 'M-Pesa reported ' + kes(amount) + ' for a request of ' + kes(p.amount) + '. MizigoHub will check it.', h);
  }
  const got = amount != null ? Math.round(Number(amount)) : p.amount;
  const upd = await env.DB.prepare(`UPDATE payments SET status = 'PAID', result_code = '0', result_desc = ?2, receipt = ?3, amount = ?4, done_at = ?5 WHERE id = ?1 AND status = 'PENDING'`)
    .bind(p.id, h.clean(desc, 160), receipt || null, got, h.now()).run();
  if (!upd.meta || !upd.meta.changes) return; // another request settled it first
  await env.DB.prepare('UPDATE bookings SET paid = paid + ?2, updated_at = ?3 WHERE id = ?1').bind(p.booking_id, got, h.now()).run();
  const bk = await env.DB.prepare('SELECT * FROM bookings WHERE id = ?1').bind(p.booking_id).first();
  await log(env, bk.id, null, 'M-Pesa payment of ' + kes(got) + ' received' + (receipt ? ' (' + receipt + ')' : ''), h);
  if (bk.status === 'AWAITING_PAYMENT' && bk.paid >= bk.price) {
    await env.DB.prepare(`UPDATE bookings SET status = 'PAID', paid_at = ?2, updated_at = ?2 WHERE id = ?1 AND status = 'AWAITING_PAYMENT'`).bind(bk.id, h.now()).run();
    await log(env, bk.id, null, 'Fully paid. The money is held until the truck is loaded.', h);
  }
}

// ---------- loading and delivery release the truck's money ----------
async function markLoaded(env, who, b, h, url) {
  if (!who.canLoad && !who.owner) return h.json({ error: 'Only the truck’s company or owner can confirm loading.' }, 403);
  const bk = await bookingFor(env, who, b.id);
  if (!bk || who.shipper) return h.json({ error: 'Booking not found.' }, 404);
  if (bk.status !== 'PAID') return h.json({ error: bk.status === 'AWAITING_PAYMENT' ? 'Don’t load yet: the shipper hasn’t paid in full.' : 'This booking can’t be marked as loaded now.' }, 409);
  const upd = await env.DB.prepare(`UPDATE bookings SET status = 'LOADED', loaded_at = ?2, updated_at = ?2 WHERE id = ?1 AND status = 'PAID'`).bind(bk.id, h.now()).run();
  if (!upd.meta.changes) return h.json({ error: 'Already done.' }, 409);
  await log(env, bk.id, who, 'Truck loaded', h);
  const po = await makePayout(env, bk, 'ADV', h, url);
  return h.json({ ok: true, payout: po });
}
async function markDelivered(env, who, b, h, url) {
  if (!who.shipper && !who.owner) return h.json({ error: 'The shipper confirms delivery.' }, 403);
  const bk = await bookingFor(env, who, b.id);
  if (!bk) return h.json({ error: 'Booking not found.' }, 404);
  if (bk.status !== 'LOADED') return h.json({ error: 'Only a loaded booking can be marked as delivered.' }, 409);
  const upd = await env.DB.prepare(`UPDATE bookings SET status = 'DELIVERED', delivered_at = ?2, updated_at = ?2 WHERE id = ?1 AND status = 'LOADED'`).bind(bk.id, h.now()).run();
  if (!upd.meta.changes) return h.json({ error: 'Already done.' }, 409);
  await log(env, bk.id, who, 'Delivery confirmed', h);
  const po = await makePayout(env, bk, 'BAL', h, url);
  return h.json({ ok: true, payout: po });
}
async function makePayout(env, bk, part, h, url) {
  const s = shares(bk.price), amount = part === 'ADV' ? s.adv : s.bal, wht = Math.round(amount * WHT), net = amount - wht, id = 'PO-' + h.randomId(10);
  const r = await env.DB.prepare(`INSERT OR IGNORE INTO payouts (id, booking_id, part, payee_company, payee_account, amount, wht, net, status, created_at) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,'AWAITING',?9)`)
    .bind(id, bk.id, part, bk.fleet_company, bk.fleet_account, amount, wht, net, h.now()).run();
  if (!r.meta.changes) return null;
  await log(env, bk.id, null, (part === 'ADV' ? '70%' : '30%') + ' released to the truck side: ' + kes(net) + ' after ' + kes(wht) + ' withholding tax', h);
  // Owner-operators are paid to their own M-Pesa number straight away. Companies wait for their accountant's approval.
  if (bk.fleet_account) await sendPayout(env, id, null, h, url);
  return id;
}

// ---------- paying out: B2C to an owner-operator's M-Pesa, B2B to a company's Paybill or Till ----------
async function listPayouts(env, who, h) {
  let q;
  if (who.owner) q = ['SELECT p.*, b.ref, b.origin, b.dest AS b_dest, t.reg, c.name AS co, a.name AS acct FROM payouts p JOIN bookings b ON b.id = p.booking_id LEFT JOIN trucks t ON t.id = b.truck_id LEFT JOIN companies c ON c.id = p.payee_company LEFT JOIN accounts a ON a.id = p.payee_account ORDER BY p.created_at DESC LIMIT 300', []];
  else if (who.fleetCo && ['ADMIN', 'ACCOUNTANT'].includes(who.coRole)) q = ['SELECT p.*, b.ref, b.origin, b.dest AS b_dest, t.reg FROM payouts p JOIN bookings b ON b.id = p.booking_id LEFT JOIN trucks t ON t.id = b.truck_id WHERE p.payee_company = ?1 ORDER BY p.created_at DESC', [who.companyId]];
  else if (who.ownerOp) q = ['SELECT p.*, b.ref, b.origin, b.dest AS b_dest, t.reg FROM payouts p JOIN bookings b ON b.id = p.booking_id LEFT JOIN trucks t ON t.id = b.truck_id WHERE p.payee_account = ?1 ORDER BY p.created_at DESC', [who.id]];
  else return h.json({ payouts: [] });
  const r = await env.DB.prepare(q[0]).bind(...q[1]).all();
  const acct = who.fleetCo ? await env.DB.prepare('SELECT * FROM payout_accounts WHERE company_id = ?1').bind(who.companyId).first() : null;
  return h.json({
    canApprove: who.canApprovePayout, owner: who.owner, account: acct ? acctOut(acct) : null,
    payouts: (r.results || []).map((p) => ({ id: p.id, ref: p.ref, route: p.origin + ' → ' + p.b_dest, truck: p.reg, part: p.part, amount: p.amount, wht: p.wht, net: p.net, status: p.status, receipt: p.receipt, receiver: p.receiver, note: p.result_desc, to: p.dest ? (p.method === 'B2C' ? 'M-Pesa 0' + p.dest.slice(-9) : p.method + ' ' + p.dest + (p.dest_ref ? ' · ' + p.dest_ref : '')) : '', payee: p.co || p.acct || undefined, createdAt: p.created_at, doneAt: p.done_at }))
  });
}
async function approvePayout(env, who, b, h, url) {
  if (!who.canApprovePayout) return h.json({ error: 'Only the company’s accountant or admin can approve payouts.' }, 403);
  const p = await env.DB.prepare('SELECT * FROM payouts WHERE id = ?1 AND payee_company = ?2').bind(String(b.id || ''), who.companyId).first();
  if (!p) return h.json({ error: 'Payout not found.' }, 404);
  if (p.status !== 'AWAITING') return h.json({ error: 'This payout isn’t waiting for approval.' }, 409);
  return sendPayout(env, p.id, who, h, url, true);
}
async function retryPayout(env, who, b, h, url) {
  if (!who.owner) return h.json({ error: 'Only MizigoHub can send a failed payout again.' }, 403);
  const p = await env.DB.prepare(`SELECT * FROM payouts WHERE id = ?1 AND status = 'FAILED'`).bind(String(b.id || '')).first();
  if (!p) return h.json({ error: 'No failed payout with that number.' }, 404);
  await env.DB.prepare(`UPDATE payouts SET status = 'AWAITING', orig_conv = NULL, conv_id = NULL WHERE id = ?1 AND status = 'FAILED'`).bind(p.id).run();
  return sendPayout(env, p.id, who, h, url, true);
}
async function sendPayout(env, id, who, h, url, reply) {
  const out = (o, s) => (reply ? h.json(o, s) : o);
  const p = await env.DB.prepare('SELECT * FROM payouts WHERE id = ?1').bind(id).first();
  const cfg = darajaConfig(env);
  if (!cfg.ok || !cfg.b2c) return out({ error: 'M-Pesa payouts aren’t set up on this site yet. The payout is saved and waits.' }, 503);
  let method, dest, destRef = null, body;
  if (p.payee_account) {
    const acc = await env.DB.prepare('SELECT phone FROM accounts WHERE id = ?1').bind(p.payee_account).first();
    if (!acc || !acc.phone) return out({ error: 'The owner-operator has no phone number on file.' }, 409);
    method = 'B2C'; dest = '254' + acc.phone;
  } else {
    const pa = await env.DB.prepare('SELECT * FROM payout_accounts WHERE company_id = ?1').bind(p.payee_company).first();
    if (!pa) return out({ error: 'The company has no payout account yet. The company admin adds it under Payouts.' }, 409);
    if (!pa.verified) return out({ error: 'MizigoHub hasn’t checked the company’s payout account yet. The payout waits until it has.' }, 409);
    method = pa.method === 'TILL' ? 'B2B_TILL' : 'B2B_PAYBILL'; dest = pa.number; destRef = pa.method === 'TILL' ? null : (pa.account_ref || null);
  }
  const orig = 'MZ' + h.randomId(14);
  // Claim the payout first, so two clicks can't send it twice.
  const claim = await env.DB.prepare(`UPDATE payouts SET status = 'SENDING', method = ?2, dest = ?3, dest_ref = ?4, orig_conv = ?5, approved_by = ?6, sent_at = ?7 WHERE id = ?1 AND status = 'AWAITING'`)
    .bind(id, method, dest, destRef, orig, who ? who.id : 'automatic', h.now()).run();
  if (!claim.meta.changes) return out({ error: 'This payout is already being sent.' }, 409);
  const common = { SecurityCredential: cfg.credential, Amount: p.net, PartyA: cfg.b2c, QueueTimeOutURL: cbUrl(env, url, cfg, 'timeout'), ResultURL: cbUrl(env, url, cfg, 'result') };
  if (method === 'B2C') body = { OriginatorConversationID: orig, InitiatorName: cfg.initiator, CommandID: 'BusinessPayment', PartyB: dest, Remarks: 'MizigoHub payout', Occasion: id, ...common };
  else body = { Initiator: cfg.initiator, CommandID: method === 'B2B_TILL' ? 'BusinessBuyGoods' : 'BusinessPayBill', SenderIdentifierType: '4', RecieverIdentifierType: method === 'B2B_TILL' ? '2' : '4', PartyB: dest, AccountReference: (destRef || 'MizigoHub').slice(0, 13), Remarks: 'MizigoHub payout ' + id, ...common };
  let res;
  try { res = await daraja(env, cfg, method === 'B2C' ? '/mpesa/b2c/v3/paymentrequest' : '/mpesa/b2b/v1/paymentrequest', body); }
  catch (e) { res = { errorMessage: e && e.message || 'no answer' }; }
  if (String(res.ResponseCode) !== '0') {
    const why = h.clean(res.errorMessage || res.ResponseDescription || 'request refused', 160);
    await env.DB.prepare(`UPDATE payouts SET status = 'FAILED', result_desc = ?2, done_at = ?3 WHERE id = ?1`).bind(id, why, h.now()).run();
    await log(env, p.booking_id, who, 'Payout of ' + kes(p.net) + ' not sent: ' + why, h);
    return out({ error: 'M-Pesa didn’t take the payout: ' + why }, 502);
  }
  await env.DB.prepare('UPDATE payouts SET conv_id = ?2 WHERE id = ?1').bind(id, res.ConversationID || null).run();
  await log(env, p.booking_id, who, 'Payout of ' + kes(p.net) + ' sent to M-Pesa' + (who ? ', approved by ' + who.name : ''), h);
  return out({ ok: true, status: 'SENDING' });
}

// ---------- company payout account (Paybill, Till or a bank's Paybill), checked by MizigoHub ----------
const BANK_PAYBILLS = { 'Equity Bank': '247247', 'KCB': '522522', 'Co-operative Bank': '400200', 'NCBA': '880100', 'Absa': '303030', 'Stanbic': '600100', 'I&M Bank': '542542', 'Family Bank': '222111', 'DTB': '516600', 'Standard Chartered': '329329' };
function acctOut(a) { return { method: a.method, number: a.number, accountRef: a.account_ref || '', holder: a.holder, bank: a.bank || '', verified: !!a.verified, updatedAt: a.updated_at }; }
async function getPayoutAccount(env, who, h, url) {
  const co = who.owner ? String(url.searchParams.get('company') || '') : who.companyId;
  if (!co || !(who.owner || (who.fleetCo && ['ADMIN', 'ACCOUNTANT'].includes(who.coRole)))) return h.json({ account: null, banks: BANK_PAYBILLS });
  const a = await env.DB.prepare('SELECT * FROM payout_accounts WHERE company_id = ?1').bind(co).first();
  return h.json({ account: a ? acctOut(a) : null, banks: BANK_PAYBILLS });
}
async function setPayoutAccount(env, who, b, h) {
  if (!(who.fleetCo && who.coRole === 'ADMIN')) return h.json({ error: 'Only the company admin can set the payout account.' }, 403);
  const method = ['PAYBILL', 'TILL', 'BANK'].includes(b.method) ? b.method : '';
  let number = String(b.number || '').replace(/\D/g, ''), ref = h.clean(b.accountRef, 20).replace(/\s+/g, ''), bank = '';
  const holder = h.clean(b.holder, 120);
  if (!method) return h.json({ error: 'Pick Paybill, Till or bank account.' }, 400);
  if (method === 'BANK') {
    bank = h.clean(b.bank, 40);
    if (!BANK_PAYBILLS[bank]) return h.json({ error: 'Pick the bank.' }, 400);
    number = BANK_PAYBILLS[bank];
    if (!/^\d{6,20}$/.test(ref)) return h.json({ error: 'Enter the company’s bank account number.' }, 400);
  } else if (!/^\d{5,7}$/.test(number)) return h.json({ error: 'Enter the ' + (method === 'TILL' ? 'Till' : 'Paybill') + ' number (5 to 7 digits).' }, 400);
  if (method === 'PAYBILL' && !ref) return h.json({ error: 'Enter the account number to use with the Paybill.' }, 400);
  if (method === 'TILL') ref = '';
  if (holder.length < 3) return h.json({ error: 'Enter the name the account is registered in. It must be the company’s name.' }, 400);
  await env.DB.prepare(`INSERT INTO payout_accounts (company_id, method, number, account_ref, holder, bank, verified, verified_by, updated_by, updated_at) VALUES (?1,?2,?3,?4,?5,?6,0,NULL,?7,?8)
    ON CONFLICT(company_id) DO UPDATE SET method=?2, number=?3, account_ref=?4, holder=?5, bank=?6, verified=0, verified_by=NULL, updated_by=?7, updated_at=?8`)
    .bind(who.companyId, method, number, ref || null, holder, bank || null, who.id, h.now()).run();
  await log(env, null, who, 'Company payout account changed for ' + who.companyId + '; waits for MizigoHub to check it', h);
  return h.json({ ok: true, verified: false });
}
async function verifyPayoutAccount(env, who, b, h) {
  if (!who.owner) return h.json({ error: 'Only MizigoHub checks payout accounts.' }, 403);
  const r = await env.DB.prepare('UPDATE payout_accounts SET verified = ?2, verified_by = ?3 WHERE company_id = ?1').bind(String(b.company || ''), b.ok === false ? 0 : 1, who.id).run();
  if (!r.meta.changes) return h.json({ error: 'That company has no payout account.' }, 404);
  return h.json({ ok: true });
}
async function setLimit(env, who, b, h) {
  if (!(who.shipCo && who.coRole === 'ADMIN')) return h.json({ error: 'Only the company admin can change the approval limit.' }, 403);
  const v = Math.round(Number(b.limit));
  if (!(v >= 0 && v <= 100000000)) return h.json({ error: 'Enter an amount in shillings.' }, 400);
  await env.DB.prepare('UPDATE companies SET approve_limit = ?2 WHERE id = ?1').bind(who.companyId, v).run();
  return h.json({ ok: true, limit: v });
}
async function summary(env, who, h) {
  if (!who.owner) return h.json({ error: 'Not allowed.' }, 403);
  const n = async (sql) => ((await env.DB.prepare(sql).first()) || {}).n || 0;
  const accts = await env.DB.prepare('SELECT p.*, c.name FROM payout_accounts p JOIN companies c ON c.id = p.company_id ORDER BY p.updated_at DESC').all();
  return h.json({
    held: await n(`SELECT COALESCE(SUM(paid),0) AS n FROM bookings WHERE status IN ('PAID','LOADED')`) - await n(`SELECT COALESCE(SUM(amount),0) AS n FROM payouts p JOIN bookings b ON b.id = p.booking_id WHERE b.status IN ('PAID','LOADED') AND p.status IN ('SENDING','PAID')`),
    paidIn: await n(`SELECT COALESCE(SUM(amount),0) AS n FROM payments WHERE status = 'PAID'`),
    paidOut: await n(`SELECT COALESCE(SUM(net),0) AS n FROM payouts WHERE status = 'PAID'`),
    wht: await n(`SELECT COALESCE(SUM(wht),0) AS n FROM payouts WHERE status = 'PAID'`),
    failed: await n(`SELECT COUNT(*) AS n FROM payouts WHERE status = 'FAILED'`),
    mpesa: darajaConfig(env).ok ? (darajaConfig(env).live ? 'live' : 'sandbox') : 'off',
    accounts: (accts.results || []).map((a) => ({ company: a.company_id, name: a.name, ...acctOut(a) }))
  });
}

// ---------- Safaricom callbacks ----------
async function callback(request, env, path, body, h) {
  const m = path.match(/^\/api\/mpesa\/cb\/([A-Za-z0-9_-]{16,128})\/(stk|result|timeout)$/);
  const key = String(env.DARAJA_CALLBACK_KEY || '');
  if (!m || !key || !h.same(m[1], key)) return h.json({ error: 'Not found.' }, 404);
  const kind = m[2];
  await env.DB.prepare('INSERT INTO mpesa_events (at, kind, body) VALUES (?1,?2,?3)').bind(h.now(), kind, JSON.stringify(body).slice(0, 4000)).run();
  const ack = () => h.json({ ResultCode: 0, ResultDesc: 'Accepted' });
  if (kind === 'stk') {
    const c = body && body.Body && body.Body.stkCallback;
    if (!c || !c.CheckoutRequestID) return ack();
    const item = (n) => { const x = ((c.CallbackMetadata && c.CallbackMetadata.Item) || []).find((i) => i && i.Name === n); return x ? x.Value : null; };
    await recordStk(env, String(c.CheckoutRequestID), c.ResultCode, c.ResultDesc || '', item('MpesaReceiptNumber') ? String(item('MpesaReceiptNumber')) : null, item('Amount'), h);
    return ack();
  }
  const r = body && body.Result;
  if (!r) return ack();
  const p = await env.DB.prepare(`SELECT * FROM payouts WHERE status = 'SENDING' AND (orig_conv = ?1 OR conv_id = ?2)`).bind(String(r.OriginatorConversationID || ''), String(r.ConversationID || '')).first();
  if (!p) return ack();
  const params = {};
  const list = r.ResultParameters && r.ResultParameters.ResultParameter;
  (Array.isArray(list) ? list : list ? [list] : []).forEach((x) => { if (x && x.Key) params[x.Key] = x.Value; });
  if (kind === 'timeout' || String(r.ResultCode) !== '0') {
    const why = kind === 'timeout' ? 'M-Pesa timed out' : h.clean(r.ResultDesc || 'failed', 160);
    await env.DB.prepare(`UPDATE payouts SET status = 'FAILED', result_desc = ?2, done_at = ?3 WHERE id = ?1 AND status = 'SENDING'`).bind(p.id, why, h.now()).run();
    await log(env, p.booking_id, null, 'Payout of ' + kes(p.net) + ' failed: ' + why + '. MizigoHub will send it again.', h);
    return ack();
  }
  const receiver = h.clean(params.ReceiverPartyPublicName || params.CreditPartyPublicName || params.ReceiverPartyName || '', 120);
  await env.DB.prepare(`UPDATE payouts SET status = 'PAID', receipt = ?2, receiver = ?3, result_desc = ?4, done_at = ?5 WHERE id = ?1 AND status = 'SENDING'`)
    .bind(p.id, h.clean(r.TransactionID || params.TransactionReceipt || '', 30), receiver || null, h.clean(r.ResultDesc || 'Paid', 160), h.now()).run();
  await log(env, p.booking_id, null, 'Payout of ' + kes(p.net) + ' paid' + (r.TransactionID ? ' (' + h.clean(r.TransactionID, 30) + ')' : '') + (receiver ? ' to ' + receiver : ''), h);
  return ack();
}

// ---------- Daraja client ----------
function darajaConfig(env) {
  const c = {
    key: env.DARAJA_CONSUMER_KEY, secret: env.DARAJA_CONSUMER_SECRET, shortcode: env.DARAJA_SHORTCODE, passkey: env.DARAJA_PASSKEY,
    b2c: env.DARAJA_B2C_SHORTCODE, initiator: env.DARAJA_INITIATOR_NAME, credential: env.DARAJA_SECURITY_CREDENTIAL, cbKey: env.DARAJA_CALLBACK_KEY
  };
  c.live = env.DARAJA_ENV === 'production';
  c.base = env.DARAJA_BASE_URL_FOR_TESTS && !c.live ? env.DARAJA_BASE_URL_FOR_TESTS : BASES[c.live ? 'production' : 'sandbox'];
  c.ok = !!(c.key && c.secret && c.shortcode && c.passkey && c.cbKey && String(c.cbKey).length >= 16);
  if (!(c.b2c && c.initiator && c.credential)) c.b2c = null;
  return c;
}
let token = null;
async function daraja(env, cfg, path, payload) {
  if (!token || token.base !== cfg.base || token.key !== cfg.key || token.until < Date.now()) {
    const r = await fetch(cfg.base + '/oauth/v1/generate?grant_type=client_credentials', { headers: { Authorization: 'Basic ' + btoa(cfg.key + ':' + cfg.secret) } });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.access_token) throw new Error('M-Pesa login failed (' + r.status + ')');
    token = { value: j.access_token, base: cfg.base, key: cfg.key, until: Date.now() + (Number(j.expires_in || 3599) - 60) * 1000 };
  }
  const r = await fetch(cfg.base + path, { method: 'POST', headers: { Authorization: 'Bearer ' + token.value, 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  if (r.status === 401) token = null;
  return r.json().catch(() => ({ errorMessage: 'M-Pesa answered ' + r.status }));
}
function cbUrl(env, url, cfg, kind) { return (env.PUBLIC_URL || url.origin).replace(/\/+$/, '') + '/api/mpesa/cb/' + cfg.cbKey + '/' + kind; }
// Safaricom wants the time in Kenya (UTC+3) as YYYYMMDDHHmmss.
function timestamp() { return new Date(Date.now() + 3 * 3600e3).toISOString().replace(/[-:T]/g, '').slice(0, 14); }
