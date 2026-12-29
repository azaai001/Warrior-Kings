import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import * as THREE from 'three';

/** Resolves when `lighter` can be used. */
export const simplifierReady = () => MeshoptSimplifier.ready;
const done = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();

/** The same mesh with about a sixth of the triangles, for people far away. It shares every vertex, so it costs little memory. */
export function lighter(g: THREE.BufferGeometry, keep = 0.17): THREE.BufferGeometry {
  const old = done.get(g); if (old) return old;
  const P = g.attributes.position, I = g.index; if (!I || I.count < 900 || !MeshoptSimplifier.supported) { done.set(g, g); return g; }
  const pos = new Float32Array(P.count * 3), all: number[] = [], q = new THREE.BufferGeometry(); for (let i = 0; i < P.count; i++) { pos[i * 3] = P.getX(i); pos[i * 3 + 1] = P.getY(i); pos[i * 3 + 2] = P.getZ(i); }
  // Each group is a material, so each is simplified on its own.
  for (const { start, count, materialIndex } of g.groups.length ? g.groups : [{ start: 0, count: I.count, materialIndex: undefined }]) {
    const src = Uint32Array.from({ length: count }, (_, i) => I.getX(start + i)), [out] = MeshoptSimplifier.simplify(src, pos, 3, Math.max(3, Math.floor((count * keep) / 3) * 3), 0.03);
    if (materialIndex !== undefined) q.addGroup(all.length, out.length, materialIndex); for (const v of out) all.push(v);
  }
  for (const [k, a] of Object.entries(g.attributes)) q.setAttribute(k, a); q.setIndex(all); q.boundingSphere = g.boundingSphere; q.boundingBox = g.boundingBox; done.set(g, q); return q;
}
