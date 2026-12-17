// MizigoHub guided demo tours, started from the help chat ("Show me a demo", or the assistant's "Start the demo" button).
// A tour opens the app's own demo with its sample data, in this browser only, and points at each part of a screen.
// Nothing is booked, charged or sent, and no account is made. Tours never run while a real account is logged in:
// the demo would replace that person's view, so the chat asks them to log out first.
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var sw = function () { return document.documentElement.lang === 'sw'; };
  var card = function (el) { return el ? (el.closest('section.card, .card, aside') || el) : null; };
  var byId = function (id) { return function () { return card(document.getElementById(id)); }; };
  var first = function (s) { return function () { return $(s); }; };

  // Each step: tab to open (optional), what to point at, and the words in English and Kiswahili.
  var TOURS = {
    quote: { role: 'SHIPPER', en: 'Book a truck and see a price', sw: 'Kodi lori na uone bei', steps: [
      { tab: 'book', at: first('#view h1'), en: ['Book a verified truck', 'This is the shipper\u2019s booking screen, in four short steps. Only trucks with valid papers are offered.'], sw: ['Kodi lori lililothibitishwa', 'Hii ndiyo skrini ya mwenye mzigo ya kukodi lori, kwa hatua nne fupi. Malori yenye vibali halali pekee ndiyo hutolewa.'] },
      { at: byId('bFrom'), en: ['1. Where?', 'Pick the pickup and drop-off: any of the 47 counties, your phone\u2019s location, or type a place. Cross-border jobs use ports, ICDs and border posts.'], sw: ['1. Wapi?', 'Chagua mahali pa kupakia na kushusha: kaunti yoyote kati ya 47, mahali simu yako ilipo, au andika mahali. Safari za nje ya nchi hutumia bandari, ICD na mipaka.'] },
      { at: byId('bKind'), en: ['2. What are you moving?', 'Choose the kind of goods and the weight. For cars, you say how many vehicles instead.'], sw: ['2. Unasafirisha nini?', 'Chagua aina ya mzigo na uzito. Kwa magari, unaandika idadi ya magari badala yake.'] },
      { at: byId('bTrucks'), en: ['3. Choose your truck', 'Recommended trucks are marked, with how many are free near your pickup. You can pick company trucks, individual owners, or either.'], sw: ['3. Chagua lori', 'Malori yanayofaa yamewekwa alama, pamoja na mangapi yako wazi karibu na unapopakia. Unaweza kuchagua malori ya kampuni, wamiliki binafsi, au yoyote.'] },
      { at: byId('bTerm'), en: ['4. How long?', 'One trip, or hire by days or months. Longer hires get a small discount.'], sw: ['4. Kwa muda gani?', 'Safari moja, au kukodi kwa siku au miezi. Kukodi kwa muda mrefu kuna punguzo dogo.'] },
      { at: first('#bQuote'), en: ['Your price', 'The app works out the price from road distance, truck size, how full it is and the diesel for the drive back, and shows the truck that would come. This is a sample: for a real job, the team confirms the price on WhatsApp.'], sw: ['Bei yako', 'Programu inakokotoa bei kutokana na umbali wa barabara, ukubwa wa lori, jinsi lilivyojaa na dizeli ya kurudi, na inaonyesha lori litakalokuja. Huu ni mfano: kwa kazi halisi, timu inathibitisha bei kwa WhatsApp.'] },
      { at: first('#bQuote [data-act="bbook"]'), en: ['Booking and escrow', 'Pressing Book here only makes a sample booking in this demo, so you can see the gate pass. Nothing is charged. Once escrow is live, the money waits with a licensed partner until delivery.'], sw: ['Kukodi na escrow', 'Kubonyeza Book hapa kunatengeneza mfano wa kukodi tu ndani ya demo hii, ili uone pasi ya lango. Hakuna kinachotozwa. Escrow ikianza, pesa zinasubiri kwa mshirika mwenye leseni hadi mzigo ufike.'] }
    ] },
    post: { role: 'SHIPPER', en: 'Post cargo and get bids', sw: 'Weka mzigo upate zabuni', steps: [
      { tab: 'post', at: first('#view h1'), en: ['Post your cargo', 'Shippers post a load here and transporters see it on the cargo board.'], sw: ['Weka mzigo wako', 'Wenye mizigo wanaweka mzigo hapa na wasafirishaji wanauona kwenye ubao wa mizigo.'] },
      { at: byId('pFrom'), en: ['Route and load', 'Say what it is, the weight, pickup, drop-off and the truck you need.'], sw: ['Njia na mzigo', 'Eleza ni nini, uzito, mahali pa kupakia, pa kushusha na lori unalohitaji.'] },
      { at: byId('pOffer'), en: ['Your offer', 'The app shows a fair price for the route; offers near it get taken faster. Loads under 7 tons go at your fixed price, bigger loads get bids from verified transporters.'], sw: ['Bei yako', 'Programu inaonyesha bei ya haki kwa njia hiyo; bei zilizo karibu nayo huchukuliwa haraka. Mizigo chini ya tani 7 huenda kwa bei yako, mikubwa zaidi hupata zabuni kutoka kwa wasafirishaji waliothibitishwa.'] }
    ] },
    track: { role: 'SHIPPER', en: 'Follow a shipment', sw: 'Fuatilia mzigo', steps: [
      { tab: 'track', at: first('#view h1'), en: ['My shipments', 'Every booking shows here with its stage: heading to pickup, loaded, on the road, delivered.'], sw: ['Mizigo yangu', 'Kila oda inaonekana hapa na hatua yake: inaenda kupakia, imepakiwa, iko barabarani, imefika.'] },
      { at: first('#view .card'), en: ['One shipment', 'You see the truck, the driver and the gate pass, and you can share the tracking with the receiver on WhatsApp. Problems at loading can be raised as a dispute with a photo.'], sw: ['Mzigo mmoja', 'Unaona lori, dereva na pasi ya lango, na unaweza kumtumia mpokeaji ufuatiliaji kwa WhatsApp. Matatizo wakati wa kupakia yanaweza kuwasilishwa kama mzozo pamoja na picha.'] }
    ] },
    truck: { role: 'OWNER_OPERATOR', en: 'Owner-operator: my truck and loads near me', sw: 'Mmiliki-dereva: lori langu na mizigo karibu', steps: [
      { tab: 'mytruck', at: first('#view h1'), en: ['My truck', 'An owner-operator sees their truck, its papers and its trip here, and can mark it busy or available.'], sw: ['Lori langu', 'Mmiliki-dereva anaona lori lake, vibali vyake na safari yake hapa, na anaweza kuliweka kuwa na kazi au wazi.'] },
      { tab: 'board', at: first('#view .nm, #view .nm-head'), en: ['Loads near me', 'Cargo starting within 80 km of where the truck is going, nearest first, so it can carry a paying load back instead of driving home empty.'], sw: ['Mizigo karibu nami', 'Mizigo inayoanzia ndani ya km 80 kutoka lori linapoelekea, iliyo karibu kwanza, ili lirudi na mzigo unaolipa badala ya kurudi tupu.'] },
      { at: first('#view h1'), en: ['The cargo board', 'All posted cargo, within Kenya and transit. Founding trucks get first pick of return loads and pay no MizigoHub fee for six months.'], sw: ['Ubao wa mizigo', 'Mizigo yote iliyowekwa, ndani ya Kenya na ya transit. Malori waanzilishi wanapata nafasi ya kwanza ya mizigo ya kurudi na hawalipi ada ya MizigoHub kwa miezi sita.'] }
    ] },
    fleet: { role: 'FLEET', en: 'Logistics company: trucks, drivers and payouts', sw: 'Kampuni ya usafiri: malori, madereva na malipo', steps: [
      { tab: 'fleet', at: first('#view h1'), en: ['Trucks & drivers', 'The company admin sees every truck and driver, their papers and where each truck is.'], sw: ['Malori na madereva', 'Msimamizi wa kampuni anaona kila lori na dereva, vibali vyao na kila lori lilipo.'] },
      { tab: 'payouts', at: first('#view h1'), en: ['Payouts', 'Sample data. Once payouts are live (coming soon), trucks are paid 70% at loading and 30% after the receiver confirms delivery with their code. The company\u2019s accountant checks the trip evidence and approves each payout.'], sw: ['Malipo', 'Data ya mfano. Malipo yakianza (yanakuja hivi karibuni), malori yatalipwa 70% wakati wa kupakia na 30% baada ya mpokeaji kuthibitisha kupokea kwa namba yake ya siri. Mhasibu wa kampuni anakagua ushahidi wa safari na kuidhinisha kila malipo.'] },
      { tab: 'board', at: first('#view .nm, #view .nm-head, #view h1'), en: ['Cargo board and loads near me', 'Find cargo for free trucks, and paying loads for trucks on their way home. Staff get their own logins from My team, so each person sees only their part.'], sw: ['Ubao wa mizigo na mizigo karibu', 'Pata mizigo kwa malori yaliyo wazi, na mizigo inayolipa kwa malori yanayorudi. Wafanyakazi wanapata akaunti zao kupitia Timu yangu, kila mmoja akiona sehemu yake tu.'] }
    ] },
    agent: { role: 'DISPATCHER', en: 'Freight agent: matching desk', sw: 'Wakala wa mizigo: dawati la kuoanisha', steps: [
      { tab: 'desk', at: first('#view h1'), en: ['Matching desk', 'A freight agent finds cargo for the trucks that hire them, and can post cargo for a cargo owner they act for.'], sw: ['Dawati la kuoanisha', 'Wakala wa mizigo anatafuta mizigo kwa malori yanayomwajiri, na anaweza kuweka mzigo kwa niaba ya mwenye mzigo.'] },
      { tab: 'earnings', at: first('#view h1'), en: ['My earnings', 'Agents earn 3.5% of the job for trucks they find cargo for. Once payouts are live (coming soon), they are paid when the truck is loaded.'], sw: ['Mapato yangu', 'Mawakala wanapata 3.5% ya kazi kwa malori wanayoyatafutia mizigo, Malipo yakianza (yanakuja hivi karibuni), watalipwa lori likishapakiwa.'] }
    ] }
  };

  var W = {
    en: { banner: 'Demo \u00b7 sample data \u00b7 nothing is booked or charged', next: 'Next', back: 'Back', end: 'End demo', keep: 'Keep exploring', of: ' of ', price: 'Get a real price on WhatsApp',
      real: 'You\u2019re logged in to your own account, so I can\u2019t open the demo here: it would swap your view for sample data. Log out first if you\u2019d like a tour, or ask me how something works.',
      done: 'That\u2019s the demo. Ask me anything about it, or try another one.',
      ask: 'Do you have cargo, or trucks?', askSub: 'Pick one for a short guided tour on sample data. Nothing is booked or charged.',
      who: [['quote', 'I have cargo to move'], ['truck', 'I have a truck'], ['fleet', 'I run a logistics company'], ['agent', 'I\u2019m a freight agent']],
      roles: 'Pick a role instead', shut: 'Close' },
    sw: { banner: 'Demo \u00b7 data ya mfano \u00b7 hakuna kinachokodiwa wala kutozwa', next: 'Endelea', back: 'Rudi', end: 'Maliza demo', keep: 'Endelea kuchunguza', of: ' kati ya ', price: 'Pata bei halisi kwa WhatsApp',
      real: 'Umeingia kwenye akaunti yako, kwa hivyo siwezi kufungua demo hapa: ingebadilisha skrini yako kuwa data ya mfano. Toka kwanza ukitaka ziara, au niulize jinsi kitu kinavyofanya kazi.',
      done: 'Hiyo ndiyo demo. Niulize chochote kuihusu, au jaribu nyingine.',
      ask: 'Una mzigo, au malori?', askSub: 'Chagua moja upate ziara fupi kwa data ya mfano. Hakuna kinachokodiwa wala kutozwa.',
      who: [['quote', 'Nina mzigo wa kusafirisha'], ['truck', 'Nina lori'], ['fleet', 'Naendesha kampuni ya usafiri'], ['agent', 'Mimi ni wakala wa mizigo']],
      roles: 'Chagua jukumu badala yake', shut: 'Funga' }
  };
  var t = function () { return W[sw() ? 'sw' : 'en']; };

  var css = document.createElement('style');
  css.textContent = '.mztour{position:fixed;left:18px;bottom:18px;z-index:60;width:min(360px,calc(100vw - 36px));background:#0F172A;color:#F8FAFC;border-radius:16px;box-shadow:0 18px 40px rgba(0,0,0,.35);padding:14px 16px;font-size:14px;line-height:1.45}' +
    '.mztour .bn{display:inline-block;background:#F59E0B;color:#0F172A;font-weight:700;font-size:11px;border-radius:999px;padding:3px 10px;margin-bottom:8px}' +
    '.mztour h3{margin:0 0 4px;font-size:16px;color:#fff}.mztour p{margin:0 0 10px;color:#E2E8F0}.mztour .n{font-size:12px;color:#94A3B8}' +
    '.mztour .bt{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.mztour button,.mztour a{border:0;border-radius:999px;padding:7px 14px;font-weight:700;font-size:13px;cursor:pointer;text-decoration:none}' +
    '.mztour .go{background:#F59E0B;color:#0F172A}.mztour .gh{background:transparent;color:#CBD5E1;border:1px solid #475569}.mztour .wa{background:#25D366;color:#fff}' +
    '.mztour .who{display:flex;flex-direction:column;align-items:stretch;gap:6px;margin-bottom:10px}.mztour .who button{text-align:left;border-radius:12px;padding:10px 14px;font-size:14px}' +
    '.mztour-hl{outline:3px solid #F59E0B !important;outline-offset:4px;border-radius:12px;transition:outline-color .2s}' +
    '@media (max-width:640px){.mztour{left:12px;right:12px;width:auto;bottom:80px}}';
  document.head.appendChild(css);

  var box = null, cur = null, i = 0, lit = null;
  function light(el) {
    if (lit) lit.classList.remove('mztour-hl');
    lit = el || null;
    if (lit) { lit.classList.add('mztour-hl'); try { lit.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { lit.scrollIntoView(); } }
  }
  function close() { light(null); if (box) box.remove(); box = null; cur = null; }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function show() {
    var tour = TOURS[cur.name], s = tour.steps[i], w = t(), words = s[sw() ? 'sw' : 'en'];
    if (s.tab) { var tb = $('#tabs [data-act="tab"][data-tab="' + s.tab + '"]'); if (tb) tb.click(); }
    if (!box) { box = el('div', 'mztour'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-live', 'polite'); document.body.appendChild(box); }
    box.innerHTML = '';
    box.appendChild(el('span', 'bn', w.banner));
    box.appendChild(el('h3', '', words[0]));
    box.appendChild(el('p', '', words[1]));
    var bt = el('div', 'bt'), last = i === tour.steps.length - 1;
    if (i > 0) { var bk = el('button', 'gh', w.back); bk.type = 'button'; bk.onclick = function () { i--; show(); }; bt.appendChild(bk); }
    if (!last) { var nx = el('button', 'go', w.next); nx.type = 'button'; nx.onclick = function () { i++; show(); }; bt.appendChild(nx); }
    else {
      var kp = el('button', 'go', w.keep); kp.type = 'button'; kp.onclick = function () { close(); say(w.done); }; bt.appendChild(kp);
      if (cur.name === 'quote' || cur.name === 'post') { var wa = el('a', 'wa', w.price); wa.href = 'https://wa.me/254732300366?text=' + encodeURIComponent(sw() ? 'Habari MizigoHub, naomba bei ya mzigo.' : 'Hello MizigoHub, I would like a price for a load.'); wa.target = '_blank'; wa.rel = 'noopener'; bt.appendChild(wa); }
    }
    var en = el('button', 'gh', w.end); en.type = 'button'; en.onclick = end; bt.appendChild(en);
    bt.appendChild(el('span', 'n', (i + 1) + w.of + tour.steps.length));
    box.appendChild(bt);
    // The screen draws after the tab click, so point at it a moment later.
    setTimeout(function () { if (cur) light(s.at()); }, 60);
  }
  // Ends the tour and leaves the demo, back to the home page.
  function end() {
    close();
    var lo = $('#app:not(.hidden) [data-act="logout"]');
    if (lo && window.mzApp && !window.mzApp.real()) lo.click();
    say(t().done);
  }
  function say(text) { if (window.mzChatSay) window.mzChatSay(text); }

  // Fills the booking form with the places and load the person asked about, where the app knows them.
  function pick(sel, name) {
    var s = document.getElementById(sel); if (!s || !name) return;
    var n = String(name).toLowerCase().replace(/ county$/, '').trim(), hit = null;
    Array.prototype.forEach.call(s.options, function (o) {
      if (hit || o.value.indexOf('__') === 0) return;
      var l = o.textContent.toLowerCase().replace(/ county$/, '').trim();
      if (l === n || l.indexOf(n) === 0) hit = o;
    });
    if (hit && s.value !== hit.value) { s.value = hit.value; s.dispatchEvent(new Event('change', { bubbles: true })); }
  }
  function fill(d) {
    if (d.kind) { var k = document.getElementById('bKind'); if (k && k.value !== d.kind && $('#bKind option[value="' + d.kind + '"]')) { k.value = d.kind; k.dispatchEvent(new Event('change', { bubbles: true })); } }
    pick('bFrom', d.from); pick('bTo', d.to);
    if (d.cars) { var c = document.getElementById('bCarN'); if (c) { c.value = d.cars; c.dispatchEvent(new Event('input', { bubbles: true })); } }
    else if (d.tons) { var w = document.getElementById('bTons'); if (w) { w.value = d.tons; w.dispatchEvent(new Event('input', { bubbles: true })); } }
    // If the chosen truck is too small or none is free, take the first recommended truck that fits.
    var on = $('#bTrucks .truck.on'), txt = on ? on.textContent : '';
    if (!on || /Too small|None free/.test(txt)) {
      var ok = Array.prototype.filter.call(document.querySelectorAll('#bTrucks .truck'), function (b) { return /Recommended/.test(b.textContent) && !/Too small|None free/.test(b.textContent); })[0];
      if (ok) ok.click();
    }
  }

  // Starts a tour. d = { name, from?, to?, kind?, tons?, cars? }. Returns false (with a chat message) if it can't run.
  function start(d) {
    d = d || {}; var tour = TOURS[d.name]; if (!tour) return false;
    if (window.mzApp && window.mzApp.real()) { say(t().real); return false; }
    var btn = $('#demoRow [data-act="demo"][data-role="' + tour.role + '"]'); if (!btn) return false;
    close();
    var x = $('#mzChatBox'); if (x && !x.classList.contains('hidden')) { var c = $('#mzChatX'); if (c) c.click(); }
    btn.click();
    cur = { name: d.name }; i = 0;
    if (d.name === 'quote') { var tb = $('#tabs [data-act="tab"][data-tab="book"]'); if (tb) tb.click(); fill(d); }
    show();
    return true;
  }
  // The home page's "See a demo" button: asks what the visitor has, then starts the matching tour.
  function choose() {
    var w = t();
    if (window.mzApp && window.mzApp.real()) { say(w.real); return; }
    close();
    box = el('div', 'mztour'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', w.ask); document.body.appendChild(box);
    box.appendChild(el('span', 'bn', w.banner));
    box.appendChild(el('h3', '', w.ask));
    box.appendChild(el('p', '', w.askSub));
    var who = el('div', 'who');
    w.who.forEach(function (p) { var b = el('button', 'go', p[1]); b.type = 'button'; b.setAttribute('data-tour', p[0]); b.onclick = function () { start({ name: p[0] }); }; who.appendChild(b); });
    box.appendChild(who);
    var bt = el('div', 'bt');
    var rl = el('button', 'gh', w.roles); rl.type = 'button'; rl.onclick = function () { close(); var r = $('#demoRow'); if (r) { r.hidden = false; try { r.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { r.scrollIntoView(); } } };
    var sh = el('button', 'gh', w.shut); sh.type = 'button'; sh.onclick = close;
    bt.appendChild(rl); bt.appendChild(sh); box.appendChild(bt);
    var f = who.querySelector('button'); if (f) f.focus();
  }
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('#seeDemo')) { e.preventDefault(); choose(); } });
  function menu() { var l = sw() ? 'sw' : 'en'; return Object.keys(TOURS).map(function (k) { return { name: k, label: TOURS[k][l] }; }); }
  window.mzTour = { start: start, menu: menu, choose: choose, end: end, running: function () { return !!cur; } };
})();
