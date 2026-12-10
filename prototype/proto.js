/* =====================================================================
   SJ Sunrise — redesign prototype behaviour
   GSAP + ScrollTrigger (motion), Lenis (smooth scroll), Leaflet (map).
   Everything degrades: no JS libs → static page; reduced motion → no
   pinning, no smooth scroll, final states shown immediately.
   ===================================================================== */
(() => {
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = matchMedia('(pointer: fine)').matches;
const hasGsap = !!(window.gsap && window.ScrollTrigger);
const theme = () => root.dataset.theme;
const IMG = '../src/assets/Images/';

/* ------------------------------------------------------------------
   Real room sizes of Vincent House (JR0080), in feet — same data the
   3D model is built from: [name, x0, x1, z0, z1]
   ------------------------------------------------------------------ */
const ROOMS = [['Bedroom 1',0,10,3.5,23.5],['Bedroom 2',10.5,20.5,3.5,23.5],['Corridor',21,28,3.5,24],['Store',28.5,37.5,3.5,8.5],['Toilet 1',28.5,37.5,9,14],['Toilet 2',28.5,37.5,14.5,19.5],
  ['Laundry Area',28.5,37.5,20,26],['Passage',0,28,24,28],['Kitchen',28.5,37.5,26.5,40.5],['Bedroom 3',16,28,28.5,40.5],['Dining',0,15.5,28.5,52],['Living Room',16,28,41,61.5],
  ['Bedroom 4',0,15.5,52.5,61.5],['Front Porch',-0.5,41.5,62,72],['Side Yard',28.5,41,41,62],['Rear Passage',0,41,0,3],['Side Passage',38,41,3,41]];
const OUTDOOR = new Set(['Front Porch', 'Side Yard', 'Rear Passage', 'Side Passage']);
const NS = 'http://www.w3.org/2000/svg';
const VB = '-3 -3 46 78';
const WALL_LAYERS = 12;

/* ================= THEME: sunrise / sunset ================= */
const toggle = $('.sun-toggle');
const house = { frame: $('.tour-frame iframe'), ready: false };
function applyTheme(t) {
  root.dataset.theme = t;
  localStorage.setItem('sjss-theme', t);
  toggle.setAttribute('aria-label', t === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
  postHouse({ type: 'evening', value: t === 'dark' ? 1 : 0 });
  mapTheme && mapTheme();
}
toggle.addEventListener('click', e => {
  const next = theme() === 'dark' ? 'light' : 'dark';
  if (!document.startViewTransition || reduce) return applyTheme(next);
  const r = toggle.getBoundingClientRect();
  const x = r.left + r.width / 2, y = r.top + r.height / 2;
  const end = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  document.startViewTransition(() => applyTheme(next)).ready.then(() => {
    root.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${end}px at ${x}px ${y}px)`] },
      { duration: 750, easing: 'cubic-bezier(.7,0,.2,1)', pseudoElement: '::view-transition-new(root)' });
  });
});
toggle.setAttribute('aria-label', theme() === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');

/* ================= BLUEPRINT (built from ROOMS) ================= */
const rig = $('.plan-rig');
function el(tag, attrs = {}, parent) {
  const n = document.createElementNS(NS, tag);
  for (const k in attrs) if (attrs[k] != null) n.setAttribute(k, attrs[k]);
  parent && parent.appendChild(n);
  return n;
}
function ft(v) { const f = Math.floor(v), i = Math.round((v - f) * 12); return `${f}'-${i}"`; }
(function buildPlan() {
  const base = el('svg', { viewBox: VB, class: 'layer plan-base', 'aria-hidden': 'true' }, rig);
  const fills = el('g', {}, base), lines = el('g', {}, base), labels = el('g', {}, base);
  el('rect', { x: -0.5, y: 0, width: 42, height: 72, class: 'outer draw', pathLength: 1 }, lines);
  for (const [name, x0, x1, z0, z1] of ROOMS) {
    const w = x1 - x0, d = z1 - z0, out = OUTDOOR.has(name);
    if (!out) el('rect', { x: x0, y: z0, width: w, height: d, class: 'room-fill' }, fills);
    el('rect', { x: x0, y: z0, width: w, height: d, class: 'room' + (out ? ' outdoor' : ' draw'), pathLength: out ? null : 1 }, lines);
    if (w < 6 && d < 6) continue;
    const vertical = w < 5;
    const cx = x0 + w / 2, cz = z0 + d / 2;
    const fs = Math.min(1.25, (vertical ? d : w) / (name.length * .78));
    const g = el('g', { transform: vertical ? `rotate(-90 ${cx} ${cz})` : '' }, labels);
    const t = el('text', { x: cx, y: cz, 'font-size': fs }, g); t.textContent = name;
    if (!out && w >= 6) { const s = el('text', { x: cx, y: cz + 1.6, class: 'sz' }, g); s.textContent = `${Math.round(w)}' × ${Math.round(d)}'`; }
  }
  // dimension strings
  const dim = el('g', { class: 'dim' }, labels);
  el('line', { x1: -0.5, y1: -1.6, x2: 41.5, y2: -1.6 }, dim);
  el('line', { x1: -0.5, y1: -2.2, x2: -0.5, y2: -1 }, dim); el('line', { x1: 41.5, y1: -2.2, x2: 41.5, y2: -1 }, dim);
  const tw = el('text', { x: 20.5, y: -2.1 }, dim); tw.textContent = ft(42);
  el('line', { x1: -1.8, y1: 0, x2: -1.8, y2: 72 }, dim);
  el('line', { x1: -2.4, y1: 0, x2: -1.2, y2: 0 }, dim); el('line', { x1: -2.4, y1: 72, x2: -1.2, y2: 72 }, dim);
  const th = el('text', { x: -2.3, y: 36, transform: 'rotate(-90 -2.3 36)' }, dim); th.textContent = ft(72);

  // stacked wall outlines → fake extrusion in CSS 3D
  for (let i = 1; i <= WALL_LAYERS; i++) {
    const s = el('svg', { viewBox: VB, class: 'layer wall-layer' + (i === WALL_LAYERS ? ' top' : ''), 'aria-hidden': 'true' }, rig);
    s.style.setProperty('--i', i);
    for (const [name, x0, x1, z0, z1] of ROOMS) if (!OUTDOOR.has(name)) el('rect', { x: x0, y: z0, width: x1 - x0, height: z1 - z0 }, s);
  }
})();

/* mandala for the altar band */
(function mandala() {
  const s = $('.mandala'); if (!s) return;
  for (let r = 20; r <= 96; r += 12) el('circle', { cx: 100, cy: 100, r }, s);
  for (let i = 0; i < 24; i++) {
    const a = i * 15;
    el('path', { d: 'M100 100 Q 112 60 100 8 Q 88 60 100 100', transform: `rotate(${a} 100 100)` }, s);
  }
  for (let i = 0; i < 12; i++) el('circle', { cx: 100, cy: 34, r: 8, transform: `rotate(${i * 30} 100 100)` }, s);
})();

/* ================= HERO measuring readout ================= */
const readout = $('.readout');
if (fine) {
  const hero = $('#hero');
  hero.addEventListener('mousemove', e => {
    const r = rig.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 46 - 3, z = ((e.clientY - r.top) / r.height) * 78 - 3;
    readout.textContent = `X ${ft(Math.max(0, x)).padStart(6, '0')} · Z ${ft(Math.max(0, z)).padStart(6, '0')}`;
    readout.style.transform = `translate(${e.clientX + 16}px, ${e.clientY + 16}px)`;
    readout.classList.add('on');
  });
  hero.addEventListener('mouseleave', () => readout.classList.remove('on'));
}

/* ================= SERVICES hover image ================= */
const float = $('.svc-float'), floatImg = float && float.querySelector('img');
if (fine && float) {
  let fx = 0, fy = 0, tx = 0, ty = 0;
  $$('.svc-list a').forEach(a => {
    a.addEventListener('mouseenter', () => { floatImg.src = IMG + a.dataset.img; float.classList.add('on'); });
    a.addEventListener('mouseleave', () => float.classList.remove('on'));
    a.addEventListener('click', e => e.preventDefault());
  });
  addEventListener('mousemove', e => { tx = e.clientX + 180; ty = e.clientY; });
  (function loop() { fx += (tx - fx) * .14; fy += (ty - fy) * .14; float.style.left = fx + 'px'; float.style.top = fy + 'px'; requestAnimationFrame(loop); })();
}

/* ================= MAGNETIC buttons ================= */
if (fine && !reduce) $$('.magnetic').forEach(b => {
  b.addEventListener('mousemove', e => {
    const r = b.getBoundingClientRect();
    b.style.setProperty('--bx', ((e.clientX - r.left - r.width / 2) * .25) + 'px');
    b.style.setProperty('--by', ((e.clientY - r.top - r.height / 2) * .35) + 'px');
  });
  b.addEventListener('mouseleave', () => { b.style.setProperty('--bx', '0px'); b.style.setProperty('--by', '0px'); });
});

/* ================= 3D TOUR + ROOM EXPLORER ================= */
const ROOM_SVCS = {
  'Living Room': { tip: 'Feature walls, false ceilings, lighting and a fresh coat throughout.', s: ['Renovation', 'Plumbing & Electrical', 'Aircond Services'] },
  'Kitchen': { tip: 'Cabinets, worktops, wet works, gas and water points.', s: ['Renovation', 'Plumbing & Electrical'] },
  'Dining': { tip: 'Flooring, pendant lighting points and built-ins.', s: ['Renovation', 'Plumbing & Electrical'] },
  'Bedroom 1': { tip: 'Wardrobes, aircond, power points and flooring.', s: ['Renovation', 'Aircond Services', 'Plumbing & Electrical'] },
  'Bedroom 2': { tip: 'Wardrobes, aircond, power points and flooring.', s: ['Renovation', 'Aircond Services', 'Plumbing & Electrical'] },
  'Bedroom 3': { tip: 'Wardrobes, aircond, power points and flooring.', s: ['Renovation', 'Aircond Services', 'Plumbing & Electrical'] },
  'Bedroom 4': { tip: 'Wardrobes, aircond, power points and flooring.', s: ['Renovation', 'Aircond Services', 'Plumbing & Electrical'] },
  'Toilet 1': { tip: 'Waterproofing, retiling, sanitary fittings, leak repair.', s: ['Plumbing & Electrical', 'Renovation', 'Building Maintenance'] },
  'Toilet 2': { tip: 'Waterproofing, retiling, sanitary fittings, leak repair.', s: ['Plumbing & Electrical', 'Renovation', 'Building Maintenance'] },
  'Laundry Area': { tip: 'Water points, drainage and a proper wet-area finish.', s: ['Plumbing & Electrical', 'Renovation'] },
  'Store': { tip: 'Shelving, ventilation and routine upkeep.', s: ['Building Maintenance'] },
  'Front Porch': { tip: 'Porch tiling, awnings, gates and garden.', s: ['Renovation', 'Cleaning & Landscaping', 'Engineering Jobs'] },
  'Side Yard': { tip: 'Landscaping, drainage and outdoor cleaning.', s: ['Cleaning & Landscaping', 'Building Maintenance'] },
  'Corridor': { tip: 'Lighting points and finishing touches.', s: ['Plumbing & Electrical', 'Building Maintenance'] },
  'Passage': { tip: 'Lighting points and finishing touches.', s: ['Plumbing & Electrical', 'Building Maintenance'] },
};
const CHIPS = ['Living Room', 'Kitchen', 'Dining', 'Bedroom 1', 'Toilet 1', 'Laundry Area', 'Front Porch'];
const chipsBox = $('.room-chips');
CHIPS.forEach(n => {
  const b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.setAttribute('aria-pressed', 'false');
  b.addEventListener('click', () => { coverOff(); postHouse({ type: 'room', name: n }); showRoom(n); });
  chipsBox.appendChild(b);
});
function showRoom(n) {
  const info = ROOM_SVCS[n]; if (!info) return;
  $('.room-name').textContent = n;
  $('.room-tip').textContent = info.tip;
  $('.room-svcs').innerHTML = info.s.map((s, i) => `<li style="animation-delay:${i * 80}ms">${s}</li>`).join('');
  $$('.room-chips button').forEach(b => b.setAttribute('aria-pressed', String(b.textContent === n)));
}
function postHouse(msg) {
  if (house.ready && house.frame.contentWindow) house.frame.contentWindow.postMessage(Object.assign({ src: 'site' }, msg), '*');
}
addEventListener('message', e => {
  const d = e.data || {}; if (d.src !== 'house') return;
  if (d.type === 'ready') { house.ready = true; postHouse({ type: 'evening', value: theme() === 'dark' ? 1 : 0 }); }
  if (d.type === 'room' && d.name) showRoom(d.name);
});
function loadHouse() {
  if (house.frame.src) return;
  house.frame.src = house.frame.dataset.src + '&theme=' + theme();
}
const cover = $('.tour-cover');
function coverOff() { loadHouse(); cover.classList.add('off'); }
cover.addEventListener('click', () => { coverOff(); house.frame.focus(); });
new IntersectionObserver(([en]) => {
  if (en.isIntersecting) loadHouse();
}, { rootMargin: '120% 0px' }).observe($('#tour'));
// put the cover back once the user scrolls away, so the 3D view never steals page scrolling
new IntersectionObserver(([en]) => { if (!en.isIntersecting) cover.classList.remove('off'); }, { threshold: 0 }).observe($('.tour-frame'));

/* ================= BEFORE / AFTER ================= */
const ba = $('.ba-stage'), range = $('.ba-range');
range.addEventListener('input', () => ba.style.setProperty('--pos', range.value + '%'));
$$('.ba-tabs button').forEach(t => t.addEventListener('click', () => {
  $$('.ba-tabs button').forEach(x => x.setAttribute('aria-selected', String(x === t)));
  $('.ba-after').src = $('.ba-before').src = IMG + t.dataset.after;
}));

/* ================= PROJECT MAP ================= */
// NOTE: coordinates are approximate area centres — swap for exact ones later.
const AREAS = [
  { name: 'Alamanda, Sungai Choh', ll: [3.4180, 101.5720], label: '30+', note: '30+ completed homes' },
  { name: 'Taman Anggerik, Bukit Beruntung', ll: [3.4370, 101.5440], label: '2', note: '2 completed homes' },
  { name: 'SJ Sunrise office, Puchong', ll: [3.0250, 101.6170], label: 'HQ', note: 'Head office', hq: true },
];
let map, tiles, markers = [], mapTheme = null;
function initMap() {
  if (map || !window.L) return;
  map = L.map('leaflet', { scrollWheelZoom: false, zoomControl: true, attributionControl: true });
  // OpenStreetMap tiles, tinted per theme in CSS (no API key needed)
  mapTheme = () => {};
  tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '&copy; OpenStreetMap contributors' }).addTo(map);
  mapTheme();
  AREAS.forEach((a, i) => {
    const icon = L.divIcon({ className: '', html: `<div class="pin${a.hq ? ' hq' : ''}">${a.label}</div>`, iconSize: [54, 54], iconAnchor: [27, 27] });
    const m = L.marker(a.ll, { icon, title: a.name }).addTo(map)
      .bindPopup(`<b>${a.name}</b><br>${a.note}<br><small>Gallery coming soon</small>`);
    m.on('click', () => selectArea(i, false));
    markers.push(m);
  });
  map.fitBounds(L.latLngBounds(AREAS.map(a => a.ll)).pad(.25));
}
function selectArea(i, fly = true) {
  $$('.area').forEach((b, j) => b.classList.toggle('on', j === i));
  if (!map) return;
  if (fly) map.flyTo(AREAS[i].ll, 14, { duration: 1.6 });
  markers[i].openPopup();
}
$$('.area').forEach(b => b.addEventListener('click', () => selectArea(+b.dataset.area)));
new IntersectionObserver(([en]) => { if (en.isIntersecting) initMap(); }, { rootMargin: '60% 0px' }).observe($('#map'));

/* ================= MOTION (GSAP) ================= */
if (!hasGsap) return;
gsap.registerPlugin(ScrollTrigger);

if (reduce) {
  // final states, no movement
  $$('[data-count]').forEach(n => n.textContent = n.dataset.count);
  return;
}

// smooth scroll
if (window.Lenis) {
  const lenis = new Lenis({ lerp: .1, anchors: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add(t => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}

// tape-measure progress
gsap.to('.tape-fill', { scaleX: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: true } });

// ---- hero intro: headline + blueprint drawing itself
const draws = $$('.plan-base .draw');
draws.forEach(d => { d.style.strokeDasharray = '1'; d.style.strokeDashoffset = '1'; });
gsap.set('.wall-layer', { autoAlpha: 0 });
const intro = gsap.timeline({ defaults: { ease: 'power4.out' } });
intro.from('.hero-title .split', { yPercent: 110, duration: 1.1, stagger: .12 })
  .from('.hero .eyebrow, .hero-sub.swap-a, .hero-cta', { y: 24, autoAlpha: 0, duration: .8, stagger: .08 }, .3)
  .to(draws, { strokeDashoffset: 0, duration: 1.6, stagger: .05, ease: 'power2.inOut' }, .2)
  .from('.plan-base .outdoor', { autoAlpha: 0, duration: .6, stagger: .05 }, 1)
  .from('.plan-base text', { autoAlpha: 0, duration: .5, stagger: .025 }, 1.2)
  .from('.titleblock', { autoAlpha: 0, x: 20, duration: .6 }, 1.6);

// ---- hero scroll: plan tilts, walls rise, floors fill → "reality"
const riseOne = () => rig.offsetWidth / 46 * 9 / WALL_LAYERS;
const stageLabel = $('.stage-label');
const heroTl = gsap.timeline({
  scrollTrigger: {
    trigger: '#hero', start: 'top top', end: '+=150%', pin: true, scrub: 1, invalidateOnRefresh: true,
    onUpdate: s => { stageLabel.textContent = s.progress < .3 ? 'PLAN' : s.progress < .7 ? 'STRUCTURE' : 'REALITY'; },
  },
});
heroTl
  .to(rig, { '--tilt': '58deg', '--spin': '-28deg', '--lift': '4%', duration: 1, ease: 'power2.inOut' }, 0)
  .to('.plan-base text, .plan-base .dim', { autoAlpha: .15, duration: .5 }, .2)
  .to('.wall-layer', { autoAlpha: 1, duration: .2, stagger: .02 }, .55)
  .fromTo(rig, { '--rise': '0px' }, { '--rise': () => riseOne() + 'px', duration: .9, ease: 'power2.out' }, .6)
  .to('.room-fill', { opacity: 1, duration: .4, stagger: .02 }, .9)
  .to('.swap-a', { autoAlpha: 0, y: -12, duration: .2 }, 1.05)
  .fromTo('.swap-b', { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: .25 }, 1.15)
  .to('.scroll-cue', { autoAlpha: 0, duration: .2 }, 0)
  .to({}, { duration: .3 });

// ---- section headings wipe in
$$('[data-split]').forEach(h => gsap.from(h, {
  clipPath: 'inset(0 0 100% 0)', y: 70, duration: 1.1, ease: 'power4.out',
  scrollTrigger: { trigger: h, start: 'top 85%' },
}));
ScrollTrigger.batch('[data-reveal]', {
  start: 'top 88%', once: true,
  onEnter: els => gsap.from(els, { y: 50, autoAlpha: 0, duration: .9, stagger: .1, ease: 'power3.out' }),
});
// counters
$$('[data-count]').forEach(n => {
  const o = { v: 0 };
  gsap.to(o, { v: +n.dataset.count, duration: 1.8, ease: 'power2.out', scrollTrigger: { trigger: n, start: 'top 90%', once: true },
    onUpdate: () => n.textContent = Math.round(o.v) });
});
// services rows slide in
gsap.from('.svc-list li', { x: -60, autoAlpha: 0, duration: .8, stagger: .07, ease: 'power3.out', scrollTrigger: { trigger: '.svc-list', start: 'top 80%' } });
// marquee skews with scroll speed
const track = $('.marquee-track');
ScrollTrigger.create({ onUpdate: s => gsap.to(track, { skewX: gsap.utils.clamp(-12, 12, s.getVelocity() / -250), duration: .4, overwrite: true }) });
// tour frame rises
gsap.from('.tour-frame', { y: 80, rotateX: 12, transformPerspective: 1200, autoAlpha: 0, duration: 1.2, ease: 'power3.out', scrollTrigger: { trigger: '.tour-frame', start: 'top 85%' } });
// before/after hint sweep
gsap.fromTo(ba, { '--pos': '88%' }, { '--pos': '50%', duration: 1.6, ease: 'power3.inOut', scrollTrigger: { trigger: ba, start: 'top 70%', once: true },
  onComplete: () => { range.value = 50; } });
// map pins / list
gsap.from('.area', { x: -40, autoAlpha: 0, stagger: .1, duration: .7, ease: 'power3.out', scrollTrigger: { trigger: '.map-list', start: 'top 80%' } });

// process: horizontal scroll on wide screens
ScrollTrigger.matchMedia({
  '(min-width: 1001px)': () => {
    const tr = $('.process-track');
    const dist = () => Math.max(0, tr.scrollWidth - innerWidth + 40);
    gsap.timeline({ scrollTrigger: { trigger: '.process', start: 'top top', end: () => '+=' + dist(), pin: '.process-pin', scrub: 1, invalidateOnRefresh: true } })
      .to(tr, { x: () => -dist(), ease: 'none' }, 0)
      .to('.ruler-fill', { scaleX: 1, ease: 'none' }, 0);
  },
  '(max-width: 1000px)': () => {
    gsap.to('.ruler-fill', { scaleX: 1, ease: 'none', scrollTrigger: { trigger: '.process', start: 'top 70%', end: 'bottom 70%', scrub: true } });
  },
});
// CTA mega type
gsap.from('.cta .mega', { yPercent: 30, scale: .9, transformOrigin: 'left bottom', ease: 'none', scrollTrigger: { trigger: '.cta', start: 'top bottom', end: 'top 30%', scrub: true } });

addEventListener('load', () => ScrollTrigger.refresh());
})();
