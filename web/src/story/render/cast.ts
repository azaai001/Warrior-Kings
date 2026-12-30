import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { COMBO, COUNTER, HEAVY, SWING, type Actor, type Weapon } from '../sim/world';
import { barrel, gun, type Guns } from './arms';
import { sameSkin, woundable, Wounds, type Strike } from './gore';
import { lighter, simplifierReady } from './lod';
import { sameLight, ENV, lit, litAll } from './bake';
import { at, drift, lathe, SCANS } from './paint';
import { strawTexture } from './straw';
import { face, idiaMask, warMask } from './sculpt';
import { bannerCloth, currentLook, dropBanner, finish, painted } from '@/economy/dress';
import { cosmeticKey } from '@/economy/store';

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
export interface StoryAssets { warrior: GLTF; eben: THREE.Object3D; heads: Map<string, THREE.Mesh>; beads: THREE.Texture; beadsArm: THREE.Texture; hide: THREE.Texture; env: THREE.Texture; guns: Guns; idia: THREE.BufferGeometry; war: THREE.BufferGeometry }
let pending: Promise<StoryAssets> | undefined;
export function loadStory(gl: THREE.WebGLRenderer, progress: (p: number) => void) { return (pending ??= load(gl, progress).catch((e) => { pending = undefined; throw e; })); }
async function load(gl: THREE.WebGLRenderer, progress: (p: number) => void): Promise<StoryAssets> {
  const ktx = new KTX2Loader().setTranscoderPath(`${BASE}/decoders/`).setWorkerLimit(2).detectSupport(gl), draco = new DRACOLoader().setDecoderPath(`${BASE}/decoders/`).setWorkerLimit(2), gltf = new GLTFLoader().setKTX2Loader(ktx).setDRACOLoader(draco);
  let n = 0; const tick = <T,>(v: T) => { progress(++n / 16); return v; }, tex = async (f: string) => { const t = await ktx.loadAsync(`${BASE}/assets/tex/${f}.ktx2`); t.wrapS = t.wrapT = THREE.RepeatWrapping; return tick(t); };
  const [warrior, eben, heads, beads, beadsArm, hide, earthMap, earthNor, hdr, arsenal, ...skins] = await Promise.all([gltf.loadAsync(`${BASE}/assets/story/warrior.glb`).then(tick), gltf.loadAsync(`${BASE}/assets/story/eben.glb`).then(tick), gltf.loadAsync(`${BASE}/assets/story/heads.glb`).then(tick), tex('mail_nor'), tex('mail_arm'), tex('leather_nor'), tex('mud_diff'), tex('mud_nor'), new HDRLoader().loadAsync(`${BASE}/assets/sky/ibl.hdr`).then(tick), gltf.loadAsync(`${BASE}/assets/models/weapons.glb`).then(tick), ...['rifle_diff', 'rifle_nor', 'rifle_arm', 'kit_diff', 'kit_nor', 'kit_arm'].map(tex)]);
  ktx.dispose(); draco.dispose(); await simplifierReady();
  for (const [k, v] of Object.entries({ earthMap, earthNor })) { v.anisotropy = Math.min(2, gl.capabilities.getMaxAnisotropy()); SCANS[k as keyof typeof SCANS].value = v; }
  SCANS.straw.value = strawTexture(); SCANS.straw.value.anisotropy = Math.min(4, gl.capabilities.getMaxAnisotropy());
  const metal = (i: number) => new THREE.MeshStandardMaterial({ map: skins[i], normalMap: skins[i + 1], aoMap: skins[i + 2], roughnessMap: skins[i + 2], metalnessMap: skins[i + 2], roughness: 1, metalness: 1, envMapIntensity: 1.35 });
  const guns: Guns = { geo: new Map(arsenal.scene.children.map((o) => [(o.userData.name ?? o.name) as string, (o as THREE.Mesh).geometry])), rifle: metal(0), kit: metal(3) };
  const pm = new THREE.PMREMGenerator(gl); halves(hdr); hdr.mapping = THREE.EquirectangularReflectionMapping; const env = pm.fromEquirectangular(hdr).texture; hdr.dispose(); pm.dispose();
  return { warrior, eben: eben.scene, heads: new Map(heads.scene.children.map((o) => [o.name, o as THREE.Mesh])), beads, beadsArm, hide, env, guns, idia: idiaMask(), war: warMask() };
}

/** Average light from the upper and the lower half of the surroundings. */
function halves(t: THREE.DataTexture) {
  const { data, width, height } = t.image as { data: Uint16Array | Float32Array; width: number; height: number }, f = data instanceof Uint16Array ? THREE.DataUtils.fromHalfFloat : (v: number) => v, sum = [[0, 0, 0, 0], [0, 0, 0, 0]];
  for (let y = 0; y < height; y += 2) { const el = (0.5 - (y + 0.5) / height) * Math.PI, w = Math.cos(el) * Math.abs(Math.sin(el)), s = sum[el > 0 === t.flipY ? 0 : 1]; for (let x = 0; x < width; x += 2) { const i = (y * width + x) * 4; for (let k = 0; k < 3; k++) s[k] += f(data[i + k]) * w; s[3] += w; } }
  ENV.sky.setRGB(sum[0][0] / sum[0][3], sum[0][1] / sum[0][3], sum[0][2] / sum[0][3], THREE.LinearSRGBColorSpace); ENV.land.setRGB(sum[1][0] / sum[1][3], sum[1][1] / sum[1][3], sum[1][2] / sum[1][3], THREE.LinearSRGBColorSpace);
}

type W = Record<string, number>;
const B = { hips: 'DEF-hips', s1: 'DEF-spine.001', s2: 'DEF-spine.002', s3: 'DEF-spine.003', neck: 'DEF-neck', head: 'DEF-head', uL: 'DEF-upper_arm.L', fL: 'DEF-forearm.L', hL: 'DEF-hand.L', uR: 'DEF-upper_arm.R', fR: 'DEF-forearm.R', hR: 'DEF-hand.R', tL: 'DEF-thigh.L', cL: 'DEF-shin.L', pL: 'DEF-foot.L', tR: 'DEF-thigh.R', cR: 'DEF-shin.R', pR: 'DEF-foot.R' } as const;
type Slot = 'cloth' | 'coral' | 'skin' | 'metal' | 'hide';
const SLOTS: Slot[] = ['cloth', 'coral', 'skin', 'metal', 'hide'];
interface Ring { p: [number, number, number]; rx: number; rz: number; w: W }

/** Costumes are lofted round the warrior's own skeleton, then posed by his animations. */
class Tailor {
  private g = new Map<Slot, THREE.BufferGeometry[]>();
  constructor(private bones: string[]) {}
  loft(slot: Slot, rings: Ring[], color: string, o: { seg?: number; fold?: (a: number, t: number) => number; tint?: (a: number, t: number) => string | null; cap?: boolean; sub?: number; arc?: [number, number] } = {}) {
    const seg = o.seg ?? 20, sub = o.sub ?? 3, R: Ring[] = [], [a0, a1] = o.arc ?? [0, Math.PI * 2], cr = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);
    for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < sub; k++) { const t = k / sub, A = rings[Math.max(0, i - 1)], P = rings[i], C = rings[i + 1], D = rings[Math.min(rings.length - 1, i + 2)], w: W = {}; for (const [b, v] of Object.entries(P.w)) w[b] = (w[b] ?? 0) + v * (1 - t); for (const [b, v] of Object.entries(C.w)) w[b] = (w[b] ?? 0) + v * t; R.push({ p: [0, 1, 2].map((q) => cr(A.p[q], P.p[q], C.p[q], D.p[q], t)) as Ring['p'], rx: Math.max(0.001, cr(A.rx, P.rx, C.rx, D.rx, t)), rz: Math.max(0.001, cr(A.rz, P.rz, C.rz, D.rz, t)), w }); }
    R.push(rings[rings.length - 1]);
    const pos: number[] = [], uv: number[] = [], col: number[] = [], si: number[] = [], sw: number[] = [], idx: number[] = [], c = new THREE.Color(), T = new THREE.Vector3(), X = new THREE.Vector3(), Z = new THREE.Vector3(), v = new THREE.Vector3(); let len = 0;
    R.forEach((r, j) => {
      const a = R[Math.max(0, j - 1)].p, b = R[Math.min(R.length - 1, j + 1)].p; T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); if (j) len += Math.hypot(r.p[0] - R[j - 1].p[0], r.p[1] - R[j - 1].p[1], r.p[2] - R[j - 1].p[2]);
      if (T.y > 0) T.negate(); Z.set(0, 0, 1).addScaledVector(T, -T.z).normalize(); X.crossVectors(Z, T).normalize().negate(); if (X.x < 0) X.negate();
      const t = j / (R.length - 1), e = Object.entries(r.w).sort((p, q) => q[1] - p[1]).slice(0, 4), sum = e.reduce((p, q) => p + q[1], 0);
      for (let i = 0; i <= seg; i++) { const q = a0 + (i / seg) * (a1 - a0), f = o.fold ? o.fold(q, t) : 1; v.set(...r.p).addScaledVector(X, Math.sin(q) * r.rx * f).addScaledVector(Z, Math.cos(q) * r.rz * f); pos.push(v.x, v.y, v.z); uv.push(q * Math.max(0.06, (r.rx + r.rz) / 2), len); c.set(o.tint?.(q, t) ?? color).multiplyScalar(0.62 + 0.38 * Math.min(1, f * f)); col.push(c.r, c.g, c.b); for (let k = 0; k < 4; k++) { si.push(e[k] ? this.bones.indexOf(e[k][0]) : 0); sw.push(e[k] ? e[k][1] / sum : 0); } if (j && i < seg) { const n = j * (seg + 1) + i, m = n - seg - 1; idx.push(m, m + 1, n, n, m + 1, n + 1); } }
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    // Make sure faces look outwards whichever way the rings were listed.
    const [A, D] = [R[0].p, R[R.length - 1].p]; if (A[1] < D[1]) for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
    g.setIndex(idx); g.computeVertexNormals(); if (!o.arc) this.seam(g, seg, R.length); this.put(slot, g);
  }
  private seam(g: THREE.BufferGeometry, seg: number, rows: number) { const n = g.attributes.normal, v = new THREE.Vector3(); for (let j = 0; j < rows; j++) { const a = j * (seg + 1), b = a + seg; v.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); } }
  /** A rigid piece fixed to one bone. */
  rigid(slot: Slot, src: THREE.BufferGeometry, color: string, bone: string, m?: THREE.Matrix4) {
    const g = src.clone(); if (m) g.applyMatrix4(m); const n = g.attributes.position.count, c = new THREE.Color(color), i = this.bones.indexOf(bone); if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Array.from({ length: n }, () => [i, 0, 0, 0]).flat(), 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [1, 0, 0, 0]).flat(), 4)); if (!g.index) g.setIndex(Array.from({ length: n }, (_, k) => k)); this.put(slot, g);
  }
  private put(s: Slot, g: THREE.BufferGeometry) { this.g.set(s, [...(this.g.get(s) ?? []), g]); }
  /** Points that belong to no visible triangle end up without a direction; give them one. */
  private mend(g: THREE.BufferGeometry) { const n = g.attributes.normal; for (let i = 0; i < n.count; i++) if (!(n.getX(i) ** 2 + n.getY(i) ** 2 + n.getZ(i) ** 2 > 0.25)) n.setXYZ(i, 0, 1, 0); return g; }
  build() { const used = SLOTS.filter((s) => this.g.has(s)), g = mergeGeometries(used.map((s) => mergeGeometries(this.g.get(s)!)!), true)!; g.groups.forEach((q, i) => { q.materialIndex = SLOTS.indexOf(used[i]); }); return this.mend(g); }
}

interface Outfit { head: string; skin: string; scale?: [number, number]; make(t: Tailor, skin: string): void }
const Y = -0.085;
const torso = (t: Tailor, slot: Slot, c: string, k = 1, o: Parameters<Tailor['loft']>[3] = {}, low = 0.9) => t.loft(slot, [
  { p: [0, 1.545, -0.06], rx: 0.075 * k, rz: 0.075 * k, w: { [B.neck]: 1, [B.s3]: 1 } }, { p: [0, 1.505, -0.07], rx: 0.17 * k, rz: 0.1 * k, w: { [B.s3]: 1 } }, { p: [0, 1.44, -0.08], rx: 0.235 * k, rz: 0.125 * k, w: { [B.s3]: 1 } }, { p: [0, 1.34, Y], rx: 0.236 * k, rz: 0.142 * k, w: { [B.s3]: 1 } }, { p: [0, 1.2, Y], rx: 0.205 * k, rz: 0.137 * k, w: { [B.s2]: 1 } }, { p: [0, 1.06, Y], rx: 0.185 * k, rz: 0.132 * k, w: { [B.s1]: 1 } }, { p: [0, 0.96, Y], rx: 0.198 * k, rz: 0.142 * k, w: { [B.hips]: 1 } }, { p: [0, low, Y], rx: 0.206 * k, rz: 0.15 * k, w: { [B.hips]: 1 } }], c, { seg: 28, ...o });
function sleeve(t: Tailor, slot: Slot, c: string, k: number, end: 'wrist' | 'elbow' | 'shoulder', o: Parameters<Tailor['loft']>[3] = {}) {
  for (const s of [1, -1]) { const [U, F] = s > 0 ? [B.uL, B.fL] : [B.uR, B.fR], r: Ring[] = [{ p: [s * 0.15, 1.44, -0.08], rx: 0.062 * k, rz: 0.08 * k, w: { [B.s3]: 1 } }, { p: [s * 0.25, 1.432, -0.085], rx: 0.068 * k, rz: 0.082 * k, w: { [B.s3]: 1, [U]: 0.6 } }, { p: [s * 0.322, 1.37, -0.088], rx: 0.062 * k, rz: 0.074 * k, w: { [U]: 1 } }, { p: [s * 0.36, 1.29, -0.08], rx: 0.057 * k, rz: 0.062 * k, w: { [U]: 1 } }]; if (end !== 'shoulder') r.push({ p: [s * 0.386, 1.185, -0.072], rx: 0.05 * k, rz: 0.053 * k, w: { [U]: 1, [F]: 1 } }); if (end === 'wrist') r.push({ p: [s * 0.4, 1.08, -0.055], rx: 0.048 * k, rz: 0.05 * k, w: { [F]: 1 } }, { p: [s * 0.415, 0.955, -0.028], rx: 0.037 * k, rz: 0.041 * k, w: { [F]: 1 } }); t.loft(slot, r, c, { seg: 14, ...o }); }
}
function hands(t: Tailor, skin: string) {
  for (const s of [1, -1]) { const H = s > 0 ? B.hL : B.hR, w = { [H]: 1 }, x = s * 0.42; t.loft('skin', [{ p: [s * 0.413, 0.975, -0.032], rx: 0.028, rz: 0.03, w: { [s > 0 ? B.fL : B.fR]: 1 } }, { p: [x, 0.93, -0.022], rx: 0.026, rz: 0.031, w }, { p: [x, 0.88, -0.014], rx: 0.02, rz: 0.043, w }, { p: [x, 0.845, -0.01], rx: 0.018, rz: 0.043, w }, { p: [x, 0.832, -0.01], rx: 0.004, rz: 0.03, w }], skin, { seg: 12 });
    for (let f = 0; f < 4; f++) { const z = 0.024 - f * 0.021, l = [0.92, 1.05, 1, 0.82][f]; t.loft('skin', [{ p: [x, 0.846, z], rx: 0.0095, rz: 0.0095, w }, { p: [x - s * 0.006, 0.846 - 0.036 * l, z], rx: 0.0092, rz: 0.0092, w }, { p: [x - s * 0.026, 0.846 - 0.055 * l, z + 0.001], rx: 0.0085, rz: 0.0085, w }, { p: [x - s * 0.043, 0.846 - 0.045 * l, z + 0.002], rx: 0.0075, rz: 0.0075, w }, { p: [x - s * 0.047, 0.846 - 0.036 * l, z + 0.002], rx: 0.002, rz: 0.002, w }], skin, { seg: 7, sub: 2 }); }
    t.loft('skin', [{ p: [x, 0.905, 0.008], rx: 0.013, rz: 0.013, w }, { p: [x - s * 0.012, 0.878, 0.034], rx: 0.0115, rz: 0.0115, w }, { p: [x - s * 0.022, 0.85, 0.04], rx: 0.01, rz: 0.01, w }, { p: [x - s * 0.026, 0.838, 0.04], rx: 0.002, rz: 0.002, w }], skin, { seg: 8, sub: 2 }); }
}
function legs(t: Tailor, slot: Slot, c: string, k: number, low = 0.1) {
  for (const s of [1, -1]) { const [T, C, P] = s > 0 ? [B.tL, B.cL, B.pL] : [B.tR, B.cR, B.pR], r = ([{ p: [s * 0.1, 0.94, Y], rx: 0.1 * k, rz: 0.125 * k, w: { [B.hips]: 1, [T]: 1 } }, { p: [s * 0.15, 0.82, -0.09], rx: 0.095 * k, rz: 0.108 * k, w: { [T]: 1 } }, { p: [s * 0.18, 0.66, -0.1], rx: 0.078 * k, rz: 0.088 * k, w: { [T]: 1 } }, { p: [s * 0.205, 0.52, -0.105], rx: 0.062 * k, rz: 0.07 * k, w: { [T]: 1, [C]: 1 } }, { p: [s * 0.225, 0.38, -0.118], rx: 0.06 * k, rz: 0.069 * k, w: { [C]: 1 } }, { p: [s * 0.248, 0.2, -0.128], rx: 0.043 * k, rz: 0.05 * k, w: { [C]: 1 } }, { p: [s * 0.258, low, -0.13], rx: 0.04 * k, rz: 0.047 * k, w: { [C]: 1, [P]: 1 } }] as Ring[]).filter((q) => q.p[1] >= low - 0.001); t.loft(slot, r, c, { seg: 16 }); }
}
/** Shoes, boots or bare feet: a shape along the foot. */
function feet(t: Tailor, slot: Slot, c: string, k = 1, high = 0) {
  for (const s of [1, -1]) { const P = s > 0 ? B.pL : B.pR, w = { [P]: 1 }, sole = new THREE.SphereGeometry(1, 16, 10); { const p = sole.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i); p.setY(i, Math.max(-0.62, p.getY(i) * (1 - 0.42 * z))); } sole.computeVertexNormals(); } t.rigid(slot, sole, c, P, at(s * 0.268, 0.038, -0.045, 0, s * 0.1, 0, [0.047 * k, 0.05 * k, 0.138 * k]));
    t.loft(slot, [...(high ? [{ p: [s * 0.23, high, -0.118], rx: 0.071 * k, rz: 0.08 * k, w: { [s > 0 ? B.cL : B.cR]: 1 } } as Ring, { p: [s * 0.248, 0.2, -0.128], rx: 0.055 * k, rz: 0.062 * k, w: { [s > 0 ? B.cL : B.cR]: 1 } } as Ring] : []), { p: [s * 0.256, 0.12, -0.13], rx: 0.044 * k, rz: 0.051 * k, w }, { p: [s * 0.26, 0.055, -0.12], rx: 0.046 * k, rz: 0.064 * k, w }, { p: [s * 0.26, 0.01, -0.115], rx: 0.044 * k, rz: 0.066 * k, w }], c, { seg: 14 }); }
}
/** Wrapped cloth from the waist or chest down, following the thighs. */
function wrapper(t: Tailor, c: string, top: number, bottom: number, k: number, tint?: (a: number, q: number) => string | null, slot: Slot = 'cloth') {
  const R: Ring[] = [], n = 7; for (let i = 0; i <= n; i++) { const q = i / n, y = top + (bottom - top) * q, low = THREE.MathUtils.clamp((0.95 - y) / 0.5, 0, 1); R.push({ p: [0, y, Y - 0.01 * q], rx: (y > 1.25 ? 0.24 : 0.2 + 0.075 * low + 0.02 * q) * k, rz: (y > 1.25 ? 0.147 : 0.15 + 0.06 * low + 0.02 * q) * k, w: y > 1.25 ? { [B.s3]: 1 } : y > 1.02 ? { [B.s2]: 1 } : { [B.hips]: 1.1 - low * 0.75, [B.tL]: low * 0.42, [B.tR]: low * 0.42 } }); }
  t.loft(slot, R, c, { seg: 56, sub: 6, tint, fold: (a, q) => 1 + q * (0.035 * Math.sin(a * 9) + 0.025 * Math.sin(a * 17 + 2)) });
}
const bands = (c: string[], n: number) => (a: number, q: number) => { const k = Math.floor(q * n * 6) % 6; return k === 0 ? c[0] : k === 1 && Math.floor(a * 7) % 2 ? c[1] : null; };
const CORAL = '#c2301c', GOLD = '#d29a3e';
/** Stacked bead strings, from the shoulders up to the chin when `high`. */
function collar(t: Tailor, high: boolean, n = high ? 9 : 4) { for (let i = 0; i < n; i++) { const q = i / (n - 1), y = 1.475 + q * (high ? 0.145 : 0.05); t.loft('coral', [0.011, 0, -0.011].map((o, j) => ({ p: [0, y + o, -0.055 + q * 0.012] as Ring['p'], rx: (high ? 0.112 : 0.135) - q * (high ? 0.03 : 0.045) + (j === 1 ? 0.012 : 0), rz: (high ? 0.106 : 0.125) - q * (high ? 0.018 : 0.04) + (j === 1 ? 0.012 : 0), w: { [i > n * 0.5 ? B.neck : B.s3]: 1 } })), CORAL, { seg: 26, sub: 2 }); } }
function strands(t: Tailor, n: number) { for (let i = 0; i < n; i++) { const r = 0.12 + i * 0.022, g = new THREE.TorusGeometry(r, 0.0085, 7, 40), p = g.attributes.position; for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), d = Math.max(0, -y) / r; p.setXYZ(k, x, 1.43 + (y < 0 ? y * (1.25 + i * 0.22) : y * 0.45), -0.075 + p.getZ(k) + (0.105 + 0.04 * d) * Math.sqrt(Math.max(0, 1 - (x / 0.25) ** 2)) + (y > 0 ? -0.12 * (y / r) : 0.012)); } g.computeVertexNormals(); t.rigid('coral', g, i % 3 === 1 ? '#8e2414' : CORAL, B.s3); } }
function bangles(t: Tailor, c: string, n: number, slot: Slot = 'metal') { for (const s of [1, -1]) for (let i = 0; i < n; i++) t.rigid(slot, new THREE.TorusGeometry(0.045, 0.009, 7, 20), c, s > 0 ? B.fL : B.fR, at(s * (0.411 - i * 0.003), 0.985 + i * 0.021, -0.035 - i * 0.004, Math.PI / 2 - 0.2)); }
const helmet = () => lathe([[0.001, 0.155], [0.03, 0.152], [0.07, 0.137], [0.1, 0.1], [0.113, 0.05], [0.117, 0.005], [0.135, -0.012], [0.172, -0.035], [0.17, -0.041], [0.116, -0.012]], 30);
const uniform = (coat: string, trousers: string, pale: string, rank: boolean): Outfit['make'] => (t, skin) => {
  torso(t, 'cloth', coat, 1.03); wrapper(t, coat, 0.98, 0.72, 1.09); sleeve(t, 'cloth', coat, 1.12, 'wrist'); legs(t, 'cloth', trousers, 1.06, 0.2); feet(t, 'hide', '#1c1411', 1.06, 0.36); hands(t, skin);
  t.loft('cloth', [{ p: [0, 1.6, -0.045], rx: 0.066, rz: 0.068, w: { [B.neck]: 1 } }, { p: [0, 1.53, -0.06], rx: 0.078, rz: 0.08, w: { [B.s3]: 1 } }], rank ? '#8e1e18' : coat, { seg: 18 });
  t.loft('hide', [{ p: [0, 1.075, Y], rx: 0.2, rz: 0.146, w: { [B.s1]: 1 } }, { p: [0, 1.02, Y], rx: 0.203, rz: 0.15, w: { [B.s1]: 1 } }], rank ? '#5a2c14' : '#c8b48a', { seg: 24, sub: 1 }); t.rigid('metal', new THREE.BoxGeometry(0.065, 0.05, 0.015), GOLD, B.s1, at(0, 1.048, 0.066));
  for (let i = 0; i < 6; i++) t.rigid('metal', new THREE.SphereGeometry(0.0085, 8, 6), GOLD, i > 3 ? B.s3 : B.s2, at(0, 1.13 + i * 0.062, 0.063 - Math.abs(i - 3) * 0.004));
  for (const s of rank ? [1] : [1, -1]) { const g = new THREE.PlaneGeometry(0.045, 0.62, 1, 18), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const q = 0.5 - p.getY(i) / 0.62, x = s * (0.15 - q * 0.25) + p.getX(i), y = 1.48 - q * 0.42; p.setXYZ(i, x, y, Y + 0.158 * Math.sqrt(Math.max(0.05, 1 - (x / 0.26) ** 2)) - (q < 0.12 ? (0.12 - q) * 0.45 : 0)); } g.computeVertexNormals(); t.rigid('hide', g, rank ? '#5a2c14' : '#c8b48a', B.s2); }
  if (!rank) for (const s of [1, -1]) t.rigid('hide', new THREE.BoxGeometry(0.1, 0.085, 0.055), '#a88e60', B.s1, at(s * 0.105, 1.03, 0.07, 0, s * 0.45)); else for (const s of [1, -1]) t.rigid('metal', new THREE.BoxGeometry(0.12, 0.014, 0.06), GOLD, B.s3, at(s * 0.2, 1.492, -0.08, 0, 0, -s * 0.35));
  t.rigid('cloth', helmet(), pale, B.head, at(0, 1.768, -0.04, -0.13)); t.rigid('hide', new THREE.TorusGeometry(0.116, 0.007, 6, 30), '#6a4a2a', B.head, at(0, 1.778, -0.04, Math.PI / 2 - 0.13)); t.rigid('metal', lathe([[0.001, 0.05], [0.008, 0.03], [0.014, 0.008], [0.02, 0]], 10), GOLD, B.head, at(0, 1.918, -0.06, -0.13));
};
const frock: Outfit['make'] = (t, skin) => {
  torso(t, 'cloth', '#17161c', 1.03); wrapper(t, '#17161c', 0.98, 0.52, 1.06); sleeve(t, 'cloth', '#17161c', 1.1, 'wrist'); legs(t, 'cloth', '#2c2a30', 1.05, 0.1); feet(t, 'hide', '#0c0a0a'); hands(t, skin);
  t.loft('cloth', [{ p: [0, 1.605, -0.045], rx: 0.064, rz: 0.068, w: { [B.neck]: 1 } }, { p: [0, 1.545, -0.058], rx: 0.07, rz: 0.076, w: { [B.neck]: 1 } }], '#ece4d4', { seg: 18 });
  const v = new THREE.BufferGeometry(); v.setAttribute('position', new THREE.Float32BufferAttribute([-0.055, 1.52, 0.035, 0.055, 1.52, 0.035, 0, 1.22, 0.066], 3)); v.setIndex([0, 2, 1]); v.computeVertexNormals(); t.rigid('cloth', v, '#ece4d4', B.s3); for (const s of [1, -1]) t.rigid('cloth', new THREE.BoxGeometry(0.036, 0.26, 0.012), '#0e0d12', B.s3, at(s * 0.052, 1.38, 0.058, -0.1, 0, s * 0.19)); t.rigid('cloth', new THREE.BoxGeometry(0.06, 0.028, 0.02), '#5a1418', B.neck, at(0, 1.545, 0.032));
};
const soldier = (head: string, skin: string): Outfit => ({ head, skin, make: uniform('#17213a', '#141a28', '#d8c8a0', false) });
const OUTFITS: Record<string, Outfit> = {
  emotan: { head: 'emotan', skin: '#5c3421', scale: [0.84, 0.93], make(t, skin) {
    torso(t, 'skin', skin, 0.98); sleeve(t, 'skin', skin, 0.93, 'wrist'); hands(t, skin); legs(t, 'skin', skin, 0.95); feet(t, 'skin', skin, 0.94);
    wrapper(t, '#1f3f8e', 1.36, 0.18, 1.04, bands(['#e0a83a', '#e8d8b0'], 3)); t.loft('cloth', [{ p: [0, 1.4, Y], rx: 0.243, rz: 0.15, w: { [B.s3]: 1 } }, { p: [0, 1.35, Y], rx: 0.252, rz: 0.16, w: { [B.s3]: 1 } }, { p: [0, 1.3, Y], rx: 0.243, rz: 0.152, w: { [B.s3]: 1 } }], '#e0a83a', { seg: 30 }); strands(t, 3); bangles(t, GOLD, 3);
    t.loft('cloth', [{ p: [0, 1.93, -0.09], rx: 0.004, rz: 0.004, w: { [B.head]: 1 } }, { p: [0, 1.915, -0.09], rx: 0.09, rz: 0.09, w: { [B.head]: 1 } }, { p: [0, 1.85, -0.075], rx: 0.13, rz: 0.13, w: { [B.head]: 1 } }, { p: [0, 1.785, -0.045], rx: 0.112, rz: 0.125, w: { [B.head]: 1 } }, { p: [0, 1.745, -0.04], rx: 0.1, rz: 0.115, w: { [B.head]: 1 } }], '#c8321e', { seg: 30, fold: (a, q) => 1 + 0.05 * Math.sin(a * 4 + q * 9) }); t.rigid('cloth', new THREE.TorusKnotGeometry(0.035, 0.016, 40, 8, 2, 3), '#c8321e', B.head, at(0.055, 1.83, 0.062)); } },
  idia: { head: 'idia', skin: '#532c18', scale: [0.86, 0.95], make(t, skin) {
    torso(t, 'skin', skin, 0.97); sleeve(t, 'skin', skin, 0.93, 'wrist'); hands(t, skin); legs(t, 'skin', skin, 0.95); feet(t, 'skin', skin, 0.94);
    wrapper(t, '#8e1c16', 1.38, 0.12, 1.05, bands([GOLD, '#e8d8b0'], 4)); wrapper(t, CORAL, 1.44, 1.06, 1.09, undefined, 'coral'); collar(t, true); strands(t, 6); bangles(t, CORAL, 6, 'coral');
    // The tall swept crown of coral that marks an iyoba
    t.loft('coral', [{ p: [0, 2.09, 0.05], rx: 0.012, rz: 0.012, w: { [B.head]: 1 } }, { p: [0, 2.06, 0.025], rx: 0.042, rz: 0.045, w: { [B.head]: 1 } }, { p: [0, 1.97, -0.04], rx: 0.08, rz: 0.085, w: { [B.head]: 1 } }, { p: [0, 1.86, -0.065], rx: 0.105, rz: 0.115, w: { [B.head]: 1 } }, { p: [0, 1.77, -0.04], rx: 0.1, rz: 0.122, w: { [B.head]: 1 } }, { p: [0, 1.745, -0.035], rx: 0.1, rz: 0.118, w: { [B.head]: 1 } }], CORAL, { seg: 30 }); for (const s of [1, -1]) for (let k = 0; k < 4; k++) t.rigid('coral', new THREE.CapsuleGeometry(0.0075, 0.17, 4, 8), CORAL, B.head, at(s * (0.098 + (k % 2) * 0.008), 1.67, -0.005 - k * 0.022)); } },
  oba: { head: 'oba', skin: '#633523', scale: [0.93, 0.98], make(t, skin) {
    torso(t, 'skin', skin, 0.99); sleeve(t, 'skin', skin, 1, 'wrist'); hands(t, skin); legs(t, 'skin', skin, 1); feet(t, 'skin', skin); wrapper(t, '#ece2ca', 1.1, 0.1, 1.13, (_a, q) => (q > 0.95 ? '#c2301c' : null)); wrapper(t, '#a82418', 1.1, 0.52, 1.17, bands([GOLD, GOLD], 2));
    torso(t, 'coral', CORAL, 1.07, {}, 0.94); sleeve(t, 'coral', CORAL, 1.12, 'elbow'); collar(t, true, 10); strands(t, 8); bangles(t, GOLD, 4); t.rigid('metal', face(40), '#ead9b0', B.hips, at(0.17, 0.96, 0.075, 0, 0.5, 0, 0.62));
    t.loft('coral', [{ p: [0, 1.875, -0.045], rx: 0.004, rz: 0.004, w: { [B.head]: 1 } }, { p: [0, 1.86, -0.045], rx: 0.06, rz: 0.07, w: { [B.head]: 1 } }, { p: [0, 1.8, -0.04], rx: 0.1, rz: 0.118, w: { [B.head]: 1 } }, { p: [0, 1.745, -0.035], rx: 0.105, rz: 0.124, w: { [B.head]: 1 } }], CORAL, { seg: 28 }); t.rigid('coral', new THREE.SphereGeometry(0.022, 10, 8), '#8e2414', B.head, at(0, 1.89, -0.045)); for (const s of [1, -1]) { t.rigid('coral', new THREE.CapsuleGeometry(0.006, 0.17, 4, 8), CORAL, B.head, at(s * 0.105, 1.86, -0.01, 0, 0, -s * 0.18)); for (let k = 0; k < 3; k++) t.rigid('coral', new THREE.CapsuleGeometry(0.0065, 0.14, 4, 8), CORAL, B.head, at(s * 0.1, 1.68, -0.005 - k * 0.022)); }
    // Ukhurhe, the rattle staff
    t.rigid('hide', new THREE.CylinderGeometry(0.014, 0.018, 1.5, 10, 30), '#5a2e16', B.hR, at(-0.445, 0.84, 0.0)); for (let k = 0; k < 14; k++) t.rigid('hide', new THREE.TorusGeometry(0.018, 0.005, 6, 12), '#7a4420', B.hR, at(-0.445, 0.92 + k * 0.045, 0, Math.PI / 2)); t.rigid('metal', new THREE.SphereGeometry(0.035, 12, 10), GOLD, B.hR, at(-0.445, 1.6, 0, 0, 0, 0, [1, 1.4, 1])); } },
  chief: { head: 'chief', skin: '#6f432c', scale: [0.92, 0.97], make(t, skin) { torso(t, 'skin', skin, 1); sleeve(t, 'skin', skin, 1, 'wrist'); hands(t, skin); legs(t, 'skin', skin, 1); feet(t, 'skin', skin); wrapper(t, '#e2d2ac', 1.12, 0.2, 1.1, bands(['#8e2416', '#1f3f8e'], 3)); t.loft('cloth', [{ p: [0, 1.12, Y], rx: 0.215, rz: 0.158, w: { [B.s1]: 1 } }, { p: [0, 1.07, Y], rx: 0.224, rz: 0.166, w: { [B.s1]: 1 } }, { p: [0, 1.02, Y], rx: 0.215, rz: 0.16, w: { [B.hips]: 1 } }], '#8e2416', { seg: 28 }); collar(t, false); strands(t, 2); bangles(t, CORAL, 2, 'coral'); } },
  sailor: { head: 'sailor', skin: '#a8745a', scale: [0.93, 0.97], make(t, skin) { torso(t, 'cloth', '#5a1c1a', 1.05); wrapper(t, '#5a1c1a', 1, 0.78, 1.02, bands([GOLD, GOLD], 1)); sleeve(t, 'cloth', '#5a1c1a', 1.35, 'elbow', { fold: (a) => 1 + 0.05 * Math.sin(a * 7), tint: (a) => (Math.sin(a * 7) > 0.55 ? GOLD : null) }); sleeve(t, 'cloth', '#d8c8a8', 1.02, 'wrist'); legs(t, 'cloth', '#2a2230', 1.02); feet(t, 'hide', '#3a2216', 1.05, 0.44); hands(t, skin); t.loft('cloth', [{ p: [0, 1.6, -0.045], rx: 0.105, rz: 0.108, w: { [B.neck]: 1 } }, { p: [0, 1.565, -0.05], rx: 0.115, rz: 0.118, w: { [B.neck]: 1 } }, { p: [0, 1.53, -0.055], rx: 0.085, rz: 0.088, w: { [B.neck]: 1 } }], '#ece4d4', { seg: 60, fold: (a) => 1 + 0.07 * Math.sin(a * 15) }); t.loft('hide', [{ p: [0, 1.07, Y], rx: 0.205, rz: 0.15, w: { [B.s1]: 1 } }, { p: [0, 1.03, Y], rx: 0.208, rz: 0.153, w: { [B.s1]: 1 } }], '#3a2216', { sub: 1 }); t.rigid('metal', new THREE.TorusGeometry(0.13, 0.007, 6, 40), GOLD, B.s3, at(0, 1.42, 0.04, -0.35)); t.loft('cloth', [{ p: [0, 1.88, -0.06], rx: 0.004, rz: 0.004, w: { [B.head]: 1 } }, { p: [0, 1.87, -0.06], rx: 0.1, rz: 0.11, w: { [B.head]: 1 } }, { p: [0, 1.81, -0.05], rx: 0.135, rz: 0.145, w: { [B.head]: 1 } }, { p: [0, 1.775, -0.04], rx: 0.106, rz: 0.125, w: { [B.head]: 1 } }, { p: [0, 1.755, -0.04], rx: 0.106, rz: 0.124, w: { [B.head]: 1 } }], '#1c1a2a', { seg: 26 }); } },
  envoy: { head: 'envoy', skin: '#bf8a6e', scale: [0.93, 0.98], make: uniform('#1a2440', '#d8c8a0', '#e8dcc0', true) }, officer: { head: 'grey', skin: '#b98f76', scale: [0.94, 0.98], make: uniform('#1a2440', '#1a2030', '#e8dcc0', true) },
  soldierA: { ...soldier('soldierA', '#c38e6a'), scale: [0.93, 0.97] }, soldierB: { ...soldier('soldierB', '#ce9e81'), scale: [0.93, 0.98] },
  folk: { head: 'chief', skin: '#6a3e28', scale: [0.9, 0.96], make(t, skin) { torso(t, 'skin', skin, 1); sleeve(t, 'skin', skin, 1, 'wrist'); hands(t, skin); legs(t, 'skin', skin, 1); feet(t, 'skin', skin); wrapper(t, '#1f3f8e', 1.18, 0.16, 1.08, bands(['#e0a83a', '#e8d8b0'], 2)); } },
  marketer: { head: 'chief', skin: '#73462e', scale: [0.91, 0.97], make(t, skin) { torso(t, 'skin', skin, 1); sleeve(t, 'skin', skin, 1, 'wrist'); hands(t, skin); legs(t, 'skin', skin, 1); feet(t, 'skin', skin); wrapper(t, '#8e2416', 1.1, 0.18, 1.08, bands(['#e8d8b0', '#1f3f8e'], 3)); collar(t, false); bangles(t, CORAL, 2, 'coral'); } },
  buyer: { head: 'emotan', skin: '#5c3421', scale: [0.84, 0.93], make(t, skin) { torso(t, 'skin', skin, 0.98); sleeve(t, 'skin', skin, 0.93, 'wrist'); hands(t, skin); legs(t, 'skin', skin, 0.95); feet(t, 'skin', skin, 0.94); wrapper(t, '#c8321e', 1.34, 0.16, 1.04, bands(['#e8d8b0', '#e0a83a'], 3)); strands(t, 2); bangles(t, GOLD, 2); t.loft('cloth', [{ p: [0, 1.9, -0.08], rx: 0.01, rz: 0.01, w: { [B.head]: 1 } }, { p: [0, 1.84, -0.07], rx: 0.12, rz: 0.12, w: { [B.head]: 1 } }, { p: [0, 1.76, -0.04], rx: 0.1, rz: 0.11, w: { [B.head]: 1 } }], '#1f3f8e', { seg: 22 }); } },
  porter: { head: 'chief', skin: '#633820', scale: [0.92, 0.97], make(t, skin) { torso(t, 'skin', skin, 1.02); sleeve(t, 'skin', skin, 1, 'shoulder'); hands(t, skin); legs(t, 'skin', skin, 1); feet(t, 'skin', skin); wrapper(t, '#c4a46a', 1.02, 0.2, 1.05, bands(['#8e3a1c', '#e8d8b0'], 2)); } },
  elderfolk: { head: 'chief', skin: '#5a3424', scale: [0.9, 0.95], make(t, skin) { torso(t, 'skin', skin, 0.98); sleeve(t, 'skin', skin, 0.98, 'wrist'); hands(t, skin); legs(t, 'skin', skin, 0.98); feet(t, 'skin', skin); wrapper(t, '#e8dcc0', 1.12, 0.14, 1.1, bands(['#8e2416', '#c4a46a'], 2)); collar(t, false); strands(t, 2); } },
  smithy: { head: 'chief', skin: '#6e4028', scale: [0.93, 0.97], make(t, skin) { torso(t, 'skin', skin, 1.04); sleeve(t, 'skin', skin, 1.02, 'elbow'); hands(t, skin); legs(t, 'skin', skin, 1); feet(t, 'skin', skin); wrapper(t, '#3a2418', 1.06, 0.22, 1.06, bands(['#8e5628', '#c4a46a'], 2)); } },
  drummer: { head: 'chief', skin: '#6a3c26', scale: [0.91, 0.96], make(t, skin) { torso(t, 'skin', skin, 1); sleeve(t, 'skin', skin, 1, 'wrist'); hands(t, skin); legs(t, 'skin', skin, 1); feet(t, 'skin', skin); wrapper(t, '#e8d8b0', 1.08, 0.18, 1.06, bands(['#c8321e', '#1f3f8e'], 2)); bangles(t, CORAL, 1, 'coral'); } },
  'delegate-elder': { head: 'elder', skin: '#ae755a', scale: [0.95, 0.96], make: frock }, 'delegate-envoy': { head: 'envoy', skin: '#bf8a6e', scale: [0.93, 0.98], make: frock }, 'delegate-grey': { head: 'grey', skin: '#b98f76', scale: [0.96, 0.95], make: frock }, 'delegate-soldierA': { head: 'soldierA', skin: '#c38e6a', scale: [0.92, 0.97], make: frock },
};

/** Builds and caches everything a figure needs; `body` hands out animated copies. */
export class Wardrobe {
  private cut = new Map<string, THREE.BufferGeometry>(); private mats: THREE.Material[]; private skin: (m: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial; private tints = new Map<string, THREE.Material>(); readonly bones: string[]; readonly gold: THREE.MeshStandardMaterial; readonly bronze: THREE.MeshStandardMaterial; readonly bind = new Map<string, THREE.Matrix4>();
  constructor(readonly a: StoryAssets) {
    const sk = this.find(a.warrior.scene, 'Warrior').skeleton; this.bones = sk.bones.map((b) => b.userData.name ?? b.name); sk.bones.forEach((_, i) => this.bind.set(this.bones[i], sk.boneInverses[i]));
    // The warrior's face is painted very red; bring skin (only) back to a deep brown.
    const body = this.find(a.warrior.scene, 'Warrior'), box = (body.geometry.computeBoundingBox(), body.geometry.boundingBox!), neck = box.min.y + (box.max.y - box.min.y) * 0.815;
    this.skin = (m) => { m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vHead;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvHead = step(${neck.toFixed(4)}, position.y);`); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHead;').replace('#include <map_fragment>', `#include <map_fragment>
        { vec3 c = diffuseColor.rgb; float l = dot(c, vec3(0.4, 0.5, 0.1)); diffuseColor.rgb = mix(c, l * vec3(1.05, 0.53, 0.3), vHead * smoothstep(1.5, 2.6, c.r / (c.g + 0.004)) * 0.85); }`); }; m.customProgramCacheKey = () => 'warrior-skin'; return m; };
    this.skin(body.material as THREE.MeshStandardMaterial); woundable(body.material as THREE.Material); for (const h of a.heads.values()) (Array.isArray(h.material) ? h.material : [h.material]).forEach(woundable);
    const rep = (t: THREE.Texture, r: number) => { const c = t.clone(); c.repeat.set(r, r); return c; }, two = { vertexColors: true, side: THREE.DoubleSide } as const;
    this.mats = [new THREE.MeshStandardMaterial({ ...two, roughness: 0.92, normalMap: rep(a.hide, 5), normalScale: new THREE.Vector2(0.45, 0.45) }), new THREE.MeshStandardMaterial({ ...two, roughness: 0.42, normalMap: rep(a.beads, 9), normalScale: new THREE.Vector2(1.8, 1.8), aoMap: rep(a.beadsArm, 9) }), new THREE.MeshStandardMaterial({ ...two, roughness: 0.55 }), new THREE.MeshStandardMaterial({ ...two, roughness: 0.32, metalness: 0.85 }), new THREE.MeshStandardMaterial({ ...two, roughness: 0.55, normalMap: rep(a.hide, 3) })]; this.mats.forEach(woundable);
    this.gold = new THREE.MeshStandardMaterial({ color: '#e0a63a', metalness: 0.95, roughness: 0.27, side: THREE.DoubleSide, envMapIntensity: 1.6 }); this.bronze = new THREE.MeshStandardMaterial({ color: '#8e5628', metalness: 0.9, roughness: 0.38, side: THREE.DoubleSide, envMapIntensity: 1.4 }); lit(this.gold); lit(this.bronze);
  }
  find(root: THREE.Object3D, name: string) { let m: THREE.SkinnedMesh | undefined; root.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh && (o.userData.name ?? o.name) === name) m = o as THREE.SkinnedMesh; }); if (!m) throw new Error(`warrior.glb has no ${name}`); return m; }
  outfit(look: string) { return OUTFITS[look]; }
  costume(look: string) { let g = this.cut.get(look); if (!g) { const t = new Tailor(this.bones); OUTFITS[look].make(t, OUTFITS[look].skin); this.cut.set(look, (g = t.build())); } return { geometry: g, materials: this.mats }; }
  trim() { let g = this.cut.get('trim'); if (!g) { const t = new Tailor(this.bones); for (let i = 0; i < 5; i++) t.rigid('coral', new THREE.TorusGeometry(0.135 - i * 0.008, 0.0125, 8, 36), CORAL, B.neck, at(0, 1.51 + i * 0.02, -0.06, Math.PI / 2 - 0.12)); for (let i = 0; i < 4; i++) { const h = new THREE.TorusGeometry(0.17 + i * 0.03, 0.0105, 7, 40, Math.PI); t.rigid('coral', h, i % 2 ? '#e8862a' : CORAL, B.s3, at(0, 1.5, 0.045 + i * 0.006, 0.22, 0, Math.PI, [1, 1.05, 1])); } for (const s of [1, -1]) for (let i = 0; i < 4; i++) t.rigid('coral', new THREE.TorusGeometry(0.075, 0.0105, 7, 24), CORAL, s > 0 ? B.fL : B.fR, at(s * (0.411 - i * 0.003), 0.985 + i * 0.022, -0.035, Math.PI / 2 - 0.2)); this.cut.set('trim', (g = t.build())); } return { geometry: g, materials: this.mats }; }
  tint(src: THREE.MeshStandardMaterial, color: string) { const k = color; let m = this.tints.get(k); if (!m) { const c = woundable(this.skin(src.clone())); c.color.set(color); this.tints.set(k, (m = c)); } return m; }
}

type Clip = 'Idle' | 'Walk' | 'Run' | 'Sword_Idle' | 'Sword_Attack' | 'Rifle_Idle' | 'Rifle_Walk' | 'Rifle_Fire';

/** The moment in the firing clip when the rifle is at the shoulder and level, for every bone above the hips. */
type Pose = { bone: string; prop: string; v: number[] }[];
let shoulder: Pose | undefined;
function shouldered(clips: THREE.AnimationClip[]): Pose {
  if (shoulder) return shoulder; const c = clips.find((q) => q.name === 'Rifle_Fire'); if (!c) return [];
  return (shoulder = c.tracks.flatMap((t) => { const { nodeName, propertyName } = THREE.PropertyBinding.parseTrackName(t.name); if (/hips|thigh|shin|foot|toe|pelvis|root/i.test(nodeName) || propertyName === 'scale') return [];
    const f = (t as unknown as { createInterpolant(r?: unknown): { evaluate(t: number): ArrayLike<number> } }).createInterpolant(); return [{ bone: nodeName, prop: propertyName, v: Array.from(f.evaluate(c.duration * 0.35)) }]; }));
}

const AX = new THREE.Vector3(), V = new THREE.Vector3(), Q0 = new THREE.Quaternion(), E0 = new THREE.Euler();
/** One animated person: follows an Actor from the simulation. */
/** Dress a material and keep what it already knows about light and wounds. */
const redone = (src: THREE.Material, dress: (m: THREE.Material) => THREE.Material) => sameSkin(src, sameLight(src, dress(src)));

export class Body {
  /** The cosmetics this body was made with; empty for everyone who wears none. */
  readonly dress: string; private banner?: THREE.Mesh;
  readonly root = new THREE.Group(); private mixer: THREE.AnimationMixer; private acts = new Map<string, THREE.AnimationAction>(); private now = ''; private gear: Partial<Record<Weapon | 'bow' | 'arrow', THREE.Object3D>> = {}; private tip = 0; private yaw: number; private mask?: THREE.Mesh; private kind = 'none'; private figure: THREE.Object3D; private ghost?: THREE.MeshStandardMaterial;
  constructor(readonly w: Wardrobe, readonly a: Actor) {
    const f = (this.figure = clone(w.a.warrior.scene)), main = w.find(f, 'Warrior'); this.root.add(f); this.yaw = a.yaw; 
    const o = w.outfit(a.look), bow = w.find(f, 'Bow'), arrow = w.find(f, 'Arrow');
    this.gear = { ada: w.find(f, 'Ada'), bow, arrow }; w.find(f, 'Rifle').removeFromParent();
    bow.visible = arrow.visible = false;
    if (o) {
      const c = w.costume(a.look), m = new THREE.SkinnedMesh(c.geometry, c.materials); m.name = 'costume'; main.parent!.add(m); m.position.copy(main.position); m.quaternion.copy(main.quaternion); m.scale.copy(main.scale); m.bind(main.skeleton, main.bindMatrix); main.removeFromParent();
      const head = new THREE.Mesh(w.a.heads.get(o.head)!.geometry, w.a.heads.get(o.head)!.material); this.pin(head, B.head, m.skeleton); f.scale.set(o.scale?.[0] ?? 1, o.scale?.[1] ?? 1, o.scale?.[0] ?? 1);
    } else {
      const mat = main.material as THREE.MeshStandardMaterial; main.userData.shared = true;
      if (a.look === 'rival') main.material = w.tint(mat, '#c08a62'); else if (a.look === 'champion') { main.material = w.tint(mat, '#e0a070'); f.scale.setScalar(1.1); } else if (a.look === 'ologbosere') main.material = w.tint(mat, '#e6d6c4'); else if (a.look === 'warrior') { main.material = w.tint(mat, ['#d2cac4', '#b9b4b8', '#dcc4a8', '#c4b0a0', '#a8a4a0'][a.id % 5]); f.scale.set(0.96 + drift(a.id * 3.3) * 0.07, 0.95 + drift(a.id * 5.7) * 0.09, 0.96 + drift(a.id * 3.3) * 0.07); }
      if (['oba-war', 'ologbosere', 'asoro', 'champion'].includes(a.look)) { const t = w.trim(), m = new THREE.SkinnedMesh(t.geometry, t.materials); main.parent!.add(m); m.bind(main.skeleton, main.bindMatrix); }
    }
    const hero = a.kind === 'hero', look = currentLook(); this.dress = hero || a.kind === 'ally' ? cosmeticKey() : '';
    if (!o) { if (hero) main.material = redone(main.material as THREE.Material, (m) => painted(finish(m, look.armor, look.metal), look.paint, main.geometry.boundingBox ?? (main.geometry.computeBoundingBox(), main.geometry.boundingBox!))); else if (a.kind === 'ally') main.material = redone(main.material as THREE.Material, (m) => finish(m, look.allies, 0.7)); }
    if (hero) { const ada = this.gear.ada as THREE.Mesh; ada.material = redone(ada.material as THREE.Material, (m) => finish(m, look.ada, 0.85)); if (look.banner && !o) this.pin((this.banner = bannerCloth(look.banner)), B.s3, main.skeleton); }
    const e = new THREE.Group(), blade = w.a.eben.clone(); blade.traverse((q) => { q.userData.shared = true; const m = q as THREE.Mesh; if (hero && m.isMesh) m.material = redone(m.material as THREE.Material, (k) => finish(k, look.eben, 0.7, true)); }); blade.scale.setScalar(0.92); blade.position.set(-0.43, 0.84, 0.06); blade.rotation.set(Math.PI / 2 + 0.05, 0, 0); blade.position.z -= 0.24; e.add(blade); this.pin(e, B.hR, main.skeleton); this.gear.eben = e;
    for (const k of ['assault', 'rifle'] as const) this.pin(this.gear[k] = gun(w.a.guns, k), 'rifle.R', main.skeleton);
    if (a.look === 'porter') { const pot = new THREE.Mesh(lathe([[0.02, 0], [0.12, 0.02], [0.16, 0.12], [0.13, 0.22], [0.07, 0.28], [0.08, 0.32], [0.02, 0.32]], 12), new THREE.MeshStandardMaterial({ color: '#8a3c1c', roughness: 0.72 })); pot.castShadow = true; pot.position.set(0, 1.68, 0.01); this.pin(pot, B.head, main.skeleton); }
    if (a.look === 'drummer') { const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.28, 12), new THREE.MeshStandardMaterial({ color: '#6a3a1c', roughness: 0.7 })); drum.rotation.z = Math.PI / 2; drum.position.set(0.28, 0.95, 0.16); this.pin(drum, B.hips, main.skeleton); }
    if (a.look === 'smithy') { const tool = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.34, 7), new THREE.MeshStandardMaterial({ color: '#8e5628', metalness: 0.7, roughness: 0.4 })); tool.position.set(-0.44, 0.78, 0.02); this.pin(tool, B.hR, main.skeleton); }
    if (['folk', 'buyer', 'porter', 'elderfolk', 'smithy', 'drummer', 'marketer'].includes(a.look)) { const k = 0.94 + (a.id % 5) * 0.018; f.scale.x *= k; f.scale.z *= k; f.scale.y *= 0.98 + (a.id % 3) * 0.015; }
    this.head = main.skeleton.bones[w.bones.indexOf(B.head)]; this.hurts = new Wounds(f, main.skeleton, w.bones);
    if (o) for (const [n, side] of [[B.uL, 1], [B.uR, -1]] as const) this.arms.push([main.skeleton.bones[w.bones.indexOf(n)], side]);
    this.mixer = new THREE.AnimationMixer(f); for (const c of w.a.warrior.animations) { const q = this.mixer.clipAction(c); this.acts.set(c.name, q); }
    f.traverse((q) => { q.castShadow = q.receiveShadow = true; q.frustumCulled = false; });
    for (const q of shouldered(w.a.warrior.animations)) { const b = f.getObjectByName(q.bone); if (b) this.stance.push([b, q.prop === 'position' ? new THREE.Vector3(...q.v) : new THREE.Quaternion(...q.v)]); }
    litAll(f); f.traverse((q) => { const m = q as THREE.Mesh; if (m.isMesh) this.detail.push([m, m.geometry, a.kind === 'hero' ? m.geometry : lighter(m.geometry)]); }); this.play('Idle', 1, 0); this.mixer.setTime((a.id * 0.77) % 2);
  }
  /** Fix something modelled in body space to a bone. */
  private pin(o: THREE.Object3D, bone: string, sk: THREE.Skeleton) { const i = this.w.bones.indexOf(bone), g = new THREE.Group(); g.matrixAutoUpdate = false; g.matrix.copy(sk.boneInverses[i]); g.add(o); sk.bones[i].add(g); return g; }
  wear(kind: 'none' | 'warrior' | 'idia') {
    if (kind === this.kind) return; this.kind = kind; this.mask?.parent?.removeFromParent(); this.mask = undefined; if (kind === 'none') return;
    this.mask = new THREE.Mesh(kind === 'idia' ? this.w.a.idia : this.w.a.war, kind === 'idia' ? this.w.gold : this.w.bronze); this.mask.position.set(0, 1.695, 0.03); this.mask.scale.set(1.12, 1.08, 1.12); this.mask.castShadow = true; let sk: THREE.Skeleton | undefined; this.figure.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) sk = (o as THREE.SkinnedMesh).skeleton; }); this.pin(this.mask, B.head, sk!);
  }
  private play(n: Clip, speed: number, fade = 0.2, once = false) {
    const q = this.acts.get(n); if (!q) return; q.timeScale = speed;
    if (this.now === n) return; const old = this.acts.get(this.now); this.now = n; q.reset(); q.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); q.clampWhenFinished = once; q.setEffectiveWeight(1).play(); if (old) q.crossFadeFrom(old, fade, false); else q.fadeIn(0);
  }
  private hurts: Wounds; private jolt = new THREE.Vector2(); private pooled = false;
  /** A blow lands: mark the body, rock it back, and say where the blood starts. */
  strike(s: Strike) { const k = Math.min(0.34, 0.1 + s.power * 0.0035) / (this.a.kind === 'champion' ? 2.5 : 1), y = -(this.yaw + Math.PI), c = Math.cos(y), n = Math.sin(y); this.jolt.set((s.dir.x * c + s.dir.z * n) * k, (-s.dir.x * n + s.dir.z * c) * k); return this.hurts.strike(s); }
  bloody() { this.hurts.bloody(this.gear[this.a.weapon]); }
  /** Once, when a wounded body has come to rest: where its blood gathers. */
  rest(): THREE.Vector3 | null { if (this.pooled || this.a.act !== 'dead' || this.tip < 0.93 || !this.hurts.any) return null; this.pooled = true; return this.figure.localToWorld(new THREE.Vector3(0, 1.15, 0)); }
  /** The end of the barrel, in the world. */
  muzzle(out: THREE.Vector3) { const k = this.a.weapon, g = this.gear[k]; if ((k === 'assault' || k === 'rifle') && g) { g.updateWorldMatrix(true, false); return g.localToWorld(barrel(k, out)); } const s = Math.sin(this.a.yaw), c = Math.cos(this.a.yaw); return out.set(this.a.x - s * 1.25 + c * 0.2, 1.5, this.a.z - c * 1.25 - s * 0.2); }
  private detail: [THREE.Mesh, THREE.BufferGeometry, THREE.BufferGeometry][] = []; private far = false; private shaded = true;
  /** Beyond a dozen metres a lighter body is drawn, and beyond the reach of the live shadows none is cast. */
  distance(d: number) {
    const far = d > (this.far ? 10 : 12), shaded = d < 17;
    if (far !== this.far) { this.far = far; for (const [m, hi, lo] of this.detail) m.geometry = far ? lo : hi; }
    if (shaded !== this.shaded) { this.shaded = shaded; for (const [m] of this.detail) m.castShadow = shaded; }
  }
  /** Set for the hero, whose aim is not an act of its own. */
  aiming = false; private stance: [THREE.Object3D, THREE.Vector3 | THREE.Quaternion][] = []; private raised = 0; private hold = 0;
  /** Bring the rifle to the shoulder over whatever the legs are doing, and keep it there for a moment after a shot. */
  private raise(dt: number) {
    const a = this.a, gun = a.weapon === 'rifle' || a.weapon === 'assault'; this.hold = a.act === 'fire' ? 0.6 : Math.max(0, this.hold - dt);
    const want = gun && a.act !== 'dead' && a.act !== 'dodge' && (this.aiming || a.act === 'aim' || this.hold > 0) ? 1 : 0; this.raised += (want - this.raised) * Math.min(1, dt * (a.act === 'fire' ? 40 : want ? 14 : 7)); if (this.raised < 0.01) return;
    const seen = new Set<THREE.Object3D>(); for (const [b, v] of this.stance) { if (!seen.has(b)) { seen.add(b); this.moved.push([b, b.position.clone(), b.quaternion.clone()]); } if (v instanceof THREE.Quaternion) b.quaternion.slerp(v, this.raised); else b.position.lerp(v, this.raised); }
  }
  private age = 0; private head?: THREE.Object3D;
  /** Breathing drifts in pace and heads wander, so a still crowd never moves in step. */
  private live(dt: number, still: boolean) {
    this.age += dt; const n = this.a.id * 31.7; if (still) { const q = this.acts.get(this.now); if (q) q.timeScale = 0.72 + 0.5 * drift(this.age * 0.23 + n); }
    if (this.head && still && this.a.kind !== 'hero') this.moved.push([this.head, this.head.position.clone(), this.head.quaternion.clone()]), this.head.quaternion.multiply(Q0.setFromEuler(E0.set((drift(this.age * 0.31 + n + 50) - 0.5) * 0.16, (drift(this.age * 0.27 + n) - 0.5) * 0.7, 0)));
  }
  private arms: [THREE.Object3D, number][] = []; private moved: [THREE.Object3D, THREE.Vector3, THREE.Quaternion][] = [];
  /** A small lift of the right arm, timed by the simulation, so greetings and drumming are not a frozen pose. */
  private gesture(g: number) {
    const arm = this.arms[1] ?? this.arms[0]; if (!arm) return;
    const [b, side] = arm; this.root.updateWorldMatrix(true, false); AX.set(0, 0, 1).applyQuaternion(this.root.getWorldQuaternion(Q0));
    b.parent!.updateWorldMatrix(true, false); V.copy(AX).applyQuaternion(b.parent!.getWorldQuaternion(Q0).invert());
    b.quaternion.premultiply(Q0.setFromAxisAngle(V, side * (0.35 + 0.45 * g)));
  }
  /** The skeleton was made for heavy armour; people in cloth let their arms hang closer. */
  private relax(by: number) {
    this.root.updateWorldMatrix(true, false); AX.set(0, 0, 1).applyQuaternion(this.root.getWorldQuaternion(Q0));
    for (const [b, side] of this.arms) { this.moved.push([b, b.position.clone(), b.quaternion.clone()]); b.parent!.updateWorldMatrix(true, false); V.copy(AX).applyQuaternion(b.parent!.getWorldQuaternion(Q0).invert()); b.quaternion.premultiply(Q0.setFromAxisAngle(V, -side * by)); V.set(-side * 0.055, -0.012, 0).applyQuaternion(this.root.getWorldQuaternion(Q0)).applyQuaternion(b.parent!.getWorldQuaternion(Q0).invert()); b.position.add(V); }
  }
  update(dt: number, vanish = 0) {
    for (const [b, p, q] of this.moved) { b.position.copy(p); b.quaternion.copy(q); } this.moved.length = 0;
    const a = this.a, v = Math.hypot(a.vx, a.vz), to = a.face ?? a.yaw, turn = Math.atan2(Math.sin(to - this.yaw), Math.cos(to - this.yaw)); this.yaw += turn * Math.min(1, dt * 14);
    const along = (-Math.sin(a.yaw) * a.vx - Math.cos(a.yaw) * a.vz) < -0.3 ? -1 : 1;
    if (a.act === 'swing' || a.act === 'wind') { const total = a.kind === 'hero' ? (a.strike === 'heavy' ? HEAVY.dur : a.strike === 'counter' ? COUNTER.dur : COMBO[Math.max(0, a.combo)]?.dur ?? SWING) : a.act === 'wind' ? (a.kind === 'ally' ? 0.22 : a.kind === 'champion' ? 0.72 : 0.46) : a.kind === 'ally' ? 0.68 : 0.74; if (this.now !== 'Sword_Attack' || a.t < dt * 1.5) { this.now = this.now === 'Sword_Attack' ? '' : this.now; this.play('Sword_Attack', (a.act === 'wind' ? 0.55 : 1.5) / total, 0.08, true); } }
    else if (a.act === 'dodge') this.play('Run', 1.45, 0.08);
    else if (a.weapon === 'rifle' || a.weapon === 'assault') { if (v > 3.2) this.play('Run', v / 5, 0.16); else if (v > 0.35) this.play('Rifle_Walk', (along * Math.max(0.6, v)) / 1.7, 0.16); else this.play('Rifle_Idle', 1, 0.18); }
    else if (v > 2.6) this.play('Run', along * Math.max(0.8, v / 5.4), 0.16); else if (v > 0.28) this.play('Walk', (along * Math.max(0.6, v)) / 1.55, 0.16); else this.play(a.weapon === 'none' || a.weapon === 'eben' || a.kind === 'npc' ? 'Idle' : 'Sword_Idle', 1, 0.2);
    for (const [k, o] of Object.entries(this.gear)) if (o) o.visible = k === 'bow' || k === 'arrow' ? false : k === a.weapon;
    if (this.gear.assault) this.gear.assault.rotation.x = a.weapon === 'assault' && a.act === 'fire' ? -0.05 * Math.max(0, 1 - a.t * 14) : 0;
    this.tip += ((a.act === 'dead' ? 1 : 0) - this.tip) * Math.min(1, dt * (a.act === 'dead' ? 3.4 : 12)); if (a.act !== 'dead') this.mixer.update(dt); else if (this.tip < 0.6) this.mixer.update(dt * 0.4);
    this.raise(dt);
    const k = this.tip * this.tip * (3 - 2 * this.tip), side = a.id % 2 ? 1 : -1;
    const lean = a.act === 'dodge' ? 0.28 : a.act === 'wind' ? -0.12 - a.tell * 0.1 : a.act === 'swing' && a.strike === 'cross' ? 0.16 : a.act === 'swing' && (a.strike === 'cleave' || a.strike === 'heavy') ? -0.18 : a.act === 'hit' ? Math.sin(Math.min(1, a.t * 5) * Math.PI) * 0.16 * side : 0;
    this.root.position.set(a.x, 0.12 * k, a.z); this.root.rotation.set(0, this.yaw + Math.PI, 0); this.figure.rotation.set(-side * k * 1.5, a.act === 'swing' && a.strike === 'cross' ? 0.22 : a.act === 'swing' && a.strike === 'slash' ? -0.12 : 0, lean); if (a.act === 'dead' && a.t > 7 && a.kind !== 'hero') this.root.position.y = 0.12 - (a.t - 7) * 0.25;
    this.jolt.multiplyScalar(Math.exp(-7 * dt)); this.figure.rotation.x += this.jolt.y; this.figure.rotation.z -= this.jolt.x; if (this.hurts.any && a.hp >= a.max) this.hurts.heal(); if (a.act !== 'dead') this.pooled = false; this.hurts.update(dt);
    this.live(dt, a.act === 'idle' && v < 0.3);
    if (a.act !== 'dead' && (a.weapon === 'none' || a.weapon === 'eben')) this.relax(a.look === 'emotan' || a.look === 'idia' || a.look === 'buyer' ? 0.2 : 0.13);
    if (a.act !== 'dead' && (a.gesture ?? 0) > 0.08) this.gesture(a.gesture);
    this.shade(vanish);
  }
  private veil = -1;
  /** While vanished the hero is only a glassy outline. */
  private shade(v: number) {
    if (v === this.veil) return; this.veil = v; this.figure.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; if (v > 0) { m.userData.solid ??= m.material; this.ghost ??= new THREE.MeshStandardMaterial({ color: '#c8783a', emissive: '#3a1c60', emissiveIntensity: 0.7, transparent: true, opacity: 0.24, roughness: 0.2, metalness: 0.4, depthWrite: false }); m.material = this.ghost; m.castShadow = false; } else if (m.userData.solid) { m.material = m.userData.solid; m.castShadow = true; } });
  }
  dispose() { this.hurts.dispose(); dropBanner(this.banner); this.mixer.stopAllAction(); this.root.removeFromParent(); this.figure.traverse((o) => { const s = (o as THREE.SkinnedMesh).skeleton; s?.dispose(); }); }
}
