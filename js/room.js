// The room itself: modelled and light-baked in Blender (D:/Websites/portfolio-3d-src/build_room.py).
// Screens, pictures, Suki, the bell and the tickets stay live; everything else they replace is hidden.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

const hideOld = (o) => {
  if (o.userData.keep) return;
  if (o.isMesh) o.visible = false;
  o.children.forEach(hideOld);
};

export async function loadRoom(scene, { small }) {
  const textures = new THREE.TextureLoader();
  const names = ['room', 'desk', 'props'];
  try {
    const [gltf, ...maps] = await Promise.all([
      new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath('vendor/three-187/examples/jsm/libs/draco/gltf/')).loadAsync('assets/room/room.glb?v=2'),
      ...names.map((n) => textures.loadAsync(`assets/room/${n}${small ? '-s' : ''}.webp?v=2`)),
    ]);
    hideOld(scene);
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      const map = maps[names.indexOf(o.name.split('.')[0])];
      map.flipY = false; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
      // the light and the colour grade are already in the picture
      o.material = new THREE.MeshBasicMaterial({ map, toneMapped: false, side: THREE.DoubleSide });
    });
    scene.add(gltf.scene);
    if (small) return;
    // live shadows for Suki and the crew on top of the baked surfaces
    const catcher = new THREE.ShadowMaterial({ opacity: 0.32 });
    for (const [w, d, x, y, z] of [[9.5, 3.9, 0, 0.027, 0.2], [2.8, 0.5, 4.4, 3.198, -2.9]]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), catcher);
      m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; scene.add(m);
    }
  } catch (e) {
    console.warn('room not loaded, keeping the simple one', e);
  }
}
