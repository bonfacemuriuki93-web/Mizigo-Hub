// Builds the word lists the site loads: prototype/lang/sw.js and prototype/lang/fr.js.
// Run from the repository root:  node i18n/build.mjs
// Reads i18n/<lang>.json ({ "English": "translation" }). For Kiswahili it also uses i18n/sw-from-page.json,
// the Kiswahili the home page already had, for any English that sw.json doesn't cover.
// "{1}", "{2}" in a key are parts the app fills in (a name, an amount); the translation puts them where they belong.
import fs from 'fs';
const out = (lang) => {
  const src = JSON.parse(fs.readFileSync(`i18n/${lang}.json`, 'utf8'));
  const page = lang === 'sw' && fs.existsSync('i18n/sw-from-page.json') ? JSON.parse(fs.readFileSync('i18n/sw-from-page.json', 'utf8')) : { x: {}, h: {} };
  const all = { ...page.x, ...src };
  const x = {}, p = [], h = { ...page.h, ...(src.__html || {}) }, s = [];
  for (const [k, v] of Object.entries(all)) {
    if (k.startsWith('__') || typeof v !== 'string' || !v || v === k) continue;
    if (/\{\d+\}/.test(k)) { p.push([k, v]); continue; }
    x[k] = v;
    // Phrases that may sit inside a longer sentence the app puts together: two words or more, or a fragment.
    if (k.length >= 6 && (/\s/.test(k.trim()) || /^[\s,.;:·(]|[\s,;:(]$/.test(k))) s.push(k);
  }
  // Longest pattern first, so "Paid {1} to {2}" wins over "Paid {1}".
  p.sort((a, b) => b[0].replace(/\{\d+\}/g, '').length - a[0].replace(/\{\d+\}/g, '').length);
  const body = JSON.stringify({ x, p, h, s });
  fs.mkdirSync('prototype/lang', { recursive: true });
  fs.writeFileSync(`prototype/lang/${lang}.js`, `/* Built by i18n/build.mjs from i18n/${lang}.json. Don't edit by hand. */\nwindow.mzDict=window.mzDict||{};window.mzDict.${lang}=${body};\n`);
  console.log(lang, Object.keys(x).length, 'phrases', p.length, 'patterns', Object.keys(h).length, 'html', (body.length / 1024).toFixed(0) + ' KB');
};
import crypto from 'crypto';
for (const l of ['sw', 'fr']) if (fs.existsSync(`i18n/${l}.json`)) out(l);
// Stamp the lists' version into prototype/i18n.js, so browsers load the new lists after a change.
const h = crypto.createHash('sha256');
for (const l of ['sw', 'fr']) if (fs.existsSync(`prototype/lang/${l}.js`)) h.update(fs.readFileSync(`prototype/lang/${l}.js`));
const v = h.digest('hex').slice(0, 10), js = fs.readFileSync('prototype/i18n.js', 'utf8');
fs.writeFileSync('prototype/i18n.js', js.replace(/var VERSION = '[^']*';/, `var VERSION = '${v}';`));
console.log('version', v);
