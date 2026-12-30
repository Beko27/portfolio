// Live extras on top of the baked room: reflections for the bell, rim light on Suki, glow and dust.
import * as THREE from 'three';

const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

// A tiny painted room for the metals and glossy surfaces to reflect.
function environment(renderer) {
  const room = new THREE.Scene(); room.background = new THREE.Color(0x1c3b38);
  const panel = (color, power, w, h, x, y, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m);
  };
  panel(0xffe2b0, 5, 4, 5, 7, 4, 3); panel(0xbfe8ff, 3, 3, 4, -7, 3, -3); panel(0xffd7a0, 2, 12, 0.6, 0, -2, -7); panel(0xfff6e6, 1.2, 8, 8, 0, 9, 0); panel(0x9a6a45, 0.8, 16, 16, 0, -6, 0);
  const pmrem = new THREE.PMREMGenerator(renderer), env = pmrem.fromScene(room, 0.04).texture;
  pmrem.dispose();
  return env;
}

function rim(shader) {
  shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>',
    'outgoingLight += vec3(1.0, 0.86, 0.62) * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.5) * 0.55;\n#include <opaque_fragment>');
}

export function addDetail(scene, renderer, { small, reduced, sun, hemi }) {
  scene.environment = environment(renderer);
  scene.environmentIntensity = 0.55;
  hemi.intensity = 0.45;
  if (!small) { sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 4; }

  scene.traverse((o) => { if (o.material?.isMeshToonMaterial) o.material.onBeforeCompile = rim; });
  const add = (mesh, x, y, z) => { mesh.position.set(x, y, z); mesh.userData.keep = true; scene.add(mesh); return mesh; };
  let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;

  // shortcut: phones stop here; glow, beam and dust cost fill rate
  if (small) return () => {};

  // ---------- glow around things that emit light (cheap sprites instead of a bloom pass)
  const spot = canvas(128, 128), sg = spot.getContext('2d'), grad = sg.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.35, 'rgba(255,255,255,.35)'); grad.addColorStop(1, 'rgba(255,255,255,0)'); sg.fillStyle = grad; sg.fillRect(0, 0, 128, 128);
  const spotTex = new THREE.CanvasTexture(spot);
  const glow = (color, opacity, w, h, x, y, z) => {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: spotTex, color, opacity, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.scale.set(w, h, 1); add(m, x, y, z);
  };
  for (let i = 0; i < 14; i++) { const u = i / 13; glow(0xffd28a, 0.55, 0.42, 0.42, -6.2 + u * 3.2, 5.85 - Math.sin(u * Math.PI) * 0.45, -2.95); }
  glow(0xffc98a, 0.45, 2.2, 1.7, 4.55, 2.45, 0.35); // floor lamp
  glow(0xffd7a0, 0.16, 15, 0.8, 0, -1.85, -2.95); // LED strip
  glow(0xbfe8ff, 0.22, 3.2, 3.8, -4.6, 4.3, -2.9); // window

  // ---------- sunbeam from the window, with dust drifting in it
  const beam = canvas(128, 256), bg = beam.getContext('2d');
  const down = bg.createLinearGradient(0, 0, 0, 256); down.addColorStop(0, 'rgba(255,236,190,1)'); down.addColorStop(1, 'rgba(255,236,190,0)'); bg.fillStyle = down; bg.fillRect(0, 0, 128, 256);
  bg.globalCompositeOperation = 'destination-in';
  const across = bg.createLinearGradient(0, 0, 128, 0); across.addColorStop(0, 'rgba(0,0,0,0)'); across.addColorStop(0.5, '#000'); across.addColorStop(1, 'rgba(0,0,0,0)'); bg.fillStyle = across; bg.fillRect(0, 0, 128, 256);
  const top = new THREE.Vector3(-4.6, 4.9, -3.0), end = new THREE.Vector3(-2.0, -0.2, 0.6);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([top.x - 0.8, top.y, top.z, top.x + 0.8, top.y, top.z, end.x - 1.5, end.y, end.z, end.x + 1.5, end.y, end.z], 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 0, 0, 1, 0], 2));
  geo.setIndex([0, 2, 1, 2, 3, 1]);
  add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(beam), transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })), 0, 0, 0);
  const N = 160, seeds = Array.from({ length: N }, () => [r(), r() - 0.5, r() - 0.5, r() * 6.3]);
  const dust = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  const motes = new THREE.Points(dust, new THREE.PointsMaterial({ map: spotTex, color: 0xfff0cc, size: 0.06, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }));
  motes.frustumCulled = false; add(motes, 0, 0, 0);
  const p = new THREE.Vector3();
  const drift = (t) => {
    seeds.forEach(([u, a, b, ph], i) => {
      p.lerpVectors(top, end, u); const spread = 1.2 + u * 1.4;
      dust.attributes.position.setXYZ(i, p.x + a * spread + Math.sin(t * 0.25 + ph) * 0.12, p.y + Math.sin(t * 0.4 + ph * 2) * 0.1, p.z + b * 0.9 + Math.cos(t * 0.2 + ph) * 0.1);
    });
    dust.attributes.position.needsUpdate = true;
  };
  drift(0);
  return reduced ? () => {} : drift;
}
