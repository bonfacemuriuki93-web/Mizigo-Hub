# MizigoHub apps (iPhone and Android)

One Capacitor project for both phone apps. The apps open the live website, www.mizigohub.africa, so a normal
site deploy updates the website, the iPhone app and the Android app at the same time. Only changes to this
folder (icons, permissions, plugins, app version) need a new app build and a store update.

## What is where

- `capacitor.config.ts`: app id `africa.mizigohub.app`, the site the app opens, splash and alerts settings.
- `www/offline.html`: the screen shown when the phone has no internet (English and Kiswahili).
- `assets/`: source files for the app icon and splash screen (`npm run assets` rebuilds them).
- `ios/`: the Xcode project (iPhone only, portrait, iOS 16 or later).
- Android: add it to this same folder with `npx cap add android`, so both apps share one setup.

On the website side, the app-only parts live in `prototype/app-shell.js` and `prototype/app-shell.css`
(Account screen with Delete my account, push alerts offer, Face ID unlock, share sheet, phone location,
bottom tab bar). The site shows them only inside the apps, or in a browser with `?app=1` to preview
(`?app=0` turns the preview off). The privacy policy is `prototype/privacy.html`, served at `/privacy`.

## Build the iPhone app (needs a Mac with Xcode and an Apple Developer account)

1. Install Node 24 or later, then in this folder run `npm install`.
2. Run `npx cap sync ios`.
3. Run `npx cap open ios` to open the project in Xcode.
4. In Xcode, select the App target, then Signing & Capabilities: choose your team, and add
   Push Notifications. The app id is `africa.mizigohub.app`.
5. Run it on an iPhone or the simulator. For the App Store, set `aps-environment` in `App.entitlements`
   to `production`, then Product > Archive.

To point a test build at a test copy of the site instead of the live one, run
`MZ_SERVER_URL=https://your-test-copy.example npx cap sync ios`, then build as above.

## Driver features

Built (in the shared web code, so the website and both apps get them):

1. **Live location during a trip:** company drivers only. The app sends the newest point every 30 seconds or
   300 metres (`POST /api/location`), and the company admin and fleet managers see "Drivers on a trip" on
   Trucks & drivers (`GET /api/locations`). Only the latest point is kept; it is deleted when the trip ends,
   after a day, or when the driver leaves the company or deletes their account. The app must stay open on screen.
2. **Trip screen:** next stop with Directions (Apple Maps on iPhone, Google Maps elsewhere), pickup and
   delivery codes as before, and Call or WhatsApp for the pickup contact, receiver, shipper and fleet manager.
3. **Handover photos:** one camera slot per required photo (plates, seal, cargo at loading; seal, unloaded
   goods and an optional delivery note at drop-off), each stamped with time and GPS.
5. **Earnings:** owner-drivers see each trip's 70% and 30% and when the 30% is released. Company drivers see no money.
6. **Paper reminders:** a Papers card shows what ends within 30 days, and the app can remind the driver on the
   phone 30, 7 and 1 day before each paper ends (local reminders, no server or account needed).

Important: trips, trucks and drivers are still sample data kept on each phone. A real driver account sees
"Your company has not paired you with a truck yet" until loads and trips move to the server database.

Planned, not built:

4. **Alerts for loads on the driver's route:** needs real loads on the server, plus the Apple push key and Firebase.
7. **Traffic and road conditions:** driver reports (roadworks, police checks, accidents, floods) can be built
   on the server with no outside service. Live traffic needs a maps service with an account and a key
   (Google Maps Platform or Mapbox): the owner chooses and sets it up.
8. **Fuel stations on the route:** OpenStreetMap data needs no account; partner-station badges come later.
9. **Truck parking and rest stops:** start with MizigoHub's own checked list for Mombasa to Nairobi, then
   let drivers add and rate places.

## Not done yet

- Sending push alerts: the server stores each phone's alert token (`/api/device`), but nothing sends alerts
  yet. That needs an Apple push key (from the Apple Developer account) and a Firebase project for Android.
- Background location for drivers on a trip: not included, so Apple's review stays simpler.
- The "Ask MizigoHub" help button sits over the main trip button at the bottom of the driver screen; it should
  shrink to an icon on the trip screen.
