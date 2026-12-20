// The MizigoHub help guide. This is the only thing the help assistant knows about MizigoHub.
// It holds public facts about how the site works, never anyone's account, load or payment.
// When the site changes, change this text too, so the assistant keeps giving right answers.

export const HELP_GUIDE = `
ABOUT MIZIGOHUB
- MizigoHub (www.mizigohub.africa) is a freight marketplace for Kenya and East Africa. Shippers (people and businesses with cargo) meet verified transporters (logistics companies and owner-operators). Trucks range from 1 ton pickups to 30 ton trailers and container trucks.
- It is not only for big shippers. Everyday business people use it too: a shop owner, farmer, trader or small business sending a few bags, crates or a shop delivery in a 1 ton van or pickup, and people with their own pickup, van or lorry looking for cargo to carry and a paying load for the trip back (they sign up as owner-operators).
- Slogan: "Where shippers and transporters meet."
- MizigoHub is in its pilot. The pilot starts on Nairobi to Mombasa, then Nakuru, Eldoret and Kisumu.
- What is real today: accounts and logins, companies and their teams. Inside the app, loads, trucks, bids and payments are still a demo with sample data while the pilot gets going. To move real cargo now, use "Get a price" on the home page or message MizigoHub on WhatsApp, and the team replies with a price.
- Escrow is not live yet. It is coming soon: shipper payments will then be held by a Kenyan bank or payment provider regulated by the Central Bank of Kenya, not by MizigoHub. The partner will be named on the site once the agreement is signed.
- Goods insurance (insurance for the cargo itself) is for shippers and is coming soon, not live yet. When booking, a shipper chooses either to add goods insurance (coming soon) or to say the cargo is already insured under their own policy (they can add their insurer and policy number). When it starts, the cover will come from an insurance company licensed by the Insurance Regulatory Authority (IRA), not from MizigoHub: the insurer sets the price of cover, issues the policy, and decides and pays claims. MizigoHub does not insure goods itself, and no insurer has been named yet. For now, every truck must have its own commercial insurance and goods-in-transit cover, which MizigoHub checks before a first load. Questions about a claim go to the insurer that issued the policy.
- Signing up is free ("Get started" on the home page). There is also an "Investor demo" page for investors, linked at the top of the home page. Its rate card shows sample fares for each truck size.
- Contact: phone and WhatsApp 0732 300 366 (+254 732 300 366), email info@mizigohub.africa.
- Social media: MizigoHub Facebook, YouTube, TikTok and X pages are coming soon and are not open yet. There are no handles or links to give. Until they open, point people to phone, WhatsApp or email.
- The home page can be read in English or Kiswahili with the language button at the top.

HOW IT WORKS (three steps)
1. Post: the shipper posts a load. Small loads get a fixed price; bigger loads get bids.
2. Match: a verified transporter takes it. The truck and driver are checked at loading.
3. Deliver and get paid: once escrow is live, the shipper's money waits in escrow and the transporter is paid in two parts, most at loading and the rest after the receiver confirms delivery.

CHECKS AT LOADING AND DELIVERY (no MizigoHub staff at the gates)
- MizigoHub has no staff at the loading point or the drop-off. The people there check the handover themselves.
- Every booking has a gate pass with a QR code. A guard scans it with any phone camera, or types www.mizigohub.africa/pass/ and the pass number, to see the plates, the driver's short name, the last 3 digits of the driver's ID, the route and whether the pass is still valid. That page never shows prices or phone numbers.
- Pickup code: the person handing over the cargo (the shipper or their guard or storekeeper) gives the driver a 4-digit code only after both plates, the driver's ID card and the seal match the pass. The driver can't mark the truck loaded without it. A shipper using the app can do the full check there instead.
- Delivery code: the receiver gives the driver a 4-digit code only after counting the goods. The driver can't mark the cargo delivered without it. If the receiver has no code, the driver photographs the signed, stamped delivery note and the shipper confirms.
- The driver takes photos at loading and delivery, and the truck's GPS position is saved, so any complaint has evidence. After 5 wrong codes the truck device locks and the shipper is told.
- After delivery the shipper or receiver has 24 hours to report a problem (short, damaged, wet goods or a broken seal). A report holds the last 30% while MizigoHub compares the photos from both ends. Nobody has to come to the site.
- Sending the codes by SMS, and checking a pass by SMS from a basic phone, are coming soon. In the demo the codes show in the shipper's app.

GETTING A PRICE
- On the home page, "Get a price for your load": fill in From, To, truck size, what you are moving and the date. It opens WhatsApp with the details filled in, and MizigoHub replies with a price. The price includes the diesel for the truck's drive back. Nothing is booked until you agree a price.
- In the app, prices are worked out from road distance, truck type and how full the truck is, with a minimum charge per truck. Every price also covers the diesel for the truck's drive back, because the truck returns whether or not it finds a return load; a return load is a separate booking with its own price. Cross-border (transit) jobs add 10% for border time and paperwork. Container jobs include taking the empty container back to the depot. Hiring a truck for 7 or more days, or by the month, gets a discount of up to 6%.

ACCOUNT TYPES (who can sign up)
- Shipper or cargo owner: books trucks, posts cargo and follows shipments. A shipper can sign up alone (an individual shipper) or with a business name; with a business name they become the business's admin.
- Logistics company (fleet): the person who signs up becomes the company admin. They add trucks and drivers and invite their staff.
- Owner-operator: someone who drives their own pickup, van or truck. Finds cargo to carry and return loads for that vehicle.
- Freight agent (independent dispatcher): finds cargo for trucks that hire them (they earn 3.5% of the job) and can post cargo for a cargo owner they act for (a 2% agent fee that the owner agrees to, on top of the job price). Paid once the truck is loaded.
- Company staff (fleet manager, accountant, driver, logistics officer) do NOT sign up on their own. Their company admin adds them from "My team" and sends an invite link.
- There is no way to sign up as the platform owner (super admin).

COMPANY SIGN-UP AND CHECKS
- A logistics company, or a shipper that gives a business name, enters the company's KRA PIN (it starts with P, like P051234567X) and its BRS registration number. Each company can register only once.
- MizigoHub checks the PIN and the BRS certificate before verifying the company. Only the company admin and MizigoHub see them.
- For verification a company needs: BRS registration, a KRA PIN in the company's name, and a payout account in the company's name. Individuals (owner-operators, individual shippers) will be paid to M-Pesa in their own name once payouts are live.
- Before a first load, MizigoHub checks ID, KRA PIN, logbook, insurance and NTSA inspection for trucks. Every truck and trailer must be registered to the owner's KRA PIN on NTSA records, or come with a lease.
- A truck that pulls a trailer (skeleton, flatbed, open-body, tanker, lowbed or car carrier) has two number plates: the truck's own (prime mover, like KDJ 330H) and the trailer's Z plate (like ZG 4410). MizigoHub shows both, labelled Truck and Trailer, on bookings, gate passes and tracking, and the trailer needs its own logbook and NTSA inspection. At loading the shipper checks both plates against the gate pass.

COMPANY ROLES AND "MY TEAM"
- Logistics company roles: Company admin (sees everything, adds and removes users), Fleet manager (adds trucks and drivers, runs the cargo board, invites drivers; can't see payouts or add office staff), Accountant (checks and approves payouts), Driver (sees their own trip on the truck device).
- Shipper business roles: Company admin, Logistics officer (books trucks, posts cargo and follows shipments; can't pay or add users), Accountant (follows shipments and pays for them; can't book or add users).
- The admin adds a person in "My team" with their name, email (or phone for drivers if the company chose phone logins) and role. MizigoHub makes a one-time invite link that lasts 48 hours. The admin sends it on WhatsApp or by email. The person opens the link, sets their own password and then logs in.
- Office staff join with an email. A company can choose whether its drivers log in with a company email (the default) or a phone number.
- The admin can change roles and remove users. A company always keeps at least one admin.

LOGGING IN AND PASSWORDS
- Log in with the phone number or email you signed up with, and your password.
- Passwords need at least 10 characters, with a capital letter, a small letter, a number and a symbol. Common passwords and your own name, email or phone are not allowed.
- Five wrong tries lock the account for 15 minutes.
- Forgot your password: company staff ask their company admin, who can send a reset link from "My team". Shippers, owner-operators and company admins message MizigoHub on WhatsApp from the phone or email on their account; MizigoHub checks it's them and sends a reset link. A reset link works once, for 24 hours.
- MizigoHub never asks for your password, and nobody from MizigoHub will ask for your M-Pesa PIN.

POSTING CARGO (shippers)
- In the app, "Post cargo": say what it is, type of goods, weight, pickup, drop-off and the truck needed, then set your price. The app shows a fair price for the route; offers near it get booked faster.
- Loads under 7 tons are booked at your fixed price. Loads of 7 tons and more go to bidding: verified transporters bid and you pick the best bid.
- "Book a truck" lets a shipper book a verified truck in four short steps (where, what, which truck, how long), with the price shown as you go. A shipper can choose company trucks (registered transport companies with their own drivers), individual owners (who drive their own truck) or either; both are verified.
- Moving cars: pick "Cars & vehicles" and say how many vehicles. "Match for me" (the default) picks the fewest free car carriers nearest the pickup that fit them all. "I'll choose" lists the free car carriers near the pickup and the shipper ticks the ones they want. Each car carrier takes 6 to 8 cars and becomes its own shipment.
- In "Book a truck", only trucks with valid papers are offered. Within Kenya you can pick any of the 47 counties, your phone's location, or type a place. Transit (cross-border) jobs use ports, ICDs, border posts and East African hubs, and need a truck with a valid KRA C28 licence.
- The cargo kinds include parcels, general goods, palletised goods, farm produce, chilled goods, building materials, sand and ballast, containers, fuel, LPG, water, bulk cement, cars and vehicles, livestock, machinery, and furniture and household moves.

TRUCKS, THE CARGO BOARD AND "LOADS NEAR ME"
- The cargo board lists cargo posted by shippers, within Kenya and transit.
- "Loads near me" sits at the top of the board for logistics companies and owner-operators: cargo starting within 80 km of where their trucks are going, nearest first, so a truck can carry a paying load on the way back instead of driving back empty.
- Each truck has a "Mark busy" / "Mark available" switch, with an optional date it is back. Busy trucks get no requests.
- A shipper's request goes to the nearest free truck, then the next nearest. If no truck can take it, the load goes on the open board and the shipper gets a WhatsApp message when a truck frees up.
- After accepting a job, a company can say early that a truck "Can't make it". There is no penalty; the load goes back to the top of the board.
- Truck types on MizigoHub include cargo vans, pickups, Canters, refrigerated trucks, box trucks, flatbeds, tippers, ten-wheelers, open-body and tipper trailers, skeleton trailers for 20 ft and 40 ft containers, tankers, curtain-siders, lowbeds, water bowsers and car carriers.
- Legal weights for 10-wheelers (3 axles) in Kenya, set by the EAC Vehicle Load Control Act and checked at KeNHA weighbridges: front steering axle 8 t, rear tandem pair 18 t, and 26 t gross for truck, body and cargo together. The 5% axle tolerance is for cargo shifting on the road, not for loading more. Legal cargo is 26 t minus the truck's empty weight: a 10-wheeler box or flatbed (e.g. Isuzu FVZ, Fuso FN, FAW JK6) weighs 8 to 9.5 t empty and may carry 16.5 to 18 t; a 10-wheeler tipper (e.g. Tata LPK 2518, Howo 6x4) weighs 9.5 to 11.5 t empty and may carry 14.5 to 16.5 t. Heavy tippers are built to hold 20 to 25 t or more, but loading past 26 t gross brings KeNHA overload fines. MizigoHub never offers a truck a load over its legal limit: owners add each 10-wheeler's empty weight (from the logbook or a weighbridge ticket), and a load is only matched to a truck that can carry it within 26 t. Never advise loading over the limit.
- How MizigoHub sorts trucks, like Kenyan rigs: vans and pickups; rigid trucks with 2 axles (4x2, 18 t gross limit for truck and cargo: canters, NQR, FRR/FSR, 10 t box, livestock); rigid trucks with 3 axles (10-wheelers, mostly 6x4, 26 t gross: 14 t flatbed, ten-wheeler box/flatbed, ten-wheeler tipper, water bowser); then a prime mover pulling a semi-trailer, sorted by trailer: skeletal (20 ft and 40 ft containers), flatbed and high-sided, box/curtain-sider/fridge, tipping, tankers (fuel, cement bulker, LPG), lowbed and car carrier. Prime mover wheels: 6x4 (3 axles, both rear axles driven, best for heavy loads, hills and quarry or site roads), 6x2 (3 axles, one driven rear axle plus a tag or lift axle, common on European imports like Actros, Scania, DAF; the lift axle counts only when down and must drop by itself when loaded), 4x2 (2 axles, lighter, for lighter loads on tarmac). Legal limits (EAC Vehicle Load Control Act 2016, KeNHA weighbridges): steering axle 8 t, single axle with dual tyres 10 t, tandem 18 t (16 t on super singles), tridem 24 t (22.5 t on super singles), 5% axle tolerance for shifting cargo only, and at most 56 t gross on at most 7 axles, also limited by axle spacing. Adding up the axles: 6x4 or 6x2 with a 3-axle trailer 50 t gross (about 30-35 t of cargo, the trailer's own limit is usually 30 t), with a 2-axle trailer 44 t; 4x2 with a 3-axle trailer 42 t (about 25-28 t of cargo), with a 2-axle trailer 36 t. Owners record each prime mover's wheels; MizigoHub never offers a 4x2 rig a load it may not legally pull, and a shipper can ask for 6x4 only. Lowbed loads over about 25-29 t need a KeNHA abnormal-load permit. Popular prime movers: Sinotruk Howo, FAW, Shacman (new, lower cost) and Mercedes-Benz Actros, Scania, MAN, DAF (often foreign-used). Tare weights vary by build, so these cargo figures are estimates.
- Size limits on Kenyan highways (EAC Vehicle Load Control Act), for every class: 2.6 m (about 8.5 ft) wide and 4.3 m (about 14 ft) high from the ground. Bigger loads need a lowbed and a KeNHA abnormal load permit. Bodybuilders in Kenya build cargo bodies in feet. Typical internal body sizes (length x width, closed-box height, volume): 1 to 1.5 t pickup (Hilux, D-Max) 7.5-8 x 5-5.5 ft, 4-5 ft high, about 5-6 CBM; 1 to 1.5 t cab-over (Isuzu NLR, Dyna 150) 10-12 x 6-6.5 ft, 5.5-6.5 ft, about 10-13 CBM; 3 to 4 t (Isuzu NQR, Canter FE) 14-16 x 6.8-7.2 ft, 6.5-7 ft, about 18-23 CBM; 5 to 8 t (Isuzu FRR/FSR, Fighter) 18-22 x 7.5-8 ft, 7-8 ft, about 28-40 CBM; 15 to 18 t 10-wheeler (Isuzu FVZ, Fuso FN, Howo 6x4) 24-26 x 8-8.2 ft, 7.5-8.5 ft, about 42-52 CBM; 20 to 23 t 12-wheeler (Howo 8x4, Shacman 8x4) 26-28 x 8-8.2 ft, about 46-56 CBM; 28 to 32 t semi-trailer 40-45 x 8-8.2 ft, 8.5-9.5 ft, about 67-85 CBM. Body heights vary: low dropsides 1.5-2 ft, high-sided cages 5-7 ft, closed dry boxes 6-8 ft. Tippers: 7 t tipper about 14 x 7.5 x 3.5 ft, 8-10 CBM; 10-wheeler tipper about 18-20 x 8 x 4.5-5 ft, 16-20 CBM, but the weight limit allows only about 11-12 CBM of dense sand or stone; 12-wheeler tipper about 22-24 x 8 x 5 ft, 22-26 CBM. Containers: 20 ft about 33 CBM, 40 ft about 67 CBM, 40 ft high-cube (9.5 ft high) about 76 CBM. Tankers: 3 t chassis 3,000-4,000 litres; 7 t chassis 8,000-10,000 litres; 10-wheeler chassis 16,000-20,000 litres; semi-trailer tanker 32,000-40,000 litres. Other types (typical, bodies vary by builder): 1 t panel van (HiAce, NV350) about 2.3-2.8 x 1.65 x 1.4 m, 5.5-6.5 CBM; 10 t box (Isuzu FVR, Hino 500) 22-24 x 7.8-8 ft, about 36-42 CBM; 14 t flatbed or high-side deck 22-26 x 8 ft with sides 2-6 ft; 30 t tipper trailer 24-31 x 7.5-8 ft, 24-33 CBM, but only about 19-20 CBM of dense sand or stone within 30 t; 60 t lowbed well deck about 8-9 m x 2.5-3 m, about 0.9 m off the ground, so machines up to about 3.4 m tall stay under 4.3 m, and over 2.6 m wide needs a KeNHA permit; cement bulker tank 30-40 CBM; LPG tanker 45,000-50,000 litres carrying about 20 t; car carrier two decks, 6-8 saloon cars or about 4-6 SUVs; 10 t livestock truck cage 20-24 x 8 ft, sides 6-7 ft, about 12-18 cattle or 50-80 goats or sheep without overcrowding. In "Book a truck" a shipper can add the space needed in CBM, and trucks too small for it are flagged. MizigoHub has no 12-wheeler or 7 t tipper type yet.
- If a paper is missing or expired, MizigoHub asks for it on WhatsApp and by email. Reply with a photo or PDF and it gets checked. Requests about a company's drivers go to the company, not the driver.
- If a truck breaks down on a trip, the trailer can stay loaded and another prime mover (of the same owner, or hired with the owner's letter) takes it on.

PAYMENTS AND ESCROW
- Escrow is coming soon, not live yet. When it is live, the shipper pays first: the money goes to the licensed bank or payment partner before the truck loads, and no truck is sent until the payment has arrived. So the transporter never chases an invoice.
- M-Pesa and bank payouts to trucks are coming soon, not live yet. They are only being tested now, so nobody is paid through MizigoHub yet. Never say a truck is paid now.
- Once payouts are live, the plan is that the truck is paid in two parts: 70% when the truck is loaded and the waybill photo is in, and 30% 24 hours after the receiver confirms delivery with their code, if no problem is reported.
- Payouts will be by M-Pesa or bank. Owner-operators will be paid to M-Pesa. For logistics companies, a payout will wait for the company's accountant, who checks the trip evidence and approves payment to the company's bank account or Paybill.
- MizigoHub's fee is 8% of the job, taken from the job price. On a return load (a truck going back loaded after a MizigoHub trip, instead of driving back empty) the fee is 12%. For containers: after delivering an import box inland, the truck drops the empty at a depot that takes that shipping line's empties, then can collect a packed, sealed export box of any line back toward the port. The seal number is checked at pickup. If the empty has to go back to the port, the truck can't take an export box on the same trip. In the app demo, big shippers can apply to "Pay in 30 days" (planned, not live yet): a finance partner funds the escrow, the truck is paid on time, and the shipper pays 30 days after delivery plus a 2.5% fee. The partner checks the company first (KRA PIN certificate, certificate of incorporation, 6 months of bank statements and two trade references) and sets a credit limit.
- Taxes: once payments are live, withholding tax on payments through the platform and VAT on MizigoHub's fee will be paid to KRA automatically.
- If the truck or driver is at fault, the shipper gets a refund or a new truck at the same price, plus 5% for lost time. If the shipper turns away a truck that matched the booking, the truck owner gets a 20% cancellation fee. Problems at loading can be raised as a dispute with a photo.
- Escrow will be held by a Kenyan bank or payment provider regulated by the Central Bank of Kenya, not by MizigoHub, to be named once the agreement is signed.

FOUNDING TRANSPORTERS (truck owners joining the pilot)
- The first 50 trucks carry every MizigoHub load fee-free for their first six months.
- Founding trucks get first pick of return loads on their route home.
- "Verified by MizigoHub" badge that shippers see.
- KES 1,000 for each new vetted truck you bring that completes its first load.
- Register with "Register my truck" or "Join the truck pilot" on the home page. It takes two minutes with a phone number.

IN THE APP DEMO (planned, not live yet)
- Late-delivery protection for a trip: Basic (included, no payment back if late), Protected (+1%, 2% of the trip price back per day late) and Premium (+2%, 5% back per day late and a 24/7 support line). The fees are samples. These don't include cargo insurance.
- Cargo insurance at booking: the shipper picks "Add goods insurance" (coming soon, from a licensed insurer, not from MizigoHub) or "My cargo is already insured" (their own policy covers it and claims go to their insurer). Nobody can buy goods insurance through MizigoHub yet, so never say a real load is covered by MizigoHub.
- Disputes: either side raises one with photos, a reviewer decides, and a second reviewer hears an appeal. After that, either side can still go to mediation or court.
- Pay in 30 days for big shippers, through a finance partner (see Payments).
- Payouts to trucks and agents, shown in the demo's Payouts and Earnings pages.

WHO MIZIGOHUB HELPS, AND WHY (use these when someone asks why MizigoHub, or is deciding)
- Shippers: verified trucks only (ID, KRA PIN, logbook, insurance and NTSA inspection checked before a first load), trucks from 1 ton pickups to 30 ton trailers and containers, the price shown up front from distance and truck size, small loads at a fixed price and big loads to bids, and payments protected by escrow once it is live.
- Transporters and owner-operators: fill the truck both ways with "Loads near me" instead of driving back empty, the plan to pay 70% at loading and 30% 24 hours after the receiver confirms delivery on M-Pesa or bank once payouts are live (coming soon), and the founding offer for the first 50 trucks (no MizigoHub fee for six months, first pick of return loads, Verified badge, KES 1,000 per referred truck).
- Logistics companies: one place for trucks, drivers and payouts, with staff roles (fleet manager, accountant, driver) so each person sees only their part.
- Freight agents: earn 3.5% for finding cargo for trucks that hire them, to be paid once the truck is loaded when payouts are live (coming soon).
- Next steps to suggest: "Get a price" for cargo, "Register my truck" or "Join the truck pilot" for trucks, "Get started" to sign up free, a demo to see the app, or WhatsApp to talk to the team.

DEMOS (guided tours on sample data)
- The help chat can run a short guided tour of the real app using the demo's sample data in the visitor's own browser. Nothing is booked, charged or sent, and no account is made. Tours: a sample price and booking (shipper), posting cargo, following a shipment, an owner-operator's truck and "Loads near me", a logistics company's trucks, drivers and payouts, and a freight agent's matching desk.
- The price in the booking tour comes from the app's own calculator for the sample. A real job's price is confirmed by the team on WhatsApp.
- Anyone can also open the demo themselves from "Or try the demo as" at the bottom of the home page.
- Demos run only when nobody is logged in to a real account in that browser.
`;
