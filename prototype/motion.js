// Gentle scroll-in for the home page sections, using GSAP (prototype/vendor/gsap.min.js).
// Off for people who ask for reduced motion, and nothing is hidden if GSAP fails to load.
(function () {
  if (!window.gsap || !('IntersectionObserver' in window)) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var land = document.getElementById('landing') || document;
  var items = land.querySelectorAll('.lp-sec .lp-h2, .lp-sec .lp-sub, .lp-steps3 > *, .lp-cards > *, .lp-perks > *');
  var below = [];
  for (var i = 0; i < items.length; i++) {
    var r = items[i].getBoundingClientRect();
    if (r.top > window.innerHeight) below.push(items[i]); // only what is not on screen yet, so nothing visible blinks
  }
  if (!below.length) return;
  gsap.set(below, { autoAlpha: 0, y: 24 });
  var io = new IntersectionObserver(function (entries) {
    var show = [];
    entries.forEach(function (e) { if (e.isIntersecting) { show.push(e.target); io.unobserve(e.target); } });
    if (show.length) gsap.to(show, { autoAlpha: 1, y: 0, duration: 0.6, ease: 'power2.out', stagger: 0.08, clearProps: 'transform,opacity,visibility' });
  }, { rootMargin: '0px 0px -8% 0px' });
  below.forEach(function (el) { io.observe(el); });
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
      lerp: 0.12, anchors: true, allowNestedScroll: true, autoRaf: !useGsap,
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
