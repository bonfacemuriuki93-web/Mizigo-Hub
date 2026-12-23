// Security headers for every response the site sends (pages, files, /api/* answers and redirects).
// A response that already sets one of these keeps its own value: the maintenance page and the owner sign-in
// have their own, stricter Content-Security-Policy in worker/maintenance.js.
//
// What each one does:
//   Strict-Transport-Security  browsers use HTTPS only for this address for a year (no includeSubDomains, so the
//                              mail subdomains are not affected)
//   X-Content-Type-Options     browsers don't guess file types (stops a file being run as a script)
//   X-Frame-Options and        no other site can show MizigoHub inside a frame (stops click-jacking)
//   frame-ancestors
//   Referrer-Policy            other sites see only www.mizigohub.africa, never the page or anything after "#" or "?"
//   Permissions-Policy         only location (for the pickup point) may be asked for; no microphone, payment, USB, etc.
//   Cross-Origin-Opener-Policy a page opened from MizigoHub can't reach back into it
//   Content-Security-Policy    pages load scripts, styles, fonts and pictures only from MizigoHub itself and the few
//                              places they need (Google Fonts, the Leaflet map from unpkg.com with a checked hash,
//                              OpenStreetMap map tiles), and send data only to MizigoHub. Forms post only here.

export const PAGE_CSP = [
  "default-src 'self'",
  // The pages use inline scripts and onclick handlers, so 'unsafe-inline' stays for now. Scripts from any other
  // site than these are still blocked, and every value the server sends is escaped before it is shown.
  "script-src 'self' 'unsafe-inline' https://unpkg.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://unpkg.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https://*.tile.openstreetmap.org https://unpkg.com",
  "connect-src 'self'",
  "manifest-src 'self'",
  "media-src 'self' blob:",
  "worker-src 'self' blob:",
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  'upgrade-insecure-requests'
].join('; ');

const ALWAYS = {
  'Strict-Transport-Security': 'max-age=31536000',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'geolocation=(self), camera=(self), microphone=(), payment=(), usb=(), serial=(), bluetooth=(), hid=(), midi=()',
  'Cross-Origin-Opener-Policy': 'same-origin'
};

export function secure(resp) {
  if (!resp || resp.status === 101) return resp; // never touch a WebSocket upgrade
  const r = new Response(resp.body, resp); // copies status and headers, and makes the headers writable
  for (const [k, v] of Object.entries(ALWAYS)) if (!r.headers.has(k)) r.headers.set(k, v);
  const type = r.headers.get('Content-Type') || '';
  if (type.includes('text/html') && !r.headers.has('Content-Security-Policy')) r.headers.set('Content-Security-Policy', PAGE_CSP);
  // Only the site's own pages may read /api/* answers. No Access-Control-Allow-* header is ever sent.
  r.headers.delete('Access-Control-Allow-Origin');
  r.headers.delete('Access-Control-Allow-Credentials');
  r.headers.delete('Server-Timing');
  return r;
}
