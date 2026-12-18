import type { CapacitorConfig } from '@capacitor/cli';
import { writeFileSync } from 'fs';
import { join } from 'path';

// The MizigoHub apps load the live website, so one site deploy updates the website, the iPhone app and the
// Android app at the same moment. Only changes to this shell (a new plugin, permission, icon or name) need a
// new store build.
//
// To try the app against a test copy of the site instead of the live one, set MZ_SERVER_URL when syncing,
// for example:  MZ_SERVER_URL=https://test.example.workers.dev npx cap sync ios
const serverUrl = process.env.MZ_SERVER_URL || 'https://www.mizigohub.africa';
const host = new URL(serverUrl).host;
// The offline screen's "Try again" goes back to this same address.
writeFileSync(join(__dirname, 'www', 'server-url.js'), 'window.MZ_SITE = ' + JSON.stringify(new URL('/', serverUrl).href) + ';\n');

const config: CapacitorConfig = {
  appId: 'africa.mizigohub.app', // same id for iPhone (bundle id) and Android (application id)
  appName: 'MizigoHub',
  webDir: 'www', // only the offline screen lives in the app itself
  appendUserAgent: 'MizigoHubApp/1.0', // the site checks this to show its app layout
  backgroundColor: '#0B221D',
  server: {
    url: serverUrl,
    // Shown by the app itself when the site can't be reached (no signal), instead of a blank screen.
    errorPath: 'offline.html',
    // Links to these addresses stay inside the app. Anything else (WhatsApp, phone calls, email) opens outside it.
    allowNavigation: [host],
    cleartext: false,
  },
  ios: {
    contentInset: 'never', // the site pads itself for the notch and home bar
    scheme: 'MizigoHub',
    limitsNavigationsToAppBoundDomains: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 3000, // hidden as soon as the site has loaded (app-shell.js), at most 3 seconds
      launchAutoHide: true,
      backgroundColor: '#0B221D',
      showSpinner: false,
    },
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
  },
};

export default config;
