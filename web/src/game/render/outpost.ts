import * as THREE from 'three';
import { lump } from '@/story/render/lane';
import { Batch, at, clock, lathe, paint, smoke } from '@/story/render/paint';
import { foliage, grassGeometry, treeGeometry } from '@/story/render/plants';
import { patina, plaqueTextures } from '@/story/render/sculpt';
import level from '../world/level.json';

/**
 * What stands in the fort: sandbags, ammunition boxes, bronze plaques, cables, a launching rail and what flies from it.
 * Anything a body could bump into stands exactly where level.json already has a collider; the rest is flat or out of reach.
 */
const h = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
const OLIVE = '#5b5f3c', OLIVE_DARK = '#474c31', TAN = '#7d6844', PINE = '#a9814f', IRON = '#2c2b2a', CABLE = '#26231f';
/** The arena lights its surfaces from its sky picture, which only a standard material reads. */
const surface = () => paint({ size: 0.35, tone: 0.4, metal: 0.11, rough: 0.86, kind: 'plain' });

function instanced(g: THREE.BufferGeometry, m: THREE.Material, list: THREE.Matrix4[], tint?: (i: number) => THREE.ColorRepresentation, cast = true) {
  const o = new THREE.InstancedMesh(g, m, list.length), c = new THREE.Color(); list.forEach((q, i) => { o.setMatrixAt(i, q); if (tint) o.setColorAt(i, c.set(tint(i))); });
  o.castShadow = cast; o.receiveShadow = true; o.computeBoundingSphere(); return o;
}

/** A filled sack: a pillow with flat faces and pinched ends. Unit size. */
function sack() {
  const g = new THREE.SphereGeometry(1, 12, 7), p = g.attributes.position, c = new Float32Array(p.count * 3), pow = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;
  for (let i = 0; i < p.count; i++) { const x = pow(p.getX(i), 0.55), y = pow(p.getY(i), 0.7), z = pow(p.getZ(i), 0.6), k = 1 - 0.28 * Math.abs(x) ** 5; p.setXYZ(i, x * 0.5, y * 0.5 * k, z * 0.5 * k); const s = 0.42 + 0.58 * (y * 0.5 + 0.5); c.set([s, s, s], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals(); return g;
}
/** Courses of sacks filling each low wall, every other course shifted by half a sack. */
function sandbags() {
  const out: THREE.Matrix4[] = [];
  level.dress.cover.forEach(([x, z, w, d, high], n) => {
    const along = w > d, L = Math.max(w, d), D = Math.min(w, d), rows = Math.round(high / 0.19), rise = high / rows, count = Math.round(L / 0.56), len = L / count;
    for (let r = 0; r < rows; r++) for (let side = -1; side <= 1; side += 2) for (let i = 0; i < count + (r % 2); i++) {
      const k = n * 97 + r * 31 + i * 7 + side, end = r % 2 && (i === 0 || i === count), u = r % 2 ? Math.max(-L / 2 + len / 4, Math.min(L / 2 - len / 4, (i / count - 0.5) * L)) : ((i + 0.5) / count - 0.5) * L, v = side * D * 0.25;
      out.push(at(x + (along ? u : v), (r + 0.5) * rise, z + (along ? v : u), (h(k) - 0.5) * 0.06, (along ? 0 : Math.PI / 2) + (h(k + 1) - 0.5) * 0.12, (h(k + 2) - 0.5) * 0.07, [len * (end ? 0.56 : 1.06), rise * 1.26, D * 0.58]));
    }
  });
  return out;
}

/** An ammunition box one unit each way: ribs, a lid, latches and rope handles. */
function box() {
  const b = new Batch(), g = '#ffffff';
  b.box(0.96, 0.72, 0.94, g, 0, 0.36, 0).box(0.985, 0.24, 0.965, '#e4e4e4', 0, 0.86, 0).box(0.97, 0.025, 0.95, '#404040', 0, 0.73, 0);
  for (const s of [-1, 1]) { b.box(0.05, 0.98, 0.985, '#cfcfcf', s * 0.36, 0.49, 0); b.box(0.09, 0.2, 0.02, '#3a3a3a', s * 0.2, 0.74, 0.49).box(0.09, 0.2, 0.02, '#3a3a3a', s * 0.2, 0.74, -0.49); b.box(0.03, 0.08, 0.4, '#6b5a40', s * 0.49, 0.5, 0); }
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) b.box(0.3 - k * 0.07, 0.035, 0.004, '#d8cf9a', -0.05, 0.52 - k * 0.09, s * 0.473); // stencilled lines
  return b.geometry();
}
function boxes() {
  const out: THREE.Matrix4[] = [];
  level.dress.crates.forEach(([x, y, z, s], n) => { const rows = Math.max(2, Math.round(s / 0.4)), turn = h(n) > 0.5; for (let r = 0; r < rows; r++) for (const e of [-1, 1]) out.push(at(x + (turn ? 0 : e * s * 0.25), y + (r / rows) * s, z + (turn ? e * s * 0.25 : 0), 0, turn ? 0 : Math.PI / 2, 0, [s * 1.02, (s / rows) * 0.99, s * 0.5])); });
  return out;
}

/** A small reconnaissance aircraft: long wing, two tail booms, a pusher propeller. Nose towards +X. */
function drone() {
  const b = new Batch(), body = lathe([[0.001, -0.85], [0.09, -0.8], [0.15, -0.5], [0.16, 0.1], [0.12, 0.6], [0.05, 0.85], [0.001, 0.88]], 14); b.add(body, '#7d7a5c', at(0, 0, 0, 0, 0, -Math.PI / 2));
  const wing = (span: number, chord: number, tip: number) => { const g = new THREE.BoxGeometry(chord, 0.04, span, 1, 1, 6), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = Math.abs(p.getZ(i)) / (span / 2); p.setX(i, p.getX(i) * (1 - t * (1 - tip))); p.setY(i, p.getY(i) + t * t * 0.08); } g.computeVertexNormals(); return g; };
  b.add(wing(3.6, 0.42, 0.55), '#8a8666', at(0.05, 0.13, 0)); b.add(wing(1.05, 0.24, 0.9), '#8a8666', at(-1.5, 0.2, 0));
  for (const s of [-1, 1]) { b.add(new THREE.CylinderGeometry(0.022, 0.028, 1.6, 7), '#5d5b45', at(-0.75, 0.13, s * 0.46, 0, 0, Math.PI / 2)); b.box(0.24, 0.34, 0.025, '#6e6b50', -1.5, 0.3, s * 0.46); }
  b.add(new THREE.SphereGeometry(0.075, 12, 8), IRON, at(0.55, -0.15, 0)); return b.geometry();
}
/** The rail stands where the third barricade was, on its three colliders. */
const RAIL = { x: -9 + Math.sin(0.5) * 0.5, z: 15 + Math.cos(0.5) * 0.5, turn: 0.5, tilt: 0.3 };
function rail(b: Batch) {
  const M = at(RAIL.x, 0, RAIL.z, 0, RAIL.turn), put = (g: THREE.BufferGeometry, c: string, m: THREE.Matrix4) => b.add(g, c, M.clone().multiply(m)), beam = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, t: number, c = IRON) => { const a = new THREE.Vector3(x0, y0, z0), d = new THREE.Vector3(x1, y1, z1).sub(a), l = d.length(); put(new THREE.BoxGeometry(t, l, t), c, new THREE.Matrix4().compose(a.addScaledVector(d, 0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1))); };
  const top = (x: number) => 0.92 + x * Math.tan(RAIL.tilt);
  for (const s of [-1, 1]) { beam(-1.75, top(-1.75), s * 0.1, 1.9, top(1.9), s * 0.1, 0.055, '#6a6a66'); beam(-1.75, top(-1.75) - 0.16, s * 0.1, 1.9, top(1.9) - 0.16, s * 0.1, 0.04, '#4a4a47'); beam(-1.5, top(-1.5) - 0.16, s * 0.1, -1.6, 0, s * 0.42, 0.05); beam(1.1, top(1.1) - 0.16, s * 0.1, 1.35, 0, s * 0.6, 0.05); }
  for (let k = 0; k < 13; k++) { const x = -1.7 + k * 0.295; beam(x, top(x) - 0.16, 0.1, x + 0.12, top(x + 0.12), 0.1, 0.022, '#4a4a47'); beam(x, top(x) - 0.16, -0.1, x + 0.12, top(x + 0.12), -0.1, 0.022, '#4a4a47'); beam(x, top(x) - 0.08, -0.12, x, top(x) - 0.08, 0.12, 0.025); }
  beam(-1.6, 0.08, -0.45, -1.6, 0.08, 0.45, 0.06); beam(1.35, 0.05, -0.62, 1.35, 0.05, 0.62, 0.05); put(new THREE.CylinderGeometry(0.11, 0.11, 0.3, 14), '#4a4a47', at(-1.62, 0.42, 0, Math.PI / 2)); put(new THREE.BoxGeometry(0.4, 0.26, 0.34), OLIVE, at(-1.15, 0.13, 0));
  return M;
}

/** Bundled cable: sags from hook to hook along `points`. */
function cables(b: Batch, points: [number, number, number][], n: number, seed: number) {
  for (let k = 0; k < n; k++) { const pts: THREE.Vector3[] = [], off = (k - (n - 1) / 2) * 0.075; points.forEach(([x, y, z], i) => { const p = new THREE.Vector3(x, y + off + (h(seed + k + i * 5) - 0.5) * 0.06, z + off * 0.5); if (i) { const q = points[i - 1], flat = Math.abs(q[1] - y) < 0.7; pts.push(new THREE.Vector3((q[0] + x) / 2, (q[1] + y) / 2 + off - (flat ? 0.16 + h(seed + i * 3 + k) * 0.16 : 0), (q[2] + z) / 2 + off * 0.5)); } pts.push(p); }); b.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 5, 0.028, 5), CABLE); }
}

/** True where nothing stands, so loose things on the ground do not grow out of a crate. */
const open = (x: number, z: number, r: number) => Math.max(Math.abs(x), Math.abs(z)) < 22.4 && !level.colliders.boxes.some(([x0, z0, x1, z1]) => x > x0 - r && x < x1 + r && z > z0 - r && z < z1 + r) && !level.colliders.circles.some(([cx, cz, c]) => Math.hypot(x - cx, z - cz) < c + r);

/** Leaves and grass from the story, on a material that the arena's light reaches. */
function leaves() { const f = foliage(), m = new THREE.MeshStandardMaterial({ map: f.map, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1 }); m.onBeforeCompile = f.onBeforeCompile; m.customProgramCacheKey = () => 'arena-leaves'; return m; }

/** `update` moves the aircraft and drives the clock that smoke and grass run on. */
export function buildOutpost(): { root: THREE.Group; update(t: number): void } {
  const root = new THREE.Group(), mat = surface(), leaf = leaves(), b = new Batch();
  root.add(instanced(sack(), mat, sandbags(), (i) => ['#96774c', '#866a42', '#a08456', '#785c38'][Math.floor(h(i * 1.7) * 4)]));
  root.add(instanced(box(), mat, boxes(), (i) => (h(i * 3.1) > 0.78 ? TAN : h(i * 5.3) > 0.5 ? OLIVE : OLIVE_DARK)));

  // The rail on its mat of split cane, with an aircraft ready on it and another already up.
  const M = rail(b), cane: THREE.Matrix4[] = []; for (let k = 0; k < 46; k++) cane.push(M.clone().multiply(at((k / 45 - 0.5) * 5.4, 0.012, (h(k) - 0.5) * 0.12, 0, (h(k + 9) - 0.5) * 0.015, 0, [0.112, 0.03, 4])));
  root.add(instanced(new Batch().box(1, 1, 1, '#ffffff', 0, 0, 0).geometry(), mat, cane, (i) => ['#84683c', '#755a33', '#927548'][i % 3], false));
  const plane = drone(), ready = new THREE.Mesh(plane, mat), flying = new THREE.Group(), prop = new THREE.Mesh(new THREE.CircleGeometry(0.42, 20).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#2a2a26', transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }));
  ready.applyMatrix4(M.clone().multiply(at(0.35, 1.24, 0, 0, 0, RAIL.tilt, 0.62))); ready.castShadow = true; root.add(ready);
  prop.position.x = -0.92; flying.add(new THREE.Mesh(plane, mat), prop); flying.scale.setScalar(1.7); flying.name = 'flying'; root.add(flying);

  // Cables along both long walls, dropping to a junction box at hand height.
  for (const s of [-1, 1]) {
    const posts = [-20.5, -18.5, -15, -11.5, -8, -4.5, -1, 2.5, 6, 9.5, 13, 16.5, 20], X = (z: number) => s * (posts.indexOf(z) % 2 ? 21.93 : 22.66), J = s < 0 ? 8 : -1.4;
    cables(b, posts.map((z) => [X(z), 6.55, z]), 3, s * 40 + 50); cables(b, [[s * 22.62, 6.5, J - 0.5], [s * 22.56, 5.6, J], [s * 22.6, 4, J + 0.06], [s * 22.56, 2.05, J]], 3, 7); cables(b, [[s * 22.52, 1.4, J], [s * 22.45, 0.7, J + 0.1], [s * 22.36, 0.05, J + 0.5], [s * 22.3, 0.03, J + 1.6]], 2, 9);
    b.box(0.24, 0.62, 0.5, '#b9ad8c', s * 22.62, 1.72, J).box(0.03, 0.54, 0.42, '#a89c7c', s * 22.49, 1.72, J).box(0.03, 0.08, 0.04, IRON, s * 22.47, 1.72, J + 0.15);
  }
  // The control table under the west roof: a hard case with a screen, a radio and a handset.
  const X = -20.8, Y = 0.945, Z = -1; b.box(0.5, 0.14, 0.72, OLIVE, X, Y + 0.07, Z).box(0.42, 0.01, 0.62, '#1d1f20', X, Y + 0.145, Z).box(0.05, 0.46, 0.72, OLIVE_DARK, X - 0.3, Y + 0.34, Z, 0, 0, 0.28).box(0.012, 0.36, 0.58, '#3e5a62', X - 0.262, Y + 0.345, Z, 0, 0, 0.28);
  b.box(0.34, 0.28, 0.46, OLIVE_DARK, X, Y + 0.14, Z + 1.1).box(0.01, 0.16, 0.3, '#23241f', X + 0.175, Y + 0.16, Z + 1.1); for (let k = 0; k < 3; k++) b.add(new THREE.CylinderGeometry(0.022, 0.022, 0.03, 10), '#cfc7a8', at(X + 0.185, Y + 0.08, Z + 1 + k * 0.1, 0, 0, Math.PI / 2)); b.add(new THREE.CylinderGeometry(0.006, 0.01, 1.1, 5), IRON, at(X - 0.1, Y + 0.8, Z + 1.28));
  b.box(0.3, 0.05, 0.1, IRON, X + 0.15, Y + 0.03, Z - 0.8, 0.5).box(0.44, 0.008, 0.6, '#d8cba4', X + 0.1, Y + 0.005, Z - 1.25, 0.2);
  // Planks leaning in the corners, out of the way.
  for (const [x, z, s] of [[-22.2, -21.4, 1], [22.2, -21.2, -1], [21.6, 21.4, -1]]) for (let k = 0; k < 4; k++) b.box(0.05, 3 + h(k + x) * 0.5, 0.24, PINE, x + s * 0.12 * k, 1.5, z + (k - 1.5) * 0.28, 0, 0, s * 0.16);
  const things = b.mesh(mat); root.add(things);

  // Benin's bronzes on the walls, green with age.
  const bronze = patina(new THREE.MeshStandardMaterial({ ...plaqueTextures(), metalness: 0.45, roughness: 0.62, normalScale: new THREE.Vector2(1.6, 1.6) }), 0.85), at3: [number, number, number, number][] = [];
  for (const z of [-16.6, -15.2, 11, 12.1]) at3.push([-22.74, 2.5, z, Math.PI / 2]); for (const z of [-16, -14.6, -8.6, -7.2]) at3.push([22.74, 2.5, z, -Math.PI / 2]); for (const x of [-16.2, -14.6, 15.4, 17]) at3.push([x, 2.5, 22.74, Math.PI]); for (const x of [-16.6, -15, 15, 16.6]) at3.push([x, 2.5, -22.74, 0]);
  root.add(instanced(new THREE.BoxGeometry(1, 1.5, 0.09), bronze, at3.map(([x, y, z, r], i) => at(x, y, z, 0, r, (h(i) - 0.5) * 0.03))));

  // Stones and dry grass, thickest along the foot of the walls.
  const stones: THREE.Matrix4[] = [], grass: THREE.Matrix4[] = [];
  for (let i = 0; i < 2600 && stones.length < 1100; i++) { const x = (h(i * 1.3) - 0.5) * 44, z = (h(i * 2.7 + 4) - 0.5) * 44, near = h(Math.floor(x / 3) * 7 + Math.floor(z / 3) * 13); if (h(i * 4.9) > 0.25 + near * 0.75 || !open(x, z, 0.05)) continue; const r = 0.018 + h(i * 3.3) ** 5 * 0.075; stones.push(at(x, -0.03 + r * 0.3, z, 0, i, 0, r)); }
  for (let i = 0; i < 5000 && grass.length < 620; i++) { const x = (h(i * 1.9 + 2) - 0.5) * 45, z = (h(i * 3.7 + 8) - 0.5) * 45, edge = Math.max(Math.abs(x), Math.abs(z)); if (h(i * 6.1) > (edge > 19 ? 0.9 : 0.07) || !open(x, z, 0.12) || (Math.abs(x) < 4 && Math.abs(z) > 14)) continue; const k = 0.13 + h(i * 7.7) ** 2 * 0.3; grass.push(at(x, -0.04, z, 0, i, 0, [k * 1.5, k * 1.15, k * 1.5])); }
  root.add(instanced(lump(5, 0), mat, stones, (i) => ['#8a5236', '#6e4632', '#a4694a', '#5a4438'][i % 4], false), instanced(grassGeometry(), leaf, grass, (i) => ['#ffc070', '#f0a858', '#ffd088', '#d89850'][i % 4], false));

  // Beyond the walls: scrub in the haze, and something burning.
  const far: THREE.Matrix4[] = []; for (let i = 0; i < 150; i++) { const a = i * 2.39996, r = 46 + h(i * 1.7) * 95, k = 5 + h(i * 2.9) * 7; far.push(at(Math.cos(a) * r, -0.4, Math.sin(a) * r, 0, i, 0, [k * 1.25, k * 0.85, k * 1.25])); }
  root.add(instanced(treeGeometry(2.6, true), leaf, far, (i) => ['#b9b487', '#a8a878', '#c6b98a'][i % 3], false));
  root.add(smoke([[-44, 4, -62, 6], [-40, 2, -64, 4.5], [30, 4, 78, 5.5]]));

  return { root, update(t) {
    clock.uTime.value = t; const a = t * 0.11, r = 46; flying.position.set(Math.cos(a) * r, 27 + Math.sin(t * 0.23) * 2.5, Math.sin(a) * r - 8); flying.rotation.set(0, -a - Math.PI / 2, 0); flying.rotateX(-0.22 + Math.sin(t * 0.7) * 0.03); flying.updateMatrix();
  } };
}
