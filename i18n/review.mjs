// Writes i18n/review.csv: every translated piece, English beside Kiswahili and French, for a fluent speaker to check.
// The "check first" column marks wording about money, terms, tax, insurance, disputes and the law.
// Run from the repository root:  node i18n/review.mjs
import fs from 'fs';
const sw = { ...JSON.parse(fs.readFileSync('i18n/sw-from-page.json', 'utf8')).x, ...JSON.parse(fs.readFileSync('i18n/sw.json', 'utf8')) };
const fr = JSON.parse(fs.readFileSync('i18n/fr.json', 'utf8'));
const LEGAL = /escrow|insur|terms|privacy|tax|KRA|VAT|withh|refund|fee|commission|dispute|ruling|appeal|court|mediation|licen[cs]|payout|pay|paid|price|KES|%|agree|cancel|penalt|credit|finance|loan|bank|M-Pesa|claim|liab|contract|confidential|circumvent|regulat/i;
const keys = [...new Set([...Object.keys(sw), ...Object.keys(fr)])].filter((k) => !k.startsWith('__'));
keys.sort((a, b) => (LEGAL.test(b) - LEGAL.test(a)) || a.localeCompare(b));
const q = (s) => '"' + String(s ?? '').replace(/"/g, '""') + '"';
const rows = [['Check first', 'English', 'Kiswahili', 'French', 'Comment'].map(q).join(',')];
for (const k of keys) rows.push([LEGAL.test(k) ? 'yes' : '', k, sw[k] || '', fr[k] || '', ''].map(q).join(','));
fs.writeFileSync('i18n/review.csv', '\ufeff' + rows.join('\r\n') + '\r\n');
console.log(keys.length, 'rows,', keys.filter((k) => LEGAL.test(k)).length, 'marked to check first');
