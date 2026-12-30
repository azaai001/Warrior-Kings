import * as THREE from 'three';
type ArmourSlot = 'steel' | 'mail' | 'cloth' | 'leather' | 'fur';
const SLOTS: readonly ArmourSlot[] = ['steel', 'mail', 'cloth', 'leather', 'fur'];

import { BONES, type Bone } from '../../src/game/character/skeleton';

/** Bind pose: standing, arms down, facing +Z, right hand at -X. Metres. */
const BIND: Record<Bone, [number, number, number]> = {
  hips: [0, 0.98, 0], spine: [0, 1.12, 0], chest: [0, 1.3, 0], head: [0, 1.56, 0],
  armL: [0.205, 1.45, 0], foreL: [0.205, 1.16, 0], handL: [0.205, 0.9, 0], armR: [-0.205, 1.45, 0], foreR: [-0.205, 1.16, 0], handR: [-0.205, 0.9, 0],
  thighL: [0.1, 0.93, 0], shinL: [0.1, 0.51, 0], footL: [0.1, 0.1, 0], thighR: [-0.1, 0.93, 0], shinR: [-0.1, 0.51, 0], footR: [-0.1, 0.1, 0],
};
export { BIND, BONES };
type Weights = Partial<Record<Bone, number>>;
interface Ring { y: number; rx: number; rz: number; x?: number; z?: number; w: Weights }
interface LoftOptions {
  color: string;
  seg?: number; sub?: number;
  arc?: [number, number];
  shape?: (a: number, t: number) => number;
  weight?: (a: number, t: number, w: Weights) => Weights;
  at?: THREE.Matrix4;
  capTop?: boolean; capBottom?: boolean;
  shade?: (a: number, t: number) => number;
}

export interface Piece { group: string; slot: ArmourSlot; role: string; full: boolean; seg: number; pos: number[]; la: number[]; lt: number[]; ly: number[]; idx: number[]; joints: number[]; weights: number[]; shade: number[] }

class Builder {
  pieces: Piece[] = [];
  group = 'base';
  slots = Object.fromEntries(SLOTS.map((s) => [s, { p: [] as number[], n: [] as number[], uv: [] as number[], c: [] as number[], si: [] as number[], sw: [] as number[], i: [] as number[] }])) as Record<ArmourSlot, { p: number[]; n: number[]; uv: number[]; c: number[]; si: number[]; sw: number[]; i: number[] }>;

  vertex(slot: ArmourSlot, p: THREE.Vector3, n: THREE.Vector3, u: number, v: number, c: THREE.Color, k: number, w: Weights) {
    const s = this.slots[slot], e = (Object.entries(w) as [Bone, number][]).filter((x) => x[1] > 0.001).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = e.reduce((a, b) => a + b[1], 0);
    s.p.push(p.x, p.y, p.z); s.n.push(n.x, n.y, n.z); s.uv.push(u, v); s.c.push(c.r * k, c.g * k, c.b * k);
    for (let i = 0; i < 4; i++) { s.si.push(e[i] ? BONES.indexOf(e[i][0]) : 0); s.sw.push(e[i] ? e[i][1] / sum : 0); }
    return s.p.length / 3 - 1;
  }

  /** Surface swept through elliptical rings along Y; the workhorse for limbs, plates, helmets and cloth. */
  loft(slot: ArmourSlot, rings: Ring[], o: LoftOptions) {
    const seg = o.seg ?? 18, sub = o.sub ?? 2, [a0, a1] = o.arc ?? [-Math.PI, Math.PI], color = new THREE.Color(o.color), full = !o.arc;
    const rows: { t: number; r: Ring }[] = [];
    const cr = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);
    for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < sub; k++) {
      const t = k / sub, A = rings[Math.max(0, i - 1)], B = rings[i], C = rings[i + 1], D = rings[Math.min(rings.length - 1, i + 2)];
      const g = (f: (r: Ring) => number) => cr(f(A), f(B), f(C), f(D), t), w: Weights = {};
      for (const [b, v] of Object.entries(B.w) as [Bone, number][]) w[b] = (w[b] ?? 0) + v * (1 - t);
      for (const [b, v] of Object.entries(C.w) as [Bone, number][]) w[b] = (w[b] ?? 0) + v * t;
      rows.push({ t: (i + t) / (rings.length - 1), r: { y: g((r) => r.y), rx: g((r) => r.rx), rz: g((r) => r.rz), x: g((r) => r.x ?? 0), z: g((r) => r.z ?? 0), w } });
    }
    rows.push({ t: 1, r: rings[rings.length - 1] });
    const point = (row: number, col: number) => {
      const { t, r } = rows[row], a = a0 + ((a1 - a0) * col) / seg, m = o.shape ? o.shape(a, t) : 1;
      return new THREE.Vector3((r.x ?? 0) + Math.sin(a) * r.rx * m, r.y, (r.z ?? 0) + Math.cos(a) * r.rz * m);
    };
    const first0 = this.slots[slot].p.length / 3, i0 = this.slots[slot].i.length;
    const s = this.slots[slot], base = s.p.length / 3, nm = o.at ? new THREE.Matrix3().getNormalMatrix(o.at) : null;
    const flip = rows[rows.length - 1].r.y < rows[0].r.y ? -1 : 1;
    for (let j = 0; j < rows.length; j++) for (let i = 0; i <= seg; i++) {
      const wrap = (c: number) => (full ? (c + seg) % seg : Math.max(0, Math.min(seg, c)));
      const p = point(j, i), du = point(j, wrap(i + 1)).sub(point(j, wrap(i - 1))), dv = point(Math.min(rows.length - 1, j + 1), i).sub(point(Math.max(0, j - 1), i));
      const n = du.cross(dv).normalize().multiplyScalar(flip);
      if (n.lengthSq() < 0.5) n.set(0, 1, 0);
      const { t, r } = rows[j], a = a0 + ((a1 - a0) * i) / seg;
      if (o.at) { p.applyMatrix4(o.at); n.applyMatrix3(nm!).normalize(); }
      this.vertex(slot, p, n, a * Math.max(0.05, (r.rx + r.rz) / 2), r.y, color, o.shade ? o.shade(a, t) : 1, o.weight ? o.weight(a, t, r.w) : r.w);
    }
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < seg; i++) {
      const q = base + j * (seg + 1) + i, k = seg + 1;
      if (flip > 0) s.i.push(q, q + 1, q + k + 1, q, q + k + 1, q + k); else s.i.push(q, q + k + 1, q + 1, q, q + k, q + k + 1);
    }
    for (const [on, row, up] of [[o.capTop, flip > 0 ? rows.length - 1 : 0, 1], [o.capBottom, flip > 0 ? 0 : rows.length - 1, -1]] as const) {
      if (!on) continue;
      const r = rows[row].r, c = new THREE.Vector3(r.x ?? 0, r.y, r.z ?? 0), n = new THREE.Vector3(0, up, 0);
      if (o.at) { c.applyMatrix4(o.at); n.applyMatrix3(nm!).normalize(); }
      const mid = this.vertex(slot, c, n, 0, 0, color, 1, r.w), first = s.p.length / 3;
      for (let i = 0; i <= seg; i++) { const p = point(row, i); if (o.at) p.applyMatrix4(o.at); this.vertex(slot, p, n, p.x, p.z, color, 1, r.w); }
      for (let i = 0; i < seg; i++) s.i.push(mid, first + i + (up > 0 ? 0 : 1), first + i + (up > 0 ? 1 : 0));
    }
    const n = s.p.length / 3 - first0, grid = rows.length * (seg + 1), len = Math.abs(rings[rings.length - 1].y - rings[0].y);
    const lt = Array.from({ length: n }, (_, i) => (i < grid ? Math.floor(i / (seg + 1)) / (rows.length - 1) : 0.5));
    this.pieces.push({ group: this.group, slot, role: o.color, full, seg, pos: s.p.slice(first0 * 3), la: Array.from({ length: n }, (_, i) => s.uv[(first0 + i) * 2]), lt, ly: lt.map((t) => t * len), idx: s.i.slice(i0).map((i) => i - first0), joints: s.si.slice(first0 * 4), weights: s.sw.slice(first0 * 4), shade: Array.from({ length: n }, (_, i) => (i < grid && o.shade ? o.shade(0, lt[i]) : 1)) });
  }

  /** Kept for quick previews without Blender. */
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), all = SLOTS.map((s) => this.slots[s]);
    const cat = (k: 'p' | 'n' | 'uv' | 'c' | 'sw', n: number) => new THREE.Float32BufferAttribute(all.flatMap((s) => s[k]), n);
    g.setAttribute('position', cat('p', 3)); g.setAttribute('normal', cat('n', 3)); g.setAttribute('uv', cat('uv', 2)); g.setAttribute('color', cat('c', 3)); g.setAttribute('skinWeight', cat('sw', 4));
    g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(all.flatMap((s) => s.si), 4));
    const idx: number[] = [];
    let v = 0;
    all.forEach((s, m) => { if (s.i.length) g.addGroup(idx.length, s.i.length, m); for (const i of s.i) idx.push(i + v); v += s.p.length / 3; });
    g.setIndex(idx);
    return g;
  }
}

export interface Livery { cloth: string; trim: string; steel: string; fur: string; brass: string }
export const LIVERIES: Record<'varrow' | 'ashmark', Livery> = {
  varrow: { cloth: '#15263d', trim: '#8f959c', steel: '#54595f', fur: '#4a443c', brass: '#86683a' },
  ashmark: { cloth: '#5a100d', trim: '#1b1716', steel: '#3a3634', fur: '#231c17', brass: '#7d4f2a' },
};
/** 0: great helm, 1: open helm with mail, 2: heavy plate with a crest. */
export type Variant = 0 | 1 | 2;

const place = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z);
const front = (a: number, p: number) => Math.max(0, Math.cos(a)) ** p;

function arm(b: Builder, s: 1 | -1, l: Livery, dx = 0) {
  const U: Bone = s > 0 ? 'armL' : 'armR', F: Bone = s > 0 ? 'foreL' : 'foreR', H: Bone = s > 0 ? 'handL' : 'handR', x = s * 0.205 + dx, up: Weights = { [U]: 1 }, fo: Weights = { [F]: 1 }, ha: Weights = { [H]: 1 }, el: Weights = { [U]: 1, [F]: 1 };
  b.loft('mail', [{ y: 1.532, rx: 0.002, rz: 0.002, x: x - s * 0.02, w: { chest: 1, ...up } }, { y: 1.525, rx: 0.036, rz: 0.04, x: x - s * 0.012, w: { chest: 1, ...up } }, { y: 1.495, rx: 0.066, rz: 0.07, x, w: { chest: 1, ...up } }, { y: 1.38, rx: 0.061, rz: 0.064, x, w: up }, { y: 1.22, rx: 0.052, rz: 0.054, x, w: up }, { y: 1.16, rx: 0.05, rz: 0.052, x, w: el }, { y: 1.09, rx: 0.049, rz: 0.05, x, w: fo }, { y: 0.92, rx: 0.036, rz: 0.038, x, w: fo }], { color: '#8b8f94', seg: 12 });
  b.loft('steel', [{ y: 1.35, rx: 0.066, rz: 0.068, x, w: up }, { y: 1.27, rx: 0.064, rz: 0.066, x, w: up }, { y: 1.21, rx: 0.058, rz: 0.06, x, w: up }], { color: l.steel, seg: 14 });
  b.loft('steel', [{ y: 1.215, rx: 0.045, rz: 0.045, x, w: el }, { y: 1.19, rx: 0.062, rz: 0.064, x, w: el }, { y: 1.16, rx: 0.068, rz: 0.072, x, w: el }, { y: 1.13, rx: 0.062, rz: 0.064, x, w: el }, { y: 1.105, rx: 0.045, rz: 0.045, x, w: el }], { color: l.steel, seg: 14, shape: (a) => 1 + 0.3 * Math.max(0, Math.sin(a) * s) ** 6 });
  b.loft('steel', [{ y: 1.105, rx: 0.056, rz: 0.058, x, w: fo }, { y: 1.03, rx: 0.054, rz: 0.056, x, w: fo }, { y: 0.95, rx: 0.044, rz: 0.046, x, w: fo }], { color: l.steel, seg: 14 });
  b.loft('leather', [{ y: 1.0, rx: 0.0565, rz: 0.0585, x, w: fo }, { y: 0.98, rx: 0.055, rz: 0.057, x, w: fo }], { color: '#5a4636', seg: 14, sub: 1 });
  b.loft('steel', [{ y: 0.965, rx: 0.062, rz: 0.064, x, w: fo }, { y: 0.92, rx: 0.046, rz: 0.05, x, w: { [F]: 1, [H]: 1 } }, { y: 0.88, rx: 0.04, rz: 0.05, x, w: ha }], { color: l.steel, seg: 14 });
  // Hand: a gloved palm, four jointed fingers and a thumb closed round a grip that runs along Z on the inner side.
  const glove = '#3a2d23';
  b.loft('leather', [{ y: 0.905, rx: 0.027, rz: 0.03, x, w: ha }, { y: 0.88, rx: 0.022, rz: 0.038, x, w: ha }, { y: 0.845, rx: 0.019, rz: 0.044, x: x + s * 0.002, w: ha }, { y: 0.815, rx: 0.016, rz: 0.043, x: x + s * 0.002, w: ha }, { y: 0.806, rx: 0.008, rz: 0.036, x, w: ha }], { color: glove, seg: 16, capBottom: true });
  const out = s * Math.PI / 2;
  b.loft('steel', [{ y: 0.9, rx: 0.031, rz: 0.036, x, w: ha }, { y: 0.86, rx: 0.026, rz: 0.046, x, w: ha }, { y: 0.818, rx: 0.024, rz: 0.048, x, w: ha }], { color: l.steel, seg: 12, arc: [out - 1.25, out + 1.25] });
  const down = new THREE.Vector3(0, -1, 0);
  const digit = (from: THREE.Vector3, bones: { dir: THREE.Vector3; len: number }[], r: number, lame: boolean) => {
    const p = from.clone();
    bones.forEach(({ dir, len }, k) => {
      const at = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(down, dir.normalize())).setPosition(p), q = r * (1 - k * 0.1), e = q * 0.55;
      b.loft('leather', [{ y: q * 0.75, rx: 0.001, rz: 0.001, w: ha }, { y: q * 0.45, rx: q * 0.85, rz: q * 0.85, w: ha }, { y: -len * 0.5, rx: q * 0.93, rz: q * 0.96, w: ha }, { y: -len - q * 0.3, rx: q * 0.86, rz: q * 0.86, w: ha }, { y: -len - e * 1.3, rx: 0.001, rz: 0.001, w: ha }], { color: glove, seg: 9, sub: 2, at });
      if (lame) b.loft('steel', [{ y: q * 0.7, rx: q * 0.9, rz: q * 0.95, w: ha }, { y: q * 0.2, rx: q * 1.24, rz: q * 1.18, w: ha }, { y: -len * 0.86, rx: q * 1.1, rz: q * 1.1, w: ha }], { color: l.steel, seg: 7, arc: [out - 1.35, out + 1.35], at });
      p.addScaledVector(dir, len);
    });
  };
  const bend = (deg: number) => new THREE.Vector3(-s * Math.sin(deg * Math.PI / 180), -Math.cos(deg * Math.PI / 180), 0);
  for (let f = 0; f < 4; f++) {
    const k = [0.96, 1.06, 1, 0.84][f];
    digit(new THREE.Vector3(x + s * 0.004, 0.817 + (f === 3 ? 0.005 : 0), 0.0335 - f * 0.0222), [{ dir: bend(28 + f * 3), len: 0.038 * k }, { dir: bend(102 + f * 4), len: 0.027 * k }, { dir: bend(168 + f * 3), len: 0.02 * k }], 0.0112 - (f === 3 ? 0.0012 : 0), true);
  }
  digit(new THREE.Vector3(x - s * 0.008, 0.872, 0.031), [{ dir: new THREE.Vector3(-s * 0.55, -0.6, 0.42), len: 0.036 }, { dir: new THREE.Vector3(-s * 0.72, -0.68, 0.02), len: 0.03 }], 0.0128, true);
}

function leg(b: Builder, s: 1 | -1, l: Livery) {
  const T: Bone = s > 0 ? 'thighL' : 'thighR', S: Bone = s > 0 ? 'shinL' : 'shinR', F: Bone = s > 0 ? 'footL' : 'footR', x = s * 0.1, th: Weights = { [T]: 1 }, sh: Weights = { [S]: 1 }, ft: Weights = { [F]: 1 }, kn: Weights = { [T]: 1, [S]: 1 };
  b.loft('leather', [{ y: 0.98, rx: 0.092, rz: 0.105, x, w: { hips: 1, [T]: 1 } }, { y: 0.82, rx: 0.088, rz: 0.098, x, w: th }, { y: 0.58, rx: 0.064, rz: 0.07, x, w: th }, { y: 0.51, rx: 0.058, rz: 0.062, x, w: kn }, { y: 0.44, rx: 0.056, rz: 0.062, x, w: sh }, { y: 0.32, rx: 0.056, rz: 0.066, x, z: -0.012, w: sh }, { y: 0.12, rx: 0.04, rz: 0.046, x, w: sh }], { color: '#4b4037', seg: 12 });
  b.loft('steel', [{ y: 0.83, rx: 0.098, rz: 0.11, x, w: th }, { y: 0.7, rx: 0.086, rz: 0.096, x, w: th }, { y: 0.57, rx: 0.071, rz: 0.079, x, w: th }], { color: l.steel, seg: 14, arc: [-2, 2] });
  b.loft('steel', [{ y: 0.585, rx: 0.05, rz: 0.055, x, w: kn }, { y: 0.55, rx: 0.073, rz: 0.08, x, z: 0.008, w: kn }, { y: 0.51, rx: 0.077, rz: 0.088, x, z: 0.012, w: kn }, { y: 0.47, rx: 0.072, rz: 0.078, x, z: 0.008, w: kn }, { y: 0.44, rx: 0.05, rz: 0.055, x, w: kn }], { color: l.steel, seg: 14, shape: (a) => 1 + 0.35 * Math.max(0, Math.sin(a) * s) ** 8 + 0.08 * front(a, 10) });
  b.loft('steel', [{ y: 0.455, rx: 0.062, rz: 0.066, x, w: sh }, { y: 0.34, rx: 0.065, rz: 0.075, x, z: -0.01, w: sh }, { y: 0.2, rx: 0.051, rz: 0.057, x, w: sh }, { y: 0.09, rx: 0.053, rz: 0.062, x, z: 0.004, w: { [S]: 2, [F]: 1 } }], { color: l.steel, seg: 14, shape: (a) => 1 + 0.07 * front(a, 12) });
  const lie = place(x, 0.045, 0, Math.PI / 2);
  b.loft('steel', [{ y: -0.075, rx: 0.03, rz: 0.03, w: ft }, { y: -0.05, rx: 0.045, rz: 0.045, z: -0.01, w: ft }, { y: 0.04, rx: 0.05, rz: 0.05, z: -0.012, w: ft }, { y: 0.13, rx: 0.052, rz: 0.036, z: 0.002, w: ft }, { y: 0.2, rx: 0.036, rz: 0.024, z: 0.012, w: ft }, { y: 0.25, rx: 0.008, rz: 0.01, z: 0.018, w: ft }], { color: l.steel, seg: 12, at: lie, capBottom: true, shade: (_, t) => (Math.floor(t * 14) % 2 ? 0.8 : 1) });
}

function helm(b: Builder, l: Livery, v: Variant) {
  const h: Weights = { head: 1 }, at = place(0, 0, 0.012);
  if (v === 1) {
    b.loft('cloth', [{ y: 1.56, rx: 0.07, rz: 0.085, z: 0.01, w: h }, { y: 1.68, rx: 0.077, rz: 0.095, z: 0.01, w: h }, { y: 1.78, rx: 0.06, rz: 0.07, w: h }], { color: '#0c0908', seg: 14 });
    b.loft('mail', [{ y: 1.385, rx: 0.212, rz: 0.166, w: { chest: 1 } }, { y: 1.44, rx: 0.188, rz: 0.148, w: { chest: 1 } }, { y: 1.5, rx: 0.125, rz: 0.118, w: { chest: 1, head: 1 } }, { y: 1.54, rx: 0.094, rz: 0.1, w: h }], { color: '#8b8f94', seg: 24, sub: 3 });
    // The hood leaves the face open from the chin to the helm.
    b.loft('mail', [{ y: 1.52, rx: 0.108, rz: 0.108, w: h }, { y: 1.57, rx: 0.097, rz: 0.108, w: h }, { y: 1.63, rx: 0.1, rz: 0.113, w: h }, { y: 1.71, rx: 0.1, rz: 0.115, w: h }], { color: '#8b8f94', seg: 24, sub: 2, arc: [0.8, Math.PI * 2 - 0.8] });
    b.loft('steel', [{ y: 1.695, rx: 0.1, rz: 0.122, w: h }, { y: 1.75, rx: 0.095, rz: 0.115, w: h }, { y: 1.81, rx: 0.066, rz: 0.08, w: h }, { y: 1.855, rx: 0.004, rz: 0.004, w: h }], { color: l.steel, seg: 20, shape: (a) => 1 + 0.03 * Math.max(0, Math.cos(a * 4)) ** 8 });
    b.loft('steel', [{ y: 1.685, rx: 0.106, rz: 0.129, w: h }, { y: 1.72, rx: 0.106, rz: 0.129, w: h }], { color: l.brass, seg: 20, sub: 1 });
    b.loft('steel', [{ y: 1.61, rx: 0.013, rz: 0.006, z: 0.124, w: h }, { y: 1.7, rx: 0.013, rz: 0.007, z: 0.13, w: h }], { color: l.steel, seg: 6, sub: 1, capBottom: true });
    return;
  }
  b.loft('mail', [{ y: 1.43, rx: 0.175, rz: 0.135, w: { chest: 1 } }, { y: 1.5, rx: 0.12, rz: 0.12, w: { chest: 1 } }, { y: 1.57, rx: 0.09, rz: 0.1, w: h }], { color: '#85898e', seg: 18 });
  const prow = (a: number) => 1 + 0.1 * front(a, 5);
  b.loft('steel', [{ y: 1.525, rx: 0.104, rz: 0.118, w: h }, { y: 1.6, rx: 0.111, rz: 0.127, w: h }, { y: 1.68, rx: 0.112, rz: 0.128, w: h }, { y: 1.78, rx: 0.104, rz: 0.118, w: h }, { y: 1.835, rx: 0.076, rz: 0.088, w: h }, { y: v === 2 ? 1.875 : 1.85, rx: 0.02, rz: 0.024, w: h }], { color: l.steel, seg: 26, shape: prow, capTop: true, at });
  b.loft('cloth', [{ y: 1.684, rx: 0.1135, rz: 0.1295, w: h }, { y: 1.7, rx: 0.1132, rz: 0.1292, w: h }], { color: '#010101', seg: 16, sub: 1, arc: [-1.05, 1.05], shape: prow, at });
  for (const [y0, y1, a0, a1] of [[1.66, 1.68, -1.3, 1.3], [1.704, 1.722, -1.3, 1.3], [1.54, 1.68, -0.085, 0.085], [1.704, 1.8, -0.085, 0.085]]) b.loft('steel', [{ y: y0, rx: 0.1155, rz: 0.1325, w: h }, { y: y1, rx: 0.1145, rz: 0.1315, w: h }], { color: l.brass, seg: a1 > 1 ? 16 : 3, sub: 1, arc: [a0, a1], shape: prow, at });
  for (let i = 0; i < 9; i++) b.loft('cloth', [{ y: -0.004, rx: 0.004, rz: 0.004, w: h }, { y: 0.004, rx: 0.004, rz: 0.004, w: h }], { color: '#000000', seg: 5, sub: 1, capTop: true, at: place(-0.045 - (i % 3) * 0.018, 1.565 + Math.floor(i / 3) * 0.024, 0.142 - (i % 3) * 0.009, Math.PI / 2, 0, 0) });
  if (v === 2) for (let i = 0; i < 16; i++) { const t = i / 15, a = -0.9 + t * 2.4; b.loft('fur', [{ y: 0, rx: 0.016, rz: 0.022, w: h }, { y: 0.09 + 0.05 * Math.sin(t * Math.PI), rx: 0.004, rz: 0.012, w: h }], { color: l.cloth, seg: 5, sub: 1, at: place(0, 1.74 + Math.cos(a) * 0.12, 0.01 - Math.sin(a) * 0.115, -a, 0, 0) }); }
}

/** Colours double as role names here; the Blender step decides what each role looks like. */
const L: Livery = { cloth: '#000001', trim: '#000002', steel: '#000003', fur: '#000004', brass: '#000005' };
const ROLE: Record<string, string> = { '#000001': 'cloth', '#000002': 'trim', '#000003': 'steel', '#000004': 'fur', '#000005': 'brass', '#0c0908': 'skip', '#010101': 'void', '#000000': 'void' };

export function fighterPieces(): Piece[] {
  const b = new Builder(), l = L;
  let seed = 48;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const H: Weights = { hips: 1 }, S: Weights = { spine: 1 }, C: Weights = { chest: 1 };

  b.loft('mail', [{ y: 0.84, rx: 0.17, rz: 0.13, w: H }, { y: 0.98, rx: 0.168, rz: 0.13, w: H }, { y: 1.1, rx: 0.152, rz: 0.115, w: S }, { y: 1.3, rx: 0.182, rz: 0.13, w: C }, { y: 1.43, rx: 0.178, rz: 0.115, w: C }, { y: 1.5, rx: 0.1, rz: 0.08, w: C }], { color: '#80858a', seg: 22 });
  b.group = 'arm'; arm(b, 1, l); b.group = 'leg'; leg(b, 1, l); b.group = 'base'; // the right side is mirrored in Blender

  // Surcoat: fitted above the belt, four split panels below, driven by the thighs so it swings with the stride.
  const folds = (a: number, t: number) => 1 + t * 0.07 * Math.sin(a * 9 + 1) + t * 0.05 * Math.sin(a * 17);
  b.group = 'coat';
  b.loft('cloth', [{ y: 1.47, rx: 0.15, rz: 0.115, w: C }, { y: 1.4, rx: 0.196, rz: 0.142, w: C }, { y: 1.28, rx: 0.198, rz: 0.152, w: C }, { y: 1.12, rx: 0.168, rz: 0.132, w: S }, { y: 1.04, rx: 0.172, rz: 0.134, w: H }], { color: l.cloth, seg: 28, shape: (a, t) => 1 + 0.012 * Math.sin(a * 11 + t * 5) });
  b.group = 'skirt';
  for (const [a0, a1] of [[-0.75, 0.75], [Math.PI - 0.75, Math.PI + 0.75], [0.85, 2.3], [-2.3, -0.85]]) {
    b.loft('cloth', [{ y: 1.05, rx: 0.176, rz: 0.138, w: H }, { y: 0.92, rx: 0.198, rz: 0.162, w: H }, { y: 0.76, rx: 0.214, rz: 0.182, w: H }, { y: 0.58, rx: 0.226, rz: 0.198, w: H }, { y: 0.5, rx: 0.23, rz: 0.202, w: H }], {
      color: l.cloth, seg: 12, arc: [a0, a1], shape: folds, shade: (a, t) => (t > 0.93 ? 0.35 : 1 - t * 0.45 - 0.1 * Math.sin(a * 13)),
      weight: (a, t) => { const side = Math.sin(a), k = Math.min(0.85, t * 1.2); return { hips: 1 - k, thighL: k * (0.5 + side / 2), thighR: k * (0.5 - side / 2) }; },
    });
  }
  // House stripe down the chest
  b.group = 'coat';
  b.loft('cloth', [{ y: 1.42, rx: 0.199, rz: 0.146, w: C }, { y: 1.28, rx: 0.201, rz: 0.1555, w: C }, { y: 1.12, rx: 0.171, rz: 0.1355, w: S }], { color: l.trim, seg: 4, arc: [-0.17, 0.17] });
  b.group = 'base';
  b.loft('leather', [{ y: 1.075, rx: 0.176, rz: 0.14, w: H }, { y: 1.03, rx: 0.18, rz: 0.143, w: H }], { color: '#4a3323', seg: 26, sub: 1 });
  b.loft('steel', [{ y: -0.03, rx: 0.03, rz: 0.008, w: H }, { y: 0.03, rx: 0.03, rz: 0.008, w: H }], { color: l.brass, seg: 4, sub: 1, capTop: true, capBottom: true, at: place(0, 1.052, 0.147) });
  for (const [x, z, r] of [[0.15, 0.09, 0.9], [-0.165, 0.05, -1.2], [0.1, -0.13, 2.6]]) b.loft('leather', [{ y: 0.94, rx: 0.036, rz: 0.022, w: H }, { y: 0.96, rx: 0.044, rz: 0.03, w: H }, { y: 1.02, rx: 0.042, rz: 0.028, w: H }, { y: 1.045, rx: 0.036, rz: 0.018, w: H }], { color: '#3d2a1c', seg: 8, sub: 1, capBottom: true, capTop: true, at: place(x, 0, z, 0, r, 0) });

  b.group = 'plate';
  { // breastplate, fauld and backplate
    const keel = (a: number) => 1 + 0.05 * front(a, 10);
    b.loft('steel', [{ y: 1.455, rx: 0.148, rz: 0.115, w: C }, { y: 1.4, rx: 0.204, rz: 0.15, w: C }, { y: 1.29, rx: 0.21, rz: 0.17, z: 0.005, w: C }, { y: 1.18, rx: 0.186, rz: 0.155, z: 0.004, w: { chest: 1, spine: 1 } }, { y: 1.1, rx: 0.176, rz: 0.142, w: S }], { color: l.steel, seg: 30, shape: keel });
    for (let i = 0; i < 3; i++) b.loft('steel', [{ y: 1.115 - i * 0.048, rx: 0.179 + i * 0.01, rz: 0.145 + i * 0.011, w: i ? H : { spine: 1, hips: 1 } }, { y: 1.05 - i * 0.048, rx: 0.194 + i * 0.01, rz: 0.16 + i * 0.011, w: H }], { color: l.steel, seg: 26, sub: 1, shape: keel });
  }
  b.group = 'jerkin';
  b.loft('leather', [{ y: 1.42, rx: 0.204, rz: 0.15, w: C }, { y: 1.28, rx: 0.206, rz: 0.16, w: C }, { y: 1.13, rx: 0.178, rz: 0.141, w: S }], { color: '#54402f', seg: 26, arc: [0.25, Math.PI * 2 - 0.25] });

  b.group = 'pauldron';
  for (const s of [1]) { // pauldrons: overlapping lames
    const U: Bone = s > 0 ? 'armL' : 'armR', at = place(s * 0.2, 1.445, 0, 0, 0, -s * 0.55), n = 5, R = 0.112;
    for (let k = 0; k < n; k++) {
      const f = (p: number, g: number): Ring => ({ y: Math.cos(p) * R * 1.1, rx: Math.sin(p) * R + g, rz: Math.sin(p) * R * 1.12 + g, w: { chest: Math.max(0, 0.6 - k * 0.2), [U]: 0.4 + k * 0.2 } });
      const p0 = k * 0.36 + 0.02, p1 = p0 + 0.44;
      b.loft('steel', [f(p0, 0), f((p0 + p1) / 2, 0.002), f(p1, 0.006)], { color: l.steel, seg: 18, at, sub: 1, shade: (_, t) => (t > 0.9 ? 0.72 : 1) });
    }
  }

  b.group = 'mantle';
  { // fur mantle: hundreds of tapered tufts
    const count = 520;
    b.loft('fur', [{ y: 1.555, rx: 0.115, rz: 0.115, w: C }, { y: 1.5, rx: 0.19, rz: 0.145, w: C }, { y: 1.42, rx: 0.235, rz: 0.175, w: C }], { color: l.fur, seg: 20, arc: [0.55, Math.PI * 2 - 0.55], shade: () => 0.45 });
    for (let i = 0; i < count; i++) {
      const a = 0.5 + rnd() * (Math.PI * 2 - 1), t = Math.sqrt(rnd()), rx = 0.11 + t * 0.125, rz = 0.112 + t * 0.065, y = 1.56 - t * 0.135, len = 0.045 + rnd() * 0.055, k = 0.6 + rnd() * 0.8;
      const dir = new THREE.Vector3(Math.sin(a) * 0.75 + (rnd() - 0.5) * 0.5, -0.75 + (rnd() - 0.5) * 0.5, Math.cos(a) * 0.75 + (rnd() - 0.5) * 0.5).normalize();
      const at = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)).setPosition(Math.sin(a) * rx, y, Math.cos(a) * rz);
      const side = Math.sin(a) * t, w: Weights = { chest: 1, ...(side > 0.6 ? { armL: 0.5 } : side < -0.6 ? { armR: 0.5 } : {}) };
      b.loft('fur', [{ y: 0, rx: 0.011, rz: 0.011, w }, { y: len, rx: 0.001, rz: 0.001, w }], { color: l.fur, seg: 3, sub: 1, at, shade: (_, q) => k * (0.7 + q * 0.8) });
    }
  }
  for (const v of [0, 1, 2] as const) { b.group = `helm${v}`; helm(b, l, v); }
  return b.pieces.map((p) => ({ ...p, role: ROLE[p.role] ?? p.slot })).filter((p) => p.role !== 'skip');
}

