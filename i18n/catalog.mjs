// Lists every piece of English a visitor can see on the site, so it can be translated.
// Run from the repository root:  node i18n/catalog.mjs   (needs: npm i acorn acorn-walk jsdom, outside the repo)
// Writes i18n/catalog.json: [{ k: English, f: files, kind }]. Keys with {1}, {2} are sentences the app fills in.
// Also writes i18n/sw-from-page.json: the Kiswahili the home page already had in its data-sw attributes.
import fs from 'fs'; import path from 'path';
import { createRequire } from 'module';
const require = createRequire(process.env.I18N_NODE_MODULES || path.resolve('node_modules') + '/');
const acorn = require('acorn'); const walk = require('acorn-walk'); const { JSDOM } = require('jsdom');
const ROOT = 'prototype'; const OUT = 'i18n/catalog.json';
const files = ['index.html','investor-demo.html','join.html','reset.html','owner-setup.html','tour.js','motion.js'];
const cat = new Map(); // key -> {files:Set, kind}
const PH = (i) => `{${i}}`;
const natural = (s, loose) => {
  const t = s.trim(); if (!/[A-Za-z]{2}/.test(t)) return false;
  if (/^(https?:|\/|#|\.|data:|mailto:|tel:)/.test(t)) return false;
  if (/^[a-z][\w-]*$/.test(t)) return loose && t.length > 2 && /^[a-z]+$/.test(t) && false; // lowercase single token: identifier
  if (/^[A-Z0-9_]+$/.test(t) && t.length < 12 && !/\s/.test(t)) return false; // CONSTANT
  if (/^[\w-]+(\s+[\w-]+)*$/.test(t) && /^[a-z]/.test(t) && !/\s/.test(t)) return false;
  if (/[{};]\s*$/.test(t) && /:/.test(t)) return false; // css
  if (/^[\w.-]+\.(js|css|png|svg|jpg|html|pdf|csv|json)$/.test(t)) return false;
  if (/^[a-z][\w-]*(\s+[a-z][\w-]*)+$/.test(t) && !/\b(the|a|an|to|of|and|or|is|you|your|in|on|for|with|no|not)\b/.test(t) && t.split(/\s+/).every(w=>/-|^[a-z]+$/.test(w)) && /-/.test(t)) return false; // class lists
  return true;
};
const add = (k, f, kind) => { k = k.replace(/\s+/g, ' ').trim(); if (!k || !/[A-Za-z]{2}/.test(k.replace(/\{\d+\}/g,''))) return; if (/^\{\d+\}$/.test(k)) return; const e = cat.get(k) || { files: new Set(), kind }; e.files.add(f); cat.set(k, e); };
// split a string with placeholders \u0001n\u0002 into text runs between html tags
function runs(str) {
  const out = []; const parts = str.split(/<[^>]*>/g);
  for (let p of parts) { p = p.replace(/&nbsp;/g,' '); if (!p.trim()) continue; let i = 0; const k = p.replace(/\u0001(\d+)\u0002/g, () => PH(++i)); out.push(k); }
  // also attribute values: placeholder, title, aria-label, alt
  for (const m of str.matchAll(/\b(placeholder|title|aria-label|alt|data-tip)="([^"]*)"/g)) { let i=0; out.push(m[2].replace(/\u0001(\d+)\u0002/g, () => PH(++i))); }
  return out;
}
function htmlish(s) { return /<\/?[a-z][^>]*>/i.test(s); }
function handleJs(code, f) {
  let ast; try { ast = acorn.parse(code, { ecmaVersion: 'latest', sourceType: 'script', allowReturnOutsideFunction: true }); } catch (e) { console.error('parse fail', f, e.message); return; }
  const done = new WeakSet();
  const flatten = (n, parts) => { if (n.type === 'BinaryExpression' && n.operator === '+') { flatten(n.left, parts); flatten(n.right, parts); } else parts.push(n); return parts; };
  walk.fullAncestor(ast, (node, anc) => {
    if (done.has(node)) return;
    if (node.type === 'BinaryExpression' && node.operator === '+') {
      const parent = anc[anc.length - 2]; if (parent && parent.type === 'BinaryExpression' && parent.operator === '+') return; // handle at top
      const parts = flatten(node, []); if (!parts.some((p) => p.type === 'Literal' && typeof p.value === 'string')) return;
      let s = '', n = 0; for (const p of parts) { if (p.type === 'Literal' && typeof p.value === 'string') { s += p.value; done.add(p); } else if (p.type === 'TemplateLiteral' && p.expressions.length === 0) { s += p.quasis[0].value.cooked; done.add(p); } else s += `\u0001${++n}\u0002`; }
      if (htmlish(s)) runs(s).forEach((k) => natural(k.replace(/\{\d+\}/g,'x')) && add(k, f, 'concat')); else { let i = 0; const k = s.replace(/\u0001(\d+)\u0002/g, () => PH(++i)); if (natural(k.replace(/\{\d+\}/g,' x '))) add(k, f, 'concat'); }
    } else if (node.type === 'TemplateLiteral') {
      let s = ''; node.quasis.forEach((q, i) => { s += q.value.cooked; if (i < node.expressions.length) s += `\u0001${i + 1}\u0002`; });
      if (htmlish(s)) runs(s).forEach((k) => natural(k.replace(/\{\d+\}/g,'x')) && add(k, f, 'tpl')); else { let i = 0; const k = s.replace(/\u0001(\d+)\u0002/g, () => PH(++i)); if (natural(k.replace(/\{\d+\}/g,' x '))) add(k, f, 'tpl'); }
    } else if (node.type === 'Literal' && typeof node.value === 'string') {
      const parent = anc[anc.length - 2];
      if (parent && parent.type === 'Property' && parent.key === node) return;
      if (parent && parent.type === 'MemberExpression' && parent.property === node) return;
      if (parent && parent.type === 'CallExpression' && parent.callee && /^(getElementById|querySelector|querySelectorAll|addEventListener|getItem|setItem|removeItem|createElement|getAttribute|setAttribute|toggle|add|remove|contains|closest|matches|fetch|test|split|replace|join|includes|startsWith|endsWith|indexOf|padStart|toLocaleString|toLocaleDateString|toLocaleTimeString)$/.test(parent.callee.property ? parent.callee.property.name : parent.callee.name)) return;
      if (parent && parent.type === 'BinaryExpression' && /^(===|!==|==|!=)$/.test(parent.operator)) return;
      if (parent && parent.type === 'SwitchCase') return;
      const v = node.value; if (htmlish(v)) runs(v).forEach((k) => natural(k) && add(k, f, 'lit')); else if (natural(v)) add(v, f, 'lit');
    }
  });
}
const fromPage = { x: {}, h: {} };
// Messages the server sends back that the pages show (errors, confirmations).
for (const f of ['worker/index.js']) {
  const src = fs.readFileSync(f, 'utf8');
  for (const m of src.matchAll(/(?:error|message|msg)\s*:\s*(['`])((?:\\.|(?!\1).)*)\1/g)) { let i = 0; const k = m[2].replace(/\$\{[^}]*\}/g, () => PH(++i)).replace(/\\'/g, "'"); if (natural(k)) add(k, f, 'server'); }
}
for (const f of files) {
  const p = path.join(ROOT, f); if (!fs.existsSync(p)) continue; const src = fs.readFileSync(p, 'utf8');
  if (f.endsWith('.js')) { handleJs(src, f); continue; }
  const dom = new JSDOM(src); const d = dom.window.document;
  d.querySelectorAll('script:not([src])').forEach((s) => handleJs(s.textContent, f));
  const tw = d.createTreeWalker(d.body, 4); let t; while ((t = tw.nextNode())) { const pe = t.parentElement; if (pe.closest('script,style,svg text,[translate=no]')) { if (!pe.closest('svg')) continue; } const v = t.nodeValue; if (natural(v, true) || /^[A-Z][a-z]+$/.test(v.trim())) add(v, f, 'html'); }
  d.querySelectorAll('[placeholder],[title],[aria-label],[alt]').forEach((el) => ['placeholder','title','aria-label','alt'].forEach((a) => { const v = el.getAttribute(a); if (v && natural(v, true)) add(v, f, 'attr'); }));
  d.querySelectorAll('[data-sw]').forEach((el) => { const en = el.innerHTML.replace(/\s+/g, ' ').trim(); if (/<[a-z]/i.test(en)) fromPage.h[en] = el.getAttribute('data-sw'); else fromPage.x[el.textContent.replace(/\s+/g, ' ').trim()] = el.getAttribute('data-sw'); });
  const t2 = d.querySelector('title'); if (t2) add(t2.textContent, f, 'title');
  d.querySelectorAll('meta[name=description],meta[property="og:title"],meta[property="og:description"]').forEach((m) => add(m.getAttribute('content'), f, 'meta'));
}
const arr = [...cat.entries()].map(([k, v]) => ({ k, f: [...v.files].join(','), kind: v.kind }));
fs.writeFileSync(OUT, JSON.stringify(arr, null, 0).replace(/\},\{/g, '},\n{'));
fs.writeFileSync('i18n/sw-from-page.json', JSON.stringify(fromPage, null, 1));
const by = {}; arr.forEach((e) => { by[e.f] = (by[e.f] || 0) + 1; });
console.log(arr.length, 'keys', arr.reduce((a, e) => a + e.k.length, 0), 'chars', by);
