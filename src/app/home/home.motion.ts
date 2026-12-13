import type { Motion } from '../shared/motion';
import { WALL_LAYERS } from './blueprint/blueprint';

interface HomeMotionHooks {
  /** Drive the before/after slider position (0–100). */
  setBaPos: (v: number) => void;
}

/**
 * All scroll-driven animation for the home page. Browser only, never runs
 * with prefers-reduced-motion (the caller checks). Everything is created
 * inside one gsap.context so the returned cleanup reverts it completely when
 * the visitor leaves the page.
 */
export function initHomeMotion(host: HTMLElement, m: Motion, hooks: HomeMotionHooks): () => void {
  const { gsap, ScrollTrigger, Lenis } = m;
  const q = <T extends Element = HTMLElement>(s: string) => host.querySelector<T>(s);
  const qa = <T extends Element = HTMLElement>(s: string) => Array.from(host.querySelectorAll<T>(s));
  const fine = window.matchMedia('(pointer: fine)').matches;
  const off: (() => void)[] = [];
  const listen = (t: EventTarget, ev: string, fn: EventListener) => { t.addEventListener(ev, fn); off.push(() => t.removeEventListener(ev, fn)); };

  // ── smooth scrolling (this page only) ──
  const lenis = new Lenis({ lerp: 0.1 });
  lenis.on('scroll', ScrollTrigger.update);
  const tick = (t: number) => lenis.raf(t * 1000);
  gsap.ticker.add(tick);
  gsap.ticker.lagSmoothing(0);

  const rig = q('.plan-rig');

  const ctx = gsap.context(() => {
    // tape-measure progress bar
    gsap.to('.tape-fill', { scaleX: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: true } });

    // ── hero intro: headline + the blueprint drawing itself ──
    const draws = qa<SVGElement>('.plan-base .draw');
    gsap.set(draws, { strokeDasharray: 1, strokeDashoffset: 1 });
    gsap.timeline({ defaults: { ease: 'power4.out' } })
      .from('.hero-title .split', { yPercent: 110, duration: 1.1, stagger: 0.12 })
      .from('.hero .sj-eyebrow, .hero .swap-a, .hero-cta', { y: 24, autoAlpha: 0, duration: 0.8, stagger: 0.08 }, 0.3)
      .to(draws, { strokeDashoffset: 0, duration: 1.6, stagger: 0.05, ease: 'power2.inOut' }, 0.2)
      .from('.plan-base .outdoor', { autoAlpha: 0, duration: 0.6, stagger: 0.05 }, 1)
      .from('.plan-base text', { autoAlpha: 0, duration: 0.5, stagger: 0.025 }, 1.2)
      .from('.titleblock', { autoAlpha: 0, x: 20, duration: 0.6 }, 1.6);

    // ── hero scroll: plan tilts, walls rise, floors fill → "reality" ──
    if (rig) {
      const riseOne = () => (rig.offsetWidth / 46) * 9 / WALL_LAYERS;
      const stage = q('.stage-label');
      gsap.timeline({
        scrollTrigger: {
          trigger: '.hero', start: 'top top', end: '+=150%', pin: true, scrub: 1, invalidateOnRefresh: true,
          onUpdate: (s) => { if (stage) stage.textContent = s.progress < 0.3 ? 'PLAN' : s.progress < 0.7 ? 'STRUCTURE' : 'REALITY'; },
        },
      })
        .to('.scroll-cue', { autoAlpha: 0, duration: 0.2 }, 0)
        .to(rig, { '--tilt': '58deg', '--spin': '-28deg', '--lift': '4%', duration: 1, ease: 'power2.inOut' }, 0)
        .to('.plan-base text, .plan-base .dim', { autoAlpha: 0.15, duration: 0.5 }, 0.2)
        .to('.wall-layer', { opacity: (i: number, el: Element) => (el.classList.contains('top') ? 1 : 0.25 + (i + 1) * 0.05), duration: 0.2, stagger: 0.02 }, 0.55)
        .fromTo(rig, { '--rise': '0px' }, { '--rise': () => riseOne() + 'px', duration: 0.9, ease: 'power2.out' }, 0.6)
        .to('.room-fill', { opacity: 1, duration: 0.4, stagger: 0.02 }, 0.9)
        .to('.swap-a', { autoAlpha: 0, y: -12, duration: 0.2 }, 1.05)
        .fromTo('.swap-b', { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.25 }, 1.15)
        .to({}, { duration: 0.3 });
    }

    // section headings wipe up
    qa('[data-wipe]').forEach((h) => gsap.from(h, {
      clipPath: 'inset(0 0 100% 0)', y: 70, duration: 1.1, ease: 'power4.out',
      scrollTrigger: { trigger: h, start: 'top 85%' },
    }));

    // services rows slide in
    gsap.from('.svc-list li', { x: -60, autoAlpha: 0, duration: 0.8, stagger: 0.07, ease: 'power3.out', scrollTrigger: { trigger: '.svc-list', start: 'top 80%' } });

    // marquee leans with scroll speed
    const track = q('.marquee-track');
    if (track) ScrollTrigger.create({
      onUpdate: (s) => gsap.to(track, { skewX: gsap.utils.clamp(-12, 12, s.getVelocity() / -250), duration: 0.4, overwrite: true }),
    });

    // 3D tour frame rises into place
    gsap.from('.tour-frame', { y: 80, rotateX: 12, transformPerspective: 1200, autoAlpha: 0, duration: 1.2, ease: 'power3.out', scrollTrigger: { trigger: '.tour-frame', start: 'top 85%' } });

    // before/after: a sweep that shows the slider is draggable
    const ba = q('.ba-stage');
    if (ba) {
      const o = { v: 88 };
      gsap.to(o, { v: 50, duration: 1.6, ease: 'power3.inOut', scrollTrigger: { trigger: ba, start: 'top 70%', once: true }, onUpdate: () => hooks.setBaPos(Math.round(o.v)) });
    }

    // map list
    gsap.from('.sjmap-area', { x: -40, autoAlpha: 0, stagger: 0.1, duration: 0.7, ease: 'power3.out', clearProps: 'transform', scrollTrigger: { trigger: '.sjmap-list', start: 'top 80%' } });

    // process: horizontal scroll on wide screens, a filling ruler everywhere
    const mm = gsap.matchMedia();
    mm.add('(min-width: 1001px)', () => {
      const tr = q('.process-track');
      if (!tr) return;
      const dist = () => Math.max(0, tr.scrollWidth - window.innerWidth + 40);
      gsap.timeline({ scrollTrigger: { trigger: '.process-pin', start: 'top top', end: () => '+=' + dist(), pin: '.process-pin', scrub: 1, invalidateOnRefresh: true } })
        .to(tr, { x: () => -dist(), ease: 'none' }, 0)
        .to('.ruler-fill', { scaleX: 1, ease: 'none' }, 0);
    });
    mm.add('(max-width: 1000px)', () => {
      gsap.to('.ruler-fill', { scaleX: 1, ease: 'none', scrollTrigger: { trigger: '.process', start: 'top 70%', end: 'bottom 70%', scrub: true } });
    });

    // big CTA type rises
    gsap.from('.cta .mega', { yPercent: 30, scale: 0.9, transformOrigin: 'left bottom', ease: 'none', scrollTrigger: { trigger: '.cta', start: 'top bottom', end: 'top 30%', scrub: true } });
  }, host);

  // ── pointer extras (mouse only) ──
  if (fine) {
    // blueprint measuring readout
    const hero = q('.hero');
    const readout = q('.readout');
    if (hero && readout && rig) {
      const ft = (v: number) => { const f = Math.floor(v), i = Math.round((v - f) * 12); return `${f}'-${i}"`; };
      listen(hero, 'mousemove', ((e: MouseEvent) => {
        const r = rig.getBoundingClientRect();
        const x = ((e.clientX - r.left) / r.width) * 46 - 3, z = ((e.clientY - r.top) / r.height) * 78 - 3;
        readout.textContent = `X ${ft(Math.max(0, x))} · Z ${ft(Math.max(0, z))}`;
        readout.style.transform = `translate(${e.clientX + 16}px, ${e.clientY + 16}px)`;
        readout.classList.add('on');
      }) as EventListener);
      listen(hero, 'mouseleave', () => readout.classList.remove('on'));
    }

    // service photo that follows the cursor
    const float = q('.svc-float');
    const img = float?.querySelector('img');
    if (float && img) {
      const xTo = gsap.quickTo(float, 'left', { duration: 0.5, ease: 'power3' });
      const yTo = gsap.quickTo(float, 'top', { duration: 0.5, ease: 'power3' });
      qa<HTMLAnchorElement>('.svc-list a').forEach((a) => {
        listen(a, 'mouseenter', () => { const src = a.dataset['img'] ?? ''; if (!src) return; img.src = src; float.classList.add('on'); });
        listen(a, 'mouseleave', () => float.classList.remove('on'));
      });
      listen(window, 'mousemove', ((e: MouseEvent) => { xTo(e.clientX + 180); yTo(e.clientY); }) as EventListener);
    }
  }

  // Images and fonts change layout after first paint.
  const refresh = () => ScrollTrigger.refresh();
  listen(window, 'load', refresh);
  const refreshTimer = setTimeout(refresh, 600);
  if (document.fonts) document.fonts.ready.then(refresh);

  return () => {
    clearTimeout(refreshTimer);
    off.forEach((f) => f());
    ctx.revert();
    gsap.ticker.remove(tick);
    lenis.destroy();
  };
}
