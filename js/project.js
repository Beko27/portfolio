import Lenis from '../vendor/lenis-1.3.30.mjs';
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (!reduced) { const l = new Lenis({ lerp: 0.09 }); const raf = (t) => { l.raf(t); requestAnimationFrame(raf); }; requestAnimationFrame(raf); document.documentElement.classList.add('lenis'); }
const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && e.target.classList.add('in')), { threshold: 0.12 });
document.querySelectorAll('[data-r]').forEach((el) => io.observe(el));
// tilt on hero frame
document.querySelectorAll('.heroshot').forEach((h) => {
  const f = h.querySelector('.frame'); if (!f || reduced) return;
  h.addEventListener('pointermove', (e) => { const r = h.getBoundingClientRect(); f.style.setProperty('--ry', ((e.clientX - r.left) / r.width - 0.5) * 8 + 'deg'); f.style.setProperty('--rx', (6 - ((e.clientY - r.top) / r.height - 0.5) * 6) + 'deg'); });
  h.addEventListener('pointerleave', () => { f.style.setProperty('--ry', '0deg'); f.style.setProperty('--rx', '6deg'); });
});
// scroll parallax
const par = [...document.querySelectorAll('[data-par]')];
if (par.length && !reduced) addEventListener('scroll', () => { par.forEach((el) => { const r = el.getBoundingClientRect(); el.style.transform = `translateY(${(r.top - innerHeight / 2) * parseFloat(el.dataset.par)}px)`; }); }, { passive: true });
// before/after sliders
document.querySelectorAll('.ba').forEach((ba) => {
  const input = ba.querySelector('input'); const set = (v) => ba.style.setProperty('--p', v + '%');
  input.addEventListener('input', () => set(input.value)); set(input.value);
  if (!reduced) { let done = false; new IntersectionObserver(([e]) => { if (e.isIntersecting && !done) { done = true; let t0; const go = (t) => { t0 ??= t; const k = Math.min(1, (t - t0) / 1400); const v = 50 + Math.sin(k * Math.PI * 2) * 30 * (1 - k); input.value = v; set(v); if (k < 1) requestAnimationFrame(go); }; requestAnimationFrame(go); } }, { threshold: 0.6 }).observe(ba); }
});
// autoplay clips only when visible
document.querySelectorAll('video[data-clip]').forEach((v) => new IntersectionObserver(([e]) => { e.isIntersecting ? v.play().catch(() => {}) : v.pause(); }, { threshold: 0.35 }).observe(v));
