// The 3D cab that fills report.html. models/cab.glb is built by models/build_cab.py; its node names are the report ids.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// meshes that are only a detail of a reportable part
const ALIAS = { 'sub screen': 'screen', 'sub screen bezel': 'screen', 'jack hole': 'headphone jack', 'jack socket': 'headphone jack', 'jack icon': 'headphone jack', 'jack icon left': 'headphone jack', 'jack icon right': 'headphone jack' };
const SHARED = { camera: 'camera', 'camera lens': 'camera', 'card reader': 'card reader', 'card reader window': 'card reader', 'card reader bezel': 'card reader', 'timezone reader': 'timezone reader', 'timezone reader window': 'timezone reader', 'timezone reader slot': 'timezone reader', 'timezone reader slot lip': 'timezone reader', 'timezone reader slot gap': 'timezone reader' };
const PART = /^(button [1-8]|sensor ([ABDE][1-8]|C[12])|screen|speaker|headphone jack|blue arrow|red arrow)$/;

/** Which report part a model node is: { side: '1P' | '2P' | null (shared centre column), id }, or null. */
export function partOf(name) {
  if (SHARED[name]) return { side: null, id: SHARED[name] };
  const [, side, rest] = name.match(/^(1P|2P) (.+)$/) ?? [];
  const id = ALIAS[rest] ?? rest;
  return side && PART.test(id) ? { side, id } : null;
}

/** Every pad's name as one mesh: `list` is [text, position]. The names lie flat in the tilted play face. */
function labels(list) {
  const texts = [...new Set(list.map(([t]) => t))];
  const c = document.createElement('canvas');
  c.width = c.height = 512; // 8 cells of 64px each way
  const g = c.getContext('2d');
  g.font = '700 30px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#fff';
  texts.forEach((t, i) => g.fillText(t, (i % 8) * 64 + 32, Math.floor(i / 8) * 64 + 34));
  const face = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, .2, 1).normalize());
  const quads = list.map(([t, at]) => {
    const i = texts.indexOf(t);
    const q = new THREE.PlaneGeometry(.042, .042);
    const uv = q.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (i % 8 + uv.getX(k)) / 8, 1 - (Math.floor(i / 8) + 1 - uv.getY(k)) / 8);
    return q.applyQuaternion(face).translate(at.x, at.y, at.z);
  });
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(mergeGeometries(quads), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }));
}

/** Draw everything nobody can tap as one mesh per material. The originals stay in `meshes` for the raycasts. */
function mergeStill(scene, meshes) {
  const groups = new Map();
  for (const m of meshes) {
    if (m.material.transparent) continue; // these must stay apart to sort correctly
    const key = `${m.material.uuid} ${Object.keys(m.geometry.attributes).sort()} ${!!m.geometry.index}`;
    groups.set(key, [...(groups.get(key) ?? []), m]);
  }
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const whole = mergeGeometries(group.map((m) => m.geometry.clone().applyMatrix4(m.matrixWorld)));
    if (!whole) continue; // unlike attribute types: leave them as they are
    scene.add(new THREE.Mesh(whole, group[0].material));
    for (const m of group) m.removeFromParent();
  }
}

/** A soft pool of light under the cab. */
function glowFloor() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const fill = g.createRadialGradient(128, 128, 20, 128, 128, 128);
  fill.addColorStop(0, 'rgba(62,230,255,.34)');
  fill.addColorStop(.55, 'rgba(255,63,196,.12)');
  fill.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = fill;
  g.fillRect(0, 0, 256, 256);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.CircleGeometry(3.2, 64), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = -.002;
  return m;
}

/** A blurred dark patch where the cab and mat meet the floor. */
function contactShadow() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.filter = 'blur(14px)';
  g.fillStyle = 'rgba(0,0,0,.7)';
  g.fillRect(34, 34, 188, 188);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 2.6), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.set(0, -.001, .2);
  return m;
}

const HALF_WIDTH = 16; // degrees of view kept to each side of centre, so a narrow phone still sees the whole width
const ease = (t) => (t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export async function mountCab3d(box, { onPick, onPin, onView }) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = .85;
  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture;
  scene.environmentIntensity = .38;
  for (const [color, power, x, y, z] of [[0xffffff, 1.1, -1.5, 3.5, 3], [0xcdf4ff, 1.3, -3, 2, -1.5], [0xffd9f1, 1.3, 3, 1.4, -1], [0xdfe8ff, 2, .8, 3, -3]]) {
    const l = new THREE.DirectionalLight(color, power);
    l.position.set(x, y, z);
    scene.add(l);
  }
  scene.add(glowFloor());
  scene.add(contactShadow());

  const camera = new THREE.PerspectiveCamera(2 * HALF_WIDTH, 1, .05, 30);
  const gltf = await new GLTFLoader().loadAsync('models/cab.glb');
  scene.add(gltf.scene);
  const canvas = renderer.domElement;
  box.append(canvas);

  const meshes = [];
  gltf.scene.traverse((o) => { if (o.isMesh) meshes.push(o); });
  const nameOf = (o) => { while (o && !partOf(o.userData.name ?? o.name)) o = o.parent; return o ? partOf(o.userData.name ?? o.name) : null; };
  const title = (p) => `${p.side ? p.side + ' ' : ''}${p.id}`;
  gltf.scene.updateMatrixWorld(true);
  // flat colour, so reflections never hide the pads or their names on a phone
  const pad = new THREE.MeshBasicMaterial({ color: 0x1d3552 });
  const info = new Map(); // mesh -> the part it belongs to
  const names = [];
  for (const m of meshes) {
    const p = nameOf(m);
    if (!p) continue;
    info.set(m, p);
    if (p.id.startsWith('sensor')) {
      m.material = pad;
      const at = new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3());
      at.z += .014;
      names.push([p.id.slice(7), at]);
    }
    m.userData.plain = m.material;
    m.userData.home = m.position.clone();
  }
  scene.add(labels(names));
  mergeStill(scene, meshes.filter((m) => !info.has(m)));
  // the arrows are tiny, so an unseen box around each one takes the tap too
  const zones = [];
  for (const [m, p] of [...info]) { // a copy: the zones join info below
    if (!p.id.endsWith('arrow')) continue;
    const zone = new THREE.Mesh(new THREE.BoxGeometry(.075, .11, .03), new THREE.MeshBasicMaterial({ visible: false }));
    new THREE.Box3().setFromObject(m).getCenter(zone.position);
    scene.add(zone);
    zone.updateMatrixWorld();
    info.set(zone, p);
    zone.userData.plain = zone.material;
    zone.userData.home = zone.position.clone();
    zones.push(zone);
  }
  const touchable = [...meshes, ...zones];
  // a shared centre part is the same thing whichever side the report names
  const partsNamed = (name) => meshes.filter((m) => {
    const p = info.get(m);
    return p && (p.side ? title(p) === name : name.endsWith(p.id));
  });

  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.enableDamping = !still;
  controls.dampingFactor = .07;
  controls.rotateSpeed = .75;
  controls.zoomSpeed = .8;
  controls.minDistance = .45;
  controls.maxDistance = 9;
  controls.maxPolarAngle = Math.PI * .56; // never under the floor

  let dirty = true, fly = null, idle = !still;
  const inset = { x: 0, y: 0, tx: 0, ty: 0 }; // shift the cab out from under an open sheet
  const v = (x, y, z) => new THREE.Vector3(x, y, z);

  function flyTo(target, from, ms = 900) {
    const to = new THREE.Spherical().setFromVector3(from.clone().sub(target));
    const at = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    to.theta = at.theta + Math.atan2(Math.sin(to.theta - at.theta), Math.cos(to.theta - at.theta)); // the short way round
    fly = { t0: performance.now(), ms: still ? 1 : ms, at, to, a: controls.target.clone(), b: target.clone() };
  }
  const VIEWS = {
    all: [v(0, 1.08, 0), v(-1.15, 1.6, 4.7)],
    '1P': [v(-.52, 1.09, .42), v(-.52, 1.3, 2.45)],
    '2P': [v(.52, 1.09, .42), v(.52, 1.3, 2.45)],
  };
  const view = (name) => { idle = false; flyTo(...VIEWS[name]); };

  /** Bring one part to the front of the camera. `name` is a report id such as "1P sensor A1".
   *  A button seen from afar returns how long its close-up takes, so the sheet can wait for it. */
  function focus(name) {
    idle = false;
    const found = partsNamed(name);
    const side = name.slice(0, 2);
    const x = { '1P': -1, '2P': 1 }[side] ?? 0; // the shared column sits in the middle
    if (!found.length) return view('all');
    const c = new THREE.Box3().setFromObject(found[0]).getCenter(v(0, 0, 0));
    if (name.includes(' button ')) {
      // close in from above, on the side of the ring the button sits on
      const s = c.x < VIEWS[side][0].x ? -1 : 1;
      const near = camera.position.distanceTo(c) < 1; // then the sheet needn't wait
      flyTo(c, c.clone().add(v(s * .14, .2, .43)));
      return near ? 0 : fly.ms;
    }
    if (/ (sensor|screen)/.test(name)) {
      const t = VIEWS[side][0].clone().lerp(c, .45);
      return flyTo(t, t.clone().add(v(0, .12, 1.7)));
    }
    if (name.endsWith('speaker')) return flyTo(v(x * .4, 1.1, .3), v(x * 1.6, 1.4, 4.2));
    flyTo(c, c.clone().add(v(x * .25, .15, 1.25)));
  }

  const centre = (found) => found.reduce((box, m) => box.expandByObject(m), new THREE.Box3()).getCenter(v(0, 0, 0));
  /** Square on to one play circle, close enough to tap sensors one after another. */
  function face(side) {
    idle = false;
    const c = centre([...info].filter(([, p]) => p.side === side && p.id.startsWith('sensor')).map(([m]) => m));
    flyTo(c, c.clone().add(v(0, .22, 1.08)));
  }
  /** One side's whole play ring, buttons and sensors, as big as fits beside a sheet `right` or `bottom` pixels. */
  function ring(side, right = 0, bottom = 0) {
    idle = false;
    const c = centre([...info].filter(([, p]) => p.side === side && /^(sensor|button)/.test(p.id)).map(([m]) => m));
    const h = box.clientHeight;
    // 140px keeps the title bar and the bottom controls off the ring
    const free = Math.max(120, Math.min(box.clientWidth - right, h - bottom - 140));
    const far = .39 * h / (Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * free);
    flyTo(c, c.clone().add(v(0, .2, 1).setLength(far)));
  }
  /** How wide one side's touch sensors are on screen now. */
  function ringPixels(side) {
    const sensors = new THREE.Box3();
    for (const [m, p] of info) if (p.side === side && p.id.startsWith('sensor')) sensors.expandByObject(m);
    const far = camera.position.distanceTo(sensors.getCenter(v(0, 0, 0)));
    return (sensors.max.x - sensors.min.x) * box.clientHeight / (2 * far * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  }
  /** Close in on a group of parts; further back the more spread out they are. */
  function frame(names) {
    idle = false;
    const box = new THREE.Box3();
    for (const m of names.flatMap(partsNamed)) box.expandByObject(m);
    const c = box.getCenter(v(0, 0, 0)), spread = box.getSize(v(0, 0, 0)).length();
    flyTo(c, c.clone().add(v(0, .2, 1).setLength(Math.min(1.1, .5 + spread * 1.4))));
  }

  const red = new THREE.MeshStandardMaterial({ color: 0xff2030, emissive: 0xd0101c, roughness: .4 });
  const lit = new Map(); // a part's material -> the same, glowing
  function glow(mat) {
    if (!lit.has(mat)) {
      const g = mat.clone();
      if (g.emissive) { g.emissive.set(0x3ee6ff); g.emissiveIntensity = .7; } else g.color.set(0x25c4e8);
      lit.set(mat, g);
    }
    return lit.get(mat);
  }

  const tag = box.appendChild(Object.assign(document.createElement('div'), { className: 'tag', hidden: true }));
  // out of the tilted play face, so a pressed button travels into the cab
  const out = v(0, .2, 1).normalize();
  let hot = null, selected = null, pins = [];
  const isBad = (m) => pins.some((p) => p.meshes.includes(m));
  const base = (m) => (isBad(m) ? red : m.userData.plain);

  function paint(pressed = false) {
    const chosen = [selected ?? []].flat().flatMap(partsNamed);
    for (const [m, p] of info) {
      const under = hot && title(hot) === title(p);
      m.material = under || chosen.includes(m) ? glow(base(m)) : base(m);
      m.position.copy(m.userData.home);
      if (under && pressed && p.id.startsWith('button')) m.position.addScaledVector(out, -.014);
    }
    dirty = true;
  }
  function hover(p, pressed = false) {
    hot = p;
    tag.hidden = !p;
    if (p) tag.textContent = title(p);
    canvas.style.cursor = p ? 'pointer' : 'grab';
    paint(pressed);
  }

  const ray = new THREE.Raycaster();
  function under(e) {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera);
    const hit = ray.intersectObjects(touchable, false)[0];
    return hit ? info.get(hit.object) ?? null : null;
  }

  // a tap, not a drag or pinch that moves the cab
  let down = null;
  const touched = () => { idle = false; fly = null; };
  canvas.addEventListener('wheel', touched, { passive: true });
  canvas.addEventListener('pointerdown', (e) => {
    touched();
    down = e.isPrimary && e.button === 0 ? { x: e.clientX, y: e.clientY, part: under(e) } : null;
    hover(down?.part ?? null, true);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (down) {
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) <= 8) return;
      down = null;
      hover(null);
      canvas.style.cursor = 'grabbing';
    } else if (e.pointerType === 'mouse' && !e.buttons) hover(under(e));
  });
  canvas.addEventListener('pointerup', () => {
    const p = down?.part;
    down = null;
    if (!p) return hover(null);
    navigator.vibrate?.(15);
    // while the ring is too small to hit one pad, the first tap only closes in on that side (as the 2D cab does)
    if (/^(sensor|button)/.test(p.id) && ringPixels(p.side) < 220) {
      hover(null);
      ring(p.side);
      return onView(p.side);
    }
    // let the press be seen before the sheet covers it
    setTimeout(() => { hover(null); onPick(p); }, 160);
  });
  for (const type of ['pointercancel', 'pointerleave']) canvas.addEventListener(type, (e) => {
    if (type === 'pointerleave' && e.pointerType !== 'mouse') return;
    down = null;
    hover(null);
  });

  /** Keep each pin over its part, and hide it when the cab is in the way. */
  function placePins() {
    const w = box.clientWidth, h = box.clientHeight;
    for (const p of pins) {
      ray.set(camera.position, p.at.clone().sub(camera.position).normalize());
      const hit = ray.intersectObjects(meshes, false)[0];
      const q = p.at.clone().project(camera);
      p.el.hidden = q.z > 1 || !(hit && p.meshes.includes(hit.object));
      p.el.style.translate = `${((q.x + 1) / 2) * w}px ${((1 - q.y) / 2) * h}px`;
    }
  }

  function resize() {
    const w = box.clientWidth, h = box.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    // wide enough for a narrow phone, and far enough back that a short screen keeps the cab clear of the header and dock
    const widen = Math.max(1 / Math.min(1, camera.aspect), h / Math.max(200, h - 230));
    camera.fov = 2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(HALF_WIDTH)) * widen));
    camera.setViewOffset(w, h, inset.x, inset.y, w, h);
    camera.updateProjectionMatrix();
    dirty = true;
  }
  new ResizeObserver(resize).observe(box);

  // start a little further round, then settle: the cab makes an entrance
  controls.target.copy(VIEWS.all[0]);
  camera.position.set(-4.6, 2.6, 4.2);
  controls.update();
  flyTo(...VIEWS.all, 1600);

  renderer.setAnimationLoop((now) => {
    if (fly) {
      const k = ease(Math.min(1, Math.max(0, (now - fly.t0) / fly.ms)));
      controls.target.lerpVectors(fly.a, fly.b, k);
      const s = new THREE.Spherical(
        THREE.MathUtils.lerp(fly.at.radius, fly.to.radius, k),
        THREE.MathUtils.lerp(fly.at.phi, fly.to.phi, k),
        THREE.MathUtils.lerp(fly.at.theta, fly.to.theta, k));
      camera.position.setFromSpherical(s).add(controls.target);
      camera.lookAt(controls.target);
      if (k === 1) fly = null;
      dirty = true;
    } else {
      // until someone touches it, the cab sways gently to show that it turns
      if (idle) {
        const off = camera.position.clone().sub(controls.target);
        off.applyAxisAngle(v(0, 1, 0), Math.sin(now / 2600) * .0009);
        camera.position.copy(controls.target).add(off);
        dirty = true;
      }
      if (controls.update()) dirty = true;
    }
    if (Math.abs(inset.tx - inset.x) > .5 || Math.abs(inset.ty - inset.y) > .5) {
      inset.x += (inset.tx - inset.x) * (still ? 1 : .14);
      inset.y += (inset.ty - inset.y) * (still ? 1 : .14);
      camera.setViewOffset(box.clientWidth, box.clientHeight, inset.x, inset.y, box.clientWidth, box.clientHeight);
      dirty = true;
    }
    if (!dirty) return;
    dirty = false;
    renderer.render(scene, camera);
    placePins();
  });

  return {
    view,
    focus,
    face,
    frame,
    /** Keep one part, or a list of them, lit. null clears. */
    select(name) { selected = name; paint(); },
    /** How many pixels of the right and bottom edge a sheet covers. */
    ring,
    shift(right, bottom) { inset.tx = right / 2; inset.ty = bottom / 2; },
    /** Red parts and a numbered pin for each open report. `parts` are report ids, repeats counted. */
    mark(parts) {
      for (const p of pins) p.el.remove();
      pins = [];
      const count = new Map();
      for (const name of parts) count.set(name, (count.get(name) ?? 0) + 1);
      for (const [name, n] of count) {
        const found = partsNamed(name);
        if (!found.length) continue;
        const el = box.appendChild(Object.assign(document.createElement('button'), { type: 'button', className: 'pin', textContent: n }));
        el.setAttribute('aria-label', `${name}: ${n} open ${n > 1 ? 'reports' : 'report'}`);
        el.addEventListener('click', () => onPin(name));
        pins.push({ el, meshes: found, at: new THREE.Box3().setFromObject(found[0]).getCenter(v(0, 0, 0)) });
      }
      paint();
    },
  };
}
