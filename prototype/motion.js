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
