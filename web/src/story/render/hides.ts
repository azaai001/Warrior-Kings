import * as THREE from 'three';

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
/** Hides laid on a floor: which one, x, z, turn, length. Their pictures are from a free pack that is not in the repository; without them the floor is bare. */
export type Hide = ['cow' | 'deer', number, number, number, number];
const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
export function hides(list: Hide[], y = 0.02) {
  const g = new THREE.Group();
  for (const kind of ['cow', 'deer'] as const) {
    const at = list.filter((h) => h[0] === kind); if (!at.length) continue;
    const mat = new THREE.MeshLambertMaterial({ alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    for (const [i, [, x, z, turn, size]] of at.entries()) { const m = new THREE.Mesh(flat, mat); m.position.set(x, y + i * 0.002, z); m.rotation.y = turn; m.scale.setScalar(size); m.receiveShadow = true; m.userData.shared = true; m.visible = false; g.add(m); }
    new THREE.TextureLoader().loadAsync(`${BASE}/assets/tex/hide_${kind}.webp`).then((t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; mat.map = t; mat.needsUpdate = true; for (const m of g.children) if ((m as THREE.Mesh).material === mat) m.visible = true; }, () => { /* a copy without the pack */ });
  }
  return g;
}
