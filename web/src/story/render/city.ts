import * as THREE from 'three';
import { hides } from './hides';
import { ALTAR, CAMPS, COLUMNS, HALL, HOUSES, LAMPS, PALACE, PALMS, STALLS, TREES, GATE, GATES, LOTS, WALL, beyond, inBlock } from '../sim/place';
import { ROAD_HALF, SOUTH } from '../sim/road';
import { litAll, type Flame } from './bake';
import { flag } from './flag';
import { SHOULDER, lump, roadSurface, roadside } from './lane';
import { Batch, at, clock, flames, lathe, paint, smoke, tiles } from './paint';
import { foliage, grassGeometry, palmGeometry, treeGeometry } from './plants';
import { bronzeHead, patina, plaqueTextures, tusk } from './sculpt';

const EARTH = '#b0623a', EARTH_DARK = '#84472a', EARTH_LIGHT = '#bf774a', THATCH = '#b07a2c', THATCH_DARK = '#6e4520', WOOD = '#4c2616', IVORY = '#e8d8b0';
export const hash = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
const CLOTH = ['#c8321e', '#e8d8b0', '#1f3f96', '#e0962a'];

/** Rounded-rectangle rings stacked up Y: fluted earth walls, hipped roofs, plinths. */
export function stack(rings: { y: number; w: number; d: number; r?: number; j?: number }[], seg = 40) {
  const pos: number[] = [], idx: number[] = [];
  rings.forEach(({ y, w, d, r = 0.35, j = 0 }, k) => { for (let i = 0; i <= seg; i++) {
    const a = ((i % seg) / seg) * Math.PI * 2 + 0.0001, c = Math.cos(a), s = Math.sin(a), hw = Math.max(0.001, w / 2), hd = Math.max(0.001, d / 2), e = 2 / (2 + 7 * (1 - Math.min(1, r))), n = j ? (hash((i % seg) * 3.7 + k) - 0.5) * j : 0;
    pos.push(Math.sign(c) * Math.abs(c) ** e * (hw + n), y + n * 0.7, Math.sign(s) * Math.abs(s) ** e * (hd + n));
    if (k && i < seg) { const q = k * (seg + 1) + i, p = q - seg - 1; idx.push(p, q, p + 1, p + 1, q, q + 1); }
  } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
export const fluted = (w: number, d: number, h: number, n = 7) => stack(Array.from({ length: n * 4 + 1 }, (_, i) => { const t = i / (n * 4), f = Math.abs(Math.sin(t * n * Math.PI)); return { y: t * h, w: w + 0.16 * f - t * 0.22, d: d + 0.16 * f - t * 0.22, r: 0.2 }; }), 44);
export const thatch = (w: number, d: number, h: number, over = 0.9) => { const rows = 6, out: { y: number; w: number; d: number; r: number; j: number }[] = []; for (let i = 0; i < rows; i++) { const a = i / rows, b = (i + 1) / rows, k = (t: number) => ({ w: (w + over * 2) * (1 - t) + 1.6 * t, d: (d + over * 2) * (1 - t) + 0.25 * t }); out.push({ y: a * h - 0.12, ...k(a), r: 0.3, j: 0.16 }, { y: a * h + 0.06, ...k(a * 0.98), r: 0.3, j: 0.1 }, { y: b * h + 0.02, w: k(b).w - 0.1, d: k(b).d - 0.1, r: 0.3, j: 0.06 }); } return stack([{ y: -0.05, w: w * 0.9, d: d * 0.9, r: 0.3 }, ...out.map((r) => ({ ...r }))], 44); };

/** Ground in tiles, drawn after the buildings that stand on it. */
export function soil(g: THREE.BufferGeometry, mat: THREE.Material) { const o = new THREE.Group(); for (const q of tiles(g, 50)) { const m = new THREE.Mesh(q, mat); m.receiveShadow = true; m.renderOrder = 1; o.add(m); } return o; }
function ground() {
  const x0 = -150, x1 = 150, z0 = -170, z1 = 170, nx = 230, nz = 260, pos: number[] = [], col: number[] = [], idx: number[] = [], c = new THREE.Color(), t = new THREE.Color();
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = x0 + ((x1 - x0) * i) / nx, z = z0 + ((z1 - z0) * j) / nz, n = hash(i * 13.7 + j * 91.3), wob = Math.sin(x * 0.21) * 0.6 + Math.sin(z * 0.17 + x * 0.05) * 0.8, off = Math.abs(x - SOUTH.x(z));
    const out = beyond(x, z), ditch = 1 - Math.abs(out - 10.5) / 6.2, cause = THREE.MathUtils.smoothstep(Math.abs(x), GATE + 0.2, GATE + 1.6);
    const y = ditch > 0 ? -3.6 * THREE.MathUtils.smoothstep(ditch, 0, 0.75) * (Math.abs(z - 53) < 7 ? cause : 1) : out > 22 && (Math.abs(x) > 72 || z < 40 || z > 132) ? (hash(i * 3 + j) - 0.4) * 1.2 : z > 48 && off < 1.75 ? -0.14 : 0; // sunk where the road is laid over it
    pos.push(x, y, z);
    const inside = out < 0, core = Math.abs(x) < 47 && z > -82, road = off < ROAD_HALF + n * 0.8, street = !core ? inside && !inBlock(x, z) : (Math.abs(x) < 5.4 || (z > 2.6 && z < 13.4) || (z < -31 && z > -54));
    if (inside) c.set(street ? '#c8783e' : '#ac5f30').lerp(t.set(street ? '#da9a58' : '#c27a42'), n * 0.7); else if (road) c.set(SHOULDER).multiplyScalar(0.94 + n * 0.12);
    else { c.set('#a8863e').lerp(t.set(n > 0.72 ? '#d2a858' : n > 0.45 ? '#7d7434' : '#b4703a'), 0.6); const edge = THREE.MathUtils.smoothstep(off, 2.8, 7.5 + wob); c.lerp(t.set(SHOULDER), (1 - edge) * 0.8); }
    if (inside && core) { let near = 9; for (const h of HOUSES) near = Math.min(near, Math.hypot(Math.max(0, Math.abs(x - h.x) - h.w / 2), Math.max(0, Math.abs(z - h.z) - h.d / 2))); c.multiplyScalar(0.62 + 0.38 * THREE.MathUtils.smoothstep(near, 0, 2.4)); }
    if (ditch > 0.05) c.lerp(t.set('#7e2e18'), Math.min(1, ditch * 3) * (cause * 0.9 + 0.1));
    for (const [cx, cz] of CAMPS) { const k = 1 - THREE.MathUtils.smoothstep(Math.hypot(x - cx, z - cz), 5, 9); if (k > 0) c.lerp(t.set('#a8552a'), k * 0.8); }
    col.push(c.r, c.g, c.b);
    if (i < nx && j < nz) { const a = j * (nx + 1) + i, b = a + nx + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const mat = paint({ size: 0.85, tone: 0.6, bump: 1.1 }), all = soil(g, mat); all.add(soil(roadSurface(SOUTH, 46, 180), mat)); return all;
}

/** Earth rampart: a battered bank with a walkway, following a straight run. */
function rampart(b: Batch, len: number, x: number, z: number, ry: number) {
  const rows: [number, number][] = [[3.2, 0], [3.05, 0.5], [2.75, 1.6], [2.62, 1.75], [2.3, 3.2], [2.2, 3.35], [1.85, 5], [1.78, 5.15], [1.5, 6.4], [1.35, 7], [0.5, 7.1], [0.45, 6.4], [-1.4, 6.35], [-1.9, 5], [-2.5, 2.6], [-3.1, 0]], n = Math.max(2, Math.round(len / 2.4)), pos: number[] = [], idx: number[] = [], w = rows.length;
  for (let i = 0; i <= n; i++) rows.forEach(([o, y], k) => { const q = hash(i * 7.3 + k * 1.9 + x + z) - 0.5; pos.push((i / n - 0.5) * len, y + (y > 1 ? q * 0.22 : 0), -(o + q * 0.2)); if (i < n && k < w - 1) { const a = i * w + k; idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  b.add(g, EARTH, at(x, 0, z, 0, ry), (_x, y) => 0.72 + y * 0.055);
}

export function instanced(g: THREE.BufferGeometry, mat: THREE.Material, list: THREE.Matrix4[], tint?: (i: number) => THREE.Color, cast = true) {
  const m = new THREE.InstancedMesh(g, mat, list.length); list.forEach((q, i) => { m.setMatrixAt(i, q); if (tint) m.setColorAt(i, tint(i)); }); m.castShadow = cast; m.receiveShadow = true; m.computeBoundingSphere(); return m;
}

export function jar(b: Batch, x: number, z: number, s = 1, color = EARTH_DARK) { b.add(lathe([[0.001, 0], [0.13, 0], [0.24, 0.16], [0.27, 0.32], [0.2, 0.5], [0.11, 0.58], [0.12, 0.64], [0.15, 0.68], [0.1, 0.67], [0.001, 0.6]], 16), color, at(x, 0, z, 0, 0, 0, s)); }

/** The roof of a Benin courtyard house: a long ridge on all four sides, sloping out to the street and in to an open court. */
function courtRoof(w: number, d: number, rise: number, rows = 5, seg = 36) {
  const o: { y: number; w: number; d: number; r: number; j: number }[] = [{ y: -0.06, w: w * 0.9, d: d * 0.9, r: 0.06, j: 0 }], over = 0.75, k = (t: number) => ({ w: (w + over * 2) * (1 - t) + w * 0.6 * t, d: (d + over * 2) * (1 - t) + d * 0.52 * t });
  for (let i = 0; i < rows; i++) { const a = i / rows, b = (i + 1) / rows; o.push({ y: a * rise - 0.1, ...k(a), r: 0.06, j: 0.12 }, { y: b * rise, w: k(b).w + 0.12, d: k(b).d + 0.12, r: 0.06, j: 0.1 }); }
  o.push({ y: rise + 0.16, w: w * 0.57, d: d * 0.49, r: 0.06, j: 0.05 }, { y: rise * 0.25, w: w * 0.28, d: d * 0.22, r: 0.06, j: 0 }, { y: -0.6, w: w * 0.27, d: d * 0.21, r: 0.06, j: 0 }); return stack(o, seg);
}
/** Loose straw hanging from the edge of a roof, and the pole ends that carry it. `r` is the roundness of the roof's corners. */
export function eaves(roofs: Batch, b: Batch | null, w: number, d: number, over: number, color: string, m: THREE.Matrix4, r = 0.3) {
  const hw = w / 2 + over, hd = d / 2 + over, e = 2 + 7 * (1 - r), pos: number[] = [], nor: number[] = []; let n = Math.round(w * 7 + d);
  for (const [A, B, turn] of [[hw, hd, 0], [hd, hw, 1]] as const) for (const s of [-1, 1]) {
    const P = (x: number, z: number, y: number) => (turn ? [z * s, y, -x * s] : [x * s, y, z * s]), steps = Math.round((A * 1.86) / 0.036);
    for (let i = 0; i < steps; i++) { const t = -0.93 + (1.86 * (i + hash(++n))) / steps, z = B * (1 - Math.abs(t) ** e) ** (1 / e), x = t * A, k = 0.014 + hash(n + 0.3) * 0.03, l = 0.05 + hash(n + 0.6) ** 2 * 0.24; pos.push(...P(x + k, z - 0.02, -0.02), ...P(x - k, z - 0.02, -0.02), ...P(x + (hash(n + 0.8) - 0.5) * 0.12, z + 0.05, -0.14 - l)); const q = P(0, 0.8, 0.6); for (let c = 0; c < 3; c++) nor.push(...q); }
    if (b) for (let i = 0; i < A * 1.7; i++) b.add(new THREE.CylinderGeometry(0.035, 0.045, over - 0.05, 5, 1, true), WOOD, m.clone().multiply(at(...(P(-A * 0.85 + i + hash(i + n) * 0.15, B - over / 2 - 0.12, -0.15) as [number, number, number]), turn ? 0 : s * 1.42, 0, turn ? -s * 1.42 : 0)), () => 0.7);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); roofs.add(g, color, m, () => 0.55);
}
/** One far-off compound, light enough to repeat by the hundred. */
function farHouse() {
  const b = new Batch(); b.add(stack([{ y: 0, w: 8.6, d: 7, r: 0.1 }, { y: 2.9, w: 8.4, d: 6.8, r: 0.1 }], 12), EARTH, undefined, (_x, y) => 0.7 + y * 0.1); b.add(courtRoof(8.4, 6.8, 1.9, 1, 12), '#8a4a22', at(0, 2.85, 0), (_x, y) => 0.5 + (y - 2.6) * 0.3);
  b.box(1.1, 1.9, 0.1, '#1c0c08', 0.8, 0.95, 3.5); return b.geometry();
}

/** A small barred window on a wall that faces along `out` (0 for +Z, turning towards +X). */
function lattice(b: Batch, x: number, y: number, z: number, out: number) {
  const m = at(x, y, z, 0, out), put = (w: number, h: number, d: number, c: string, px: number, py: number, pz: number) => b.add(new THREE.BoxGeometry(w, h, d), c, m.clone().multiply(at(px, py, pz)));
  put(0.74, 0.62, 0.12, '#140a07', 0, 0, 0); for (let k = 0; k < 5; k++) put(0.045, 0.62, 0.06, '#5e3820', -0.28 + k * 0.14, 0, 0.06); for (const s of [-1, 1]) { put(0.98, 0.1, 0.2, WOOD, 0, s * 0.35, 0.03); put(0.09, 0.66, 0.18, WOOD, s * 0.4, 0, 0.03); }
}
function houses(b: Batch, roofs: Batch) {
  HOUSES.forEach((h, i) => {
    const m = (x: number, y: number, z: number, ry = 0) => at(h.x + x, y, h.z + z, 0, ry), thatchy = ['#a8763a', '#8a6236', '#9a7040', '#7c5a38'][i % 4], rise = 1.9 + hash(i) * 0.5;
    // Walls polished darker as high as shoulders and hands reach.
    b.add(fluted(h.w, h.d, h.h, 7), i % 3 ? EARTH : EARTH_LIGHT, m(0, 0, 0), (_x, y) => (y < 1.05 ? 0.6 : 0.92) + Math.min(1, y / 2.6) * 0.14);
    b.add(stack([{ y: 0, w: h.w + 0.7, d: h.d + 0.7, r: 0.2 }, { y: 0.22, w: h.w + 0.66, d: h.d + 0.66, r: 0.2 }, { y: 0.26, w: h.w * 0.9, d: h.d * 0.9, r: 0.2 }]), EARTH_DARK, m(0, 0, 0));
    roofs.add(courtRoof(h.w, h.d, rise), thatchy, m(0, h.h - 0.05, 0), (_x, y) => 0.6 + Math.max(0, y - h.h) * 0.25); eaves(roofs, b, h.w, h.d, 0.75, thatchy, m(0, h.h - 0.07, 0), 0.06);
    // Doors open on the street side, with carved posts: some shut with planks, some with a cloth across a dark interior.
    const s = Math.sign(h.x), dx = -s * (h.w / 2 + 0.04), x = h.x + dx;
    b.box(0.12, 2, 1.15, '#120805', x, 1.1, h.z); if (i % 3) { for (let k = 0; k < 5; k++) b.box(0.07, 1.94, 0.215, ['#6a4028', '#5c3622', '#744a2e'][(k + i) % 3], x - s * (0.06 + hash(i + k) * 0.015), 1.08, h.z - 0.44 + k * 0.22); for (const y of [0.55, 1.6]) b.box(0.05, 0.12, 1.1, '#3c2416', x - s * 0.1, y, h.z); } else b.box(0.03, 1.5, 0.62, CLOTH[i % 4], x - s * 0.07, 1.36, h.z - 0.24);
    for (const q of [-0.66, 0.66]) { b.box(0.22, 2.2, 0.16, WOOD, x - s * 0.05, 1.1, h.z + q); for (let k = 0; k < 5; k++) b.box(0.27, 0.07, 0.2, '#6e4428', x - s * 0.05, 0.4 + k * 0.4, h.z + q); } b.box(0.26, 0.2, 1.6, WOOD, x - s * 0.05, 2.25, h.z);
    for (const q of [-0.3, 0.3]) { lattice(b, x + s * 0.06, 1.72, h.z + q * h.d, -s * Math.PI / 2); for (const t of [-1, 1]) lattice(b, h.x + q * h.w * 0.85, 1.72, h.z + t * (h.d / 2 - 0.02), t > 0 ? 0 : Math.PI); }
    if (i % 2) for (let k = 0; k < 3; k++) jar(b, x - s * (0.6 + (k % 2) * 0.4), h.z + 1.6 + k * 0.5, 0.7 + hash(i + k) * 0.4, k % 2 ? '#5c2414' : '#8e3c1e');
  });
}

function market(b: Batch) {
  STALLS.forEach((s, i) => {
    const f = s.r ? -1 : 1, P = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => at(s.x + x * f, y, s.z + z * f, rx * f, ry, rz * f);
    for (const x of [-1.6, 1.6]) for (const z of [-0.8, 0.9]) b.add(new THREE.CylinderGeometry(0.05, 0.06, z > 0 ? 2.2 : 2.6, 7), WOOD, P(x, z > 0 ? 1.1 : 1.3, z));
    const cloth = new THREE.PlaneGeometry(3.7, 2.4, 14, 8), p = cloth.attributes.position; for (let k = 0; k < p.count; k++) p.setZ(k, -0.16 * (1 - (p.getY(k) / 1.2) ** 2) + 0.05 * Math.sin(p.getX(k) * 5) * (p.getY(k) < -1 ? 2 : 0.6)); cloth.computeVertexNormals();
    b.add(cloth, CLOTH[s.hue], P(0, 2.42, 0.15, -Math.PI / 2 + 0.2 * 1, 0, 0)); const under = cloth.clone(); b.add(under, CLOTH[s.hue], new THREE.Matrix4().multiplyMatrices(P(0, 2.4, 0.15, -Math.PI / 2 + 0.2), new THREE.Matrix4().makeScale(-1, 1, 1)), () => 0.5);
    b.add(new THREE.BoxGeometry(3, 0.1, 1.2), '#7a4a26', P(0, 0.95, 0)); b.add(new THREE.BoxGeometry(2.8, 0.8, 0.9), WOOD, P(0, 0.45, 0));
    for (let k = 0; k < 5; k++) { const x = -1.2 + k * 0.6, basket = lathe([[0.001, 0], [0.17, 0], [0.24, 0.16], [0.22, 0.18]], 12); b.add(basket, '#c08a3a', P(x, 1, 0)); for (let q = 0; q < 7; q++) b.add(new THREE.IcosahedronGeometry(0.062, 1), ['#d83a1c', '#e8b030', '#5a9a30', '#7a2a18', IVORY][(i + k) % 5], P(x + Math.cos(q * 0.95) * 0.12, 1.18 + (q % 2) * 0.04, Math.sin(q * 0.95) * 0.12)); }
    jar(b, s.x + 2.1, s.z + 0.3 * f, 1); jar(b, s.x + 2.5, s.z - 0.2 * f, 0.75, '#9a4822');
  });
}

/** A small casters’ yard in the west alley: hearth, bench and unfinished bronze. Visual only, so the path stays open. */
function foundry(b: Batch, bronze: Batch) {
  const x = -20.3, z = -13.3;
  b.add(lathe([[0.001, 0], [0.42, 0], [0.46, 0.16], [0.38, 0.34], [0.22, 0.42], [0.001, 0.42]], 14), '#6a2e18', at(x - 0.7, 0, z + 0.2));
  b.box(1.15, 0.12, 0.55, '#5a3018', x + 0.55, 0.62, z - 0.15); for (const s of [-1, 1]) b.box(0.08, 0.62, 0.08, '#4c2616', x + 0.55 + s * 0.46, 0.31, z - 0.15);
  bronze.add(lathe([[0.001, 0], [0.07, 0], [0.08, 0.05], [0.06, 0.16], [0.05, 0.2]], 10), '#a86a32', at(x + 0.4, 0.68, z - 0.15));
  jar(b, x + 0.9, z + 0.45, 0.7, '#5c2414'); jar(b, x - 0.15, z - 0.7, 0.55, '#7a3a1c');
}

function gatehouse(b: Batch, roofs: Batch) {
  for (const s of [-1, 1]) {
    b.add(stack(Array.from({ length: 41 }, (_, i) => { const t = i / 40, f = Math.abs(Math.sin(t * 11 * Math.PI)); return { y: t * 10, w: 5.4 - t * 0.8 + 0.18 * f, d: 8.4 - t * 0.8 + 0.18 * f, r: 0.3 }; }), 44), EARTH, at(s * 6, 0, 42.5), (_x, y) => 0.66 + y * 0.045);
    b.add(new THREE.BoxGeometry(5, 0.25, 7.8), WOOD, at(s * 6, 10.05, 42.5)); for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; b.add(new THREE.CylinderGeometry(0.1, 0.12, 2, 7), WOOD, at(s * 6 + Math.cos(a) * 1.9, 11.1, 42.5 + Math.sin(a) * 3.1)); }
    b.add(stack([{ y: 0, w: 4.4, d: 7, r: 0.3 }, { y: 0.9, w: 4.5, d: 7.1, r: 0.3 }, { y: 0.92, w: 4.1, d: 6.7, r: 0.3 }]), EARTH_LIGHT, at(s * 6, 10.15, 42.5)); roofs.add(thatch(4.4, 7, 2.8, 0.8), THATCH, at(s * 6, 12.1, 42.5), (_x, y) => 0.5 + (y - 12) * 0.2);
    // Great doors, standing open
    b.add(new THREE.BoxGeometry(0.22, 5.2, 3), '#5a2c18', at(s * 3.45, 2.6, 36.9)); for (let k = 0; k < 5; k++) { b.add(new THREE.BoxGeometry(0.3, 0.16, 3), '#c07a30', at(s * 3.42, 0.5 + k * 1.05, 36.9)); for (let q = 0; q < 5; q++) b.add(new THREE.SphereGeometry(0.075, 7, 5), '#e0a040', at(s * 3.26, 0.5 + k * 1.05, 35.7 + q * 0.6)); }
  }
  b.add(new THREE.BoxGeometry(8, 0.8, 6.6), WOOD, at(0, 6.1, 42.6)); b.add(stack([{ y: 0, w: 8, d: 6.4, r: 0.1 }, { y: 1.8, w: 7.8, d: 6.2, r: 0.1 }, { y: 1.82, w: 7, d: 5.6, r: 0.1 }]), EARTH, at(0, 6.4, 42.6)); for (let k = 0; k < 7; k++) b.box(0.34, 1.1, 0.3, EARTH_LIGHT, -3 + k, 8.7, 45.4);
}

function palace(b: Batch, roofs: Batch, bronze: Batch) {
  const { x, z0, z1, h } = PALACE, d = z1 - z0, zc = (z0 + z1) / 2;
  b.add(fluted(x * 2, d, h, 12), EARTH_LIGHT, at(0, 0, zc), (_x, y) => 0.68 + y * 0.055);
  b.add(stack([{ y: 0, w: x * 2 + 5.5, d: d + 6.6, r: 0.08 }, { y: 0.3, w: x * 2 + 5.4, d: d + 6.5, r: 0.08 }, { y: 0.32, w: x * 2, d, r: 0.08 }]), EARTH_DARK, at(0, -0.24, zc));
  roofs.add(thatch(x * 2 + 1, d + 5, 4.6, 1.4), THATCH_DARK, at(0, h - 0.3, zc + 1), (_x, y) => 0.75 + (y - h) * 0.14);
  // Court after court behind the gallery, each with its own ridge roof, as the old drawings show.
  for (let i = -2; i <= 2; i++) for (let j = 0; j < 4; j++) { const cx = i * 14, cz = -76.5 - j * 12; b.add(stack([{ y: 0, w: 14, d: 12, r: 0.05 }, { y: h - 0.8, w: 13.7, d: 11.7, r: 0.05 }], 16), EARTH, at(cx, 0, cz), (_x, y) => 0.68 + y * 0.055); roofs.add(courtRoof(12.8, 10.8, 3.1, 3, 20), '#7c4420', at(cx, h - 0.9, cz), (_x, y) => 0.55 + Math.max(0, y - h) * 0.17); }
  b.box(3.4, 4, 0.3, '#140806', 0, 2, z1 + 0.12); for (const s of [-1, 1]) { b.box(0.5, 4.6, 0.5, WOOD, s * 1.95, 2.3, z1 + 0.25); for (let k = 0; k < 9; k++) bronze.box(0.56, 0.1, 0.56, '#c88a3c', s * 1.95, 0.4 + k * 0.5, z1 + 0.25); } b.box(4.8, 0.5, 0.6, WOOD, 0, 4.6, z1 + 0.25);
  for (const [cx, cz] of COLUMNS) { b.add(stack([{ y: 0, w: 1.15, d: 1.15, r: 0.25 }, { y: 0.4, w: 1.1, d: 1.1, r: 0.25 }, { y: 0.44, w: 0.92, d: 0.92, r: 0.25 }, { y: 5.4, w: 0.86, d: 0.86, r: 0.25 }, { y: 5.5, w: 1.2, d: 1.2, r: 0.25 }, { y: 6, w: 1.24, d: 1.24, r: 0.25 }]), EARTH, at(cx, 0, cz)); }
  // Tall pyramid towers; a bronze bird on each, and a python running down the roof.
  for (const [tx, s, back] of [[-15, 1, 0], [0, 1.35, 0], [15, 1, 0], [-21, 0.95, -21.5], [7, 1.05, -21.5], [21, 0.95, -33.5], [-7, 1.05, -45.5]] as const) {
    const zc = (z0 + z1) / 2 + back;
    b.add(fluted(4.6 * s, 4.6 * s, 4 * s, 5), EARTH, at(tx, h + 2, zc + 2)); const H = 10 * s, by = h + 2 + 4 * s;
    roofs.add(stack(Array.from({ length: 16 }, (_, i) => { const t = i / 15; return { y: t * H + (i % 2 ? -0.16 : 0.08), w: 6 * s * (1 - t) ** 1.12 + 0.24, d: 6 * s * (1 - t) ** 1.12 + 0.24, r: 0.15, j: 0.1 * (1 - t) }; }), 36), '#7a4a20', at(tx, by, zc + 2), (_x, y) => 0.6 + ((y - by) / H) * 0.6);
    const top = by + H; const B = (g: THREE.BufferGeometry, px: number, py: number, pz: number, rx = 0, ry = 0, rz = 0, q: [number, number, number] = [1, 1, 1]) => bronze.add(g, '#d09040', at(tx + px, top + py, zc + 2 + pz, rx, ry, rz, q));
    B(new THREE.SphereGeometry(0.5, 14, 10), 0, 0.7, 0, 0.3, 0, 0, [0.7, 0.7, 1.35]); B(new THREE.SphereGeometry(0.24, 12, 8), 0, 1.25, 0.62); B(new THREE.CylinderGeometry(0.14, 0.24, 0.6, 10), 0, 1, 0.5, 0.5); B(new THREE.ConeGeometry(0.09, 0.42, 8), 0, 1.24, 0.95, Math.PI / 2 + 0.15);
    for (const q of [-1, 1]) B(new THREE.BoxGeometry(1.9, 0.07, 0.75, 4, 1, 2), q * 1.1, 0.98, -0.08, 0.1, q * 0.12, q * 0.32); B(new THREE.BoxGeometry(0.7, 0.06, 0.9), 0, 0.55, -0.9, 0.25);
    if (s > 1) { const pts = Array.from({ length: 40 }, (_, i) => { const t = i / 39, w = 3 * s * (1 - t) ** 1.12 + 0.16; return new THREE.Vector3(tx + Math.sin(t * 24) * 0.5 * (1 - t * 0.7), by + t * H * 0.94, zc + 2 + w); }).reverse(); const c = new THREE.CatmullRomCurve3(pts), g = new THREE.TubeGeometry(c, 150, 0.2, 9); bronze.add(g, '#c07c30'); const e = pts[pts.length - 1]; bronze.add(new THREE.SphereGeometry(0.4, 12, 8), '#d09040', at(e.x, e.y - 0.25, e.z + 0.15, 0.5, 0, 0, [0.85, 0.55, 1.3])); }
  }
  // Compound wall and inner gate
  for (const s of [-1, 1]) { const w = PALACE.wallX - 3.8; b.add(fluted(w, 1.9, 4.6, 9), EARTH, at(s * (3.8 + w / 2), 0, -29.7), (_x, y) => 0.68 + y * 0.07); roofs.add(thatch(w, 1.9, 0.9, 0.35), THATCH_DARK, at(s * (3.8 + w / 2), 4.6, -29.7)); b.add(fluted(1.9, 92, 4.6, 9), EARTH, at(s * 36, 0, -74.5), (_x, y) => 0.68 + y * 0.07); b.box(0.9, 6, 2.6, WOOD, s * 3.7, 3, -29.7); for (let k = 0; k < 8; k++) bronze.box(1, 0.12, 2.7, '#c88a3c', s * 3.7, 0.6 + k * 0.7, -29.7); }
  b.box(9, 0.6, 2.6, WOOD, 0, 6.2, -29.7); roofs.add(thatch(8.6, 2.6, 2, 0.6), THATCH, at(0, 6.5, -29.7));
  // Altar: a stepped earth platform against the gallery
  b.add(stack([{ y: 0, w: 6.2, d: 2.4, r: 0.35 }, { y: 0.4, w: 6.1, d: 2.3, r: 0.35 }, { y: 0.42, w: 5.5, d: 1.8, r: 0.35 }, { y: 0.84, w: 5.4, d: 1.75, r: 0.35 }, { y: 0.86, w: 0.1, d: 0.1, r: 0.35 }]), EARTH_DARK, at(ALTAR[0], 0, ALTAR[1] - 1.3));
}

export function lamp(b: Batch, bronze: Batch, x: number, z: number) { b.add(lathe([[0.001, 0], [0.34, 0], [0.34, 0.12], [0.2, 0.2], [0.07, 0.34], [0.06, 1.2], [0.1, 1.28], [0.06, 1.36], [0.055, 2.2], [0.1, 2.3], [0.001, 2.3]], 14), '#5a3a22', at(x, 0, z)); bronze.add(lathe([[0.001, 0], [0.12, 0.02], [0.3, 0.16], [0.36, 0.3], [0.33, 0.3], [0.2, 0.14], [0.001, 0.1]], 18), '#c8883a', at(x, 2.28, z)); for (let k = 0; k < 3; k++) { const a = k * 2.094; bronze.add(new THREE.TorusGeometry(0.09, 0.018, 6, 14), '#c8883a', at(x + Math.cos(a) * 0.38, 2.5, z + Math.sin(a) * 0.38, 0, -a)); } }

/** Distant forest and hills in blue, violet and deep green. */
export function horizon() {
  const g = new THREE.Group();
  for (const [r, h, col, seed, base] of [[170, 18, '#77804f', 1, -4], [235, 30, '#94896a', 5, -6], [300, 46, '#a3957f', 9, -8]] as const) {
    const pos: number[] = [], c: number[] = [], idx: number[] = [], n = 140, k = new THREE.Color(col), t = new THREE.Color();
    for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2, y = h * (0.45 + 0.28 * Math.sin(a * 4 + seed) + 0.16 * Math.sin(a * 9 + seed * 2) + 0.08 * Math.sin(a * 31 + seed)); for (let j = 0; j < 3; j++) { pos.push(Math.cos(a) * r * (1 - j * 0.02), base + (Math.max(4, y) - base) * (1 - j / 2), Math.sin(a) * r * (1 - j * 0.02)); t.copy(k).multiplyScalar(1.15 - j * 0.25); c.push(t.r, t.g, t.b); if (i < n && j < 2) { const q = i * 3 + j; idx.push(q, q + 1, q + 3, q + 3, q + 1, q + 4); } } }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); q.setIndex(idx); q.computeVertexNormals(); const m = new THREE.Mesh(q, paint({ size: 7, bump: 0, kind: 'plain', side: THREE.DoubleSide })); m.frustumCulled = false; g.add(m);
  }
  return g;
}

function bats() {
  const n = 30, b = new Batch(), w: number[] = []; for (const s of [-1, 1]) w.push(0, 0, 0.12, s * 0.34, 0.02, 0.1, s * 0.12, 0, -0.14, s * 0.34, 0.02, 0.1, s * 0.62, 0, -0.06, s * 0.12, 0, -0.14, s * 0.34, 0.02, 0.1, s * 0.4, 0, -0.2, s * 0.62, 0, -0.06);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(w, 3)); g.computeVertexNormals(); b.add(g, '#1c1420').add(new THREE.SphereGeometry(0.07, 7, 5), '#1c1420', at(0, 0, 0, 0, 0, 0, [0.8, 0.8, 1.9]));
  const wings = b.geometry(), geo = new THREE.InstancedBufferGeometry(); geo.index = wings.index; geo.setAttribute('position', wings.attributes.position);
  const seed = new Float32Array(n * 4); for (let i = 0; i < seed.length; i++) seed[i] = hash(i * 1.7 + 4); geo.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4)); geo.instanceCount = n;
  // Each path is a sum of waves with its own unrelated periods, so no bat ever repeats or shares a loop.
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: clock, vertexShader: `attribute vec4 seed; uniform float uTime;
      vec3 path(float t){ vec4 s = seed; return vec3((s.x - 0.5) * 60.0 + sin(t * (0.21 + s.y * 0.13) + s.z * 40.0) * (12.0 + s.w * 14.0) + sin(t * (0.53 + s.z * 0.31)) * 4.0, 11.0 + s.w * 15.0 + sin(t * (0.37 + s.x * 0.29) + s.y * 30.0) * 3.0, (s.y - 0.5) * 80.0 - 5.0 + cos(t * (0.17 + s.w * 0.15) + s.x * 50.0) * (14.0 + s.z * 12.0)); }
      void main(){ float t = uTime * 1.15 + seed.z * 100.0; vec3 p = path(t), f = normalize(path(t + 0.08) - p), r = normalize(cross(vec3(0.0, 1.0, 0.0), f)), u = cross(f, r); vec3 q = position; q.y += abs(q.x) * sin(uTime * (11.0 + seed.x * 7.0) + seed.y * 20.0) * 0.85; q *= 1.0 + seed.w * 0.5; gl_Position = projectionMatrix * viewMatrix * vec4(p + r * q.x + u * q.y + f * q.z, 1.0); }`, fragmentShader: 'void main(){ gl_FragColor = vec4(0.03, 0.02, 0.045, 1.0); }' }));
  m.frustumCulled = false; return m;
}

function africa() {
  const el = document.createElement('canvas'); el.width = 768; el.height = 896; const c = el.getContext('2d')!; c.fillStyle = '#d8c49a'; c.fillRect(0, 0, 768, 896); for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(110,70,30,${Math.random() * 0.06})`; c.fillRect(Math.random() * 768, Math.random() * 896, 20 + Math.random() * 60, 3 + Math.random() * 20); }
  // Outline from rough longitude and latitude
  const pts = [[-6, 35.8], [10, 37.2], [11, 34], [20, 31], [23, 32.6], [32, 31], [34, 28], [37.5, 21], [39, 15.5], [43, 11.7], [51, 11.8], [47, 4.5], [41, -2], [39, -7], [40.6, -15], [35, -20], [35.4, -24], [32.5, -28], [27, -33.8], [18.6, -34.3], [15, -27], [12, -17.5], [13.6, -11], [12, -5], [9, 0], [9.6, 4], [5, 5.6], [1, 6], [-7.5, 4.4], [-13, 8.6], [-17, 14.6], [-16.5, 21], [-13, 27.6], [-9.7, 31]], X = (a: number) => 384 + (a - 17) * 9.6, Y = (a: number) => 448 - (a - 1.5) * 10.6;
  c.beginPath(); pts.forEach(([a, b], i) => (i ? c.lineTo(X(a), Y(b)) : c.moveTo(X(a), Y(b)))); c.closePath(); c.fillStyle = '#c09a5c'; c.fill(); c.lineWidth = 5; c.strokeStyle = '#4a2a14'; c.stroke(); c.save(); c.clip(); c.lineWidth = 4; c.setLineDash([16, 10]); c.strokeStyle = '#a02818'; for (const l of [[-20, 12, 45, 14], [-3, 40, 2, -5], [12, 30, 16, -20], [5, -4, 45, -2], [28, 30, 27, -36], [8, -14, 42, -17]]) { c.beginPath(); c.moveTo(X(l[0]), Y(l[1])); c.lineTo(X(l[2]), Y(l[3])); c.stroke(); } c.restore();
  c.setLineDash([]); c.fillStyle = '#a02818'; c.beginPath(); c.arc(X(5.6), Y(6.3), 9, 0, 7); c.fill(); c.strokeStyle = '#4a2a14'; c.lineWidth = 12; c.strokeRect(20, 20, 728, 856); const t = new THREE.CanvasTexture(el); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function hall() {
  const g = new THREE.Group(), b = new Batch(), X = HALL.x, w = HALL.w + 1, d = HALL.d + 1, H = 4.6;
  b.box(w, 0.2, d, '#4a2618', X, -0.1, 0); for (let i = 0; i < 12; i++) b.box(w, 0.012, 0.03, '#2a140c', X, 0.006, -d / 2 + i * (d / 12));
  for (const s of [-1, 1]) { b.box(0.2, H, d, '#24523c', X + s * w / 2, H / 2, 0); b.box(w, H, 0.2, '#24523c', X, H / 2, s * d / 2); b.box(0.3, 1.1, d, '#5a2e18', X + s * w / 2, 0.55, 0); b.box(w, 1.1, 0.3, '#5a2e18', X, 0.55, s * d / 2); b.box(0.36, 0.12, d, '#b07a34', X + s * w / 2, 1.12, 0); b.box(w, 0.12, 0.36, '#b07a34', X, 1.12, s * d / 2); }
  b.box(w, 0.2, d, '#6a5238', X, H, 0); for (const z of [-3.6, 0, 3.6]) for (const s of [-1, 1]) { b.box(0.16, 2.4, 1.5, '#0e1830', X + s * (w / 2 - 0.12), 2.5, z); b.box(0.24, 2.7, 0.3, '#8a1e1a', X + s * (w / 2 - 0.16), 2.5, z - 0.95); b.box(0.24, 2.7, 0.3, '#8a1e1a', X + s * (w / 2 - 0.16), 2.5, z + 0.95); }
  b.box(2.6, 0.12, 9, '#6e2f18', X, 0.82, 0); b.box(2.7, 0.03, 9.1, '#1c4a34', X, 0.885, 0); for (const x of [-1, 1]) for (const z of [-4, 0, 4]) b.add(lathe([[0.1, 0], [0.12, 0.1], [0.06, 0.3], [0.13, 0.55], [0.1, 0.8]], 12), '#4a2014', at(X + x, 0, z));
  const chair = (x: number, z: number, ry: number, c = '#8a2a1c') => { const M = (px: number, py: number, pz: number, sx: number, sy: number, sz: number, k: string) => b.add(new THREE.BoxGeometry(sx, sy, sz), k, new THREE.Matrix4().multiplyMatrices(at(x, 0, z, 0, ry), at(px, py, pz))); M(0, 0.47, 0, 0.55, 0.1, 0.55, c); M(0, 0.95, -0.25, 0.5, 0.75, 0.08, c); for (const p of [-0.24, 0.24]) { M(p, 0.7, -0.25, 0.07, 1.4, 0.07, '#4a2014'); M(p, 0.22, 0.23, 0.06, 0.44, 0.06, '#4a2014'); } };
  for (const z of [-3, -0.5, 2]) { chair(X - 1.75, z + 0.9, Math.PI / 2); chair(X + 1.75, z + 0.9, -Math.PI / 2); } chair(X, 5.4, Math.PI, '#c8882c');
  for (let i = 0; i < 12; i++) b.box(0.3, 0.012, 0.42, '#e8dcc0', X + (hash(i) - 0.5) * 1.8, 0.905 + i * 0.001, -4 + i * 0.72, hash(i + 4) * 3);
  const m = b.mesh(paint({ size: 0.4, tone: 0.4 })); g.add(m);
  const map = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 3.15), new THREE.MeshStandardMaterial({ map: africa(), roughness: 0.9 })); map.position.set(X, 2.7, -d / 2 + 0.12); g.add(map);
  const fires: number[][] = []; for (const z of [-2.6, 2.6]) for (let k = 0; k < 8; k++) fires.push([X + Math.cos(k * 0.785) * 0.55, 3.2, z + Math.sin(k * 0.785) * 0.55, 0.12]); const br = new Batch(); for (const z of [-2.6, 2.6]) { br.add(new THREE.TorusGeometry(0.55, 0.035, 8, 30), '#d0a040', at(X, 3.12, z, Math.PI / 2)); br.box(0.03, 1.5, 0.03, '#d0a040', X, 3.85, z); } g.add(br.mesh(paint({ metal: 0.7, rough: 0.4,  })), flames(fires));
  for (const [z, i] of [[-2.6, 34], [2.6, 34]]) { const l = new THREE.PointLight('#ffcf98', i, 16, 1.5); l.position.set(X, 2.9, z); g.add(l); } const l = new THREE.PointLight('#ffe2b8', 14, 8, 1.6); l.position.set(X, 3.4, -4.6); g.add(l);
  return g;
}

/** `bake` changes whenever the still parts of the city do; `casters` throw baked shadows and `fires` baked light. */
export interface Place { root: THREE.Group; casters: Set<THREE.Object3D>; bake: string; fires: Flame[]; update(flags: Record<string, number>, dt: number): void; dispose(): void }
export function buildPlace(room: boolean, eben?: THREE.Object3D): Place {
  const root = new THREE.Group();
  if (room) { root.add(hall(), hides([['cow', HALL.x - 3.2, 1.6, 0.4, 2.6], ['deer', HALL.x + 3.2, -1.4, -0.5, 2.3]], 0.03)); litAll(root); return { root, casters: new Set(), bake: 'room', fires: [], update() {}, dispose: () => drop(root) }; }
  const solid = paint({ size: 0.5, tone: 0.33, worn: true }), straw = paint({ size: 0.42, tone: 0.75, bump: 1.6, kind: 'straw' }), metal = paint({ size: 0.16, tone: 0.4, metal: 0.8, rough: 0.42, bump: 0.6 }), leaf = foliage();
  const b = new Batch(), roofs = new Batch(), bronze = new Batch(), walls = new Batch(), town = new Batch(), townRoofs = new Batch();
  const span = 52 - 7.8; rampart(walls, span, -(7.8 + span / 2), 42.5, Math.PI); rampart(walls, span, 7.8 + span / 2, 42.5, Math.PI);
  for (let i = 0; i < WALL.length - 1; i++) { const [ax, az] = WALL[i], [bx, bz] = WALL[i + 1], l = Math.hypot(bx - ax, bz - az); rampart(walls, l + 1.6, (ax + bx) / 2, (az + bz) / 2, Math.atan2(-(az - bz) / l, -(bx - ax) / l)); }
  // The great street's quarter has its own wall and side gates; the city goes on behind it.
  for (const s of [-1, 1]) { for (const [z, l] of [[-12.6, 31], [26.6, 27]] as const) { b.add(fluted(1.1, l, 3.1, 5), EARTH, at(s * 46.2, 0, z), (_x, y) => 0.68 + y * 0.09); roofs.add(thatch(1.1, l, 0.7, 0.3), THATCH_DARK, at(s * 46.2, 3.1, z)); } for (const z of [3.6, 12.6]) b.box(0.6, 4.6, 0.6, WOOD, s * 46, 2.3, z); b.box(0.7, 0.5, 9.8, WOOD, s * 46, 4.6, 8.1); b.box(0.2, 3.9, 8.6, '#6a3820', s * 46.1, 1.95, 8.1); for (let k = 0; k < 4; k++) b.box(0.3, 0.14, 8.6, '#b07030', s * 46.05, 0.5 + k * 1.05, 8.1); }
  // Eight lesser gates where roads leave the city.
  for (const [x, z] of GATES.slice(1)) { const r = Math.atan2(x, z + 45); for (const s of [-1, 1]) b.add(stack([{ y: 0, w: 4, d: 6.6, r: 0.3 }, { y: 8.6, w: 3.4, d: 5.8, r: 0.3 }], 14), EARTH, at(x + Math.cos(r) * s * 4, 0, z - Math.sin(r) * s * 4, 0, r), (_x, y) => 0.66 + y * 0.045); roofs.add(thatch(11, 5, 2.2, 0.6), THATCH, at(x, 8.4, z, 0, r)); }
  const wall = walls.mesh(solid), farG = farHouse(), lampFlames: number[][] = LAMPS.map(([x, z]) => [x, 2.52, z, 0.5]);
  gatehouse(b, roofs); palace(b, roofs, bronze); houses(town, townRoofs); market(town); foundry(town, bronze); LAMPS.forEach(([x, z]) => lamp(b, bronze, x, z));
  const water = new THREE.Mesh(new THREE.PlaneGeometry(300, 340).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#0f4a3a', roughness: 0.14, metalness: 0.2 })); water.position.set(0, -2.1, 0);
  root.add(ground(), water, wall, b.tiles(solid), roofs.tiles(straw), bronze.tiles(metal), town.tiles(solid), townRoofs.tiles(straw), horizon(), bats(), flames(lampFlames));
  const tint = (i: number) => new THREE.Color().setHSL(0.17 + hash(i) * 0.12, 0.3, 0.6 + hash(i + 3) * 0.28), extra: THREE.Matrix4[] = [];
  for (let i = 0; i < 420; i++) { const a = i * 2.39996, r = 82 + hash(i) * 92, x = Math.cos(a) * r, z = Math.sin(a) * r + 20, h = 13 + hash(i + 9) * 13; if (beyond(x, z) < 21 || (Math.abs(x) < 72 && z > 0 && z < 132)) continue; extra.push(at(x, -0.8, z, 0, i, 0, [h * (0.85 + hash(i + 21) * 0.5), h, h * (0.85 + hash(i + 33) * 0.5)])); }
  const near = TREES.map(([x, z, h, k], i) => at(x, 0, z, (hash(i + 40) - 0.5) * 0.07, k * 6.3, (hash(i + 50) - 0.5) * 0.07, [h * (0.88 + hash(i + 60) * 0.34), h * (0.9 + hash(i + 70) * 0.25), h * (0.88 + hash(i + 80) * 0.34)])); const t0 = treeGeometry(1), t1 = treeGeometry(4.2), shapes = [t0, t1, treeGeometry(7.7), treeGeometry(11.3)], tf2 = treeGeometry(9.1, true);
  // Grouped by area, so trees behind the camera or outside the shadow are skipped.
  const areas = <T,>(list: T[], pos: (q: T) => [number, number]) => { const m = new Map<string, T[]>(); for (const q of list) { const [x, z] = pos(q), k = `${x < 0 ? 0 : 1}${Math.floor(z / 45)}`; m.set(k, [...(m.get(k) ?? []), q]); } return [...m.values()]; }, spot = (m: THREE.Matrix4): [number, number] => [m.elements[12], m.elements[14]], tf = treeGeometry(2.6, true);
  for (const g of areas(near, spot)) shapes.forEach((shape, k) => { const l = g.filter((m) => Math.floor(hash(m.elements[12] * 1.7 + m.elements[14]) * 4) === k); if (l.length) root.add(instanced(shape, leaf, l, tint)); }); for (const g of areas(extra, spot)) [tf, tf2].forEach((shape, k) => { const l = g.filter((_, i) => i % 2 === k); if (l.length) root.add(instanced(shape, leaf, l, tint, false)); });
  for (const g of areas(LOTS, (q) => q)) root.add(instanced(farG, solid, g.map(([x, z]) => at(x + (hash(x + z) - 0.5) * 1.4, 0, z + (hash(x * 3 + z) - 0.5), 0, hash(x - z) > 0.5 ? Math.PI : 0, 0, [0.92 + hash(x * 7 + z) * 0.16, 0.9 + hash(x + z * 5) * 0.25, 0.92 + hash(x * 2 + z * 3) * 0.14])), (i) => new THREE.Color().setScalar(0.86 + hash(i * 3.3) * 0.24), false));
  root.add(instanced(palmGeometry(0.4), leaf, PALMS.map(([x, z, h], i) => at(x, 0, z, 0, i * 1.7, 0, [h / 8, h / 8, h / 8])), tint));
  const tufts: THREE.Matrix4[] = []; for (let i = 0; tufts.length < 2600 && i < 9000; i++) { const x = (hash(i * 1.3) - 0.5) * 96, z = 60.5 + hash(i * 2.1 + 5) * 72; if (Math.abs(x - SOUTH.x(z)) < 4.2 + hash(i) * 2 || CAMPS.some(([cx, cz]) => Math.hypot(x - cx, z - cz) < 6)) continue; { const k = 0.32 + hash(i + 7) ** 2 * 0.6; tufts.push(at(x, 0, z, 0, i, 0, [k * 1.25, k, k * 1.25])); } }
  const greens = ['#d8a860', '#c89850', '#e0b870', '#a89a58', '#c8a468']; // the dry season root.add(instanced(grassGeometry(), leaf, tufts, (i) => new THREE.Color(greens[Math.floor(hash(i * 5) ** 1.5 * 5)]), false));
  // The south road's own dressing, all of it laid along the one curve in sim/road.ts.
  // Loose ironstone over the streets, and dry grass along the foot of the city wall.
  const grit: THREE.Matrix4[] = [], foot: THREE.Matrix4[] = []; for (let i = 0; i < 1500; i++) { const x = (hash(i * 1.3) - 0.5) * 88, z = hash(i * 2.7 + 4) * 78 - 32, k = 0.02 + hash(i * 3.3) ** 5 * 0.08; if (hash(Math.floor(x / 4) * 7 + Math.floor(z / 4) * 13) > hash(i * 4.9)) grit.push(at(x, k * 0.3, z, 0, i, 0, k)); }
  for (let i = 0; i < 420; i++) { const out = i % 2, x = (hash(i * 1.9) - 0.5) * 96, z = out ? 46.1 + hash(i * 3.1) * 0.7 : 38.9 - hash(i * 3.1) ** 2 * 1.6, k = 0.2 + hash(i * 7.7) ** 2 * 0.35; if (Math.abs(x) > 9.4) foot.push(at(x, 0, z, 0, i, 0, [k * 1.4, k, k * 1.4])); }
  root.add(instanced(lump(5, 0), paint({ size: 0.3, tone: 0.45 }), grit, (i) => new THREE.Color(['#b06a44', '#8a5236', '#6e4632'][i % 3]), false), instanced(grassGeometry(), leaf, foot, (i) => new THREE.Color(greens[Math.floor(hash(i * 5) * 5)]), false));
  root.add(roadside(SOUTH, 60, 150, leaf, instanced, (x, z) => !CAMPS.some(([a, c]) => Math.hypot(x - a, z - c) < 7) && !TREES.some(([a, c]) => Math.hypot(x - a, z - c) < 0.8)));

  // Plaques on the gallery columns
  const rel = plaqueTextures(), plate = patina(new THREE.MeshStandardMaterial({ ...rel, metalness: 0.75, roughness: 0.42, normalScale: new THREE.Vector2(1.6, 1.6) }), 0.55);
  root.add(instanced(new THREE.BoxGeometry(0.72, 1.08, 0.06), plate, COLUMNS.flatMap(([x, z]) => [at(x, 1.35, z + 0.48), at(x, 2.6, z + 0.48), at(x, 3.85, z + 0.48)])));
  const headG = bronzeHead(), headM = new THREE.MeshStandardMaterial({ color: '#8a5426', metalness: 0.85, roughness: 0.38 }), tuskM = new THREE.MeshStandardMaterial({ color: IVORY, roughness: 0.5 }), tuskG = tusk();
  const heads = [0, -1.05, 1.05, -2.1, 2.1].map((x, i) => { const g = new THREE.Group(), h = new THREE.Mesh(headG, headM), k = new THREE.Mesh(tuskG, tuskM); h.castShadow = k.castShadow = true; k.position.y = 0.38; g.add(h, k); g.position.set(ALTAR[0] + x, 0.86, ALTAR[1] - 1.25 + Math.abs(x) * 0.08); g.rotation.y = -x * 0.12; g.scale.setScalar(i ? 1.25 : 1.5); root.add(g); return g; });
  if (eben) { eben.scale.setScalar(2.5); eben.position.set(7, 0.3, -48.6); eben.traverse((o) => { o.castShadow = true; }); root.add(eben); }

  // Hides before the altar, and spread out for sale in the market.
  root.add(hides([['cow', 0, -46.7, 0, 2.9], ['deer', 14, 4.9, 0.3, 1.9], ['cow', 14.6, 11.7, 1.9, 2], ['deer', -15, 5.3, 2.6, 1.9]]));

  // The kingdom's flag over the great gate and at the palace gate
  root.add(flag(-6, 14, 42.5, 6.4, 2.9, 0.18), flag(6, 14, 42.5, 6.4, 2.9, 0.18), flag(-5.6, 0, -28.4, 9, 2, 0.1), flag(5.6, 0, -28.4, 9, 2, 0.1));

  // War camps
  const camps = CAMPS.map(([x, z], i) => { const c = new Batch(); for (let k = 0; k < 4; k++) { const a = k * 1.57 + i + 0.5, px = x + Math.cos(a) * 6, pz = z + Math.sin(a) * 6; c.add(new THREE.ConeGeometry(1.9, 2.5, 7, 3), ['#7a3a20', '#a8763a', '#5c4a2a', '#8a2c1c'][k], at(px, 1.2, pz, 0, k)); c.add(new THREE.CircleGeometry(0.62, 3, Math.PI / 2), '#160a08', at(px, 0, pz, 0, -a - Math.PI / 2).multiply(at(0, 0.42, 1.55, -0.65, 0, 0, [0.8, 1.35, 1]))); } for (let k = 0; k < 9; k++) c.add(new THREE.IcosahedronGeometry(0.22, 1), '#5a4038', at(x + Math.cos(k * 0.7) * 0.8, 0.08, z - 1.6 + Math.sin(k * 0.7) * 0.8)); const g = new THREE.Group(); g.add(c.mesh(solid), flames([[x, 0.1, z - 1.6, 1.3]])); root.add(g); return g; });
  const refuge = camps[0];

  const burn = HOUSES.filter((_, i) => i % 3 !== 1), fireG = new THREE.Group(); fireG.add(flames([...burn.flatMap((h) => [[h.x - 1.6, h.h + 0.6, h.z, 3.4], [h.x + 1.8, h.h + 0.9, h.z + 1, 2.8], [h.x, h.h + 1.8, h.z - 1, 3]]), [-9, 7.5, -55, 5], [8, 7.6, -56, 5.6], [15, 12, -58, 4], [-3, 7, -54, 4]]), smoke([...burn.filter((_, i) => i % 2 === 0).map((h) => [h.x, h.h + 1.5, h.z, 1.6]), [-9, 9, -57, 2.4], [9, 9, -57, 2.4]])); root.add(fireG);
  // Something is burning down the south road when an army comes up it.
  const war = smoke([[-34, 8, 150, 7], [-29, 5, 154, 5], [58, 6, 138, 5]]); root.add(war);
  litAll(root); const casters = new Set<THREE.Object3D>();
  root.traverse((o) => { if (o.castShadow) { casters.add(o); o.castShadow = false; } if (o !== wall) { o.updateMatrix(); o.matrixAutoUpdate = false; } });
  let height = -1; const spots = LAMPS.map(([x, z]): Flame => [x, z, 1, 11]), hot = [...burn.map((h): Flame => [h.x, h.z, 1.5, 17]), [-9, -53, 1.3, 16] as Flame, [9, -53, 1.3, 16] as Flame];
  const place: Place = {
    root, casters, bake: '', fires: spots,
    update(f, dt) {
      const works = f.works ?? 4, want = 0.34 + 0.66 * Math.min(1, works / 2); height = height < 0 ? want : height + (want - height) * Math.min(1, dt * 0.7); const settled = Math.abs(want - height) < 0.004; if (settled) height = want;
      if (wall.scale.y !== height) { wall.scale.y = height; wall.updateMatrix(); } water.position.y = -2.7 + 0.6 * Math.min(1, works / 2); water.updateMatrix();
      heads.forEach((h, i) => { h.visible = i < (f.heads ?? 0); }); camps.forEach((c, i) => { c.visible = i >= 3 - (f.camps ?? 0) || (c === refuge && !!f.camp); }); fireG.visible = !!f.fire; war.visible = !!f.war || !!f.fire;
      const key = `${settled ? want : 'rising'}|${f.heads ?? 0}|${f.camps ?? 0}|${f.camp ?? 0}|${f.fire ?? 0}`; if (key === place.bake) return;
      place.bake = key; place.fires = [...spots, ...(f.fire ? hot : []), ...camps.flatMap((c, i): Flame[] => (c.visible ? [[CAMPS[i][0], CAMPS[i][1] - 1.6, 1.4, 12]] : []))];
    },
    dispose: () => drop(root),
  };
  return place;
}
export function drop(root: THREE.Object3D) { root.removeFromParent(); root.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry && !m.userData.shared) m.geometry.dispose(); }); }
