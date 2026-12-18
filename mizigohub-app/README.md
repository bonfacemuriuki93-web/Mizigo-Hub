# MizigoHub app (Android first, iOS later)

One Capacitor app that opens the live site, https://www.mizigohub.africa, inside a native shell.
Every site deploy shows up on the website and in the app at the same time, with no store update.

Status (18 Dec 2026): first version. Test APKs are built on GitHub Actions from the `android-app` branch.

## What's in here

| Path | What it is |
| --- | --- |
| `capacitor.config.json` | App id `africa.mizigohub.app`, name MizigoHub, loads the live site, offline page, splash settings, adds `MizigoHubApp/0.1 (Android)` to the browser user agent so the site can tell it's inside the app |
| `www/offline.html` | Page shown when the site can't load (no data). English and Swahili, a "Try again" button, and it reloads by itself when the phone comes back online |
| `android/` | The Android project (Capacitor 9, Android Gradle Plugin 9.4.1, compileSdk/targetSdk 37, minSdk 26 = Android 8.0+) |
| `android/app/src/main/AndroidManifest.xml` | Permissions: internet, location (coarse + fine), camera. No plain-http traffic |
| `android/app/src/main/res/mipmap-*`, `drawable*/splash.png` | PLACEHOLDER icon and splash (green with an orange "M"). Replace with the real logo before release |
| `../.github/workflows/android-debug-apk.yml` | GitHub Actions workflow that builds a test APK |

Plugins included: App (back button, app state), Network (online/offline), Splash Screen, Status Bar.

## Build a test APK

Needs Node 24+, JDK 21 and the Android SDK (Android Studio installs the SDK).

Option A, on a computer with Android Studio:

```
npm install
npx cap sync android
npx cap open android
```

Then in Android Studio: Build > Build App Bundle(s) / APK(s) > Build APK(s).
The file is `android/app/build/outputs/apk/debug/app-debug.apk`. Copy it to the phone and open it
(Android will ask to allow installs from that app once).

Option B, on GitHub (nothing to install): every push to the `android-app` branch that changes this
folder runs "Android debug APK" in the repo's Actions tab. Open the finished run and download the
`mizigohub-debug-apk` artifact (a zip holding `app-debug.apk`).

Command line only: `npm run build:android:debug` (with `ANDROID_HOME` set).

## What reaches the app without a Play Store update

Anything deployed to www.mizigohub.africa: pages, design, text, features, prices, bug fixes in the site.

## What still needs a new Play Store release

- App icon, splash screen, app name, app id
- Adding or removing permissions (location, camera, notifications, background location)
- Adding Capacitor plugins or native code (push notifications, background GPS tracking, M-Pesa native SDK, etc.)
- Changing `capacitor.config.json` (for example the site address, offline page, user agent)
- Capacitor / Android version upgrades, and Google's yearly target-API requirement
- Every release needs `versionCode` raised in `android/app/build.gradle`

## Before the first Play Store release

1. Replace the placeholder icon and splash with the real MizigoHub logo (`npx @capacitor/assets generate` can make all sizes from one 1024x1024 image).
2. Create a release signing key (upload key) and keep it safe; Play App Signing holds the final key.
3. Build a release bundle: `cd android && ./gradlew bundleRelease` (an .aab file).
4. Play Console (owner's steps): app listing, privacy policy URL, Data safety form (location, camera, account data),
   content rating, target audience, and the closed test with testers that new personal accounts need before production.

## Driver features

The planned driver features (live trip location, trip screen, handover photos, push alerts, earnings,
document reminders, traffic and road reports, fuel stations, truck parking) are planned in
[DRIVER-FEATURES.md](DRIVER-FEATURES.md): which ones ship through the website and which need a store
release, what each needs, the order of work and the owner's decisions.

## Known gaps to work on next

- The site itself has no service worker yet, so the app shows the offline page instead of cached content when there's no data.
- Google may reject a pure website wrapper ("minimum functionality"); the offline page, native back button and planned features
  (notifications, GPS tracking) help here.
- Capacitor's docs describe `server.url` as meant for development; it works in production but means the app needs the site to be up.
- iOS: same project, add with `npx cap add ios` on a Mac; Apple is stricter about wrapped websites (guideline 4.2).
