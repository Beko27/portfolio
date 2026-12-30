// A small drawing of one side's touch screen and buttons, and how the problem list groups sensor reports.
// Sensor outlines: AdingApkgg/wm (packages/gameplay/src/areas.ts), MIT License, Copyright (c) 2026 AdingApkgg.
// The same numbers shape the 3D pads in models/build_cab.py: [radius, degrees off the pad's middle / 180].
const P = 1 / .9, OUT = 13.5 / 17, MID = 11.3 / 17, IN = 8.4 / 17;
const PADS = {
  A: [[P, -.075], [P, 0], [P, .075], [.735, .075], [.676, .03], [.676, -.03], [.735, -.075]],
  B: [[10.1 / 17, -.061], [10.1 / 17, .061], [8 / 17, .115], [6.7 / 17, .115], [5.3 / 17, 0], [6.7 / 17, -.115], [8 / 17, -.115]],
  D: [[P, -.05], [P, 0], [P, .05], [.72, .05], [OUT, 0], [.72, -.05]],
  E: [[OUT, 0], [MID, .073], [IN, 0], [MID, -.073]],
};

const arc = (middle, half, r) => [-1, -.5, 0, .5, 1].map((k) => {
  const t = (middle + k * half) * Math.PI / 180;
  return [r * Math.cos(t), r * Math.sin(t)];
});

/** Corner points of a sensor ("A1" .. "E8", "C1", "C2") or a "button 1" .. "button 8", y up, the screen's edge at about 1.11. */
export function padShape(id) {
  // button 1 is upper right, then clockwise, as models/build_cab.py places them
  if (id.startsWith('button')) {
    const middle = 67.5 - 45 * (Number(id.slice(7)) - 1);
    return [...arc(middle, 9.5, 1.49), ...arc(middle, 9.5, 1.18).reverse()];
  }
  const [ring, n] = [id[0], Number(id.slice(1))];
  if (ring === 'C') {
    const a = .312 * Math.cos(Math.PI / 8), s = .312 * Math.sin(Math.PI / 8), m = n === 1 ? 1 : -1;
    return [[0, a], [s, a], [a, s], [a, -s], [s, -a], [0, -a]].map(([x, y]) => [x * m, y]);
  }
  const middle = 67.5 - 45 * (n - 1) + (ring === 'D' || ring === 'E' ? 22.5 : 0);
  return PADS[ring].map(([r, off]) => {
    const t = (middle - off * 180) * Math.PI / 180;
    return [r * Math.cos(t), r * Math.sin(t)];
  });
}

const RINGS = ['A', 'B', 'C', 'D', 'E'];
const ALL = [
  ...RINGS.flatMap((ring) => Array.from({ length: ring === 'C' ? 2 : 8 }, (_, i) => `${ring}${i + 1}`)),
  ...Array.from({ length: 8 }, (_, i) => `button ${i + 1}`),
];

/** SVG of screen and buttons; `count` maps pad ids to how many reports name them (more = stronger red). */
export function sensorMap(count) {
  const pads = ALL.map((id) => {
    const n = count.get(id) ?? 0;
    const points = padShape(id).map(([x, y]) => `${x.toFixed(3)},${(-y).toFixed(3)}`).join(' ');
    return `<polygon data-s="${id}" points="${points}" class="${id.startsWith('button') ? 'btn' : 'pad'}${n ? ' hit' : ''}"${n ? ` style="fill-opacity:${Math.min(1, .45 + .28 * (n - 1))}"` : ''}/>`;
  });
  const words = [...count].map(([id, n]) => (n > 1 ? `${id} ${n} times` : id)).join(', ');
  return `<svg class="map" viewBox="-1.55 -1.55 3.1 3.1" role="img" aria-label="Reported: ${words || 'nothing'}"><circle class="rim" r="1.53"/><circle r="1.13"/>${pads.join('')}</svg>`;
}

/** Rows of one send share their time and sender: they make one card. Order is kept. */
export function groupReports(rows) {
  const groups = new Map();
  rows.forEach((r, i) => {
    // players get no id or sender, so their rows are told apart by time, side and problem
    const key = r.part.includes(' sensor ') ? `${r.who ?? ''}|${r.at}|${r.part.slice(0, 2)}|${r.problem}` : `row|${i}`;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  });
  return [...groups.values()];
}
