// The flat cab for slow phones: one SVG, no downloads. It answers the same calls as cab3d.js.
import { padShape } from './sensor-map.js';
import { PARTS, SHARED } from './cab.js';

const SIDES = [['1P', -2.35], ['2P', 2.35]];
const VIEWS = { all: [-4.4, -4.15, 8.8, 9.1], '1P': [-4.1, -1.75, 3.5, 4.15], '2P': [.6, -1.75, 3.5, 4.15] };
const ease = (t) => (t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));

const rect = (x, y, w, h, fill, r = .08) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;
const words = (x, y, size, fill, t) => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}">${t}</text>`;
/** A tappable part: `name` is the report id, without a side for the shared centre column. */
const part = (name, body) => `<g class="part" data-name="${name}">${body}</g>`;
/** An unseen box that gives a small part a finger-sized target. */
const hit = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="transparent" stroke="none"/>`;

function pad(side, cx, id) {
  const shape = padShape(id);
  const points = shape.map(([x, y]) => `${(cx + x).toFixed(3)},${(-y).toFixed(3)}`).join(' ');
  const [mx, my] = [0, 1].map((k) => shape.reduce((sum, p) => sum + p[k], 0) / shape.length);
  const button = id.startsWith('button');
  const text = button ? '' : words((cx + mx).toFixed(3), (-my + .05).toFixed(3), .13, '#fff', id);
  return `<g class="part ${button ? 'btn' : 'pad'}" data-ring data-name="${side} ${button ? id : `sensor ${id}`}"><polygon points="${points}"/>${text}</g>`;
}

function half([side, cx]) {
  const grille = (x, y) => rect(x - .38, y - .13, .76, .26, '#24262e', .13);
  const ring = PARTS.map((p) => pad(side, cx, p.id.replace('sensor ', ''))).join('');
  return rect(cx - 1.75, -2.8, 3.5, 5.6, '#e9eaf1', .2)
    + rect(cx - 1.75, -2.8, 3.5, 1.05, '#c53d9c', .1)
    + part(`${side} speaker`, grille(cx - .8, -3.15) + grille(cx + .8, -3.15) + `<circle cx="${cx}" cy="3.35" r=".36" fill="#24262e"/>` + hit(cx - 1.3, -3.4, 2.6, .5))
    + part(`${side} screen`, rect(cx - 1.15, -2.65, 2.3, .78, '#111319') + rect(cx - 1, -2.56, 2, .6, '#f7b8e0', .04))
    + `<g class="part" data-ring data-name="${side} screen"><circle cx="${cx}" cy="0" r="1.65" fill="#cdd1de"/><circle cx="${cx}" cy="0" r="1.56" fill="#14161d"/><circle cx="${cx}" cy="0" r="1.14" fill="#eef0f6"/></g>`
    + ring
    + part(`${side} headphone jack`, rect(cx - .24, 1.78, .48, .46, '#16171d') + words(cx, 2.1, .3, '#c9cbd6', '🎧') + hit(cx - .4, 1.7, .8, .65))
    + words(cx + 1.05, 2.6, .75, '#b9bcc8', 'DX');
}

/** The mat as seen from the front: wider toward the player, the rainbow spreading from under the cab. */
function floorMat() {
  const edge = 'M-3.95 3.93H3.95L4.36 4.88Q4.38 4.94 4.3 4.94H-4.3Q-4.38 4.94 -4.36 4.88Z';
  const bands = ['#f7a52b', '#ffd91f', '#4fb84a', '#22a9dd', '#1565c0', '#ffd91f', '#eef6ff'];
  return `<clipPath id="mat"><path d="${edge}"/></clipPath><g clip-path="url(#mat)"><path d="${edge}" fill="#f2555a"/>`
    + bands.map((c, i) => `<ellipse cx="0" cy="3.93" rx="${(3 - i * .27).toFixed(2)}" ry="${(.95 - i * .08).toFixed(2)}" fill="${c}"/>`).join('')
    + `</g><path d="${edge}" fill="none" stroke="#111" stroke-width=".05"/>`;
}

/** The whole drawing, without the <svg> tag around it. */
export function cabMarkup() {
  const column = rect(-.5, -2.95, 1, 5.75, '#c9ccd6')
    + words(0, -1.45, .24, '#1c4fa0', 'SEGA') + words(-.22, -1.05, .17, '#16171d', '1P') + words(.22, -1.05, .17, '#16171d', '2P')
    + part('camera', rect(-.32, -2.65, .64, .6, '#fff') + '<circle cx="0" cy="-2.35" r=".17" fill="#15161c"/>')
    + part('1P blue arrow', '<polygon points="-.38,-.75 -.08,-.95 -.08,-.55" fill="#2f6fd6"/>' + hit(-.55, -1, .55, .75))
    + part('2P red arrow', '<polygon points=".38,-.75 .08,-.95 .08,-.55" fill="#d9444a"/>' + hit(0, -1, .55, .75))
    + part('timezone reader', rect(-.33, -.15, .66, .9, '#16171d') + rect(-.22, -.04, .44, .6, '#8fd0ff', .04))
    + part('card reader', rect(-.33, 1.15, .66, .7, '#16171d') + rect(-.23, 1.45, .46, .3, '#8fd0ff', .04));
  return `<path d="M-4.25 -3.85H4.25L4.05 -3.45H-4.05Z" fill="#ff45d0"/>`
    + rect(-4.1, -3.45, 8.2, .65, '#15161c', .05)
    + rect(-4.2, 2.8, 8.4, 1.1, '#121218')
    + floorMat()
    + SIDES.map(half).join('')
    + column;
}

export async function mountCab2d(box, { onPick, onPin, onView }) {
  box.innerHTML = `<div class="cab2d"><svg xmlns="http://www.w3.org/2000/svg" viewBox="${VIEWS.all.join(' ')}">${cabMarkup()}</svg></div>`;
  const frame = box.firstElementChild, svg = frame.firstElementChild;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let at = [...VIEWS.all], flying = 0;
  const put = (next) => { at = next; svg.setAttribute('viewBox', at.map((n) => n.toFixed(3)).join(' ')); };
  const stop = () => cancelAnimationFrame(flying);
  /** Glide from wherever the drawing is to a view. */
  const view = (name) => {
    const to = VIEWS[name] ?? VIEWS.all, from = at;
    stop();
    if (still) return put([...to]);
    let start;
    flying = requestAnimationFrame(function step(now) {
      const k = ease(Math.min(1, (now - (start ??= now)) / 500));
      put(from.map((n, i) => n + (to[i] - n) * k));
      if (k < 1) flying = requestAnimationFrame(step);
    });
  };
  /** Screen pixels to drawing units, and how many pixels one unit is. */
  const toCab = (x, y) => new DOMPoint(x, y).matrixTransform(svg.getScreenCTM().inverse());
  const scale = () => svg.getScreenCTM().a;
  /** Move by screen pixels and zoom by `k` about a screen point, never losing the cab. */
  function nudge(dx, dy, k = 1, x = 0, y = 0) {
    stop();
    let [left, top, w, h] = at;
    const p = toCab(x, y), per = scale();
    k = clamp(w * k, 1.6, 10) / w;
    left = p.x - (p.x - left) * k - (dx / per) * k;
    top = p.y - (p.y - top) * k - (dy / per) * k;
    w *= k;
    h *= k;
    put([clamp(left, -4.4 - w / 2, 4.4 - w / 2), clamp(top, -4.15 - h / 2, 4.95 - h / 2), w, h]);
  }

  // one finger or the mouse drags, two fingers or the wheel zoom; a short press stays a tap
  const fingers = new Map();
  let travelled = 0, dragged = false;
  const middle = () => {
    const [a, b = a] = [...fingers.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, gap: Math.hypot(a.x - b.x, a.y - b.y) };
  };
  svg.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    stop();
    if (e.isPrimary) { fingers.clear(); travelled = 0; dragged = false; }
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });
  svg.addEventListener('pointermove', (e) => {
    if (!fingers.has(e.pointerId)) return;
    const before = middle();
    const old = fingers.get(e.pointerId);
    travelled += Math.hypot(e.clientX - old.x, e.clientY - old.y);
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!dragged && travelled < 8 && fingers.size < 2) return;
    if (!dragged) { dragged = true; onView(null); }
    svg.setPointerCapture(e.pointerId);
    const now = middle();
    nudge(now.x - before.x, now.y - before.y, before.gap && now.gap ? before.gap / now.gap : 1, now.x, now.y);
  });
  for (const type of ['pointerup', 'pointercancel']) svg.addEventListener(type, (e) => fingers.delete(e.pointerId));
  svg.addEventListener('wheel', (e) => {
    e.preventDefault();
    nudge(0, 0, Math.exp(e.deltaY * .0015), e.clientX, e.clientY);
    onView(null);
  }, { passive: false });
  const sideOf = (name) => name.match(/^(1P|2P) /)?.[1];
  const elements = (name) => [...svg.querySelectorAll(`.part[data-name="${name}"]`)];
  const focus = (name) => {
    view(/ (button|sensor|screen|headphone jack)/.test(name) ? sideOf(name) : 'all');
    return 0;
  };
  /** While the ring is too small to hit one pad, a tap on it glides to that side first. */
  const zoomFirst = (name, onRing) => {
    if (scale() > 70 || !(onRing || / (button|sensor) /.test(name))) return false;
    view(sideOf(name));
    onView(sideOf(name));
    return true;
  };
  svg.addEventListener('click', (e) => {
    if (dragged) return; // the end of a drag is not a tap
    const pin = e.target.closest('.mark');
    if (pin) return zoomFirst(pin.dataset.name) || onPin(pin.dataset.name);
    const el = e.target.closest('.part');
    if (!el || zoomFirst(el.dataset.name, el.hasAttribute('data-ring'))) return;
    navigator.vibrate?.(15);
    const side = sideOf(el.dataset.name) ?? null;
    onPick({ side, id: side ? el.dataset.name.slice(3) : el.dataset.name });
  });

  return {
    view,
    focus,
    face: view,
    frame: (names) => { view(sideOf(names[0])); return 0; },
    /** One side's ring, clear of a sheet `right` or `bottom` pixels. */
    ring(side, right, bottom) { view(side); this.shift(right, bottom); },
    shift(right, bottom) {
      frame.style.right = `${right}px`;
      frame.style.bottom = bottom ? `${bottom}px` : '';
    },
    select(names) {
      svg.querySelectorAll('.sel').forEach((el) => el.classList.remove('sel'));
      [names ?? []].flat().flatMap(elements).forEach((el) => el.classList.add('sel'));
    },
    /** Red parts and a numbered pin for each open report. `parts` are report ids, repeats counted. */
    mark(parts) {
      svg.querySelectorAll('.mark').forEach((el) => el.remove());
      svg.querySelectorAll('.bad').forEach((el) => el.classList.remove('bad'));
      const count = new Map();
      for (const name of parts) count.set(name, (count.get(name) ?? 0) + 1);
      for (const [name, n] of count) {
        const found = elements(name);
        if (!found.length) continue;
        found.forEach((el) => el.classList.add('bad'));
        // worked out from the markup, so it also holds while the drawing is off screen
        const b = found[0].getBBox();
        svg.insertAdjacentHTML('beforeend', `<g class="mark" data-name="${name}" role="button" aria-label="${name}: ${n} open">${hit(b.x + b.width / 2 - .17, b.y + b.height / 2 - .17, .34, .34)}<circle cx="${b.x + b.width / 2}" cy="${b.y + b.height / 2}" r=".115"/><text x="${b.x + b.width / 2}" y="${b.y + b.height / 2 + .048}" font-size=".135">${n}</text></g>`);
      }
    },
  };
}
