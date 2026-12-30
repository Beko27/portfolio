import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { addDetail } from './detail.js';
import { loadRoom } from './room.js';

const C = { teal: 0x0f6b63, deep: 0x0b3d39, mustard: 0xf7b733, coral: 0xee5a45, ink: 0x14211f, cream: 0xf6efe1, outline: 0x4a2c24 };
const hex = (n) => '#' + n.toString(16).padStart(6, '0');
const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();

export function createScene(canvas, { onReady } = {}) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const small = innerWidth < 768;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !small, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = !small;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0e2a2c);
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 60);

  // ---------- canvas texture helpers
  const canvasTex = (w, h, draw, { repeat, srgb = true } = {}) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
    return t;
  };
  const woodTex = canvasTex(1024, 512, (g, w, h) => {
    g.fillStyle = '#d6995d'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { const y = rnd() * h; g.strokeStyle = `rgba(${90 + rnd() * 40},${50 + rnd() * 30},20,${0.05 + rnd() * 0.12})`; g.lineWidth = 0.6 + rnd() * 2.4; g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= w; x += 64) g.lineTo(x, y + Math.sin(x * 0.01 + i) * (2 + rnd() * 4)); g.stroke(); }
    for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(80,45,15,${rnd() * 0.06})`; g.fillRect(rnd() * w, rnd() * h, 2, 1); }
    for (const x of [256, 512, 768]) { g.fillStyle = 'rgba(60,30,10,.18)'; g.fillRect(x, 0, 2, h); }
  });
  const wallTex = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#0f5f58'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${rnd() > 0.5 ? '255,255,255' : '0,0,0'},${rnd() * 0.05})`; g.fillRect(rnd() * w, rnd() * h, 2, 2); }
    g.strokeStyle = 'rgba(255,255,255,.07)'; g.lineWidth = 2;
    for (let x = 0; x < w; x += 64) for (let y = 0; y < h; y += 64) { g.beginPath(); g.moveTo(x + 32, y + 12); g.lineTo(x + 52, y + 32); g.lineTo(x + 32, y + 52); g.lineTo(x + 12, y + 32); g.closePath(); g.stroke(); }
  }, { repeat: [10, 4] });
  const blobTex = canvasTex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 4, 64, 64, 62); r.addColorStop(0, 'rgba(0,0,0,.55)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }, { srgb: false });

  // ---------- lights (window light from the right, cool fill from the left)
  const hemi = new THREE.HemisphereLight(0xcfeee8, 0x6b4a2a, 0.75); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffe2b0, 2.6);
  sun.position.set(6, 6.5, 4); sun.castShadow = !small;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 6, bottom: -4, near: 1, far: 22 });
  sun.shadow.bias = -0.0005; sun.shadow.radius = 6; scene.add(sun);
  const fill = new THREE.PointLight(0x8fd4ff, 6, 12, 2); fill.position.set(-5, 3, 3); scene.add(fill);

  // ---------- helpers
  const mat = (color, rough = 0.62, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, ...extra });
  const rbox = (w, h, d, r, color, rough, extra) => {
    const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001)), mat(color, rough, extra));
    m.castShadow = m.receiveShadow = true; return m;
  };
  const add = (m, x = 0, y = 0, z = 0) => { m.position.set(x, y, z); scene.add(m); return m; };
  const contact = (x, z, w, d, o = 1) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, opacity: o, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.006, z); scene.add(m); return m; };

  // ---------- room (cutaway diorama: floating slab, two walls)
  const parquet = canvasTex(1024, 1024, (g, w, h) => {
    g.fillStyle = '#4b2f1f'; g.fillRect(0, 0, w, h);
    const cols = ['#8a5a3b', '#7d5034', '#94623f', '#74492f', '#9a6a45'];
    for (let by = 0; by < h; by += 128) for (let bx = 0; bx < w; bx += 128) {
      const horiz = ((bx + by) / 128) % 2 === 0;
      for (let k = 0; k < 4; k++) {
        const x = horiz ? bx : bx + k * 32, y = horiz ? by + k * 32 : by, ww = horiz ? 128 : 30, hh = horiz ? 30 : 128;
        g.fillStyle = cols[Math.floor(rnd() * cols.length)]; g.fillRect(x + 1, y + 1, ww - 1, hh - 1);
        g.fillStyle = `rgba(255,220,170,${0.04 + rnd() * 0.08})`; g.fillRect(x + 1, y + 1, ww - 1, 3);
        for (let q = 0; q < 6; q++) { g.strokeStyle = `rgba(40,20,10,${0.06 + rnd() * 0.1})`; g.lineWidth = 1; g.beginPath(); const gx = x + rnd() * ww, gy = y + rnd() * hh; g.moveTo(gx, gy); g.lineTo(gx + (horiz ? 30 + rnd() * 40 : 0), gy + (horiz ? 0 : 30 + rnd() * 40)); g.stroke(); }
      }
    }
  }, { repeat: [3.4, 2.4] });
  const slab = add(rbox(15.4, 0.7, 9.9, 0.1, 0xe9dcc8, 0.8), 0, -2.75, 1.25);
  const floorTop = new THREE.Mesh(new THREE.PlaneGeometry(15.2, 9.7), mat(0xffffff, 0.5, { map: parquet }));
  floorTop.rotation.x = -Math.PI / 2; floorTop.position.set(0, -2.395, 1.25); floorTop.receiveShadow = true; scene.add(floorTop);
  const wallMat = mat(0xffffff, 0.92, { map: wallTex });
  const backWall = rbox(15.4, 11, 0.4, 0.05, 0xffffff, 0.92, { map: wallTex }); backWall.position.set(0, 3.1, -3.4); scene.add(backWall);
  const leftWall = rbox(0.4, 11, 9.9, 0.05, 0xd9e8e2, 0.92); leftWall.position.set(-7.5, 3.1, 1.25); scene.add(leftWall);
  const trim = (w, d, x, y, z) => add(rbox(w, 0.5, d, 0.04, 0xf2e8d6, 0.7), x, y, z);
  trim(15.2, 0.14, 0, -2.15, -3.12); trim(0.14, 9.6, -7.3, -2.15, 1.25);
  add(rbox(15.2, 0.12, 0.2, 0.03, 0xf2e8d6, 0.7), 0, 2.75, -3.1); // picture rail
  // warm LED strip along the back wall + its glow
  const led = new THREE.Mesh(new THREE.BoxGeometry(14.8, 0.05, 0.05), new THREE.MeshBasicMaterial({ color: 0xffd7a0 })); led.position.set(0, -1.85, -3.06); scene.add(led);
  const ledLight = new THREE.PointLight(0xffb36b, 2.4, 9, 2); ledLight.position.set(-2, -1.6, -2.4); scene.add(ledLight);
  const ledLight2 = ledLight.clone(); ledLight2.position.set(3.6, -1.6, -2.4); scene.add(ledLight2);

  // rug under the desk
  const rugTex = canvasTex(512, 320, (g, w, h) => {
    g.fillStyle = '#efe3cb'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#0f6b63'; g.fillRect(14, 14, w - 28, h - 28); g.fillStyle = '#efe3cb'; g.fillRect(26, 26, w - 52, h - 52);
    for (let i = 0; i < 18; i++) { g.fillStyle = i % 2 ? '#ee5a45' : '#f7b733'; g.fillRect(40 + i * 24, 40, 12, h - 80); }
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(0,0,0,${rnd() * 0.05})`; g.fillRect(rnd() * w, rnd() * h, 2, 2); }
  });
  add(rbox(7.2, 0.06, 4.6, 0.03, 0xffffff, 0.95, { map: rugTex }), 0.2, -2.36, 2.4);

  // cord-fringe window dressing: curtains + rod + string lights
  const foldTex = canvasTex(128, 64, (g, w, h) => { for (let x = 0; x < w; x += 8) { const gr = g.createLinearGradient(x, 0, x + 8, 0); gr.addColorStop(0, '#f1e4cf'); gr.addColorStop(0.5, '#e2cfae'); gr.addColorStop(1, '#f1e4cf'); g.fillStyle = gr; g.fillRect(x, 0, 8, h); } });
  for (const cx of [-6.05, -3.15]) add(rbox(0.6, 3.6, 0.14, 0.05, 0xffffff, 0.95, { map: foldTex }), cx, 4.1, -3.05);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 3.4, 10), mat(0x2b2118, 0.4, { metalness: 0.5 })); rod.rotation.z = Math.PI / 2; rod.position.set(-4.6, 6.05, -3.0); scene.add(rod);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe2a8 });
  const stringLights = [];
  for (let i = 0; i < 14; i++) { const u = i / 13, x = -6.2 + u * 3.2, y = 5.85 - Math.sin(u * Math.PI) * 0.45; const b = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), bulbMat); b.position.set(x, y, -3.0); scene.add(b); stringLights.push(b); }

  // desk
  add(rbox(9.6, 0.28, 4.0, 0.1, 0xffffff, 0.62, { map: woodTex }), 0, -0.14, 0.2);
  for (const sx of [-4.4, 4.4]) add(rbox(0.3, 2.3, 3.4, 0.08, 0xb07a44, 0.75), sx, -1.3, 0.2);
  add(rbox(8.8, 0.06, 0.06, 0.02, 0x8d5f33, 0.7), 0, -0.4, -1.3);
  add(rbox(4.4, 0.025, 1.7, 0.1, 0x0a3f3a, 0.95), 0, 0.013, 1.0); // desk mat

  // ---------- main monitor
  const monitor = new THREE.Group(); monitor.position.set(0, 0, -0.7); scene.add(monitor);
  const bezel = rbox(3.9, 2.35, 0.18, 0.12, 0x0b2f2c, 0.4); bezel.position.set(0, 1.75, 0); monitor.add(bezel);
  const neck = rbox(0.3, 0.7, 0.14, 0.06, 0x0b2f2c, 0.5); neck.position.set(0, 0.45, -0.05); monitor.add(neck);
  const base = rbox(1.3, 0.09, 0.7, 0.04, 0x0b2f2c, 0.5); base.position.set(0, 0.05, 0.05); monitor.add(base);
  contact(0, -0.65, 2.4, 1.3, 0.8);

  const sc = document.createElement('canvas'); sc.width = 1280; sc.height = 720;
  const sx = sc.getContext('2d');
  const screenTex = new THREE.CanvasTexture(sc); screenTex.colorSpace = THREE.SRGBColorSpace; screenTex.anisotropy = 8;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.025), new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }));
  screen.position.set(0, 1.75, 0.096); monitor.add(screen);
  const glow = new THREE.PointLight(0xdff8f2, 2.4, 5, 2); glow.position.set(0, 1.7, 1.4); monitor.add(glow);

  const sticky = (txt, color, x, y, rot) => {
    const t = canvasTex(128, 128, (g) => { g.fillStyle = hex(color); g.fillRect(0, 0, 128, 128); g.fillStyle = '#14211f'; g.font = '700 20px Hanken Grotesk, sans-serif'; g.textAlign = 'center'; txt.split('\n').forEach((l, i) => g.fillText(l, 64, 56 + i * 24)); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }));
    m.position.set(x, y, 0.11); m.rotation.z = rot; m.castShadow = true; m.userData.keep = true; monitor.add(m);
  };
  sticky('reset\npassword?', C.mustard, -1.75, 2.75, 0.12);
  sticky('call\nback 3pm', C.coral, 1.78, 2.6, -0.1);

  // ---------- second screen: live ticket queue
  const q2 = document.createElement('canvas'); q2.width = 512; q2.height = 640; const q2x = q2.getContext('2d');
  const q2Tex = new THREE.CanvasTexture(q2); q2Tex.colorSpace = THREE.SRGBColorSpace;
  const side = new THREE.Group(); side.position.set(3.7, 0, -0.5); side.rotation.y = -0.45; scene.add(side);
  const sBez = rbox(1.5, 1.9, 0.12, 0.1, 0x0b2f2c, 0.4); sBez.position.set(0, 1.25, 0); side.add(sBez);
  const sNeck = rbox(0.2, 0.6, 0.1, 0.05, 0x0b2f2c, 0.5); sNeck.position.set(0, 0.3, -0.04); side.add(sNeck);
  const sBase = rbox(0.8, 0.07, 0.5, 0.03, 0x0b2f2c, 0.5); sBase.position.set(0, 0.04, 0.05); side.add(sBase);
  const sScr = new THREE.Mesh(new THREE.PlaneGeometry(1.34, 1.74), new THREE.MeshBasicMaterial({ map: q2Tex, toneMapped: false })); sScr.position.set(0, 1.25, 0.065); side.add(sScr);
  contact(3.7, -0.45, 1.3, 0.8, 0.7);
  const queue = [['#4821', 'VPN drops overnight', 'ESC'], ['#4822', 'Password reset', 'OPEN'], ['#4823', 'Printer offline', 'OPEN'], ['#4824', 'New starter laptop', 'NEW'], ['#4825', 'MFA not prompting', 'OPEN'], ['#4826', 'Shared drive access', 'DONE']];
  function drawQueue(t) {
    const g = q2x; g.fillStyle = '#0a2f2b'; g.fillRect(0, 0, 512, 640);
    g.fillStyle = '#9be7ff'; g.font = '700 30px Hanken Grotesk, sans-serif'; g.fillText('Queue · tonight', 24, 54);
    const phase = Math.floor(t / 4) % queue.length;
    queue.forEach(([id, title, st], i) => {
      const y = 90 + i * 88, done = i < phase, cur = i === phase;
      g.fillStyle = cur ? '#14504a' : '#0f423d'; g.beginPath(); g.roundRect(18, y, 476, 74, 14); g.fill();
      if (cur) { g.strokeStyle = '#f7b733'; g.lineWidth = 3; g.stroke(); }
      g.fillStyle = done ? '#5fd39a' : '#9be7ff'; g.font = '700 22px Hanken Grotesk'; g.fillText(id, 34, y + 30);
      g.fillStyle = '#f6efe1'; g.font = '600 24px Hanken Grotesk'; g.fillText(title, 34, y + 58);
      g.fillStyle = done ? '#5fd39a' : (st === 'ESC' ? '#ee5a45' : '#f7b733'); g.font = '800 18px Hanken Grotesk'; g.textAlign = 'right'; g.fillText(done ? 'RESOLVED' : st, 476, y + 30); g.textAlign = 'left';
    });
    q2Tex.needsUpdate = true;
  }

  // ---------- keyboard + mouse
  const kb = new THREE.Group(); kb.position.set(0, 0.025, 1.0); scene.add(kb);
  const kbBase = rbox(2.5, 0.12, 0.85, 0.07, 0xfff8ea, 0.6); kbBase.position.y = 0.06; kb.add(kbBase);
  const keys = new THREE.InstancedMesh(new RoundedBoxGeometry(0.15, 0.08, 0.15, 3, 0.03), mat(0xffffff, 0.5), 4 * 13);
  const col = new THREE.Color(); let ki = 0;
  for (let r = 0; r < 4; r++) for (let c2 = 0; c2 < 13; c2++) { keys.setMatrixAt(ki, new THREE.Matrix4().makeTranslation(-0.93 + c2 * 0.155, 0.15, -0.26 + r * 0.17)); keys.setColorAt(ki, col.set((r === 3 && c2 > 3 && c2 < 9) ? C.mustard : (c2 === 12 && r === 1 ? C.coral : 0xfaf3e4))); ki++; }
  keys.castShadow = true; kb.add(keys);
  contact(0, 1.05, 2.9, 1.2, 0.7);
  add(rbox(0.34, 0.13, 0.56, 0.1, 0xfff8ea, 0.6), 1.9, 0.09, 1.05); contact(1.9, 1.08, 0.6, 0.8, 0.6);

  // ---------- headset (support)
  const hs = new THREE.Group(); hs.position.set(-1.9, 0.02, 1.35); hs.rotation.y = 0.7; scene.add(hs);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.05, 12, 36, Math.PI), mat(0x0b2f2c, 0.5)); band.position.y = 0.42; band.castShadow = true; hs.add(band);
  for (const sx2 of [-0.42, 0.42]) { const cupH = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.14, 28), mat(C.coral, 0.45)); cupH.rotation.z = Math.PI / 2; cupH.position.set(sx2, 0.42, 0); cupH.castShadow = true; hs.add(cupH); }
  const mic = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.5, 8), mat(0x0b2f2c)); mic.position.set(-0.45, 0.2, 0.18); mic.rotation.set(0.7, 0, 0.1); hs.add(mic);
  contact(-1.95, 1.35, 1.2, 0.9, 0.55);

  // ---------- phone on a stand (Homebase)
  const phoneTex = canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = '#12142a'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#e8eaf8'; g.font = '700 26px Hanken Grotesk'; g.fillText('Good afternoon', 20, 56);
    g.fillStyle = '#a9aed6'; g.font = '500 15px Hanken Grotesk'; g.fillText('Top 3 for today', 20, 82);
    ['Send invoice', 'Portfolio shots', 'Reply to quote'].forEach((t, i) => { const y = 110 + i * 66; g.fillStyle = '#1a1d3b'; g.beginPath(); g.roundRect(16, y, 224, 54, 12); g.fill(); g.fillStyle = ['#5b8cff', '#b073ff', '#3ecf8e'][i]; g.fillRect(16, y, 5, 54); g.fillStyle = '#e8eaf8'; g.font = '600 17px Hanken Grotesk'; g.fillText(t, 36, y + 33); });
    g.fillStyle = '#1a1d3b'; g.beginPath(); g.roundRect(16, 330, 224, 120, 14); g.fill(); g.fillStyle = '#a9aed6'; g.font = '600 13px Hanken Grotesk'; g.fillText('MONEY THIS MONTH', 30, 360); g.fillStyle = '#e8eaf8'; g.font = '800 30px Hanken Grotesk'; g.fillText('60%', 30, 400); g.fillStyle = '#12142a'; g.fillRect(30, 416, 196, 10); g.fillStyle = '#3ecf8e'; g.fillRect(30, 416, 118, 10);
  });
  const phone = new THREE.Group(); phone.position.set(-1.1, 0, 1.9); phone.rotation.set(0, 0.35, 0); scene.add(phone);
  const pBody = rbox(0.62, 1.1, 0.07, 0.08, 0x0b0c18, 0.35); pBody.position.set(0, 0.62, 0); pBody.rotation.x = -0.28; phone.add(pBody);
  const pScr = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 1.02), new THREE.MeshBasicMaterial({ map: phoneTex, toneMapped: false })); pScr.position.set(0, 0, 0.037); pBody.add(pScr);
  const pStand = rbox(0.5, 0.08, 0.42, 0.03, 0xfff8ea, 0.6); pStand.position.set(0, 0.04, -0.05); phone.add(pStand);
  contact(-1.1, 1.95, 0.9, 0.9, 0.55);

  // ---------- store clutch + loose beads
  const palette = [0xee5a45, 0xf7b733, 0x2ec4b6, 0x7b61ff, 0xff8fb3, 0x5fb85f, 0x3b82f6];
  const beadTex = canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#1b3b52'; g.fillRect(0, 0, w, h);
    const R = 8;
    for (let y = 0; y < h / (R * 2); y++) for (let x = 0; x < w / (R * 2); x++) {
      const band = Math.floor((x + Math.sin(y * 0.7) * 3 + y) / 4) % palette.length; const c = palette[(band + palette.length) % palette.length];
      g.fillStyle = hex(c); g.beginPath(); g.arc(x * R * 2 + R + (y % 2 ? R : 0), y * R * 2 + R, R - 1, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,.45)'; g.beginPath(); g.arc(x * R * 2 + R - 2 + (y % 2 ? R : 0), y * R * 2 + R - 3, 2, 0, 7); g.fill();
    }
  });
  const bag = new THREE.Group(); bag.position.set(3.0, 0, 1.0); bag.rotation.y = -0.45; scene.add(bag);
  const bagBody = rbox(1.5, 0.95, 0.42, 0.14, 0xffffff, 0.3, { map: beadTex, metalness: 0.15 }); bagBody.position.set(0, 0.5, 0); bagBody.rotation.x = -0.08; bag.add(bagBody);
  const bagFlap = rbox(1.46, 0.32, 0.46, 0.12, 0xf7b733, 0.3, { metalness: 0.25 }); bagFlap.position.set(0, 0.88, 0.02); bag.add(bagFlap);
  const bagClasp = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), mat(0xffe08a, 0.25, { metalness: 0.6 })); bagClasp.position.set(0, 0.8, 0.26); bag.add(bagClasp);
  contact(3.0, 1.05, 1.9, 1.0, 0.6);
  for (let i = 0; i < 9; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 10), mat(palette[i % palette.length], 0.2, { metalness: 0.1 })); b.position.set(2.1 + rnd() * 0.9, 0.06, 1.8 + rnd() * 0.5); b.castShadow = true; scene.add(b); }

  // ---------- Suki (toon, thick outline): factory used for the star and the crew
  const toonGrad = (() => { const t = new THREE.DataTexture(new Uint8Array([110, 185, 255]), 3, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
  const toon = (color) => new THREE.MeshToonMaterial({ color, gradientMap: toonGrad });
  const outlineMat = new THREE.MeshBasicMaterial({ color: C.outline, side: THREE.BackSide });
  const sph = new THREE.SphereGeometry(1, 40, 28);
  const CREAM = 0xfbe9d2;
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x3a1f1a }), whiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff }), cheekMat = new THREE.MeshBasicMaterial({ color: 0xffb0b0 });
  const mouthTex = canvasTex(128, 64, (g) => { g.strokeStyle = '#3a1f1a'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.arc(44, 26, 18, 0.1, Math.PI - 0.1); g.stroke(); g.beginPath(); g.arc(84, 26, 18, 0.1, Math.PI - 0.1); g.stroke(); });
  const bibShape = new THREE.Shape(); bibShape.moveTo(-0.46, 0); bibShape.quadraticCurveTo(0, 0.1, 0.46, 0); bibShape.lineTo(0.02, -0.5); bibShape.lineTo(-0.02, -0.5); bibShape.closePath();
  const bibGeo = new THREE.ExtrudeGeometry(bibShape, { depth: 0.04, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 });
  const badgeTex = canvasTex(128, 128, (g) => { g.fillStyle = '#0b3d39'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.strokeStyle = '#4a2c24'; g.lineWidth = 6; g.stroke(); const gr = g.createLinearGradient(0, 20, 0, 108); gr.addColorStop(0, '#f7b733'); gr.addColorStop(1, '#ee5a45'); g.fillStyle = gr; g.font = '900 84px Bricolage Grotesque, Georgia, serif'; g.textAlign = 'center'; g.fillText('S', 64, 94); });
  const entries = [], allSukiMeshes = [];
  function makeSuki({ acc = null, pos, rotY = -0.38, s = 1.05, lines, main = false, name }) {
    const g = new THREE.Group(); g.position.copy(pos); g.rotation.y = rotY; g.scale.setScalar(s); scene.add(g);
    const e = { g, base: pos.clone(), rot: rotY, s, t: 0, lines, qi: 0, main, name, meshes: [] };
    const part = (geo, color, p, sc = [1, 1, 1], r = [0, 0, 0], ol = 1.07, parent = g) => {
      const m = new THREE.Mesh(geo, toon(color)); m.position.set(...p); m.scale.set(...sc); m.rotation.set(...r); m.castShadow = true;
      if (ol) { const o = new THREE.Mesh(geo, outlineMat); o.scale.setScalar(ol); m.add(o); }
      parent.add(m); m.userData.entry = e; e.meshes.push(m); allSukiMeshes.push(m); return m;
    };
    part(sph, CREAM, [0, 0.55, 0], [0.52, 0.55, 0.5]);
    part(sph, CREAM, [0, 1.28, 0.02], [0.66, 0.6, 0.6]);
    e.ear1 = part(sph, CREAM, [-0.3, 2.0, 0], [0.17, 0.5, 0.11], [0, 0, 0.18], 1.12);
    part(sph, 0x6fcfc6, [-0.29, 1.98, 0.07], [0.085, 0.36, 0.05], [0, 0, 0.18], 0);
    e.ear2g = new THREE.Group(); e.ear2g.position.set(0.28, 1.74, 0); g.add(e.ear2g);
    part(sph, CREAM, [0.08, 0.2, 0], [0.17, 0.42, 0.11], [0, 0, -0.55], 1.12, e.ear2g);
    part(sph, CREAM, [0.38, 0.5, 0], [0.13, 0.13, 0.1], [0, 0, 0], 1.14, e.ear2g);
    part(sph, 0x6fcfc6, [0.39, 0.5, 0.07], [0.08, 0.06, 0.04], [0, 0, 0.5], 0, e.ear2g);
    for (const ex of [-0.26, 0.27]) {
      const ey = new THREE.Mesh(sph, eyeMat); ey.position.set(ex, 1.28, 0.56); ey.scale.set(0.075, acc === 'cap' ? 0.02 : 0.095, 0.04); g.add(ey);
      if (acc !== 'cap') { const hl = new THREE.Mesh(sph, whiteMat); hl.position.set(ex + 0.03, 1.32, 0.6); hl.scale.setScalar(0.028); g.add(hl); }
    }
    for (const cx of [-0.42, 0.43]) { const ch = new THREE.Mesh(sph, cheekMat); ch.position.set(cx, 1.15, 0.5); ch.scale.set(0.12, 0.075, 0.04); ch.rotation.y = cx > 0 ? 0.5 : -0.5; g.add(ch); }
    const mouth = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.1), new THREE.MeshBasicMaterial({ map: mouthTex, transparent: true })); mouth.position.set(0, 1.08, 0.6); g.add(mouth);
    const bib = new THREE.Mesh(bibGeo, toon(0xf3b32a)); bib.position.set(0, 0.93, 0.43); bib.rotation.x = -0.12; bib.castShadow = true; g.add(bib);
    const bibOl = new THREE.Mesh(bibGeo, outlineMat); bibOl.scale.setScalar(1.06); bib.add(bibOl); bib.userData.entry = e; e.meshes.push(bib); allSukiMeshes.push(bib);
    const badge = new THREE.Mesh(new THREE.CircleGeometry(0.1, 32), new THREE.MeshBasicMaterial({ map: badgeTex, transparent: true })); badge.position.set(0, 0.84, 0.5); g.add(badge);
    part(sph, CREAM, [-0.52, 0.6, 0.12], [0.13, 0.28, 0.13], [0, 0, 0.35], 1.1);
    e.armPivot = new THREE.Group(); e.armPivot.position.set(0.5, 0.78, 0.1); g.add(e.armPivot);
    part(sph, CREAM, [0.1, 0.22, 0], [0.13, 0.28, 0.13], [0, 0, -0.45], 1.1, e.armPivot);
    part(sph, CREAM, [-0.2, 0.05, 0.22], [0.2, 0.1, 0.27], [0, 0, 0], 1.1);
    part(sph, CREAM, [0.2, 0.05, 0.22], [0.2, 0.1, 0.27], [0, 0, 0], 1.1);
    // accessories: headset (support), hard hat (builder), night cap (night shift)
    if (acc === 'headset') {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.055, 10, 32, Math.PI), toon(0x14211f)); band.position.set(0, 1.3, 0.02); g.add(band);
      for (const sx of [-0.7, 0.7]) { const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.14, 24), toon(C.coral)); cup.rotation.z = Math.PI / 2; cup.position.set(sx, 1.3, 0.02); g.add(cup); }
      const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.62, 8), toon(0x14211f)); boom.position.set(-0.52, 1.0, 0.42); boom.rotation.set(0.5, 0.6, 0.9); g.add(boom);
      const tip = new THREE.Mesh(sph, toon(0x14211f)); tip.position.set(-0.26, 0.88, 0.62); tip.scale.setScalar(0.06); g.add(tip);
    } else if (acc === 'hat') {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.58, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), toon(C.mustard)); dome.position.set(0, 1.56, 0.05); dome.scale.set(1.05, 0.9, 1); g.add(dome);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.66, 0.06, 28), toon(0xe39b17)); brim.position.set(0, 1.55, 0.14); g.add(brim);
      const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.3, 0.9), toon(0xe39b17)); ridge.position.set(0, 1.9, 0.05); g.add(ridge);
    } else if (acc === 'cap') {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.0, 24), toon(0x2d6f8a)); cone.position.set(0.18, 1.95, 0); cone.rotation.z = -0.45; g.add(cone);
      const pom = new THREE.Mesh(sph, toon(0xfff4d8)); pom.position.set(0.58, 2.4, 0); pom.scale.setScalar(0.14); g.add(pom);
      const moon = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.035, 8, 20, Math.PI * 1.5), new THREE.MeshBasicMaterial({ color: 0xffe08a })); moon.position.set(-0.28, 2.38, 0.2); g.add(moon); e.moon = moon;
    }
    entries.push(e); return e;
  }
  const star = makeSuki({ pos: new THREE.Vector3(1.55, 0.03, 0.3), main: true, name: 'Suki', lines: ['Ring ring! Ticket resolved.', 'Who is next on the cab?', 'Psst. Scroll down, there is more.', 'Did you try the bell?', 'Carl fixes things. I just supervise.'] });
  const crew = [
    makeSuki({ acc: 'headset', pos: new THREE.Vector3(3.75, 3.2, -2.75), rotY: 0.25, s: 0.4, name: 'Support Suki', lines: ['Have you tried turning it off and on?', 'Ticket logged. Ticket updated. Ticket closed.', 'Escalating to the plant.'] }),
    makeSuki({ acc: 'hat', pos: new THREE.Vector3(4.4, 3.2, -2.75), rotY: 0, s: 0.4, name: 'Builder Suki', lines: ['Three repeats? Time to build a tool.', 'It works on my machine. And yours.', 'Shipping beats perfect.'] }),
    makeSuki({ acc: 'cap', pos: new THREE.Vector3(5.05, 3.2, -2.75), rotY: -0.25, s: 0.4, name: 'Night-shift Suki', lines: ['The queue is awake. So am I.', 'zzz... ticket #4821... zzz', 'Coffee first. Then queue.'] }),
  ];
  const sukiTop = new THREE.Vector3();

  // ---------- service bell
  const bell = new THREE.Group(); bell.position.set(1.15, 0, 2.02); scene.add(bell);
  const bBase = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.08, 32), mat(0xe8c15a, 0.3, { metalness: 0.7 })); bBase.position.y = 0.04; bBase.castShadow = true; bell.add(bBase);
  const bDome = new THREE.Mesh(new THREE.SphereGeometry(0.3, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xf3d67a, 0.22, { metalness: 0.75, side: THREE.DoubleSide })); bDome.position.y = 0.08; bDome.castShadow = true; bell.add(bDome);
  const bBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.07, 16), mat(0xd8ab3a, 0.25, { metalness: 0.8 })); bBtn.position.y = 0.4; bell.add(bBtn);
  const bTop = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), mat(0xd8ab3a, 0.25, { metalness: 0.8 })); bTop.position.y = 0.45; bell.add(bTop);
  contact(2.75, 1.7, 0.9, 0.8, 0.6);

  // ---------- wall frames (project posters), shelf, window
  const frameTex = {};
  const poster = (key, x, y, w, h, rot = 0) => {
    const g = new THREE.Group(); g.position.set(x, y, -3.08); g.rotation.z = rot; scene.add(g);
    g.add(rbox(w + 0.14, h + 0.14, 0.08, 0.03, 0xfff6e6, 0.5));
    const inner = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: 0x222222, toneMapped: false })); inner.position.z = 0.045; g.add(inner);
    frameTex[key] = inner; return g;
  };
  poster('store-shop', 4.0, 5.15, 1.5, 0.94, 0.03);
  poster('homebase', 2.2, 4.1, 1.2, 0.75, -0.02);
  poster('maimai', -2.0, 4.2, 1.4, 0.88, 0.02);
  add(rbox(2.7, 0.09, 0.5, 0.03, 0xb07a44, 0.7), 4.4, 3.15, -2.85);
  const win = new THREE.Group(); win.position.set(-4.6, 4.3, -3.1); scene.add(win);
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 2.3), new THREE.MeshBasicMaterial({ color: 0xbfe8ff, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 })); sky.position.z = 0.04; win.add(sky);
  const wf = rbox(1.9, 2.5, 0.1, 0.04, 0xfff6e6, 0.5); wf.position.z = -0.02; win.add(wf);
  for (const [w2, h2] of [[0.06, 2.3], [1.7, 0.06]]) { const mu = rbox(w2, h2, 0.06, 0.01, 0xfff6e6, 0.5); mu.position.set(0, 0, 0.06); win.add(mu); }
  const shaftTex = canvasTex(64, 256, (g) => { const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, 'rgba(255,240,200,.38)'); gr.addColorStop(1, 'rgba(255,240,200,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 256); }, { srgb: false });

// ---------- plants, floor lamp, pouf, pampas, drawer unit
  const leafGeo = new THREE.SphereGeometry(1, 14, 10);
  const leafCols = [0x2f8f4a, 0x3aa35a, 0x1f7a42, 0x4cb06a];
  function plant(x, z, scale, mon = false) {
    const g = new THREE.Group(); g.position.set(x, -2.4, z); g.scale.setScalar(scale); scene.add(g);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.38, 0.8, 28), mat(0xd9795a, 0.6)); pot.position.y = 0.4; pot.castShadow = pot.receiveShadow = true; g.add(pot);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.05, 8, 28), mat(0xc4674a, 0.6)); rim.rotation.x = Math.PI / 2; rim.position.y = 0.8; g.add(rim);
    const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.04, 20), mat(0x2b1d14, 1)); soil.position.y = 0.78; g.add(soil);
    const n = mon ? 9 : 14;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd(), lean = 0.35 + rnd() * 0.5, len = 1.0 + rnd() * 0.9;
      const stem = new THREE.Group(); stem.position.y = 0.8; stem.rotation.set(0, a, lean);
      const leaf = new THREE.Mesh(leafGeo, mat(leafCols[i % 4], 0.55, { side: THREE.DoubleSide }));
      if (mon) { leaf.scale.set(0.5, 0.04, 0.42); leaf.position.set(len * 0.7, 0, 0); leaf.rotation.z = -0.3; const st = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, len * 0.7, 6), mat(0x2f6b3c)); st.rotation.z = Math.PI / 2; st.position.set(len * 0.35, 0, 0); stem.add(st); }
      else { leaf.scale.set(len * 0.5, 0.03, 0.11); leaf.position.set(len * 0.5, 0, 0); }
      leaf.castShadow = true; stem.add(leaf); stem.rotation.order = 'YZX'; g.add(stem);
    }
    return g;
  }
  const plantA = plant(-6.4, -1.9, 1.45), plantB = plant(6.3, -2.1, 1.2, true);
  contact(-6.4, -1.9, 1.6, 1.6, 0.6); contact(6.3, -2.1, 1.4, 1.4, 0.6);
  // arc floor lamp
  const fl = new THREE.Group(); fl.position.set(5.7, -2.4, 0.1); scene.add(fl);
  const flBase = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.46, 0.08, 28), mat(0x2b2118, 0.4, { metalness: 0.4 })); flBase.position.y = 0.04; fl.add(flBase);
  const flPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 5.4, 10), mat(0xc9a35a, 0.3, { metalness: 0.8 })); flPole.position.y = 2.7; flPole.castShadow = true; fl.add(flPole);
  const flArc = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.03, 8, 28, Math.PI), mat(0xc9a35a, 0.3, { metalness: 0.8 })); flArc.position.set(-0.6, 5.4, 0); fl.add(flArc);
  const flShade = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xfff1d6, emissive: 0xffd89a, emissiveIntensity: 0.85, roughness: 0.6, side: THREE.DoubleSide })); flShade.position.set(-1.2, 4.78, 0); fl.add(flShade);
  const flLight = new THREE.PointLight(0xffc98a, 5, 11, 2); flLight.position.set(4.6, 2.2, 0.6); scene.add(flLight);
  contact(5.7, 0.1, 1.2, 1.2, 0.6);
  // pouf
  const poufTex = canvasTex(256, 128, (g, w, h) => { g.fillStyle = '#f0e2c8'; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 10) { g.fillStyle = 'rgba(120,80,40,.16)'; g.fillRect(x, 0, 3, h); } });
  const pouf = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.6, 36), mat(0xffffff, 0.9, { map: poufTex })); pouf.position.set(-5.3, -2.1, 1.6); pouf.castShadow = pouf.receiveShadow = true; scene.add(pouf);
  const poufTop = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.05, 36), mat(0xee5a45, 0.8)); poufTop.position.set(-5.3, -1.78, 1.6); scene.add(poufTop);
  contact(-5.3, 1.65, 1.5, 1.5, 0.55);
  // pampas vase
  const vase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 1.1, 20), mat(0xf4ead8, 0.5)); vase.position.set(6.55, -1.85, 1.7); vase.castShadow = true; scene.add(vase);
  for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2, h2 = 1.4 + rnd() * 0.9; const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, h2, 5), mat(0xb59a6a)); stalk.position.set(6.55 + Math.cos(a) * 0.14, -1.3 + h2 / 2, 1.7 + Math.sin(a) * 0.14); stalk.rotation.set(Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12); scene.add(stalk); const plume = new THREE.Mesh(leafGeo, mat(0xf2e6d2, 0.9)); plume.scale.set(0.07, 0.34, 0.07); plume.position.set(6.55 + Math.cos(a) * 0.3, -1.3 + h2 + 0.1, 1.7 + Math.sin(a) * 0.3); plume.rotation.set(Math.sin(a) * 0.2, 0, -Math.cos(a) * 0.2); scene.add(plume); }
  // drawer unit under the desk (right)
  const dr = rbox(1.4, 1.9, 2.7, 0.06, 0xe8d6b4, 0.7); dr.position.set(3.55, -1.36, 0.35); scene.add(dr);
  for (let i = 0; i < 3; i++) { const dy = -0.75 - i * 0.58; const front = rbox(1.26, 0.5, 0.05, 0.03, 0xf3e6c9, 0.6); front.position.set(3.55, dy - 0.0, 1.72); scene.add(front); const hd = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.5, 8), mat(0xc9a35a, 0.3, { metalness: 0.8 })); hd.rotation.z = Math.PI / 2; hd.position.set(3.55, dy + 0.1, 1.77); scene.add(hd); }

  [[0x2f6f8f, 1.0, 0.16, 0.3], [0xc94f3d, 0.9, 0.14, -0.2], [0xe0b43a, 0.95, 0.13, 0.5]].reduce((y, [col, w, h, r]) => { const bk = rbox(0.62 * w, h, 0.44, 0.03, col, 0.6); bk.position.set(-3.2, y + h / 2, 1.1); bk.rotation.y = r; scene.add(bk); return y + h; }, 0.02);
  // ---------- cables
  const cable = (pts, color = 0x0a1f1d) => { const t = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 40, 0.025, 8), mat(color, 0.7)); t.castShadow = true; scene.add(t); };
  cable([[0, 0.04, -0.4], [0.2, 0.05, 0.2], [0.9, 0.05, 0.5], [1.2, 0.05, 0.9]]);
  cable([[0, 0.05, -0.7], [-0.6, 0.04, -0.9], [-2.0, 0.04, -0.7], [-3.0, 0.05, -0.3]], 0x1a3b38);
  cable([[-1.1, 0.05, 1.9], [-0.8, 0.04, 1.7], [-0.5, 0.04, 1.9], [0.1, 0.04, 1.7]], 0xf3d67a);

  // ---------- floating tickets
  const ticketTexts = [['#001', 'orders lost in DMs', C.coral], ['#002', 'what do I do first?', C.mustard], ['#003', 'who is next on the cab?', 0xff9ecb], ['#004', 'which button is broken?', 0xb8f2c2], ['#005', 'missed what was said', 0x9be7ff], ['#006', 'same reply, again', 0xffffff]];
  function wrap(g, text, x, y, maxW, lh) { const words = text.split(' '); let line = '', yy = y; for (const w of words) { const test = line + w + ' '; if (g.measureText(test).width > maxW && line) { g.fillText(line, x, yy); line = w + ' '; yy += lh; } else line = test; } g.fillText(line, x, yy); }
  const tickets = ticketTexts.map(([id, t, color], n) => {
    const tex = canvasTex(512, 256, (g) => {
      g.fillStyle = '#fffaf0'; g.beginPath(); g.roundRect(8, 8, 496, 240, 26); g.fill();
      g.fillStyle = hex(color); g.beginPath(); g.roundRect(8, 8, 120, 240, [26, 0, 0, 26]); g.fill();
      g.fillStyle = '#14211f'; g.font = '800 40px Bricolage Grotesque, sans-serif'; g.textAlign = 'center'; g.fillText(id, 68, 140);
      g.textAlign = 'left'; g.font = '700 34px Hanken Grotesk, sans-serif'; wrap(g, t, 150, 110, 330, 42);
      g.font = '600 24px Hanken Grotesk, sans-serif'; g.fillStyle = '#0f6b63'; g.fillText('RESOLVED', 150, 215);
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.75), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }));
    m.userData = { base: new THREE.Vector3(2.9 + n * 0.5, 2.5 + ((n * 7) % 4) * 0.5, -0.2 + n * 0.3), n };
    m.position.copy(m.userData.base); scene.add(m); return m;
  });

  // ---------- screen content
  const imgs = {};
  const load = (name) => new Promise((res) => { const im = new Image(); im.onload = () => { imgs[name] = im; res(); }; im.onerror = res; im.src = `assets/${name}.webp`; });
  const names = ['store-shop', 'homebase', 'maimai', 'cabcheck', 'livetranscriber', 'tickethelper'];
  const loaded = Promise.all(names.map(load)).then(() => {
    for (const [k, mesh] of Object.entries(frameTex)) if (imgs[k]) { const t = new THREE.Texture(imgs[k]); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; mesh.material.map = t; mesh.material.color.set(0xffffff); mesh.material.needsUpdate = true; }
  });
  let screenFrom = null, screenTo = 'idle', screenMix = 1, lastIdle = 0;
  function drawSource(g, key, t) {
    g.fillStyle = '#0b3d39'; g.fillRect(0, 0, 1280, 720);
    if (key === 'idle' || !imgs[key]) return drawIdle(g, t);
    const im = imgs[key]; const s = Math.max(1280 / im.width, 720 / im.height); g.drawImage(im, (1280 - im.width * s) / 2, 0, im.width * s, im.height * s);
  }
  function drawIdle(g, t) {
    const grad = g.createLinearGradient(0, 0, 1280, 720); grad.addColorStop(0, '#0f6b63'); grad.addColorStop(1, '#0b3d39'); g.fillStyle = grad; g.fillRect(0, 0, 1280, 720);
    g.fillStyle = '#9be7ff'; g.font = '600 26px Hanken Grotesk, monospace'; g.textAlign = 'left';
    ['> open queue', '#001  orders lost in DMs ........ building', '#002  forgot what to do first ... building', '#003  who is next on the cab .... building', '#004  which button is broken ...... building', '#005  missed what was said ...... building', '#006  same reply, typed again ... building', '', '> scroll to close the tickets'].forEach((l, i) => g.fillText(l, 70, 130 + i * 56));
    if (Math.floor(t * 2) % 2 === 0) { g.fillStyle = '#f7b733'; g.fillRect(630, 130 + 8 * 56 - 24, 16, 30); }
  }
  function renderScreen(t) {
    const g = sx;
    if (screenFrom == null || screenMix >= 1) drawSource(g, screenTo, t); else { drawSource(g, screenFrom, t); g.globalAlpha = screenMix; drawSource(g, screenTo, t); g.globalAlpha = 1; }
    g.fillStyle = 'rgba(255,255,255,.035)'; g.fillRect(0, (t * 120) % 760 - 40, 1280, 36); screenTex.needsUpdate = true;
  }
  function setScreen(key) { if (key === screenTo) return; screenFrom = screenTo; screenTo = key; screenMix = 0; }

  // ---------- glow, rim light, dust, then the baked room in place of the simple shapes
  const detail = addDetail(scene, renderer, { small, reduced, sun, hemi });
  scene.attach(pScr);
  for (const o of [screen, sScr, pScr, led, sky, bell, ...entries.map((e) => e.g), ...tickets, ...stringLights, ...Object.values(frameTex)]) o.userData.keep = true;
  const room = loadRoom(scene, { small });

  // ---------- camera rig
  const desktop = innerWidth >= 900;
  const kf = (px, py, pz, lx, ly, lz) => ({ p: new THREE.Vector3(px, py, pz), l: new THREE.Vector3(lx, ly, lz) });
  const sideShift = (s) => (desktop ? s : 0);
  const keyframes = {
    hero: kf(sideShift(-0.2), 2.3, 8.4, sideShift(-1.5), 1.45, 0),
    about: kf(-2.4, 2.2, 5.6, -0.5, 1.0, 0),
    left: kf(sideShift(-0.2), 1.75, 4.4, sideShift(-1.3), 1.65, -0.7),
    right: kf(sideShift(-0.7), 1.85, 4.9, sideShift(0.35), 1.6, -0.7),
    wide: kf(6.5, 6.2, 15, -0.3, 1.8, 0),
    cast: kf(desktop ? 3.1 : 4.4, 3.7, 1.9, desktop ? 3.1 : 4.4, 3.55, -2.9),
    end: kf(1.8, 1.9, 5.0, 2.0, 0.7, 0.5),
  };
  const camPos = keyframes.hero.p.clone(), camLook = keyframes.hero.l.clone();
  const target = { p: camPos.clone(), l: camLook.clone() };
  let steps = [], pointer = { x: 0, y: 0 }, activeStep = null, ticketVis = 1;
  addEventListener('pointermove', (e) => { pointer.x = (e.clientX / innerWidth - 0.5) * 2; pointer.y = (e.clientY / innerHeight - 0.5) * 2; });
  const setSteps = (list) => { steps = list; };
  function computeTarget() {
    if (!steps.length) return;
    const mid = scrollY + innerHeight * 0.5; let i = 0; while (i < steps.length - 1 && steps[i + 1].center <= mid) i++;
    const a = steps[i], b = steps[Math.min(i + 1, steps.length - 1)]; const span = Math.max(1, b.center - a.center);
    let f = a === b ? 0 : Math.min(1, Math.max(0, (mid - a.center) / span)); f = f * f * (3 - 2 * f);
    target.p.lerpVectors(keyframes[a.key].p, keyframes[b.key].p, f); target.l.lerpVectors(keyframes[a.key].l, keyframes[b.key].l, f);
    activeStep = f < 0.5 ? a : b; const list = (activeStep.screen || 'idle').split(',');
    setScreen(list.length > 1 ? list[Math.floor(performance.now() / 3200) % list.length] : list[0]);
  }

  // ---------- Suki interaction (clicks pass through the page; panels and links are ignored)
  const bubble = document.getElementById('bubble');
  let act = { who: null, bubble: 0 }, audio;
  function ding() {
    try {
      audio ||= new (window.AudioContext || window.webkitAudioContext)(); const ctx = audio, now = ctx.currentTime;
      [[1760, 0.22], [2637, 0.12], [3520, 0.06]].forEach(([f, v]) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(v, now); g.gain.exponentialRampToValueAtTime(0.0001, now + 1.3); o.connect(g).connect(ctx.destination); o.start(now); o.stop(now + 1.4); });
    } catch { /* audio blocked: ignore */ }
  }
  const ray = new THREE.Raycaster(), mp = new THREE.Vector2();
  const overUI = (e) => e.target.closest && e.target.closest('.panel,.nav,a,button,.foot');
  const clickable = () => [...allSukiMeshes, bDome, bBase, bBtn, bTop];
  const hit = (e) => { mp.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(mp, camera); const h = ray.intersectObjects(clickable(), false)[0]; if (!h) return null; return h.object.userData.entry || star; };
  addEventListener('pointerdown', (ev) => {
    if (overUI(ev)) return; const en = hit(ev); if (!en) return;
    en.t = 1; act.who = en; act.bubble = 3.4; bubble.textContent = en.name === 'Suki' ? en.lines[en.qi++ % en.lines.length] : `${en.name}: ${en.lines[en.qi++ % en.lines.length]}`; bubble.classList.add('on');
    if (en.main) ding();
  });
  addEventListener('pointermove', (ev) => { document.body.classList.toggle('hand', !overUI(ev) && !!hit(ev)); });

  // ---------- loop
  function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w / h < 0.8 ? 52 : 36; camera.updateProjectionMatrix(); }
  addEventListener('resize', resize); resize();
  let last = performance.now(), elapsed = 0, visible = true;
  document.addEventListener('visibilitychange', () => { visible = !document.hidden; });
  function frame() {
    requestAnimationFrame(frame); if (!visible) return;
    const now = performance.now(); const dt = Math.min((now - last) / 1000, 0.05); last = now; elapsed += dt; const t = elapsed;
    computeTarget();
    const k = reduced ? 1 : 1 - Math.pow(0.0012, dt);
    camPos.lerp(target.p, k); camLook.lerp(target.l, k);
    camera.position.copy(camPos).add(new THREE.Vector3(pointer.x * 0.18, -pointer.y * 0.1, 0)); camera.lookAt(camLook);
    if (screenMix < 1) screenMix = Math.min(1, screenMix + dt * 2.2);
    if (t - lastIdle > 0.12 || screenMix < 1) { renderScreen(t); drawQueue(t); lastIdle = t; }

    // Suki + crew: breathe, sway ears, idle wave; on click hop + spin + big wave (+ bell for the star)
    entries.forEach((e, k) => {
      const ph = t + k * 1.7, idleWave = Math.max(0, Math.sin(ph * 1.1)) ** 6;
      e.armPivot.rotation.z = -0.25 + Math.sin(t * 9) * (e.t > 0 ? 0.35 : 0.35 * idleWave) - (e.t > 0 ? 0.35 : 0);
      e.ear2g.rotation.z = Math.sin(ph * 1.4) * 0.06; e.ear1.rotation.z = 0.18 + Math.sin(ph * 1.1 + 1) * 0.04;
      e.g.scale.y = e.s * (1 + Math.sin(ph * 2) * 0.012);
      if (e.moon) e.moon.rotation.z = Math.sin(t) * 0.2;
      if (e.t > 0) {
        e.t = Math.max(0, e.t - dt * 1.15); const u = 1 - e.t;
        e.g.position.y = e.base.y + Math.sin(Math.min(1, u * 1.6) * Math.PI) * 0.7 * e.s;
        e.g.rotation.y = e.rot + Math.min(1, u * 1.5) * Math.PI * 2;
        if (e.main) { bBtn.position.y = 0.4 - Math.max(0, 1 - Math.abs(u - 0.2) * 8) * 0.05; bell.rotation.z = Math.sin(u * 40) * 0.05 * (1 - u); }
        if (e.t === 0) { e.g.position.y = e.base.y; e.g.rotation.y = e.rot; if (e.main) { bell.rotation.z = 0; bBtn.position.y = 0.4; } }
      } else e.g.position.y = e.base.y + Math.abs(Math.sin(ph * 1.6)) * 0.015 * e.s;
    });
    if (act.bubble > 0 && act.who) {
      act.bubble -= dt; const en = act.who; sukiTop.set(en.g.position.x, en.g.position.y + 2.7 * en.s, en.g.position.z).project(camera);
      bubble.style.transform = `translate(${(sukiTop.x * 0.5 + 0.5) * innerWidth}px, ${(-sukiTop.y * 0.5 + 0.5) * innerHeight}px) translate(-50%, -100%)`;
      if (act.bubble <= 0) bubble.classList.remove('on');
    }

    // ambient
    const showT = activeStep && ['hero', 'about'].includes(activeStep.key) ? 1 : 0; ticketVis += (showT - ticketVis) * Math.min(1, dt * 4);
    tickets.forEach((m) => { m.material.opacity = ticketVis; m.visible = ticketVis > 0.02; const b = m.userData.base, n = m.userData.n; m.position.set(b.x, b.y + Math.sin(t * 0.8 + n * 1.7) * 0.14, b.z); m.rotation.z = Math.sin(t * 0.5 + n) * 0.05; m.lookAt(camera.position.x * 0.3, m.position.y, camera.position.z); });
    stringLights.forEach((b, i) => { b.scale.setScalar(1 + Math.sin(t * 2 + i) * 0.18); });

    detail(t);
    renderer.render(scene, camera);
  }
  Promise.all([loaded, room]).then(() => { renderScreen(0); drawQueue(0); frame(); onReady && onReady(); });
  return { setSteps, renderer };
}
