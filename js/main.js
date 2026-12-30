import Lenis from '../vendor/lenis-1.3.30.mjs';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
let lenis;
if (!reduced) {
  lenis = new Lenis({ lerp: 0.085, smoothWheel: true });
  const raf = (t) => { lenis.raf(t); requestAnimationFrame(raf); };
  requestAnimationFrame(raf);
  document.documentElement.classList.add('lenis', 'lenis-smooth');
}
document.querySelectorAll('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
  const el = document.querySelector(a.getAttribute('href')); if (!el) return;
  e.preventDefault(); lenis ? lenis.scrollTo(el, { offset: 0, duration: 1.6 }) : el.scrollIntoView();
}));

const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && e.target.classList.add('in')), { threshold: 0.15 });
document.querySelectorAll('[data-r]').forEach((el) => io.observe(el));

// without a graphics chip the 3D freezes the page, so those devices keep the still picture
// hover or focus a problem row to watch the project; nothing is fetched until asked for
if (matchMedia('(hover: hover) and (min-width: 900px)').matches) {
  const peek = Object.assign(document.createElement('video'), { className: 'peek', muted: true, loop: true, playsInline: true, preload: 'none' });
  peek.setAttribute('aria-hidden', 'true');
  document.body.append(peek);
  let row, kind = '';
  // AV1 is smaller and sharper; use it only where the browser says it plays 60 fps smoothly
  navigator.mediaCapabilities?.decodingInfo({ type: 'file', video: { contentType: 'video/webm; codecs="av01.0.09M.08"', width: 1280, height: 800, bitrate: 2e6, framerate: 60 } })
    .then((c) => { if (c.supported && c.smooth) kind = '.av1'; }).catch(() => {});
  const hide = () => { row = null; peek.classList.remove('on'); peek.pause(); };
  const show = (a) => {
    if (row === a) return;
    row = a;
    const name = a.dataset.peek;
    peek.poster = `assets/clips/peek/${name}.webp?v=19`;
    peek.src = `assets/clips/peek/${name}${kind}.webm?v=19`;
    peek.classList.add('on');
    if (!reduced) peek.play().catch(() => {});
  };
  document.querySelectorAll('[data-peek]').forEach((a) => {
    a.addEventListener('pointerenter', () => show(a)); a.addEventListener('focus', () => show(a));
  });
  const list = document.querySelector('.fixlist');
  list.addEventListener('pointerleave', hide);
  list.addEventListener('focusout', (e) => { if (!list.contains(e.relatedTarget)) hide(); });
  addEventListener('scroll', () => { if (!row) return; const r = list.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) hide(); }, { passive: true });
}

function webgl() {
  try {
    const c = document.createElement('canvas'), o = { failIfMajorPerformanceCaveat: true };
    const g = c.getContext('webgl2', o) || c.getContext('webgl', o); if (!g) return false;
    const info = g.getExtension('WEBGL_debug_renderer_info');
    return !(info && /swiftshader|llvmpipe|software|basic render/i.test(g.getParameter(info.UNMASKED_RENDERER_WEBGL)));
  } catch { return false; }
}
if (!webgl()) { document.documentElement.classList.add('no3d'); }
else {
  const stage = document.getElementById('stage');
  const start = async () => {
  const { createScene } = await import('./scene.js');
  const sections = [...document.querySelectorAll('[data-cam]')];
  const measure = () => sections.map((s) => ({ center: s.offsetTop + s.offsetHeight / 2, key: s.dataset.cam, screen: s.dataset.screen }));
  const api = createScene(stage, { onReady: () => { api.setSteps(measure()); stage.classList.add('ready'); } });
  addEventListener('resize', () => api.setSteps(measure()));
  };
  // the 3D desk is the heavy part: fetch it once the page itself is done
  const later = () => (window.requestIdleCallback || setTimeout)(start);
  document.readyState === 'complete' ? later() : addEventListener('load', later);
}
