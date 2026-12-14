// Keep the address bar clean: links to parts of the home page ("How it works", "Get a price"...)
// scroll there without adding #lpHow and the like to the address. A shared link that has one
// still opens at that part, and the address is then tidied back to mizigohub.africa.
(function () {
  var land = document.getElementById('landing');
  if (!land || !window.history || !history.replaceState) return;
  var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function go(el, smooth) {
    if (window.mzLenis && smooth) window.mzLenis.scrollTo(el);
    else el.scrollIntoView({ behavior: smooth && !still ? 'smooth' : 'auto', block: 'start' });
  }
  land.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var el = a.getAttribute('href').length > 1 && document.getElementById(a.getAttribute('href').slice(1));
    if (!el || !land.contains(el)) return;
    e.preventDefault();
    go(el, true);
  });
  var h = location.hash.slice(1), el = h && /^lp[A-Za-z]+$/.test(h) && document.getElementById(h);
  if (el && land.contains(el)) {
    history.replaceState(null, '', location.pathname + location.search);
    setTimeout(function () { go(el, false); }, 0);
  }
})();

// Home page motion, using GSAP (prototype/vendor/gsap.min.js), on phones and computers alike:
// the top section plays in word by word, sections and cards slide up as they scroll into view,
// the numbers count up when they come into view, and the background map drifts slower than the page.
// Off for people who ask for reduced motion, and nothing is hidden if GSAP fails to load.
(function () {
  if (!window.gsap) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var land = document.getElementById('landing');
  if (!land) return;

  // 1. The top section plays in.
  var hero = land.querySelector('.lp-hero'), h1 = hero && hero.querySelector('h1');
  if (hero && h1) {
    var before = h1.innerHTML, words = [];
    // Wrap each plain word in its own box so it can rise on its own. The gold words stay one piece.
    Array.prototype.slice.call(h1.childNodes).forEach(function (n) {
      if (n.nodeType === 3) {
        var frag = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach(function (w) {
          if (!w) return;
          if (/^\s+$/.test(w)) { frag.appendChild(document.createTextNode(w)); return; }
          var sp = document.createElement('span'); sp.className = 'mz-w'; sp.style.display = 'inline-block'; sp.textContent = w;
          frag.appendChild(sp); words.push(sp);
        });
        h1.replaceChild(frag, n);
      } else if (n.nodeType === 1) { n.style.display = 'inline-block'; words.push(n); }
    });
    hero.style.animation = 'none';
    var q = function (s) { return hero.querySelectorAll(s); };
    var tl = gsap.timeline({ defaults: { ease: 'power3.out' }, onComplete: function () { if (words.length && h1.contains(words[0])) h1.innerHTML = before; } })
      .from(q('.kick'), { autoAlpha: 0, y: -24, duration: 0.6 })
      .from(words, { autoAlpha: 0, yPercent: 80, rotation: 4, duration: 0.8, stagger: 0.07 }, '-=0.3')
      .from(q('.lead'), { autoAlpha: 0, y: 30, duration: 0.7 }, '-=0.45')
      .from(q('.lp-cta > *'), { autoAlpha: 0, y: 30, scale: 0.9, duration: 0.6, stagger: 0.12, ease: 'back.out(1.7)', clearProps: 'transform' }, '-=0.35')
      .from(q('.lp-trust li, .lp-pilot'), { autoAlpha: 0, y: 16, duration: 0.5, stagger: 0.08 }, '-=0.25');
    // If someone switches language mid play-in, finish it first so the language switch keeps clean text.
    document.addEventListener('click', function (e) { if (tl.progress() < 1 && e.target.closest && e.target.closest('#lpLang')) tl.progress(1); }, true);
  }

  // 2. The background map moves slower than the page as you scroll.
  var map = land.querySelector('.bgmap'), ticking = false;
  if (map) {
    window.addEventListener('scroll', function () {
      if (ticking) return; ticking = true;
      requestAnimationFrame(function () {
        ticking = false;
        if (!land.classList.contains('hidden')) gsap.set(map, { y: Math.min(window.scrollY, 1200) * 0.35 });
      });
    }, { passive: true });
  }

  if (!('IntersectionObserver' in window)) return;

  // 3. Sections and cards slide up as they come into view. Only what is not on screen yet, so nothing blinks.
  var off = function (el) { return el.getBoundingClientRect().top > window.innerHeight; };
  var heads = [].slice.call(land.querySelectorAll('.lp-sec .kick, .lp-sec .lp-h2, .lp-sec .lp-sub, .lp-sec .mute, .lp-qform, .lp-sec > .wrap > .lp-cta')).filter(off);
  var cards = [].slice.call(land.querySelectorAll('.lp-steps3 > *, .lp-cards > *, .lp-perks > *')).filter(off);
  if (heads.length) gsap.set(heads, { autoAlpha: 0, y: 50 });
  if (cards.length) gsap.set(cards, { autoAlpha: 0, y: 80, scale: 0.92 });
  var io = new IntersectionObserver(function (entries) {
    var h = [], c = [];
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      (cards.indexOf(e.target) > -1 ? c : h).push(e.target);
    });
    if (h.length) gsap.to(h, { autoAlpha: 1, y: 0, duration: 0.9, ease: 'power3.out', stagger: 0.1, clearProps: 'transform,opacity,visibility' });
    if (c.length) gsap.to(c, { autoAlpha: 1, y: 0, scale: 1, duration: 0.9, ease: 'back.out(1.4)', stagger: 0.14, clearProps: 'transform,opacity,visibility' });
  }, { rootMargin: '0px 0px -10% 0px' });
  heads.concat(cards).forEach(function (el) { io.observe(el); });

  // 4. The numbers count up again when they come into view, if they started below the screen.
  var nums = document.getElementById('lpNums');
  if (nums && off(nums) && typeof window.animateLanding === 'function') {
    var nio = new IntersectionObserver(function (entries) {
      if (entries.some(function (e) { return e.isIntersecting; })) { nio.disconnect(); window.animateLanding(); }
    }, { rootMargin: '0px 0px -15% 0px' });
    nio.observe(nums);
  }
})();

// Smooth scrolling for the public home page, using Lenis (prototype/vendor/lenis.min.js).
// Phones and tablets keep their normal touch scrolling. Off for reduced motion.
// Forms, pop-ups, the sign-in panel and the help chat scroll normally, and it switches off
// once someone is signed in and the app is showing.
(function () {
  if (!window.Lenis || !('ResizeObserver' in window)) return;
  var mm = window.matchMedia ? function (q) { return window.matchMedia(q).matches; } : function () { return false; };
  if (mm('(prefers-reduced-motion: reduce)') || mm('(hover: none) and (pointer: coarse)')) return;
  var land = document.getElementById('landing');
  if (!land) return;
  var KEEP = 'input, textarea, select, [contenteditable], .mzchat, .modal, .authwrap, .auth';
  var lenis = null, tick = null;
  function on() {
    if (lenis) return;
    var useGsap = !!window.gsap;
    try { lenis = new Lenis({
      lerp: 0.12, allowNestedScroll: true, autoRaf: !useGsap,
      prevent: function (node) { return !!(node.matches && node.matches(KEEP)); }
    }); } catch (e) { lenis = null; return; } // normal scrolling if anything goes wrong
    if (useGsap) {
      tick = function (t) { lenis.raf(t * 1000); };
      gsap.ticker.add(tick);
    }
    window.mzLenis = lenis;
  }
  function off() {
    if (!lenis) return;
    if (tick) { gsap.ticker.remove(tick); tick = null; }
    lenis.destroy(); lenis = null; window.mzLenis = null;
  }
  function sync() { if (land.classList.contains('hidden')) off(); else on(); }
  new MutationObserver(sync).observe(land, { attributes: true, attributeFilter: ['class'] });
  sync();
})();
