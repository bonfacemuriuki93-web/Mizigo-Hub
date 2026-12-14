// The MizigoHub help guide. This is the only thing the help assistant knows about MizigoHub.
// It holds public facts about how the site works, never anyone's account, load or payment.
// When the site changes, change this text too, so the assistant keeps giving right answers.

export const HELP_GUIDE = `
ABOUT MIZIGOHUB
- MizigoHub (mizigohub.africa) is a heavy freight marketplace for Kenya and East Africa. Shippers (people and businesses with cargo) meet verified transporters (logistics companies and owner-operators). Trucks range from 1 ton pickups to 30 ton trailers and container trucks.
- Slogan: "Where shippers and transporters meet."
- MizigoHub is in its pilot. The pilot starts on Nairobi to Mombasa, then Nakuru, Eldoret and Kisumu.
- What is real today: accounts and logins, companies and their teams. Inside the app, loads, trucks, bids and payments are still a demo with sample data while the pilot gets going. To move real cargo now, use "Get a price" on the home page or message MizigoHub on WhatsApp, and the team replies with a price.
- Contact: phone and WhatsApp 0732 300 366 (+254 732 300 366), email info@mizigohub.africa.
- The home page can be read in English or Kiswahili with the language button at the top.

HOW IT WORKS (three steps)
1. Post: the shipper posts a load. Small loads get a fixed price; bigger loads get bids.
2. Match: a verified transporter takes it. The truck and driver are checked at loading.
3. Deliver and get paid: the shipper's money waits in escrow and is released on delivery.

GETTING A PRICE
- On the home page, "Get a price for your load": fill in From, To, truck size, what you are moving and the date. It opens WhatsApp with the details filled in, and MizigoHub replies with a price. Nothing is booked until you agree a price.
- In the app, prices are worked out from road distance, truck type and how full the truck is, with a minimum charge per truck. Every price also covers the diesel for the truck's drive back, because the truck returns whether or not it finds a return load; a return load is a separate booking with its own price. Cross-border (transit) jobs add 10% for border time and paperwork. Container jobs include taking the empty container back to the depot. Hiring a truck for 7 or more days, or by the month, gets a discount of up to 6%.

ACCOUNT TYPES (who can sign up)
- Shipper or cargo owner: books trucks, posts cargo and follows shipments. A shipper can sign up alone (an individual shipper) or with a business name; with a business name they become the business's admin.
- Logistics company (fleet): the person who signs up becomes the company admin. They add trucks and drivers and invite their staff.
- Owner-operator: someone who drives their own truck. Finds cargo and return loads for that truck.
- Freight agent (independent dispatcher): finds cargo for trucks that hire them (they earn 3.5% of the job) and can post cargo for a cargo owner they act for (a 2% agent fee that the owner agrees to, on top of the job price). Paid once the truck is loaded.
- Company staff (fleet manager, accountant, driver, logistics officer) do NOT sign up on their own. Their company admin adds them from "My team" and sends an invite link.
- There is no way to sign up as the platform owner (super admin).

COMPANY SIGN-UP AND CHECKS
- A logistics company, or a shipper that gives a business name, enters the company's KRA PIN (it starts with P, like P051234567X) and its BRS registration number. Each company can register only once.
- MizigoHub checks the PIN and the BRS certificate before verifying the company. Only the company admin and MizigoHub see them.
- For verification a company needs: BRS registration, a KRA PIN in the company's name, and a payout account in the company's name. Individuals (owner-operators, individual shippers) are paid to M-Pesa in their own name.
- Before a first load, MizigoHub checks ID, KRA PIN, logbook, insurance and NTSA inspection for trucks. Every truck and trailer must be registered to the owner's KRA PIN on NTSA records, or come with a lease.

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
- "Book a truck" lets a shipper book a verified truck in four short steps. Only trucks with valid papers are offered. Within Kenya you can pick any of the 47 counties, your phone's location, or type a place. Transit (cross-border) jobs use ports, ICDs, border posts and East African hubs, and need a truck with a valid KRA C28 licence.
- The cargo kinds include parcels, general goods, palletised goods, farm produce, chilled goods, building materials, sand and ballast, containers, fuel, LPG, water and bulk cement.

TRUCKS, THE CARGO BOARD AND "LOADS NEAR ME"
- The cargo board lists cargo posted by shippers, within Kenya and transit.
- "Loads near me" sits at the top of the board for logistics companies and owner-operators: cargo starting within 80 km of where their trucks are going, nearest first, so a truck can carry a paying load on the way back instead of driving back empty.
- Each truck has a "Mark busy" / "Mark available" switch, with an optional date it is back. Busy trucks get no requests.
- A shipper's request goes to the nearest free truck, then the next nearest. If no truck can take it, the load goes on the open board and the shipper gets a WhatsApp message when a truck frees up.
- After accepting a job, a company can say early that a truck "Can't make it". There is no penalty; the load goes back to the top of the board.
- Truck types on MizigoHub include cargo vans, pickups, Canters, refrigerated trucks, box trucks, flatbeds, tippers, ten-wheelers, open-body and tipper trailers, skeleton trailers for 20 ft and 40 ft containers, tankers, curtain-siders, lowbeds, water bowsers and car carriers.
- If a paper is missing or expired, MizigoHub asks for it on WhatsApp and by email. Reply with a photo or PDF and it gets checked. Requests about a company's drivers go to the company, not the driver.
- If a truck breaks down on a trip, the trailer can stay loaded and another prime mover (of the same owner, or hired with the owner's letter) takes it on.

PAYMENTS AND ESCROW
- The shipper pays first: the money goes into escrow before the truck loads. No truck leaves until the money is there.
- The truck is paid in two parts: 70% when the truck is loaded and the waybill photo is in, and 30% within 24 hours of signed delivery.
- Payments are by M-Pesa or bank. Owner-operators are paid to M-Pesa. For logistics companies, a payout waits for the company's accountant, who checks the trip evidence and approves payment to the company's bank account or Paybill.
- MizigoHub's fee is 8% of the job, taken from the job price. On a return load (a truck going back loaded after a MizigoHub trip, instead of driving back empty) the fee is 12%. For containers: after delivering an import box inland, the truck drops the empty at a depot that takes that shipping line's empties, then can collect a packed, sealed export box of any line back toward the port. The seal number is checked at pickup. If the empty has to go back to the port, the truck can't take an export box on the same trip. Big shippers can apply to "Pay in 30 days": a finance partner funds the escrow, the truck is paid on time, and the shipper pays 30 days after delivery plus a 2.5% fee. The partner checks the company first (KRA PIN certificate, certificate of incorporation, 6 months of bank statements and two trade references) and sets a credit limit.
- Taxes: withholding tax on payments through the platform and VAT on MizigoHub's fee are paid to KRA automatically.
- If the truck or driver is at fault, the shipper gets a refund or a new truck at the same price, plus 5% for lost time. If the shipper turns away a truck that matched the booking, the truck owner gets a 20% cancellation fee. Problems at loading can be raised as a dispute with a photo.
- Escrow will be held by a licensed Kenyan bank or payment partner, to be named once the agreement is signed.

FOUNDING TRANSPORTERS (truck owners joining the pilot)
- The first 50 trucks carry every MizigoHub load fee-free for their first six months.
- Founding trucks get first pick of return loads on their route home.
- "Verified by MizigoHub" badge that shippers see.
- KES 1,000 for each new vetted truck you bring that completes its first load.
- Register with "Register my truck" or "Join the truck pilot" on the home page. It takes two minutes with a phone number.
`;
