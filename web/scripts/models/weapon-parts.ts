/** Side profiles and solids for the weapons that have no scanned source. Origin at the grip, muzzle to -Z. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type Mat = 'steel' | 'dark' | 'wood' | 'brass' | 'leather' | 'string';
type Bag = Partial<Record<Mat, THREE.BufferGeometry[]>>;
const put = (bag: Bag, m: Mat, g: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
  const f = g.index ? g.toNonIndexed() : g;
  f.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z));
  (bag[m] ??= []).push(f);
};
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
/** Tube along Z from z0 (rear) to z1 (front, more negative). */
const tube = (bag: Bag, m: Mat, r0: number, r1: number, z0: number, z1: number, y: number, seg = 14, x = 0) => put(bag, m, new THREE.CylinderGeometry(r1, r0, z0 - z1, seg), x, y, (z0 + z1) / 2, -Math.PI / 2);
/** Extrude a side profile given as [z, y] points, rounded off so edges catch the light. */
const slab = (bag: Bag, m: Mat, pts: [number, number][], width: number, bevel = 0.006, holes: [number, number][][] = []) => {
  const sh = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(-z, y)));
  sh.holes = holes.map((h) => new THREE.Path(h.map(([z, y]) => new THREE.Vector2(-z, y))));
  const g = new THREE.ExtrudeGeometry(sh, { depth: width - bevel * 2, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 6 });
  g.translate(0, 0, -(width - bevel * 2) / 2);
  put(bag, m, g, 0, 0, 0, 0, Math.PI / 2, 0);
};
const smooth = (pts: [number, number][], n = 40): [number, number][] => new THREE.SplineCurve(pts.map(([a, b]) => new THREE.Vector2(a, b))).getPoints(n).map((p) => [p.x, p.y]);

function musket() {
  const b: Bag = {}, long = false as boolean, end = -0.92;
  const guard = (z: number, y: number) => put(b, 'dark', new THREE.TorusGeometry(0.03, 0.0035, 8, 24, Math.PI), 0, y, z, Math.PI, Math.PI / 2, 0);
    slab(b, 'wood', smooth([[0.05, 0.05], [0.14, 0.03], [0.24, 0.045], [0.4, 0.045], [0.43, 0.03], [0.42, -0.09], [0.39, -0.105], [0.26, -0.055], [0.12, -0.045], [0.06, -0.035], [-0.02, -0.004], [-0.1, 0.0]], 50), 0.044, 0.012);
    slab(b, 'wood', [[0.05, 0.05], [0.0, -0.002], [-0.12, -0.002], [end * 0.72, 0.022], [end * 0.74, 0.034], [end * 0.74, 0.05]], 0.04, 0.009);
    tube(b, long ? 'dark' : 'steel', long ? 0.0165 : 0.02, long ? 0.011 : 0.0155, 0.02, end, 0.066, long ? 16 : 8);
    for (const z of [-0.28, end * 0.6, end * 0.72]) put(b, 'brass', new THREE.TorusGeometry(0.029, 0.0035, 6, 20), 0, 0.045, z, 0, 0, 0);
    slab(b, 'brass', [[0.405, 0.045], [0.436, 0.03], [0.428, -0.1], [0.395, -0.105]], 0.047, 0.004);
    guard(-0.035, -0.003); put(b, 'dark', box(0.005, 0.028, 0.006), 0, -0.012, -0.035, 0.25);
    if (long) {
      tube(b, 'steel', 0.0175, 0.0175, 0.09, -0.12, 0.068);
      put(b, 'steel', new THREE.CylinderGeometry(0.006, 0.007, 0.06, 8), 0.034, 0.052, 0.04, 0, 0, -1); put(b, 'steel', new THREE.SphereGeometry(0.0125, 12, 10), 0.062, 0.034, 0.04);
      put(b, 'dark', box(0.004, 0.02, 0.008), 0, 0.09, end + 0.03);
      put(b, 'dark', new THREE.TorusGeometry(0.009, 0.0025, 6, 14), 0, 0.1, 0.02);
    } else { // flintlock on the right-hand side
      slab(b, 'steel', [[0.05, 0.045], [0.05, 0.02], [-0.09, 0.022], [-0.09, 0.045]], 0.05, 0.003);
      const cock: Bag = {}; slab(cock, 'steel', smooth([[0.02, 0.03], [0.045, 0.07], [0.02, 0.105], [-0.012, 0.1], [0.012, 0.075], [-0.002, 0.03]], 22), 0.011, 0.003); put(b, 'steel', cock.steel![0], 0.031, 0, 0);
      const fr: Bag = {}; slab(fr, 'dark', [[-0.035, 0.06], [-0.028, 0.105], [-0.036, 0.107], [-0.05, 0.062]], 0.018, 0.002); put(b, 'dark', fr.dark![0], 0.031, 0, 0);
      put(b, 'brass', box(0.02, 0.008, 0.03), 0.034, 0.055, -0.045);
      tube(b, 'dark', 0.004, 0.004, -0.3, end + 0.02, 0.026, 8);
      put(b, 'brass', new THREE.SphereGeometry(0.005, 8, 6), 0, 0.087, end + 0.03);
      put(b, 'dark', box(0.014, 0.01, 0.006), 0, 0.088, -0.02);
    }
  return b;
}
function bow() {
  const b: Bag = {};
    const limb = (s: number) => new THREE.CatmullRomCurve3([[0, 0.03 * s, 0], [0, 0.25 * s, 0.012], [0, 0.5 * s, 0.075], [0, 0.72 * s, 0.17]].map((p) => new THREE.Vector3(...(p as [number, number, number]))));
    for (const s of [-1, 1]) {
      const g = new THREE.TubeGeometry(limb(s), 26, 0.0165, 10, false), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const y = Math.abs(p.getY(i)), k = 1 - (y / 0.74) * 0.6, c = limb(s).getPoint(Math.min(1, y / 0.72)); p.setXYZ(i, p.getX(i) * k, p.getY(i), c.z + (p.getZ(i) - c.z) * k); }
      g.computeVertexNormals(); put(b, 'wood', g); put(b, 'brass', new THREE.SphereGeometry(0.009, 8, 8), 0, 0.72 * s, 0.17);
    }
    put(b, 'leather', new THREE.CylinderGeometry(0.0205, 0.0205, 0.13, 14)); 
    for (const y of [-0.066, 0.066]) put(b, 'brass', new THREE.TorusGeometry(0.0205, 0.0025, 6, 16), 0, y, 0, Math.PI / 2);
  return b;
}
function ada() {
  const b: Bag = {};
    // Ada: narrow at the hilt, swelling towards a rounded, swept tip.
    const edge = smooth([[-0.1, -0.026], [-0.3, -0.032], [-0.5, -0.052], [-0.66, -0.07], [-0.76, -0.05], [-0.8, 0.0], [-0.79, 0.04]], 40), spine = smooth([[-0.77, 0.043], [-0.6, 0.032], [-0.35, 0.022], [-0.1, 0.024]], 24);
    const sh = new THREE.Shape([...edge, ...spine].map(([z, y]) => new THREE.Vector2(-z, y)));
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.0016, bevelSize: 0.0085, bevelThickness: 0.0028, bevelSegments: 1, bevelOffset: -0.0085 });
    g.translate(0, 0, -0.0008); put(b, 'steel', g, 0, 0, 0, 0, Math.PI / 2, 0);
    for (const s of [-1, 1]) { const f: Bag = {}; slab(f, 'dark', smooth([[-0.12, 0.004], [-0.35, 0.002], [-0.6, -0.008], [-0.6, -0.013], [-0.35, -0.006], [-0.12, -0.004]], 24), 0.0014, 0.0004); put(b, 'dark', f.dark![0], s * 0.0034, 0, 0); }
    put(b, 'brass', box(0.026, 0.085, 0.018), 0, 0, -0.098); put(b, 'brass', new THREE.TorusGeometry(0.016, 0.004, 6, 14), 0, 0, -0.082);
    tube(b, 'leather', 0.0155, 0.017, 0.085, -0.085, 0, 12);
    for (let i = 0; i < 9; i++) put(b, 'leather', new THREE.TorusGeometry(0.0165, 0.0022, 5, 14), 0, 0, 0.07 - i * 0.017);
    put(b, 'brass', new THREE.SphereGeometry(0.023, 14, 10), 0, 0, 0.1);
  return b;
}
export function weaponShapes() {
  return Object.entries({ musket: musket(), bow: bow(), ada: ada() }).flatMap(([weapon, bag]) =>
    (Object.entries(bag) as [Mat, THREE.BufferGeometry[]][]).map(([role, gs]) => ({ weapon, role, pos: Array.from(mergeGeometries(gs.map((g) => { for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k); return g; }))!.attributes.position.array) })));
}
