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

## Roadmap

1. **Validation and manual concierge (weeks 1–4):** onboard 30–50 truck owners, match loads manually via a web form and WhatsApp Business.
2. **MVP build (weeks 5–14):** web portal and a locked in-cab truck device (truck-owned phone, rugged tablet optional) on the Nairobi–Mombasa and Nairobi–Nakuru–Eldoret–Kisumu corridors, with escrow payments, GPS tracking and ePOD.
3. **B2B acquisition and EAC expansion (months 4–9):** anchor shippers in Mombasa, guaranteed backhauls for transporters, then the Northern and Central corridors.

## Domains

- **mizigohub.africa**: the main brand and regional site (Kenya and East Africa). App links and gate-pass checks use it.
- **mizigohub.co.ke**: the Kenyan domain. It redirects to mizigohub.africa for now and can host Kenya-only pages later.
