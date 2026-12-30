import Lenis from '../vendor/lenis.mjs';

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

function webgl() { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } }
if (!webgl()) { document.documentElement.classList.add('no3d'); }
else {
  const { createScene } = await import('./scene.js');
  const sections = [...document.querySelectorAll('[data-cam]')];
  const measure = () => sections.map((s) => ({ center: s.offsetTop + s.offsetHeight / 2, key: s.dataset.cam, screen: s.dataset.screen }));
  const api = createScene(document.getElementById('stage'), { onReady: () => api.setSteps(measure()) });
  addEventListener('resize', () => api.setSteps(measure()));
  addEventListener('load', () => api.setSteps(measure()));
}
