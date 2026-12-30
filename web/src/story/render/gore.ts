import * as THREE from 'three';
import { lit } from './bake';

/** Wounds are painted by the character's own shader, in bind space, so they stay on the body while it moves and falls. */
const MAX = 6;
interface Marks { wdA: { value: THREE.Vector4[] }; wdB: { value: THREE.Vector4[] }; wdC: { value: THREE.Vector4[] }; wdN: { value: number }; wdT: { value: number } }
const time = { value: 0 }, list = () => Array.from({ length: MAX }, () => new THREE.Vector4());
const marks = (): Marks => ({ wdA: { value: list() }, wdB: { value: list() }, wdC: { value: list() }, wdN: { value: 0 }, wdT: time });
const NONE = marks(), own = new WeakMap<THREE.Material, Marks>(), able = new WeakSet<THREE.Material>();
export const goreClock = (dt: number) => { time.value += dt; };

const HEAD = /* glsl */ `
varying vec3 vWd; uniform vec4 wdA[${MAX}], wdB[${MAX}], wdC[${MAX}]; uniform int wdN; uniform float wdT;
`;
const PAINT = /* glsl */ `
if (wdN > 0) {
  float wet = 0.0, hole = 0.0;
  for (int i = 0; i < ${MAX}; i++) {
    if (i >= wdN) break;
    vec3 q = vWd - wdA[i].xyz, d = wdB[i].xyz, c = wdC[i].xyz; float into = dot(q, d); if (into > 0.03 || into < -0.42) continue; // only the side that was struck
    float r = wdA[i].w, s = wdC[i].w, age = wdT - wdB[i].w, l = dot(c, c); q -= d * into; vec3 run = q;
    if (l > 0.0) q -= c * clamp(dot(q, c) / l, -1.0, 1.0);
    float rag = 1.0 + 0.3 * sin(vWd.x * 95.0 + s) * sin(vWd.y * 74.0 + s * 2.0) + 0.16 * sin(vWd.y * 190.0 + vWd.z * 160.0 + s), m = length(q) * rag, soak = r * (2.9 + 1.9 * min(1.0, age * 0.8));
    wet = max(wet, 0.94 * smoothstep(soak, soak * 0.55, m)); hole = max(hole, smoothstep(r, r * 0.55, m));
    float len = r * 11.0 * (1.0 - exp(-age * 0.7)); // blood runs down from it
    for (int k = 0; k < 2; k++) { float o = (float(k) - 0.5) * r * 2.2, w = r * (0.8 - 0.25 * float(k)), y = -run.y / max(len * (1.0 - 0.35 * float(k)), 0.001); if (y > 0.0 && y < 1.0) wet = max(wet, 0.9 * smoothstep(w, w * 0.45, abs(length(run.xz) * sign(run.x + run.z) - o + 0.3 * r * sin(vWd.y * 46.0 + s + float(k))) / (1.0 - 0.55 * y))); }
  }
  diffuseColor.rgb = mix(mix(diffuseColor.rgb, vec3(0.36, 0.008, 0.008), wet), vec3(0.025, 0.0, 0.0), hole);
  roughnessFactor = mix(roughnessFactor, 0.2, wet); metalnessFactor *= 1.0 - wet;
}
`;
/** Teach a character material to show wounds. Call before `lit`. */
export function woundable<T extends THREE.Material>(m: T): T {
  if (able.has(m)) return m; able.add(m);
  const before = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = function (s, r) {
    before.call(this, s, r); Object.assign(s.uniforms, own.get(this) ?? NONE);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWd;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWd = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}`).replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${PAINT}`);
  };
  m.customProgramCacheKey = function () { return `wound|${key.call({ onBeforeCompile: before } as THREE.Material)}`; }; return m;
}
/** For a copy that kept the shader of `src`: it can show wounds if `src` can. */
export const sameSkin = <T extends THREE.Material>(src: THREE.Material, copy: T): T => { if (able.has(src)) able.add(copy); return copy; };
/** A copy that keeps the shader changes, and so shares the compiled program. */
const twin = <T extends THREE.Material>(m: T): T => { const c = m.clone() as T; c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; return c; };

/** Parts of the body as bones: from, to (or a height above), and how thick. */
type Limb = [from: string, to: string | number, r: number];
const LIMBS: Limb[] = [['DEF-hips', 'DEF-spine.002', 0.16], ['DEF-spine.002', 'DEF-neck', 0.17], ['DEF-head', 0.2, 0.1], ...['L', 'R'].flatMap((s): Limb[] => [[`DEF-upper_arm.${s}`, `DEF-forearm.${s}`, 0.06], [`DEF-forearm.${s}`, `DEF-hand.${s}`, 0.05], [`DEF-thigh.${s}`, `DEF-shin.${s}`, 0.09], [`DEF-shin.${s}`, `DEF-foot.${s}`, 0.06]])];
const A = new THREE.Vector3(), C = new THREE.Vector3(), Q = new THREE.Vector3(), M = new THREE.Matrix4(), RED = new THREE.Color('#5a0606');

export interface Strike { at: THREE.Vector3; dir: THREE.Vector3; blade: boolean; power: number }
/** Everything a fight leaves on one person. Costs nothing until the first hit. */
export class Wounds {
  private u?: Marks; private n = 0; private made: THREE.Material[] = []; private steel: { m: THREE.MeshStandardMaterial; base: THREE.Color }[] = []; private stain = 0;
  constructor(private figure: THREE.Object3D, private sk: THREE.Skeleton, private names: string[]) {}
  get any() { return this.n > 0; }
  private swap(root: THREE.Object3D, f: (m: THREE.Material) => THREE.Material) {
    root.traverse((o) => { const e = o as THREE.Mesh; if (!e.isMesh) return; const old = (e.userData.solid ?? e.material) as THREE.Material | THREE.Material[], now = Array.isArray(old) ? old.map(f) : f(old); if (e.userData.solid) e.userData.solid = now; else e.material = now; });
  }
  private ready() {
    if (this.u) return this.u; const u = (this.u = marks()), copies = new Map<THREE.Material, THREE.Material>();
    this.swap(this.figure, (m) => { if (!able.has(m)) return m; let c = copies.get(m); if (!c) { c = twin(m); own.set(c, u); copies.set(m, c); this.made.push(c); } return c; }); return u;
  }
  private bone(n: string) { return this.names.indexOf(n); }
  /** Marks the nearest part of the body and returns the point on its surface, for the blood. */
  strike(s: Strike): THREE.Vector3 {
    const u = this.ready(); let best = Infinity, bone = 0, thick = 0.1; const heart = new THREE.Vector3(), end = new THREE.Vector3(), line = new THREE.Line3();
    for (const [from, to, r] of LIMBS) {
      const i = this.bone(from), b = this.sk.bones[i]; if (!b) continue; A.setFromMatrixPosition(b.matrixWorld);
      if (typeof to === 'string') { const e = this.sk.bones[this.bone(to)]; if (!e) continue; end.setFromMatrixPosition(e.matrixWorld); } else { M.copy(this.sk.boneInverses[i]).invert(); end.setFromMatrixPosition(M); end.y += to; end.applyMatrix4(this.sk.boneInverses[i]).applyMatrix4(b.matrixWorld); }
      line.set(A, end).closestPointToPoint(s.at, true, C); const d = C.distanceTo(s.at) - r; if (d < best) { best = d; bone = i; thick = r; heart.copy(C); }
    }
    // The hit test is a wide cylinder, so bring a grazing shot in until it is on the body that is drawn.
    Q.copy(s.at).sub(heart); Q.addScaledVector(s.dir, -Q.dot(s.dir)).clampLength(0, thick * 0.6); heart.add(Q); const skin = heart.clone().addScaledVector(s.dir, -thick);
    M.multiplyMatrices(this.sk.bones[bone].matrixWorld, this.sk.boneInverses[bone]).invert(); const i = this.n++ % MAX, seed = Math.random() * 40;
    const c = heart.applyMatrix4(M), d = A.copy(s.dir).transformDirection(M);
    u.wdA.value[i].set(c.x, c.y, c.z, s.blade ? 0.026 + s.power * 0.0001 : s.power > 40 ? 0.034 : 0.024); u.wdB.value[i].set(d.x, d.y, d.z, time.value);
    if (s.blade) { C.set(d.z, 0, -d.x).normalize().multiplyScalar(Math.random() < 0.5 ? 1 : -1); C.y = 0.35 + Math.random() * 0.8; C.normalize().multiplyScalar(Math.min(0.16, thick * 1.1)); } else C.set(0, 0, 0);
    u.wdC.value[i].set(C.x, C.y, C.z, seed); u.wdN.value = Math.min(MAX, this.n); return skin;
  }
  heal() { if (this.u) this.u.wdN.value = 0; this.n = 0; }
  /** Blood on the blade, wearing off slowly. */
  bloody(blade: THREE.Object3D | undefined) {
    if (blade && !this.steel.length) this.swap(blade, (m) => { const c = twin(m) as THREE.MeshStandardMaterial; if (!c.color) return m; this.made.push(c); this.steel.push({ m: c, base: c.color.clone() }); return c; });
    this.stain = Math.min(1, this.stain + 0.45);
  }
  update(dt: number) { if (this.stain <= 0) return; this.stain = Math.max(0, this.stain - dt / 16); for (const { m, base } of this.steel) m.color.copy(base).lerp(RED, Math.min(0.8, this.stain)); }
  dispose() { for (const m of this.made) m.dispose(); }
}

/** A ragged blot with a few loose drops round it. */
function blot() {
  const n = 64, d = new Uint8Array(n * n * 4), drops = Array.from({ length: 9 }, (_, i) => { const a = i * 2.4, r = 0.6 + ((i * 7) % 5) * 0.07; return [Math.cos(a) * r, Math.sin(a) * r, 0.05 + ((i * 3) % 4) * 0.022]; });
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = (x / (n - 1) - 0.5) * 2, v = (y / (n - 1) - 0.5) * 2, a = Math.atan2(v, u), edge = 0.5 + 0.08 * Math.sin(a * 3 + 1) + 0.06 * Math.sin(a * 7) + 0.03 * Math.sin(a * 13); let k = THREE.MathUtils.smoothstep(edge - Math.hypot(u, v), -0.02, 0.07); for (const [p, q, r] of drops) k = Math.max(k, THREE.MathUtils.smoothstep(r - Math.hypot(u - p, v - q), -0.02, 0.03)); const i = (y * n + x) * 4; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = 235 * k; }
  const t = new THREE.DataTexture(d, n, n); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0), UP = new THREE.Vector3(0, 0, 1);
/** Drops in the air and stains on the ground. Two draw calls however bloody the fight. */
export class Blood {
  readonly root = new THREE.Group(); private drops; private stains; private fly: { p: THREE.Vector3; v: THREE.Vector3; r: number; on: boolean }[]; private lie: { x: number; z: number; r: number; turn: number; age: number; grow: number; life: number }[]; private i = 0; private j = 0; private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private s = new THREE.Vector3(); private e = new THREE.Vector3();
  /** Where a drop would fall into water instead of on the ground. */
  wet: (x: number, z: number) => boolean = () => false;
  constructor(private few: () => boolean) {
    const D = 180, S = 90;
    this.drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), lit(new THREE.MeshStandardMaterial({ color: '#8e0a0a', roughness: 0.22 })), D);
    this.stains = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), lit(new THREE.MeshStandardMaterial({ color: '#5e0606', roughness: 0.3, map: blot(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })), S);
    this.fly = Array.from({ length: D }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: 0, on: false })); this.lie = Array.from({ length: S }, () => ({ x: 0, z: 0, r: 0, turn: 0, age: 0, grow: 0.1, life: 0 }));
    for (const o of [this.drops, this.stains]) { o.frustumCulled = false; for (let i = 0; i < o.count; i++) o.setMatrixAt(i, HIDE); this.root.add(o); }
  }
  spray(at: THREE.Vector3, dir: THREE.Vector3, n: number, speed: number, spread: number) {
    if (this.few()) n = Math.ceil(n / 2);
    for (let k = 0; k < n; k++) { const f = this.fly[this.i++ % this.fly.length], v = speed * (0.35 + Math.random() * 0.75), r = () => (Math.random() - 0.5) * 2 * spread; f.on = true; f.p.copy(at); f.v.set(dir.x + r(), dir.y + r() * 0.8 + 0.25, dir.z + r()).multiplyScalar(v); f.r = 0.011 + Math.random() ** 2 * 0.027; }
  }
  stain(x: number, z: number, r: number, grow = 0.08, life = 22) { if (this.wet(x, z)) return; Object.assign(this.lie[this.j++ % this.lie.length], { x, z, r, turn: Math.random() * 6.3, age: 0, grow, life }); }
  clear() { for (const f of this.fly) f.on = false; for (const l of this.lie) l.life = 0; }
  update(dt: number) {
    this.fly.forEach((f, i) => {
      if (f.on) { f.v.y -= 9.8 * dt; f.v.multiplyScalar(1 - dt * 0.6); f.p.addScaledVector(f.v, dt); if (f.p.y < 0.02) { f.on = false; if (f.r > 0.017) this.stain(f.p.x, f.p.z, f.r * (4 + Math.random() * 5)); } }
      if (f.on) { const l = f.v.length(); this.q.setFromUnitVectors(UP, this.e.copy(f.v).divideScalar(l || 1)); this.m.compose(f.p, this.q, this.s.set(f.r, f.r, f.r * (1 + l * 0.55))); } else this.m.copy(HIDE); this.drops.setMatrixAt(i, this.m);
    });
    this.lie.forEach((l, i) => { l.age += dt; const k = l.age < l.life ? (1 - (1 - Math.min(1, l.age / l.grow)) ** 2) * Math.min(1, (l.life - l.age) / 3) : 0; if (k > 0) { this.q.setFromAxisAngle(this.e.set(0, 1, 0), l.turn); this.m.compose(this.s.set(l.x, 0.022 + i * 0.0002, l.z), this.q, new THREE.Vector3(l.r * k, 1, l.r * k)); } else this.m.copy(HIDE); this.stains.setMatrixAt(i, this.m); });
    this.drops.instanceMatrix.needsUpdate = this.stains.instanceMatrix.needsUpdate = true;
  }
}
