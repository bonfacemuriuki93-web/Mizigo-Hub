/* MizigoHub site languages: English, Kiswahili, French.
 *
 * Every page loads this file in its <head>. The page is written in English; when a visitor picks Kiswahili or
 * French, this file loads that language's word list (/lang/sw.js or /lang/fr.js) and swaps the English text on
 * the page for it, including text the app draws later (screens, pop-ups, messages). The choice is kept in the
 * browser (localStorage "mzLang") and used on every page.
 *
 * Word lists are built from i18n/ in the repository (see i18n/README.md). Text that isn't in the list stays in
 * English. Add ?i18n=debug to the address to list the text that wasn't translated in the browser console.
 *
 * Text inside an element with translate="no" or data-i18n="off" is never changed (names, numbers, chat replies).
 */
(function () {
  'use strict';
  var LANGS = { en: 'English', sw: 'Kiswahili', fr: 'Français' };
  var VERSION = 'c95c1057e1'; // set by i18n/build.mjs from the word lists, so browsers fetch new lists after a change
  var KEY = 'mzLang';
  var doc = document, root = doc.documentElement;
  // The word lists sit next to this file: /lang/sw.js and /lang/fr.js.
  var BASE = ((doc.currentScript && doc.currentScript.src) || '/i18n.js').replace(/i18n\.js([?#].*)?$/, '');
  var qs = (function () { try { return new URLSearchParams(location.search); } catch (e) { return null; } })();
  var debug = qs && qs.get('i18n') === 'debug';

  function stored() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function pick() {
    var q = qs && qs.get('lang');
    if (q && LANGS[q]) { try { localStorage.setItem(KEY, q); } catch (e) {} return q; }
    var s = stored();
    if (s && LANGS[s]) return s;
    // Nothing chosen yet: follow the browser's own language if it is Kiswahili or French.
    var nav = (navigator.languages && navigator.languages[0]) || navigator.language || '';
    nav = String(nav).toLowerCase().slice(0, 2);
    return nav === 'sw' || nav === 'fr' ? nav : 'en';
  }

  var lang = pick();
  var dicts = {};          // lang -> compiled word list
  var loading = {};        // lang -> [callbacks]
  var orig = new WeakMap(); // text node -> English text it had; element -> {attr: English value}
  var missing = debug ? new Set() : null;
  var busy = false, observer = null, started = false;

  root.lang = lang;
  if (lang !== 'en') {
    // Hide the page for a moment so English doesn't flash before the word list arrives.
    root.classList.add('mz-i18n-wait');
    var st = doc.createElement('style');
    st.textContent = 'html.mz-i18n-wait body{visibility:hidden}';
    (doc.head || root).appendChild(st);
    setTimeout(function () { root.classList.remove('mz-i18n-wait'); }, 2500);
  }

  // ---------- word lists ----------
  function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function norm(s) { return s.replace(/\s+/g, ' ').trim(); }

  function compile(raw) {
    var d = { x: Object.create(null), h: Object.create(null), p: [], pb: Object.create(null), lens: {}, seg: null, cache: new Map() };
    var k;
    for (k in raw.x) d.x[k] = raw.x[k];
    for (k in (raw.h || {})) d.h[k] = raw.h[k];
    (raw.p || []).forEach(function (pair) {
      // "From {1} to {2}" -> /^From ([\s\S]+?) to ([\s\S]+?)$/
      // Two parts side by side ("{2}{3}") can't be told apart, so they are read as one; the second stays empty.
      var parts = pair[0].split(/\{(\d+)\}/), src = '^', order = [];
      for (var i = 0; i < parts.length; i++) {
        if (i % 2) {
          if (i > 1 && parts[i - 1] === '') { order.push(-Number(parts[i])); continue; }
          src += '([\\s\\S]*?)'; order.push(Number(parts[i]));
        } else src += esc(parts[i]);
      }
      // A pattern that is mostly blanks ("{1} is {2}") would match almost any sentence, so it is left out.
      var letters = parts.filter(function (x, i) { return i % 2 === 0; }).join('').replace(/[^A-Za-z]/g, '').length;
      if (letters < 2 || (parts[0] === '' && parts[parts.length - 1] === '' && letters < 8)) return;
      var re; try { re = new RegExp(src + '$'); } catch (e) { return; }
      var lead = parts[0].slice(0, 3), item = { re: re, out: pair[1], order: order };
      d.lens[lead.length] = 1;
      (d.pb[lead] = d.pb[lead] || []).push(item);
    });
    // Phrases that can sit inside a longer sentence the app joins together.
    var segs = (raw.s || []).filter(function (s) { return d.x[s] !== undefined; }).sort(function (a, b) { return b.length - a.length; });
    if (segs.length) {
      var body = segs.map(esc).join('|');
      try { d.seg = new RegExp('(?<![A-Za-z\\u00C0-\\u024F])(?:' + body + ')(?![A-Za-z\\u00C0-\\u024F])', 'g'); }
      catch (e) { try { d.seg = new RegExp('(?:' + body + ')', 'g'); } catch (e2) { d.seg = null; } }
    }
    return d;
  }

  // French joins "de" and "à" with "le" and "les" when the parts are put together.
  var FIX = {
    fr: function (x) { return x.replace(/\b([dD])e le /g, '$1u ').replace(/\b([dD])e les /g, '$1es ').replace(/\b([àÀ]) le /g, function (m, a) { return a === 'À' ? 'Au ' : 'au '; }).replace(/\b([àÀ]) les /g, function (m, a) { return a === 'À' ? 'Aux ' : 'aux '; }); }
  };
  function load(l, cb) {
    if (!dicts[l] && window.mzDict && window.mzDict[l]) { dicts[l] = compile(window.mzDict[l]); dicts[l].fix = FIX[l]; }
    if (l === 'en' || dicts[l]) return cb();
    if (loading[l]) return loading[l].push(cb);
    loading[l] = [cb];
    var s = doc.createElement('script');
    s.src = BASE + 'lang/' + l + '.js?v=' + VERSION;
    s.async = true;
    var done = function () {
      var raw = window.mzDict && window.mzDict[l];
      if (raw) { dicts[l] = compile(raw); dicts[l].fix = FIX[l]; }
      var list = loading[l]; loading[l] = null;
      list.forEach(function (f) { f(); });
    };
    s.onload = done; s.onerror = done;
    (doc.head || root).appendChild(s);
  }

  // ---------- turning one piece of English into the chosen language ----------
  var WORDY = /\b(the|is|are|to|your|you|can|not|this|of|for|with|and|has|was|be|from|will|it|they|their|at)\b/i;
  function resolve(d, text, deep) {
    if (d.x[text] !== undefined) return d.x[text];
    if (d.cache.has(text)) return d.cache.get(text);
    var out = null;
    var lists = [d.pb[text.slice(0, 3)], d.lens[2] && d.pb[text.slice(0, 2)], d.lens[1] && d.pb[text.slice(0, 1)], d.pb['']];
    for (var li = 0; li < lists.length && out === null; li++) {
      var list = lists[li]; if (!list) continue;
      for (var i = 0; i < list.length; i++) {
        var m = list[i].re.exec(text);
        if (!m) continue;
        var vals = {}, g = 0, ok = true;
        for (var j = 0; j < list[i].order.length && ok; j++) {
          var o = list[i].order[j];
          if (o < 0) { vals[-o] = ''; continue; }
          var v = m[++g], t = deep < 3 ? resolve(d, norm(v), deep + 1) : null;
          // A filled-in part is a name, a number or a short phrase. If it is a whole English sentence we can't
          // translate, this pattern only matched by chance: try the next one.
          if (t === null && WORDY.test(v)) ok = false;
          vals[o] = t === null ? v : (/^\s/.test(v) ? ' ' : '') + t + (/\s$/.test(v) ? ' ' : '');
        }
        if (!ok) continue;
        out = list[i].out.replace(/\{(\d+)\}/g, function (_, n) { return vals[n] !== undefined ? vals[n] : ''; });
        if (d.fix) out = d.fix(out);
        break;
      }
    }
    // A mark in front ("✓ ", "📦 ", "· ") that the word list doesn't have: look up the words after it.
    var mk = out === null && text.match(/^[^A-Za-z0-9(«"'“‘]+(?=[A-Za-z0-9(])/);
    if (mk) { var r2 = resolve(d, text.slice(mk[0].length), deep); if (r2 !== null) out = mk[0] + r2; }
    // Several pieces joined with " · " or as sentences: translate each piece on its own.
    if (out === null && deep < 3) {
      var seps = [' · ', '. ', ': '];
      for (var si = 0; si < seps.length && out === null; si++) {
        var sep = seps[si], bits = text.split(sep);
        if (bits.length < 2) continue;
        var any = false, fine = true;
        var tb = bits.map(function (b, bi) {
          var piece = sep === '. ' && bi < bits.length - 1 ? b + '.' : b;
          var r = piece.trim() ? resolve(d, norm(piece), deep + 1) : null;
          if (r !== null) { any = true; return sep === '. ' && bi < bits.length - 1 ? r.replace(/\.$/, '') : r; }
          if (WORDY.test(piece)) fine = false;
          return b;
        });
        if (any && fine) out = tb.join(sep);
      }
    }
    if (out === null && deep === 0 && d.seg) {
      var hit = false;
      var r = text.replace(d.seg, function (s) { hit = true; return d.x[s]; });
      if (hit) out = r;
    }
    if (deep === 0) d.cache.set(text, out);
    return out;
  }

  function tr(d, value) {
    var t = norm(value);
    if (!t || !/[A-Za-z]/.test(t)) return null;
    var r = resolve(d, t, 0);
    if (r === null) { if (missing && !missing.has(t)) { missing.add(t); } return null; }
    // Keep the spaces around the text, so words next to links and bold text don't run together.
    var lead = value.match(/^\s*/)[0], tail = value.match(/\s*$/)[0];
    return (lead ? ' ' : '') + r + (tail ? ' ' : '');
  }

  var SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, CODE: 1, PRE: 1, NOSCRIPT: 1, TEMPLATE: 1 };
  var ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
  function off(el) {
    for (var e = el; e && e.nodeType === 1; e = e.parentNode) {
      if (SKIP[e.tagName] || e.getAttribute('translate') === 'no' || e.getAttribute('data-i18n') === 'off' || e.isContentEditable) return true;
    }
    return false;
  }
  var INLINE = { B: 1, STRONG: 1, I: 1, EM: 1, A: 1, BR: 1, SMALL: 1, SPAN: 1, U: 1, SUP: 1, SUB: 1 };
  function inlineOnly(el) {
    var kids = el.children; if (!kids.length) return false;
    for (var i = 0; i < kids.length; i++) if (!INLINE[kids[i].tagName] || kids[i].children.length) return false;
    return true;
  }

  var last = new WeakMap(); // text node -> what this file last wrote into it
  function textNode(n, d) {
    var o = orig.get(n), mine = o !== undefined && n.nodeValue === last.get(n);
    var en = mine ? o : n.nodeValue; // if the app wrote new text since, that new text is the English
    if (d === null) { if (mine && n.nodeValue !== o) n.nodeValue = o; return; }
    var t = tr(d, en);
    if (t === null) { if (mine) n.nodeValue = o; return; }
    orig.set(n, en); last.set(n, t);
    if (n.nodeValue !== t) n.nodeValue = t;
  }

  function element(el, d) {
    if (off(el)) return;
    // Attributes people read: placeholders, tooltips, labels for screen readers.
    var saved = orig.get(el);
    for (var i = 0; i < ATTRS.length; i++) {
      var a = ATTRS[i];
      if (!el.hasAttribute(a)) continue;
      var cur = el.getAttribute(a), mine = saved && saved[a] !== undefined && cur === saved[a + '#'];
      var en = mine ? saved[a] : cur;
      if (d === null) { if (mine) el.setAttribute(a, saved[a]); continue; }
      var t = tr(d, en);
      if (t === null) { if (mine) el.setAttribute(a, en); continue; }
      if (!saved) { saved = {}; orig.set(el, saved); }
      saved[a] = en; saved[a + '#'] = norm(t); el.setAttribute(a, saved[a + '#']);
    }
    // A choice with no value of its own: keep its English text as the value the app reads.
    if (el.tagName === 'OPTION' && !el.hasAttribute('value')) el.setAttribute('value', el.textContent);
    if (el.tagName === 'INPUT' && (el.type === 'button' || el.type === 'submit') && el.value) {
      var ev = saved && saved.value !== undefined ? saved.value : el.value;
      if (d === null) { if (saved && saved.value !== undefined) el.value = saved.value; }
      else { var tv = tr(d, ev); if (tv !== null) { if (!saved) { saved = {}; orig.set(el, saved); } saved.value = ev; el.value = norm(tv); } }
    }
  }

  // A sentence with bold or a link inside it is looked up whole first, so the words can be put in the right order.
  var PLAIN = { B: 1, STRONG: 1, I: 1, EM: 1, SPAN: 1, SMALL: 1, BR: 1, U: 1 };
  function plainOnly(el) {
    for (var i = 0; i < el.children.length; i++) if (!PLAIN[el.children[i].tagName] || el.children[i].children.length) return false;
    return true;
  }
  function escHtml(x) { return x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function block(el, d) {
    if (!d || !inlineOnly(el) || off(el)) return false;
    var o = orig.get(el), en = o && o.html !== undefined && el.innerHTML === o.done ? o.html : el.innerHTML;
    var key = norm(en);
    var t = d.h[key];
    if (t === undefined && plainOnly(el)) {
      // A sentence the app split with bold or a styled part: translate it whole, without the styling,
      // rather than leave it half in one language and half in another.
      var box = doc.createElement('div'); box.innerHTML = en;
      var txt = norm(box.textContent);
      if (txt && d.x[txt] === undefined) {
        var parts = [].map.call(el.childNodes, function (c) { return norm(c.textContent || ''); }).filter(Boolean);
        var whole = d.x[txt] !== undefined ? d.x[txt] : (txt.length < 400 ? resolve(d, txt, 1) : null);
        var split = parts.every(function (p) { return d.x[p] !== undefined || !/[A-Za-z]{2}/.test(p); });
        if (whole !== null && !split && (d.x[txt] !== undefined || el.children.length <= 3)) t = escHtml(whole);
      }
    }
    if (t === undefined) return false;
    if (!o) { o = {}; orig.set(el, o); }
    o.html = en; o.done = t;
    if (el.innerHTML !== t) el.innerHTML = t;
    return true;
  }
  function unblock(el) {
    var o = orig.get(el);
    if (o && o.html !== undefined && el.innerHTML === o.done) { el.innerHTML = o.html; delete o.html; delete o.done; }
  }

  function walk(node, d) {
    if (node.nodeType === 3) { if (node.parentNode && !off(node.parentNode)) textNode(node, d); return; }
    if (node.nodeType !== 1 && node.nodeType !== 9 && node.nodeType !== 11) return;
    if (node.nodeType === 1) {
      if (off(node)) return;
      if (d === null) unblock(node); else if (block(node, d)) { element(node, d); return; }
      element(node, d);
    }
    var tw = doc.createTreeWalker(node, 5, null), n;
    var later = [];
    while ((n = tw.nextNode())) later.push(n);
    for (var i = 0; i < later.length; i++) {
      n = later[i];
      if (n.nodeType === 3) { if (n.parentNode && !off(n.parentNode)) textNode(n, d); }
      else if (n.nodeType === 1) {
        if (d === null) unblock(n); else if (block(n, d)) { element(n, d); continue; }
        element(n, d);
      }
    }
  }

  function current() { return lang === 'en' ? null : dicts[lang] || null; }

  function apply(node) {
    busy = true;
    try { walk(node || doc.body || root, current()); if (doc.title) titleFix(); }
    finally { if (observer) observer.takeRecords(); busy = false; }
  }
  var titleEn = null;
  function titleFix() {
    var d = current();
    if (titleEn === null) titleEn = doc.title;
    if (!d) { doc.title = titleEn; return; }
    var t = tr(d, titleEn); doc.title = t === null ? titleEn : norm(t);
  }

  function watch() {
    if (observer || !window.MutationObserver) return;
    observer = new MutationObserver(function (recs) {
      if (busy) return;
      if (doc.querySelector('[data-lang-picker]:not([data-i18n])')) pickers();
      if (lang === 'en') return;
      var d = current(); if (!d) return;
      busy = true;
      try {
        for (var i = 0; i < recs.length; i++) {
          var r = recs[i];
          if (r.type === 'characterData') { if (r.target.parentNode && !off(r.target.parentNode)) textNode(r.target, d); }
          else if (r.type === 'attributes') { if (r.target.nodeType === 1 && ATTRS.indexOf(r.attributeName) >= 0) element(r.target, d); }
          else for (var j = 0; j < r.addedNodes.length; j++) { var n = r.addedNodes[j]; if (n.isConnected !== false) walk(n, d); }
        }
      } finally { observer.takeRecords(); busy = false; }
    });
    observer.observe(doc.body || root, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }

  // ---------- the language picker ----------
  var styled = false;
  function pickers() {
    var slots = doc.querySelectorAll('[data-lang-picker]');
    if (slots.length && !styled) {
      styled = true;
      var css = doc.createElement('style');
      css.textContent = 'select.mz-lang{font:inherit;font-size:14px;font-weight:700;min-height:38px;padding:6px 8px;border-radius:10px;' +
        'border:1.5px solid currentColor;background:transparent;color:inherit;cursor:pointer;max-width:9.5em}' +
        'select.mz-lang:hover{border-color:#E9A23B}select.mz-lang option{color:#0F172A;background:#fff}' +
        '.mz-lang-corner{position:fixed;top:10px;right:10px;z-index:90;background:#fff;color:#0F172A;border-radius:12px;box-shadow:0 2px 10px rgba(15,23,42,.15)}' +
        '@media (max-width:480px){select.mz-lang{font-size:13px;padding:6px 4px}}';
      (doc.head || root).appendChild(css);
    }
    for (var i = 0; i < slots.length; i++) {
      var slot = slots[i];
      var sel = slot.querySelector('select');
      if (!sel) {
        slot.setAttribute('data-i18n', 'off');
        sel = doc.createElement('select');
        sel.className = 'mz-lang';
        sel.setAttribute('aria-label', 'Language / Lugha / Langue');
        sel.title = 'Language / Lugha / Langue';
        for (var l in LANGS) { var o = doc.createElement('option'); o.value = l; o.lang = l; o.textContent = LANGS[l]; sel.appendChild(o); }
        sel.addEventListener('change', function (e) { set(e.target.value); });
        slot.appendChild(sel);
      }
      sel.value = lang;
    }
  }

  function done() {
    root.classList.remove('mz-i18n-wait');
    pickers();
    try { window.dispatchEvent(new CustomEvent('mzlang', { detail: { lang: lang } })); } catch (e) {}
  }

  function set(l) {
    if (!LANGS[l]) return;
    try { localStorage.setItem(KEY, l); } catch (e) {}
    load(l, function () {
      lang = dicts[l] || l === 'en' ? l : 'en';
      root.lang = lang;
      apply();
      done();
    });
  }

  function start() {
    if (started) return; started = true;
    pickers();
    load(lang, function () {
      if (lang !== 'en' && !dicts[lang]) { lang = 'en'; root.lang = 'en'; }
      apply();
      watch();
      done();
    });
  }

  // Pop-up questions the app asks with the browser's own box.
  ['confirm', 'alert', 'prompt'].forEach(function (f) {
    var native = window[f]; if (!native) return;
    window[f] = function (msg) {
      var d = current(), a = [].slice.call(arguments);
      if (d && typeof msg === 'string') { var t = tr(d, msg); if (t !== null) a[0] = norm(t); }
      return native.apply(window, a);
    };
  });

  window.mzI18n = {
    langs: LANGS,
    lang: function () { return lang; },
    set: set,
    // Translate one piece of English now (for text the app sends elsewhere, like a WhatsApp message).
    t: function (s) { var d = current(); if (!d || typeof s !== 'string') return s; var t = tr(d, s); return t === null ? s : norm(t); },
    missing: function () { return missing ? Array.from(missing) : []; },
    apply: apply
  };

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();
  if (debug) window.addEventListener('load', function () { setTimeout(function () { if (missing && missing.size) console.log('[i18n] not translated (' + lang + '):', Array.from(missing)); }, 3000); });
})();
