import * as THREE from 'three';

/** The middle of the handle in the warrior's bind space, the way it points, and the way the outer, cutting curve faces. */
const GRIP = new THREE.Vector3(-0.3809, 0.8358, 0.0432), LONG = new THREE.Vector3(0.6978, -0.5074, 0.5057), OUTER = new THREE.Vector3(-0.1732, -0.8045, -0.5681), RISE = 0.27;

/** The story's own ada, taken from the warrior's hand and turned to the arena's weapon space: grip at the origin, blade towards -Z, edge down. */
export function storyAda(warrior: THREE.Object3D): { geometry: THREE.BufferGeometry; material: THREE.Material } {
  let ada: THREE.Mesh | undefined; warrior.traverse((o) => { if ((o as THREE.Mesh).isMesh && (o.userData.name ?? o.name) === 'Ada') ada = o as THREE.Mesh; });
  if (!ada) throw new Error('warrior.glb has no Ada');
  // The handle leans against the line from hilt to tip, so it is the handle that is laid along the hand.
  const ahead = LONG.clone().multiplyScalar(Math.cos(RISE)).addScaledVector(OUTER, Math.sin(RISE)).normalize(), z = ahead.negate(), y = OUTER.clone().addScaledVector(z, -OUTER.dot(z)).normalize().negate(), x = new THREE.Vector3().crossVectors(y, z);
  const into = new THREE.Matrix4().makeBasis(x, y, z).setPosition(GRIP).invert(), turn = new THREE.Matrix3().getNormalMatrix(into), src = ada.geometry, geometry = new THREE.BufferGeometry(), v = new THREE.Vector3();
  for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]] as const) { // plain floats: the packed ones cannot hold turned values
    const a = src.attributes[name], out = new Float32Array(a.count * size);
    for (let i = 0; i < a.count; i++) { if (size === 2) { out[i * 2] = a.getX(i); out[i * 2 + 1] = a.getY(i); continue; } v.fromBufferAttribute(a, i); if (name === 'position') v.applyMatrix4(into); else v.applyMatrix3(turn).normalize(); v.toArray(out, i * 3); }
    geometry.setAttribute(name, new THREE.BufferAttribute(out, size));
  }
  geometry.setIndex(src.index); return { geometry, material: ada.material as THREE.Material };
}
