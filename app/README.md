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

## Not done yet

- Sending push alerts: the server stores each phone's alert token (`/api/device`), but nothing sends alerts
  yet. That needs an Apple push key (from the Apple Developer account) and a Firebase project for Android.
- Background location for drivers on a trip: not included, so Apple's review stays simpler.
