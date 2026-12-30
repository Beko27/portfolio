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
