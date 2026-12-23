# MIZIGO HUB

A commercial-only freight marketplace for Kenya and the East African Community (EAC), covering everything from 1-ton pickups to 30-ton trailers. It serves big shippers and everyday business people alike: traders with a few bags to send, and owners of a pickup, van or lorry looking for cargo to carry.

MIZIGO HUB connects shippers (manufacturers, distributors, clearing agents, SMEs) with verified fleet owners and drivers, and competes on load security, payments, return-load matching and cross-border compliance.

## Core mechanics

- **Pricing and matching:** fixed rate cards for 1–3 ton local pickups; competitive bidding (RFQ) for 7–30 ton long-haul and cross-border loads. Every fare includes the diesel for the truck's empty drive back; a return load is a separate booking.
- **Backhaul engine:** match trucks with return loads along their route before they leave the destination yard.
- **Escrow and working capital:** shipper funds held in escrow with milestone releases (e.g. 50% on loading and waybill verification, 50% on digital proof of delivery).
- **Trust and compliance:** embedded goods-in-transit insurance (coming soon; cover from a licensed insurer, not from MizigoHub), NTSA and driver vetting, KRA eTIMS invoicing, C2/T1 transit documents, ECTS seal and weighbridge checkpoints.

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
- Loads, trucks, payments and the rest of the app are still demo data kept in each browser.

Settings in Cloudflare (never in this repository): the D1 database ID in `wrangler.jsonc`, and two secrets on the `mizigo-hub` Worker, `OWNER_EMAIL` and `ADMIN_SETUP_KEY` (at least 16 characters).

Local testing: put the two secrets in a `.dev.vars` file (ignored by git) and run `npx wrangler dev`.

## Help assistant (chat bubble)

- The chat bubble at the bottom right answers any question about MizigoHub, helps visitors decide (an honest, never pushy guide that points to the right next step), and runs guided demo tours. It runs on Cloudflare Workers AI (binding `AI` in `wrangler.jsonc`, model in `worker/assistant.js`) and answers only from the help guide in `worker/helpguide.js`. Update that guide whenever the site changes.
- It never reads anyone's login, account, loads or payments, and chat messages are not stored. When it can't answer, or someone wants a person, it shows a WhatsApp button to the MizigoHub team.
- It stays inside Workers AI's free daily allowance: 20 questions per visitor per hour and 150 for the whole site per day (about 8,000 of the 10,000 free Neurons, at about 55 per question). After that the bubble points to WhatsApp until the next day.
- Switch: `HELPER_FOR_EVERYONE` in `prototype/index.html`, now `true`, so every visitor gets the assistant. Setting it to `false` brings back the WhatsApp-only bubble on the home page, with the assistant only for a browser that opened the site with `?helper=1`. `?helper=0` turns it off for one browser either way.
- Demo tours (`prototype/tour.js`): "Show me a demo" in the chat, or a "Start the demo" button when the assistant offers one (it adds a `[[DEMO:name ...]]` marker that the server checks). A tour opens the app's own demo with its sample data in that browser and points at each part of the screen. Nothing is booked, charged or sent, and no account is made. Tours don't run while a real account is logged in. The assistant never states a price itself: the booking tour shows the app's own calculator for a sample, and real prices come from the team on WhatsApp.

## Roadmap

1. **Validation and manual concierge (weeks 1–4):** onboard 30–50 truck owners, match loads manually via a web form and WhatsApp Business.
2. **MVP build (weeks 5–14):** web portal and a locked in-cab truck device (truck-owned phone, rugged tablet optional) on the Nairobi–Mombasa and Nairobi–Nakuru–Eldoret–Kisumu corridors, with escrow payments, GPS tracking and ePOD.
3. **B2B acquisition and EAC expansion (months 4–9):** anchor shippers in Mombasa, guaranteed backhauls for transporters, then the Northern and Central corridors.

## Domains

- **www.mizigohub.africa**: the site's one address (Kenya and East Africa). App links, gate-pass links and the canonical tags use it.
- **mizigohub.africa**: sends visitors to www.mizigohub.africa (301, same page and query). The redirect lives in `worker/index.js`, which is why `run_worker_first` is `true`. Zoho mail stays on mizigohub.africa (info@mizigohub.africa).
- **mizigohub.co.ke** and **www.mizigohub.co.ke**: the Kenyan domain. They redirect to mizigohub.africa (a Cloudflare rule on that zone), which then sends visitors on to www. They can host Kenya-only pages later.

## Maintenance mode
`"vars": { "MAINTENANCE": "on" }` in `wrangler.jsonc` puts the whole site behind a maintenance page (HTTP 503, English and Kiswahili, with the WhatsApp, phone and email contacts). While it is on, `/api/*` answers 503 and does nothing, so no sign-in, sign-up or chat runs. Nothing is deleted.

The platform owner can still get in while it is on. The only sign of the way in is that the "©" in the maintenance page's footer links to `/owner-sign-in`, a plain email and password form. The server, not the page, decides who gets past: while maintenance is on, `/api/login` accepts only the owner account (super admin with the `OWNER_EMAIL` email), and every other account gets the same answer as a wrong password. After the right password, the owner must also enter a 6-digit code emailed to the `OWNER_CODE_EMAIL` secret (it works once, for 10 minutes, with 5 tries; at most 6 codes are sent an hour, and a new code cancels the old one). The email goes through Cloudflare Email Sending (the `EMAIL` binding in `wrangler.jsonc`), from the `CODE_FROM` address, whose domain must be onboarded under Email Service > Email Sending. If the secret, the binding or the sending is missing or fails, nobody gets in. A signed-in owner sees the full site and the owner console; everyone else, including people already logged in before maintenance, still gets the maintenance page and 503 from `/api/*`. Sign-up, invites, password resets, the owner setup and the chat assistant stay off for everyone. To remove this way in, take out `OWNER_DOOR` and `maintenanceGate` (see the commit that added them) or revert that commit.

To bring the full site back, set it to `"off"` (or revert the commit that turned it on) and merge to `main`. The branch `live-before-maintenance` keeps the exact version that was live before (commit 9aa6114).

## Security

- Every answer carries security headers (`worker/security.js`): HTTPS only (HSTS), no framing by other sites, no file-type guessing, a strict referrer rule, a permissions policy, and on pages a Content-Security-Policy that loads scripts, styles, fonts and pictures only from this site, Google Fonts, the Leaflet map on unpkg.com (with a checked hash) and OpenStreetMap tiles. The maintenance page and owner sign-in keep their own stricter policy. No CORS header is ever sent, so other sites can't read `/api/*`.
- Passwords are stored only as salted PBKDF2-SHA256 hashes (100,000 rounds, the most Workers allow). Five wrong passwords within an hour lock an account for 15 minutes; older wrong tries are forgotten.
- Rate limits (table `limits`) are counted in one database statement, so requests sent at the same moment can't get past them. Expired counters are cleared now and then.
- Secrets (`OWNER_EMAIL`, `ADMIN_SETUP_KEY`, `OWNER_CODE_EMAIL`) live only in Cloudflare as Secrets. `.dev.vars` is git-ignored. Only `./prototype` is served; `prototype/.assetsignore` keeps `vendor/README.md` out of it.
- Third-party browser files are in `prototype/vendor` with their npm integrity hashes (see its README).
