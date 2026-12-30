import * as THREE from 'three';
import { Batch, at, paint } from '@/story/render/paint';
import { SUPPLIES, SUPPLY, type SupplyKind } from '../sim/supplies';

const surface = () => paint({ size: 0.3, tone: 0.35, metal: 0.14, rough: 0.72, kind: 'plain' });
const STEEL = '#8b8f90', EDGE = '#4b4e50', STRAP = '#4a3220';

/** A breastplate, its back plate and the straps between them, in the place where a fighter's chest is. */
function plates(b: Batch, m = at(0, 0, 0)) {
  const put = (g: THREE.BufferGeometry, c: string, q: THREE.Matrix4) => b.add(g, c, m.clone().multiply(q));
  const shell = (w: number, h: number, bow: number, grow: number) => { const g = new THREE.BoxGeometry(w + grow, h + grow, 0.016, 12, 8, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / (w / 2), v = p.getY(i) / (h / 2); p.setX(i, p.getX(i) * (v > 0.35 ? 1 - (v - 0.35) * 0.42 : 1 - Math.max(0, -v) * 0.1)); p.setZ(i, p.getZ(i) - bow * u * u - 0.03 * v * v + 0.018 * (1 - Math.min(1, Math.abs(u) * 2.5))); if (v > 0.8) p.setY(i, p.getY(i) - 0.045 * (1 - Math.min(1, Math.abs(u) * 1.6))); } g.computeVertexNormals(); return g; };
  for (const s of [1, -1]) {
    const face = at(0, 1.27, s * 0.2, 0, s > 0 ? 0 : Math.PI);
    put(shell(0.36, 0.4, 0.075, 0.018), EDGE, face.clone().multiply(at(0, 0, -0.006))); put(shell(0.36, 0.4, 0.075, 0), STEEL, face);
    for (const x of [-0.125, 0.125]) for (const y of [-0.14, 0.13]) put(new THREE.SphereGeometry(0.011, 8, 6), EDGE, face.clone().multiply(at(x, y, -0.02)));
  }
  for (const x of [-0.15, 0.15]) for (const y of [1.13, 1.22]) put(new THREE.BoxGeometry(0.02, 0.04, 0.34), STRAP, at(x * 1.25, y, 0));
  return b;
}
let worn: THREE.Mesh | null = null;
/** For `Rig.pin(…, 'chest')`. All who wear one share its shape and material, which are never thrown away. */
export function breastplate() { const m = new THREE.Mesh((worn ??= plates(new Batch()).mesh(surface())).geometry, worn.material); m.name = 'armour'; m.castShadow = m.receiveShadow = true; return m; }

/** The chest and what is in it, looking along +X. The lid is a separate piece, hinged at the back. */
function chest(kind: SupplyKind) {
  const { deep: D, wide: W, high: H } = SUPPLY, arms = kind === 'arms', wood = arms ? '#5b5f3c' : '#6d4a2a', rib = arms ? '#474c31' : '#4b3019', iron = '#35332f', b = new Batch(), T = 0.035, wall = H - 0.09;
  b.box(D, 0.05, W, rib, 0, 0.045, 0).box(T, wall, W, wood, D / 2 - T / 2, wall / 2 + 0.03, 0).box(T, wall, W, wood, T / 2 - D / 2, wall / 2 + 0.03, 0);
  for (const s of [-1, 1]) {
    b.box(D, wall, T, wood, 0, wall / 2 + 0.03, s * (W / 2 - T / 2)).box(0.05, 0.03, W * 0.9, rib, s * 0.19, 0.015, 0).box(0.02, 0.035, 0.2, STRAP, 0.06, 0.3, s * (W / 2 + 0.012), Math.PI / 2);
    b.box(0.014, wall, 0.07, iron, D / 2 + 0.004, wall / 2 + 0.03, s * W * 0.34).box(0.018, 0.09, 0.06, '#8a7440', D / 2 + 0.008, wall - 0.03, s * W * 0.2);
  }
  for (let k = 0; k < 3; k++) b.box(0.004, 0.028, 0.26 - k * 0.06, '#d8cf9a', D / 2 + 0.002, 0.29 - k * 0.055, -0.02); // stencilled lines
  const goods = new Batch(), h = (n: number) => { const s = Math.sin(n * 91.7) * 43758.5; return s - Math.floor(s); };
  if (arms) {
    goods.box(D - 0.08, 0.02, W - 0.08, '#3c3526', 0, 0.3, 0);
    for (let i = 0; i < 9; i++) for (let j = 0; j < 7; j++) goods.add(new THREE.CylinderGeometry(0.006, 0.013, 0.09, 7), (i + j) % 5 ? '#c79a45' : '#b5853a', at(-0.2 + i * 0.047, 0.35, -0.41 + j * 0.058)); // cartridges, standing in their tray
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const x = -0.14 + i * 0.13, z = 0.13 + j * 0.13; goods.add(new THREE.SphereGeometry(0.05, 12, 9), '#3f4a30', at(x, 0.36, z, 0, 0, 0, [1, 1.25, 1])).add(new THREE.CylinderGeometry(0.018, 0.024, 0.04, 8), iron, at(x, 0.43, z)); }
    goods.box(0.3, 0.05, 0.1, '#26262a', 0, 0.335, 0.37, 0.12).box(0.28, 0.05, 0.05, '#26262a', 0.01, 0.38, 0.37, -0.1);
  } else {
    for (let i = 0; i < 26; i++) goods.box(0.3, 0.012, 0.02, i % 3 ? '#c2a262' : '#a8874c', (h(i) - 0.5) * 0.2, 0.24 + h(i + 40) * 0.05, (h(i + 80) - 0.5) * 0.74, h(i + 120) * 3, 0, (h(i + 160) - 0.5) * 0.3); // straw
    plates(goods, at(-0.2, 0.43, 0, 0, Math.PI / 2, 0).multiply(at(0, 0, 0, -0.95)).multiply(at(0, -1.27, 0, 0, 0, 0, [1, 1, 1])));
  }
  const lid = new Batch(); lid.box(D + 0.02, 0.05, W + 0.02, wood, D / 2, 0.03, 0); for (const s of [-1, 1]) lid.box(D + 0.03, 0.062, 0.07, iron, D / 2, 0.03, s * W * 0.34); lid.box(D * 0.8, 0.012, W * 0.5, rib, D / 2, 0.058, 0);
  return { base: b, goods, lid };
}

export class Supplies {
  readonly root = new THREE.Group();
  private list: { lid: THREE.Group; goods: THREE.Mesh; open: number }[];
  constructor() {
    const mat = surface(), made = { arms: chest('arms'), armour: chest('armour') };
    this.list = SUPPLIES.map(({ kind, x, z, face }) => {
      const g = new THREE.Group(), { base, goods, lid } = made[kind], top = new THREE.Group(), stuff = goods.mesh(mat); g.position.set(x, 0, z); g.rotation.y = face > 0 ? 0 : Math.PI;
      top.position.set(-SUPPLY.deep / 2 - 0.01, SUPPLY.high - 0.06, 0); top.add(lid.mesh(mat)); g.add(base.mesh(mat), stuff, top); this.root.add(g); return { lid: top, goods: stuff, open: 1 };
    });
  }
  /** `waits`: seconds until each crate is full again, 0 when it is. */
  update(dt: number, waits: number[]) {
    this.list.forEach((c, i) => { const to = waits[i] > 0 ? 0 : 1; c.open += (to - c.open) * (1 - Math.exp(-9 * dt)); c.lid.rotation.z = c.open * 1.85; c.goods.visible = c.open > 0.04; });
  }
  dispose() { this.root.removeFromParent(); const mats = new Set<THREE.Material>(); this.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); mats.add(m.material as THREE.Material); } }); mats.forEach((m) => m.dispose()); }
}
