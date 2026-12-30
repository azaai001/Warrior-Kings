import * as THREE from 'three';
import { FENCE_HIGH, PANEL, ROAD_HALF, trace, type Lane, type Spot } from '../sim/road';
import { Batch, at, paint } from './paint';
import { grassGeometry } from './plants';

/** Things laid along a curve: a surface swept down its length, and copies of one shape set out beside it. */
const h = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
const smooth = (t: number) => { const i = Math.floor(t), f = t - i, k = f * f * (3 - 2 * f); return h(i) * (1 - k) + h(i + 1) * k; };

/** `across` gives height and colour at each offset from the middle. */
export function sweep(line: Spot[], offsets: number[], across: (offset: number, s: number, out: THREE.Color) => number) {
  const pos: number[] = [], col: number[] = [], idx: number[] = [], c = new THREE.Color(), w = offsets.length;
  line.forEach((p, i) => offsets.forEach((o, k) => {
    const y = across(o, p.s, c); pos.push(p.x + p.tz * o, y, p.z - p.tx * o); col.push(c.r, c.g, c.b);
    if (i && k) { const d = i * w + k, a = d - w - 1; idx.push(a, d - 1, a + 1, a + 1, d - 1, d); }
  }));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

/** The bare earth at the sides of the road. The ground around it is painted the same, so no seam shows. */
export const SHOULDER = '#b8743f';
/** Trodden laterite: two wheel ruts that wander, a pale crown between them, and edges that sink raggedly under the grass. */
export function roadSurface(road: Lane, z0: number, z1: number) {
  const line = trace(road.points, 0.45).filter((p) => p.z > z0 && p.z < z1), first = line[0].s, last = line[line.length - 1].s, offsets = Array.from({ length: 29 }, (_, i) => ((i - 14) / 14) * (ROAD_HALF + 0.5));
  const dry = new THREE.Color('#d08a50'), red = new THREE.Color('#b2602f'), side = new THREE.Color(SHOULDER), damp = new THREE.Color('#7a3a20');
  return sweep(line, offsets, (o, s, c) => {
    const drift = (smooth(s * 0.11) - 0.5) * 0.7, rut = Math.max(...[-0.85, 0.85].map((r) => Math.exp(-(((o - r - drift) / 0.24) ** 2)))) * (0.55 + 0.45 * smooth(s * 0.3 + 7));
    const lump = smooth(s * 0.9 + o * 3.1) - 0.5, half = ROAD_HALF - 0.35 + (smooth(s * 0.45 + (o > 0 ? 50 : 0)) - 0.5) * 0.9, end = 1 - THREE.MathUtils.smoothstep(Math.min(s - first, last - s), 0, 3), edge = Math.max(end, THREE.MathUtils.smoothstep(Math.abs(o), half - 0.7, half + 0.45));
    c.copy(red).lerp(dry, 0.25 + 0.6 * smooth(s * 0.23 + o * 0.6 + 30) * (1 - edge)).lerp(damp, rut * 0.75).lerp(side, Math.max(end, THREE.MathUtils.smoothstep(Math.abs(o), 1.5, 2.7)));
    return 0.015 - rut * 0.075 + lump * 0.02 - edge * 0.075;
  });
}

/** One panel of wattle: split stakes with rods woven in front of one and behind the next. */
export function wattle(seed: number) {
  const b = new Batch(), stakes = 5, gap = PANEL / (stakes - 1), rods = 11;
  for (let i = 0; i < stakes; i++) { const y = FENCE_HIGH + 0.06 + h(seed + i) * 0.16; b.add(new THREE.CylinderGeometry(0.022, 0.034, y + 0.2, 5), '#6b4a30', at(0, y / 2 - 0.1, (i - (stakes - 1) / 2) * gap, (h(seed + i * 3) - 0.5) * 0.08, 0, (h(seed + i * 5) - 0.5) * 0.1), (_x, q) => 0.6 + q * 0.4); }
  for (let r = 0; r < rods; r++) {
    const y = 0.06 + (r / rods) * (FENCE_HIGH - 0.08), sag = (h(seed + r * 7) - 0.5) * 0.05, pts: THREE.Vector3[] = [];
    for (let i = 0; i <= (stakes - 1) * 2; i++) { const t = i / 2, over = i === 0 ? -0.09 : i === (stakes - 1) * 2 ? 0.09 : 0; pts.push(new THREE.Vector3(i % 2 ? 0 : ((t + r) % 2 ? 1 : -1) * 0.042, y + sag * Math.sin(t * 1.4) + (h(seed + r * 11 + i) - 0.5) * 0.014, (t - (stakes - 1) / 2) * gap + over)); }
    b.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, 0.021 + h(seed + r) * 0.011, 4), ['#8a6a44', '#75573a', '#9a7a50', '#6a4c34'][Math.floor(h(seed + r * 13) * 4)], undefined, (_x, q) => 0.55 + q * 0.5);
  }
  return b.geometry();
}

/** Where every fence panel stands, by shape. A run follows the curve because each panel turns with it. */
export const panels = (road: Lane, shapes: number) => Array.from({ length: shapes }, (_, k) => road.fences.filter((_, i) => i % shapes === k).map((f, i) => at(f.x, 0, f.z, 0, Math.atan2(f.tx, f.tz) + (i % 2 ? Math.PI : 0), (h(i * 3 + k) - 0.5) * 0.09)));

/** A lump of red ironstone, the stone that roads here are made of. */
export function lump(seed: number, detail = 1) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, c = new Float32Array(p.count * 3), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 0.72 + 0.4 * h(Math.round(v.x * 50) * 3 + Math.round(v.y * 50) * 7 + Math.round(v.z * 50) * 13 + seed), s = 0.95 + 0.35 * v.y; p.setXYZ(i, v.x * k * 1.15, v.y * k * 0.66, v.z * k); c.set([s, s, s], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals(); return g;
}
/** Stones kicked to the sides of the road, thick in some places and missing in others. */
export function lumps(road: Lane, z0: number, z1: number) {
  const out: THREE.Matrix4[] = [];
  trace(road.points, 0.22).forEach((p, i) => { if (p.z < z0 || p.z > z1 || smooth(p.s * 0.21) < h(i) * 0.9) return; const o = (i % 2 ? 1 : -1) * (ROAD_HALF - 0.45 + h(i * 1.7) * 1.3), r = 0.04 + h(i * 2.3) ** 3 * 0.15; out.push(at(p.x + p.tz * o, r * 0.2, p.z - p.tx * o, 0, i, 0, r)); });
  return out;
}
/** Grass that carts and feet leave alone: along the edges, and deepest at the foot of the fences. */
export function verge(road: Lane, z0: number, z1: number, open: (x: number, z: number) => boolean) {
  const out: THREE.Matrix4[] = [], put = (x: number, z: number, i: number, k: number) => { if (open(x, z)) out.push(at(x, 0, z, 0, i, 0, [k * 1.3, k, k * 1.3])); };
  trace(road.points, 0.3).forEach((p, i) => { if (p.z < z0 || p.z > z1 || h(i * 1.9) > 0.35 + smooth(p.s * 0.17 + 9) * 0.6) return; const o = (i % 2 ? 1 : -1) * (ROAD_HALF + 0.35 + h(i * 4.1) ** 2 * 2.2); put(p.x + p.tz * o, p.z - p.tx * o, i, 0.2 + h(i * 5.3) * 0.32); });
  road.fences.forEach((f, i) => { for (let k = 0; k < 4; k++) { const t = (h(i * 9 + k) - 0.5) * PANEL, o = (k % 2 ? 1 : -1) * (0.14 + h(i * 5 + k) * 0.2); put(f.x + f.tx * t + f.tz * o, f.z + f.tz * t - f.tx * o, i * 4 + k, 0.3 + h(i + k * 7) * 0.35); } });
  return out;
}

const IRONSTONE = ['#c07048', '#a45c3a', '#cc8656', '#94664c'], DRY = ['#d8a860', '#c89850', '#e0b870', '#a89a58', '#c8a468'];
/** Everything beside a road: fences, stones and grass, in groups by distance so that what is behind the camera is skipped. */
export function roadside(road: Lane, z0: number, z1: number, leaf: THREE.Material, instanced: (g: THREE.BufferGeometry, m: THREE.Material, l: THREE.Matrix4[], tint?: (i: number) => THREE.Color, cast?: boolean) => THREE.Object3D, open: (x: number, z: number) => boolean) {
  const out = new THREE.Group(), wood = paint({ size: 0.3, tone: 0.5, kind: 'plain' }), stone = paint({ size: 0.3, tone: 0.45 }), rock = lump(5), grass = grassGeometry();
  const reach = (l: THREE.Matrix4[]) => { const m = new Map<number, THREE.Matrix4[]>(); for (const q of l) { const k = Math.floor(q.elements[14] / 45); m.set(k, [...(m.get(k) ?? []), q]); } return m.values(); };
  panels(road, 3).forEach((l, k) => { if (l.length) out.add(instanced(wattle(k * 17 + 3), wood, l)); });
  for (const l of reach(lumps(road, z0, z1))) out.add(instanced(rock, stone, l, (i) => new THREE.Color(IRONSTONE[Math.floor(h(i * 2.9) * 4)]), false));
  for (const l of reach(verge(road, z0, z1, open))) out.add(instanced(grass, leaf, l, (i) => new THREE.Color(DRY[Math.floor(h(i * 3) * 5)]), false));
  return out;
}
