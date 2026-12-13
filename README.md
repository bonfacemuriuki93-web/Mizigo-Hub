# MIZIGO HUB

A commercial-only heavy freight marketplace for Kenya and the East African Community (EAC), covering everything from 1-ton pickups to 30-ton trailers.

MIZIGO HUB connects shippers (manufacturers, distributors, clearing agents, SMEs) with verified fleet owners and drivers, and competes on load security, payments, return-load matching and cross-border compliance.

## Core mechanics

- **Pricing and matching:** fixed rate cards for 1–3 ton local pickups; competitive bidding (RFQ) for 7–30 ton long-haul and cross-border loads.
- **Backhaul engine:** match trucks with return loads along their route before they leave the destination yard.
- **Escrow and working capital:** shipper funds held in escrow with milestone releases (e.g. 50% on loading and waybill verification, 50% on digital proof of delivery).
- **Trust and compliance:** embedded goods-in-transit insurance, NTSA and driver vetting, KRA eTIMS invoicing, C2/T1 transit documents, ECTS seal and weighbridge checkpoints.

## Planned architecture

| Module | Users | Stack |
| --- | --- | --- |
| Shipper web portal and app | Shippers | Next.js / React, Flutter |
| Fleet owner web portal | Logistics companies | Next.js / React |
| Driver mobile app | Truck drivers | Flutter (Android-first, offline-capable) |
| Backend and integrations | Core system and admin dispatch | Node.js / Python, PostgreSQL + PostGIS, M-Pesa Daraja, bank APIs, Africa's Talking, KRA eTIMS |

## Repository layout

- `prototype/investor-demo.html`: guided, clickable investor demo. One 40ft container from Mombasa to Nairobi: shipper posts the load, verified fleets bid, escrow is funded by M-Pesa, the driver loads and seals, live tracking through Mariakani and Athi River weighbridges, a signed ePOD releases payment, and the fleet owner takes a return load. Ends with unit economics and a sample rate card. Has auto-play for presenting. Mock data only, no backend.
- `prototype/index.html`: interactive single-file demo of the shipper, fleet, dispatcher and driver views. Open it in a browser, no build step needed.

## Accounts and logins

Real accounts run on Cloudflare, in the same Worker that serves the site:

- `worker/index.js` handles `/api/*`: sign up, log in, log out, company teams and invites, the owner's one-time setup, and the owner's lists of companies and accounts. Everything else is served from `prototype/` as before.
- Accounts live in a Cloudflare D1 database (binding `DB`, see `wrangler.jsonc`). Passwords are stored only as salted PBKDF2-SHA256 hashes. Five wrong tries lock an account for 15 minutes. Logins use an HttpOnly, Secure, SameSite=Strict cookie.
- Password rule (`worker/password.js`, copied into the app page): at least 10 characters with a capital letter, a small letter, a number and a symbol, no common passwords, and not the person's name, email or phone. The owner's password needs at least 14 characters.
- Super admin can't be picked at sign-up or from the demo buttons. The only way in is the owner account, made once at `/owner-setup.html` with the email in the `OWNER_EMAIL` secret and the `ADMIN_SETUP_KEY` secret. If `OWNER_EMAIL` changes, old owner logins stop working.
- Companies: a logistics company or a shipper business signs up with its company name, and that person becomes the company admin. Company names must be unique. Only a company admin can add users, from **My team**: they enter a name, phone or email and a role, and get a one-time invite link (48 hours) to send on WhatsApp. The invited person opens `/join`, sets their own password and joins. Accountants and drivers can't sign up on their own. Admins can change roles and remove users, and a company always keeps at least one admin.
- Company roles: logistics company: admin, dispatcher (in-house), accountant, driver. Shipper business: admin, logistics officer, accountant. Owner-operators, freight agents and individual shippers sign up on their own, without a company.
- The owner (super admin) sees every company and account, verifies companies, and can pause a company or an account. Paused users can't log in.
- Loads, trucks, payments and the rest of the main app page are still demo data kept in each browser.

## Bookings and M-Pesa (part 2, test mode)

Real accounts have a **Bookings & M-Pesa** page (`/bookings`), run by `worker/money.js` with its data in the same D1 database:

- Fleet admins, fleet managers and owner-operators list their trucks. Shippers see trucks from verified companies and from owner-operators, and book one at a fixed price.
- Approval chain in a shipper business: the logistics officer books, the accountant approves and pays, and the company admin must also approve bookings above the company's approval limit (KES 500,000 unless the admin changes it). Nobody can approve their own booking. Individual shippers book and pay themselves.
- Paying in: an M-Pesa STK push to the payer's phone. One push carries at most KES 250,000, so larger bookings are paid in parts. If Safaricom's answer is lost, the site asks M-Pesa how the payment ended. Once a booking has money in, its truck can't be paid for by another booking.
- Paying out: MizigoHub keeps 8%. The truck side gets 70% of the rest when it confirms loading and 30% when the shipper confirms delivery, less 5% withholding tax, which is recorded but not yet sent to KRA. Owner-operators are paid to their own M-Pesa number at once (B2C). Logistics companies are paid to a Paybill, Till or bank account in the company's name (B2B), after the owner has checked that account and the company's accountant or admin approves each payout. Changing the account needs a new check.
- Safaricom's callbacks go to `/api/mpesa/cb/<DARAJA_CALLBACK_KEY>/...`; any other address is refused.

Secrets on the Worker, all of type Secret: `DARAJA_CONSUMER_KEY`, `DARAJA_CONSUMER_SECRET`, `DARAJA_SHORTCODE`, `DARAJA_PASSKEY`, `DARAJA_B2C_SHORTCODE`, `DARAJA_INITIATOR_NAME`, `DARAJA_SECURITY_CREDENTIAL` and `DARAJA_CALLBACK_KEY` (a random string of at least 16 letters and numbers). Without them the page works but payments stay off. The site uses Safaricom's sandbox unless the plain variable `DARAJA_ENV` is `production`.

Test site: a separate Worker, `mizigo-hub-test`, runs this code against its own empty database `mizigohub-test` (the `test` environment in `wrangler.jsonc`), so sandbox tests never touch real accounts. In Cloudflare it is connected to this repository with the deploy command `npx wrangler deploy --env test`, and it gets its own `OWNER_EMAIL`, `ADMIN_SETUP_KEY` and `DARAJA_*` secrets with Safaricom's sandbox values. Leave `DARAJA_ENV` unset there.

Still to do before real money: refunds, automatic payout after 72 hours with no answer, sending withholding tax to KRA, and Safaricom's go-live approval for MizigoHub's own Paybill and payout shortcode.

Settings in Cloudflare (never in this repository): the D1 database ID in `wrangler.jsonc`, and two secrets on the `mizigo-hub` Worker, `OWNER_EMAIL` and `ADMIN_SETUP_KEY` (at least 16 characters).

Local testing: put the two secrets in a `.dev.vars` file (ignored by git) and run `npx wrangler dev`.

## Help assistant (chat bubble)

- The chat bubble at the bottom right can answer questions about how MizigoHub works. It runs on Cloudflare Workers AI (binding `AI` in `wrangler.jsonc`, model in `worker/assistant.js`) and answers only from the help guide in `worker/helpguide.js`. Update that guide whenever the site changes.
- It never reads anyone's login, account, loads or payments, and chat messages are not stored. When it can't answer, or someone wants a person, it shows a WhatsApp button to the MizigoHub team.
- It stays inside Workers AI's free daily allowance: 20 questions per visitor per hour and 150 for the whole site per day (about 6,000 of the 10,000 free Neurons). After that the bubble points to WhatsApp until the next day.
- Switch: `HELPER_FOR_EVERYONE` in `prototype/index.html`, now `true`, so every visitor gets the assistant. Setting it to `false` brings back the WhatsApp-only bubble on the home page, with the assistant only for a browser that opened the site with `?helper=1`. `?helper=0` turns it off for one browser either way.

## Roadmap

1. **Validation and manual concierge (weeks 1–4):** onboard 30–50 truck owners, match loads manually via a web form and WhatsApp Business.
2. **MVP build (weeks 5–14):** web portal and a locked in-cab truck device (truck-owned phone, rugged tablet optional) on the Nairobi–Mombasa and Nairobi–Nakuru–Eldoret–Kisumu corridors, with escrow payments, GPS tracking and ePOD.
3. **B2B acquisition and EAC expansion (months 4–9):** anchor shippers in Mombasa, guaranteed backhauls for transporters, then the Northern and Central corridors.

## Domains

- **mizigohub.africa**: the main brand and regional site (Kenya and East Africa). App links and gate-pass checks use it.
- **mizigohub.co.ke**: the Kenyan domain. It redirects to mizigohub.africa for now and can host Kenya-only pages later.
