# Driver features plan (Android and iOS)

Planning only (18 Dec 2026). Nothing here is built yet and no paid service has been signed up for.

The Android and iOS apps are one shell around www.mizigohub.africa, so there are two kinds of work:

- **Website**: built in the site (prototype/ and worker/). It reaches the website, Android and iOS at the
  same deploy, with no store update.
- **Native**: needs native app code, a plugin or a new permission. It ships only in a new Play Store
  (and App Store) release. Native work below is grouped so it needs one store release, not several.

Owner's rules so far:
- A driver who belongs to a company sees no money. The company's accountant handles earnings.
  Owner-drivers see their own earnings.
- Fuel stations, traffic, road conditions, truck rest areas and parking are wanted on the route.

## The nine features

| # | Feature | Where it lives | What it needs |
| --- | --- | --- | --- |
| 1 | Live location shared during a trip | **Native** (one store release) | Background location plugin with a foreground service and a "Sharing your trip location" notification; Android permissions FOREGROUND_SERVICE, FOREGROUND_SERVICE_LOCATION, location (already in the app), and POST_NOTIFICATIONS; a Worker endpoint and D1 table for positions; a map on the shipper's side. Play Console asks for a foreground service declaration and a short video; iOS needs the location background mode. |
| 2 | Trip screen: today's pickup and drop-off, pickup and delivery codes, one-tap call or WhatsApp to the shipper | **Website** | Loads and trips moved from the browser's local demo data into the D1 database (loads and trucks are still demo data today). Call and WhatsApp are plain `tel:` and `wa.me` links, which the app already hands to the phone. |
| 3 | Handover photos of plates, seal and cargo | **Website** (works in the current app) | Photo upload fields that open the camera (the app already has camera permission); photos shrunk on the phone before upload, because of patchy data; storage in Cloudflare R2; uploads that wait and retry when there's no signal. |
| 4 | Push alerts for loads and return loads on the driver's route | **Native** (same store release as 1) | Push notifications plugin with Firebase Cloud Messaging (free) for Android; Apple push for iOS (needs the Apple Developer account); the Worker sends alerts when a new load matches a driver's route. |
| 5 | Earnings per trip and when the last 30% is released, owner-drivers only | **Website** | Account roles: owner-driver, company driver, company owner or accountant. Company drivers never get the money screens, enforced in the Worker, not only hidden. Needs real payment records first (M-Pesa is still "coming soon"). |
| 6 | Reminders before NTSA inspection, insurance or licence expire | **Website**, with alerts through 4 | Expiry dates saved per truck and driver; a daily Cloudflare Cron Trigger sends reminders (push from 4, plus SMS or email if wanted later). |
| 7 | Traffic and road conditions on the route | **Website** | A maps and traffic data service (decision below); a "report" button for drivers (roadworks, police check, accident, road closed) stored in D1, shown on the route, and cleared after some hours. Reports are designed for when the truck is stopped. |
| 8 | Fuel stations on the route, later with partner badges | **Website** | Station list for the corridor, either from the maps service or imported once from free OpenStreetMap data into D1; a "partner" flag added later when deals exist. |
| 9 | Truck parking and rest stops, starting with Mombasa to Nairobi | **Website** | MizigoHub's own list in D1 (name, location, security, toilets, food, price), shown on the route map; drivers can suggest new places for an admin to approve. |

## Rough order of work

1. **Foundation (website):** move loads, trips and trucks from demo data to the D1 database, with
   driver and company roles. Everything else depends on this.
2. **Trip screen and handover photos (website, features 2 and 3):** usable in the app that exists today.
3. **Earnings and document reminders (website, features 5 and 6):** reminders show in the app at first,
   then as push alerts after step 4.
4. **One native release (features 1 and 4):** live trip location and push alerts together, with their
   permissions, so drivers update the app once. This is also the release that goes to the Play Store
   with the real logo.
5. **Route map (website, features 7, 8 and 9):** after the maps provider is chosen. A free first step is
   an "Open in Google Maps" button for turn-by-turn directions, which costs nothing.

## Decisions for the owner

1. **Maps and traffic provider.** Prices as listed on each provider's page on 18 Dec 2026:
   - Google Maps Platform: free monthly allowance per service, then billed (map loads 10,000 free then
     US$7 per 1,000; routes 10,000 free, or 5,000 for the advanced tier; place searches 5,000 free then
     US$32 per 1,000). Needs a billing account with a card. Best-known traffic data in Kenya.
   - TomTom: free tier with no card (200,000 map and traffic tiles, 20,000 routes with traffic a month).
     Its traffic coverage on Kenyan highways needs checking before choosing.
   - OpenStreetMap-based maps: free data, including fuel stations, but no live traffic; driver reports
     would be the only traffic source.
2. **Live location: only during an active trip (suggested) or all the time.** "All the time" needs the
   background location permission, a stricter Play review and a stronger privacy explanation.
3. **Firebase project for push alerts** (free, under a Google account the owner controls).
4. **Who in a company sees earnings:** company owner, a named accountant role, or both.
5. **Who keeps the parking and rest-stop list** up to date, and whether partner fuel stations are a paid
   listing.
6. **Privacy:** the privacy policy and the Play Data safety form must cover trip location, photos and phone
   numbers. Kenya's Data Protection Act may require registering with the Data Commissioner; worth checking.

## What this adds to the store-update list

New permissions and plugins in the native release (step 4): background location plugin, push notifications
plugin, FOREGROUND_SERVICE, FOREGROUND_SERVICE_LOCATION and POST_NOTIFICATIONS. Everything else above ships
through the website.
