import * as THREE from 'three';
import { Gait } from './gait';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { COMBO, COUNTER, HEAVY, SWING, type Actor, type Weapon } from '../sim/world';
import { BREECH, MAGAZINE, RELOADS, between, type HandKey } from '@/game/character/moves';
import { BONES } from '@/game/character/skeleton';
import { loadMotions, pose as posed, type Down, type Motion, type Motions } from '@/game/character/motion';
import { loadArmoury } from '@/game/render/armoury';
import { barrel, gun, type Guns } from './arms';
import { sameSkin, woundable, Wounds, type Strike } from './gore';
import { lighter, simplifierReady } from './lod';
import { sameLight, ENV, lit, litAll } from './bake';
import { at, drift, lathe, SCANS } from './paint';
import { strawTexture } from './straw';
import { idiaMask, warMask } from './sculpt';
import { B, OUTFITS, cloths, deepSkin, neckOf, sew, trim } from './tailor';
import { bannerCloth, currentLook, dropBanner, finish, painted } from '@/economy/dress';
import { cosmeticKey } from '@/economy/store';

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
export interface StoryAssets { warrior: GLTF; eben: THREE.Object3D; heads: Map<string, THREE.Mesh>; beads: THREE.Texture; beadsArm: THREE.Texture; hide: THREE.Texture; env: THREE.Texture; guns: Guns; /** How people were recorded falling and standing about; missing from a copy without the pack. */ motions: Motions | null; idia: THREE.BufferGeometry; war: THREE.BufferGeometry }
let pending: Promise<StoryAssets> | undefined;
export function loadStory(gl: THREE.WebGLRenderer, progress: (p: number) => void) { return (pending ??= load(gl, progress).catch((e) => { pending = undefined; throw e; })); }
async function load(gl: THREE.WebGLRenderer, progress: (p: number) => void): Promise<StoryAssets> {
  const ktx = new KTX2Loader().setTranscoderPath(`${BASE}/decoders/`).setWorkerLimit(2).detectSupport(gl), draco = new DRACOLoader().setDecoderPath(`${BASE}/decoders/`).setWorkerLimit(2), gltf = new GLTFLoader().setKTX2Loader(ktx).setDRACOLoader(draco);
  let n = 0; const tick = <T,>(v: T) => { progress(++n / 16); return v; }, tex = async (f: string) => { const t = await ktx.loadAsync(`${BASE}/assets/tex/${f}.ktx2`); t.wrapS = t.wrapT = THREE.RepeatWrapping; return tick(t); };
  const [warrior, eben, heads, beads, beadsArm, hide, earthMap, earthNor, hdr, arsenal, bought, motions, ...skins] = await Promise.all([gltf.loadAsync(`${BASE}/assets/story/warrior.glb`).then(tick), gltf.loadAsync(`${BASE}/assets/story/eben.glb`).then(tick), gltf.loadAsync(`${BASE}/assets/story/heads.glb`).then(tick), tex('mail_nor'), tex('mail_arm'), tex('leather_nor'), tex('mud_diff'), tex('mud_nor'), new HDRLoader().loadAsync(`${BASE}/assets/sky/ibl.hdr`).then(tick), gltf.loadAsync(`${BASE}/assets/models/weapons.glb`).then(tick), loadArmoury((u) => gltf.loadAsync(u), (u) => ktx.loadAsync(u), ['ak']), loadMotions(), ...['rifle_diff', 'rifle_nor', 'rifle_arm', 'kit_diff', 'kit_nor', 'kit_arm'].map(tex)]);
  ktx.dispose(); draco.dispose(); await simplifierReady();
  for (const [k, v] of Object.entries({ earthMap, earthNor })) { v.anisotropy = Math.min(2, gl.capabilities.getMaxAnisotropy()); SCANS[k as keyof typeof SCANS].value = v; }
  SCANS.straw.value = strawTexture(); SCANS.straw.value.anisotropy = Math.min(4, gl.capabilities.getMaxAnisotropy());
  const metal = (i: number) => new THREE.MeshStandardMaterial({ map: skins[i], normalMap: skins[i + 1], aoMap: skins[i + 2], roughnessMap: skins[i + 2], metalnessMap: skins[i + 2], roughness: 1, metalness: 1, envMapIntensity: 1.35 });
  const guns: Guns = { geo: new Map(arsenal.scene.children.map((o) => [(o.userData.name ?? o.name) as string, (o as THREE.Mesh).geometry])), rifle: metal(0), kit: metal(3), bought };
  const pm = new THREE.PMREMGenerator(gl); halves(hdr); hdr.mapping = THREE.EquirectangularReflectionMapping; const env = pm.fromEquirectangular(hdr).texture; hdr.dispose(); pm.dispose();
  return { warrior, eben: eben.scene, heads: new Map(heads.scene.children.map((o) => [o.name, o as THREE.Mesh])), beads, beadsArm, hide, env, guns, motions, idia: idiaMask(), war: warMask() };
}

/** Average light from the upper and the lower half of the surroundings. */
function halves(t: THREE.DataTexture) {
  const { data, width, height } = t.image as { data: Uint16Array | Float32Array; width: number; height: number }, f = data instanceof Uint16Array ? THREE.DataUtils.fromHalfFloat : (v: number) => v, sum = [[0, 0, 0, 0], [0, 0, 0, 0]];
  for (let y = 0; y < height; y += 2) { const el = (0.5 - (y + 0.5) / height) * Math.PI, w = Math.cos(el) * Math.abs(Math.sin(el)), s = sum[el > 0 === t.flipY ? 0 : 1]; for (let x = 0; x < width; x += 2) { const i = (y * width + x) * 4; for (let k = 0; k < 3; k++) s[k] += f(data[i + k]) * w; s[3] += w; } }
  ENV.sky.setRGB(sum[0][0] / sum[0][3], sum[0][1] / sum[0][3], sum[0][2] / sum[0][3], THREE.LinearSRGBColorSpace); ENV.land.setRGB(sum[1][0] / sum[1][3], sum[1][1] / sum[1][3], sum[1][2] / sum[1][3], THREE.LinearSRGBColorSpace);
}

/** Builds and caches everything a figure needs; `body` hands out animated copies. */
export class Wardrobe {
  private cut = new Map<string, THREE.BufferGeometry>(); private mats: THREE.Material[]; private skin: (m: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial; private tints = new Map<string, THREE.Material>(); readonly bones: string[]; readonly gold: THREE.MeshStandardMaterial; readonly bronze: THREE.MeshStandardMaterial; readonly bind = new Map<string, THREE.Matrix4>();
  constructor(readonly a: StoryAssets) {
    const sk = this.find(a.warrior.scene, 'Warrior').skeleton; this.bones = sk.bones.map((b) => b.userData.name ?? b.name); sk.bones.forEach((_, i) => this.bind.set(this.bones[i], sk.boneInverses[i]));
    // The warrior's face is painted very red; bring skin (only) back to a deep brown.
    const body = this.find(a.warrior.scene, 'Warrior'), box = (body.geometry.computeBoundingBox(), body.geometry.boundingBox!), neck = neckOf(box);
    this.skin = (m) => deepSkin(m, neck);
    this.skin(body.material as THREE.MeshStandardMaterial); woundable(body.material as THREE.Material); for (const h of a.heads.values()) (Array.isArray(h.material) ? h.material : [h.material]).forEach(woundable);
    this.mats = cloths(a); this.mats.forEach(woundable);
    this.gold = new THREE.MeshStandardMaterial({ color: '#e0a63a', metalness: 0.95, roughness: 0.27, side: THREE.DoubleSide, envMapIntensity: 1.6 }); this.bronze = new THREE.MeshStandardMaterial({ color: '#8e5628', metalness: 0.9, roughness: 0.38, side: THREE.DoubleSide, envMapIntensity: 1.4 }); lit(this.gold); lit(this.bronze);
  }
  find(root: THREE.Object3D, name: string) { let m: THREE.SkinnedMesh | undefined; root.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh && (o.userData.name ?? o.name) === name) m = o as THREE.SkinnedMesh; }); if (!m) throw new Error(`warrior.glb has no ${name}`); return m; }
  outfit(look: string) { return OUTFITS[look]; }
  costume(look: string) { let g = this.cut.get(look); if (!g) this.cut.set(look, (g = sew(this.bones, look))); return { geometry: g, materials: this.mats }; }
  trim() { let g = this.cut.get('trim'); if (!g) this.cut.set('trim', (g = trim(this.bones))); return { geometry: g, materials: this.mats }; }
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

/** Both hands on a gun held across the body, for the arms alone: the running clip leaves it dangling from one. */
let across: Pose | undefined;
function carried(clips: THREE.AnimationClip[]): Pose {
  if (across) return across; const c = clips.find((q) => q.name === 'Rifle_Idle'); if (!c) return [];
  return (across = c.tracks.flatMap((t) => { const { nodeName, propertyName } = THREE.PropertyBinding.parseTrackName(t.name); if (!/shoulder|arm|hand|weapon|rifle/i.test(nodeName) || propertyName === 'scale') return []; return [{ bone: nodeName, prop: propertyName, v: Array.from(t.values.slice(0, t.getValueSize())) }]; }));
}

/** The arena's bones, which the recorded motions turn, in this skeleton. */
const PLAYED = [B.hips, B.s1, B.s3, B.head, B.uL, B.fL, B.hL, B.uR, B.fR, B.hR, B.tL, B.cL, B.pL, B.tR, B.cR, B.pR], acted = posed();
/** How people without a trade in hand stand about, each in their own way. */
const MANNERS: readonly Motion[] = ['chat', 'folded', 'stand', 'glad'], AT_EASE = ['folk', 'buyer', 'marketer', 'elderfolk'];
/** How thick a body is about a joint, so that it lies on the ground and not in it. The feet are measured at the sole. */
const THICK: Record<string, number> = { [B.hips]: 0.12, [B.s1]: 0.12, [B.s3]: 0.13, [B.head]: 0.05, [B.uL]: 0.08, [B.uR]: 0.08, [B.fL]: 0.05, [B.fR]: 0.05, [B.hL]: 0.04, [B.hR]: 0.04, [B.cL]: 0.07, [B.cR]: 0.07 };

const AX = new THREE.Vector3(), V = new THREE.Vector3(), Q0 = new THREE.Quaternion(), Q1 = new THREE.Quaternion(), E0 = new THREE.Euler();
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
    for (const q of carried(w.a.warrior.animations)) { const b = f.getObjectByName(q.bone); if (b) this.carry.push([b, q.prop === 'position' ? new THREE.Vector3(...q.v) : new THREE.Quaternion(...q.v)]); }
    const bone = (n: string) => main.skeleton.bones[w.bones.indexOf(n)]; this.joints = { hips: bone(B.hips), spine: bone(B.s1), arm: bone(B.uL), fore: bone(B.fL), hand: bone(B.hL) };
    this.palm.set(0.386, 0.82, -0.008).applyMatrix4(main.skeleton.boneInverses[w.bones.indexOf(B.hL)]);
    this.learn(main.skeleton); litAll(f); f.traverse((q) => { const m = q as THREE.Mesh; if (m.isMesh) this.detail.push([m, m.geometry, a.kind === 'hero' ? m.geometry : lighter(m.geometry)]); }); this.gait.phase = drift(a.id * 7.7); for (const [n, q] of this.acts) { this.share.set(n, n === 'Idle' ? 1 : 0); q.play().setEffectiveWeight(n === 'Idle' ? 1 : 0); } this.play('Move', 1, 0); this.acts.get('Idle')!.time = (a.id * 0.77) % 2;
  }
  /** Fix something modelled in body space to a bone. */
  private pin(o: THREE.Object3D, bone: string, sk: THREE.Skeleton) { const i = this.w.bones.indexOf(bone), g = new THREE.Group(); g.matrixAutoUpdate = false; g.matrix.copy(sk.boneInverses[i]); g.add(o); sk.bones[i].add(g); return g; }
  wear(kind: 'none' | 'warrior' | 'idia') {
    if (kind === this.kind) return; this.kind = kind; this.mask?.parent?.removeFromParent(); this.mask = undefined; if (kind === 'none') return;
    this.mask = new THREE.Mesh(kind === 'idia' ? this.w.a.idia : this.w.a.war, kind === 'idia' ? this.w.gold : this.w.bronze); this.mask.position.set(0, 1.695, 0.03); this.mask.scale.set(1.12, 1.08, 1.12); this.mask.castShadow = true; let sk: THREE.Skeleton | undefined; this.figure.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) sk = (o as THREE.SkinnedMesh).skeleton; }); this.pin(this.mask, B.head, sk!);
  }
  /** What the body is doing: a clip of its own, or 'Move', which is standing, walking and running in one. */
  private play(n: Clip | 'Move', speed: number, fade = 0.2, once = false) {
    const q = this.acts.get(n); if (q) q.timeScale = speed; if (this.now === n) return; this.now = n; this.fade = fade; if (!q) return;
    if (once || !this.share.get(n)) q.time = 0; q.paused = false; q.enabled = true; q.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); q.clampWhenFinished = once;
  }
  private gait = new Gait(); private share = new Map<string, number>(); private fade = 0.2;
  /** Set how much of every clip is in the pose. The shares always add up to one, so no bone falls back to its rest. */
  private mix(dt: number, walk: Clip, stand: Clip) {
    const g = this.gait, want = (n: string) => this.now !== 'Move' ? (n === this.now ? 1 : 0) : (n === walk ? g.move * (1 - g.run) : 0) + (n === 'Run' ? g.move * g.run : 0) + (n === stand ? 1 - g.move : 0);
    // Within the stride the gait does its own smoothing; between one act and another the fade does.
    this.blend = this.now === 'Move' ? Math.min(1, this.blend + dt / Math.max(0.01, this.fade)) : 0; const k = this.blend >= 1 ? 1 : 1 - Math.exp((-dt * 3.2) / Math.max(0.01, this.fade)); let sum = 0;
    for (const n of this.acts.keys()) { const w = this.share.get(n) ?? 0, to = w + (want(n) - w) * k; this.share.set(n, to < 0.002 ? 0 : to); sum += to < 0.002 ? 0 : to; }
    for (const [n, q] of this.acts) { const w = (this.share.get(n) ?? 0) / (sum || 1); if (w > 0 && !q.isRunning() && !(q.clampWhenFinished && q.paused)) { q.enabled = true; q.play(); } q.setEffectiveWeight(w); if (n === walk || n === 'Run') { q.time = g.phase * q.getClip().duration; q.timeScale = 0; } }
  }
  private blend = 0; private standing: Clip = 'Idle';
  private hurts: Wounds; private jolt = new THREE.Vector2(); private pooled = false;
  /** A blow lands: mark the body, rock it back, and say where the blood starts. */
  strike(s: Strike) { const k = Math.min(0.34, 0.1 + s.power * 0.0035) / (this.a.kind === 'champion' ? 2.5 : 1), y = -(this.yaw + Math.PI), c = Math.cos(y), n = Math.sin(y); this.jolt.set((s.dir.x * c + s.dir.z * n) * k, (-s.dir.x * n + s.dir.z * c) * k); this.blow = -s.dir.x * n + s.dir.z * c; return this.hurts.strike(s); }
  bloody() { this.hurts.bloody(this.gear[this.a.weapon]); }
  /** Once, when a wounded body has come to rest: where its blood gathers. */
  rest(): THREE.Vector3 | null { if (this.pooled || this.a.act !== 'dead' || this.tip < 0.93 || !this.hurts.any) return null; this.pooled = true; if (this.down) return this.played[2].bone.getWorldPosition(new THREE.Vector3()); return this.figure.localToWorld(new THREE.Vector3(0, 1.15, 0)); }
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
    const a = this.a, gun = a.weapon === 'rifle' || a.weapon === 'assault'; this.held += ((gun && this.now === 'Move' && a.act !== 'dodge' && a.act !== 'dead' ? 0.9 * this.gait.run * this.gait.move : 0) - this.held) * Math.min(1, dt * 9); if (this.held > 0.01) this.pose(this.carry, this.held); this.hold = a.act === 'fire' ? 0.6 : Math.max(0, this.hold - dt);
    const want = gun && a.act !== 'dead' && a.act !== 'dodge' && this.reload < 0 && (this.aiming || a.act === 'aim' || this.hold > 0) ? 1 : 0; this.raised += (want - this.raised) * Math.min(1, dt * (a.act === 'fire' ? 40 : want ? 14 : 7)); if (this.raised < 0.01) return;
    this.pose(this.stance, this.raised);
  }
  private carry: [THREE.Object3D, THREE.Vector3 | THREE.Quaternion][] = []; private held = 0;
  private pose(to: [THREE.Object3D, THREE.Vector3 | THREE.Quaternion][], k: number) {
    const seen = new Set<THREE.Object3D>(); for (const [b, v] of to) { if (!seen.has(b)) { seen.add(b); this.keep(b); } if (v instanceof THREE.Quaternion) b.quaternion.slerp(v, k); else b.position.lerp(v, k); }
  }
  /** Remember a bone as the clip left it, before bending it further. */
  private keep(b: THREE.Object3D) { this.moved.push([b, b.position.clone(), b.quaternion.clone()]); }
  private joints!: { hips: THREE.Object3D; spine: THREE.Object3D; arm: THREE.Object3D; fore: THREE.Object3D; hand: THREE.Object3D }; private palm = new THREE.Vector3(); private side = 0; private back = 1;
  /** Turn a bone in the world. */
  private twist(b: THREE.Object3D, by: THREE.Quaternion) { b.parent!.getWorldQuaternion(Q1); b.quaternion.premultiply(Q1.clone().invert().multiply(by).multiply(Q1)); b.updateMatrixWorld(true); }
  /** Going sideways, the hips and legs turn towards the way of travel and the shoulders stay on the fight. */
  private strafe(dt: number, v: number) {
    const a = this.a, s = Math.sin(this.yaw), c = Math.cos(this.yaw), on = -s * a.vx - c * a.vz, across = -c * a.vx + s * a.vz; if (v > 0.35) this.back = on < (this.back > 0 ? -0.3 : 0.1) ? -1 : 1;
    const want = v > 0.35 && a.act !== 'dead' && a.act !== 'dodge' ? THREE.MathUtils.clamp(Math.atan2(across * this.back, Math.abs(on) + 0.001), -1.1, 1.1) * 0.85 : 0; this.side += (want - this.side) * Math.min(1, dt * 9); if (Math.abs(this.side) < 0.02) return;
    const { hips, spine } = this.joints; this.keep(hips); this.keep(spine); this.root.updateWorldMatrix(true, true); this.twist(hips, Q0.setFromAxisAngle(AX.set(0, 1, 0), this.side)); this.twist(spine, Q0.setFromAxisAngle(AX.set(0, 1, 0), -this.side * 0.92));
  }
  /** How far the hero's reload has come, 0..1, or -1. */
  reload = -1;
  /** The left hand leaves the gun, fetches a magazine or a cartridge from the belt, and comes back. */
  private refill() {
    const k = this.a.weapon, g = this.gear[k], mag = this.gear.assault?.getObjectByName('magazine'), t = this.reload; if (t < 0 || !g || (k !== 'assault' && k !== 'rifle')) { if (mag) { mag.position.set(0, 0, 0); mag.visible = true; } return; }
    const { hips, arm, fore, hand } = this.joints, body = this.figure.parent!, inGun = g.children[0]; for (const b of [arm, fore, hand]) this.keep(b); this.root.updateWorldMatrix(true, true);
    const home = hand.localToWorld(this.palm.clone()), at = ([, space, x = 0, y = 0, z = 0]: HandKey) => space === 'home' ? home.clone() : space === 'gun' ? inGun.localToWorld(new THREE.Vector3(x, y, z)) : new THREE.Vector3(x, y, z).applyQuaternion(body.getWorldQuaternion(Q1)).add(hips.getWorldPosition(new THREE.Vector3()));
    const [a, b, e] = between(k === 'assault' ? RELOADS.repeater!.left : BREECH, t), to = at(a).lerp(at(b), e), P = [0, 1, 2, 3].map(() => new THREE.Vector3());
    for (let i = 0; i < 2; i++) { // shoulder and elbow, twice, since the palm turns with the arm
      arm.getWorldPosition(P[0]); fore.getWorldPosition(P[1]); hand.getWorldPosition(P[2]); const wrist = to.clone().sub(hand.localToWorld(P[3].copy(this.palm))).add(P[2]), l1 = P[0].distanceTo(P[1]), l2 = P[1].distanceTo(P[2]), way = wrist.clone().sub(P[0]), d = THREE.MathUtils.clamp(way.length(), 0.12, (l1 + l2) * 0.995); way.normalize();
      const near = (l1 * l1 - l2 * l2 + d * d) / (2 * d), pole = P[1].clone().sub(P[0]).add(new THREE.Vector3(0, -0.12, 0)); pole.addScaledVector(way, -pole.dot(way)).normalize();
      const elbow = P[0].clone().addScaledVector(way, near).addScaledVector(pole, Math.sqrt(Math.max(0, l1 * l1 - near * near)));
      this.twist(arm, Q0.setFromUnitVectors(P[1].clone().sub(P[0]).normalize(), elbow.clone().sub(P[0]).normalize())); fore.getWorldPosition(P[1]); hand.getWorldPosition(P[2]);
      this.twist(fore, Q0.setFromUnitVectors(P[2].clone().sub(P[1]).normalize(), P[0].clone().addScaledVector(way, d).sub(P[1]).normalize()));
    }
    if (mag && k === 'assault') { const out = t > MAGAZINE.out && t < MAGAZINE.in; mag.visible = !(t > MAGAZINE.gone && t < MAGAZINE.fresh); if (out) mag.position.copy(inGun.worldToLocal(hand.localToWorld(P[3].copy(this.palm)))).sub(P[0].set(...MAGAZINE.at)); else mag.position.set(0, 0, 0); }
  }
  /** Each bone the recorded motions turn: from the pose where limbs hang straight down to how this skeleton was modelled, and for a foot how high it is above its sole. */
  private played: { bone: THREE.Object3D; from: THREE.Quaternion; thick: number; foot: number }[] = []; private down: Down | null = null; private wasDead = false; private fallen = 0; private ease = 0; private calling = 0; private blow = 0;
  private learn(sk: THREE.Skeleton) {
    const i = (n: string) => this.w.bones.indexOf(n), place = (n: string) => new THREE.Vector3().setFromMatrixPosition(sk.boneInverses[i(n)].clone().invert());
    this.played = PLAYED.map((n, j) => { const limb = ([[B.uL, B.fL], [B.fL, B.hL], [B.uR, B.fR], [B.fR, B.hR], [B.tL, B.cL], [B.cL, B.pL], [B.tR, B.cR], [B.cR, B.pR]] as string[][]).find(([a]) => a === n) ?? (n === B.hL ? [B.fL, B.hL] : n === B.hR ? [B.fR, B.hR] : null), from = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(sk.boneInverses[i(n)].clone().invert()));
      if (limb) from.premultiply(new THREE.Quaternion().setFromUnitVectors(place(limb[1]).sub(place(limb[0])).normalize(), V.set(0, -1, 0))); const foot = BONES[j].startsWith('foot'); return { bone: sk.bones[i(n)], from, thick: THICK[n] ?? 0, foot: foot ? place(n).y : 0 }; });
  }
  /** Lay what was acted over the clips, as far as `k`, with the body on the ground. In a wrapper only from the waist up: the cloth hides no wide stance. */
  private act(k: number, wrapped = false) {
    const f = this.figure; this.root.updateWorldMatrix(true, true); const over = f.getWorldQuaternion(new THREE.Quaternion()), base = this.root.getWorldPosition(new THREE.Vector3()).y, size = f.scale.y; let low = Infinity;
    this.played.forEach(({ bone, from }, i) => { if (wrapped && (i === 0 || i > 9)) return; this.keep(bone); bone.parent!.updateWorldMatrix(true, false); bone.quaternion.slerp(bone.parent!.getWorldQuaternion(Q1).invert().multiply(over).multiply(acted.turn[i]).multiply(from), k); bone.updateMatrixWorld(); }); if (wrapped) return;
    for (const { bone, from, thick, foot } of this.played) { bone.getWorldPosition(V); if (thick) low = Math.min(low, V.y - thick); else if (foot) { const y = V.y; bone.getWorldQuaternion(Q1).multiply(Q0.copy(from).invert()); for (const z of [-0.06, 0.15]) low = Math.min(low, y + V.set(0, -foot, z).multiplyScalar(size).applyQuaternion(Q1).y); } }
    const hips = this.joints.hips, at = hips.getWorldPosition(new THREE.Vector3()); at.y += (base - low) * k; at.add(V.set(acted.way[0], 0, acted.way[1]).multiplyScalar(k).applyQuaternion(over)); hips.position.copy(hips.parent!.worldToLocal(at)); hips.updateMatrixWorld(true);
  }
  /** Fall as people fall; and with nothing to do, stand as they stand: arms folded, talking with the hands, calling out what is for sale. */
  private perform(dt: number, v: number) {
    const m = this.w.a.motions, a = this.a; if (!m) return; if (this.down) { m.down(this.down, this.fallen, acted); this.act(Math.min(1, this.fallen * 9)); return; }
    const free = a.weapon === 'none' && a.act === 'idle' && v < 0.15 && AT_EASE.includes(a.look); this.calling = free && a.look === 'marketer' && a.gesture > 0.3 ? 3 : Math.max(0, this.calling - dt);
    this.ease += ((free ? 1 : 0) - this.ease) * Math.min(1, dt * (free ? 3 : 7)); if (this.ease < 0.01) return;
    const n = a.id * 7.3, way = MANNERS[a.id % MANNERS.length]; m.at(way, this.age * (0.9 + drift(n) * 0.2) + n, acted, true); this.act(this.ease, true);
    this.shout += ((this.calling > 0 ? 1 : 0) - this.shout) * Math.min(1, dt * 4); if (this.shout > 0.01) { m.at('cheer', this.age + n, acted, true); this.act(this.ease * this.shout, true); }
  }
  private shout = 0;
  private age = 0; private head?: THREE.Object3D;
  /** Breathing drifts in pace and heads wander, so a still crowd never moves in step. */
  private live(dt: number, still: boolean) {
    this.age += dt; const n = this.a.id * 31.7; if (still) { const q = this.acts.get(this.standing); if (q) q.timeScale = 0.72 + 0.5 * drift(this.age * 0.23 + n); }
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
    for (let i = this.moved.length; i--; ) { const [b, p, q] = this.moved[i]; b.position.copy(p); b.quaternion.copy(q); } this.moved.length = 0; // the first kept is the clip's own
    const a = this.a, v = Math.hypot(a.vx, a.vz), to = a.face ?? a.yaw, turn = Math.atan2(Math.sin(to - this.yaw), Math.cos(to - this.yaw)); this.yaw += turn * Math.min(1, dt * 14);
    const along = (-Math.sin(a.yaw) * a.vx - Math.cos(a.yaw) * a.vz) < -0.3 ? -1 : 1;
    if (a.act === 'swing' || a.act === 'wind') { const total = a.kind === 'hero' ? (a.strike === 'heavy' ? HEAVY.dur : a.strike === 'counter' ? COUNTER.dur : COMBO[Math.max(0, a.combo)]?.dur ?? SWING) : a.act === 'wind' ? (a.kind === 'ally' ? 0.22 : a.kind === 'champion' ? 0.72 : 0.46) : a.kind === 'ally' ? 0.68 : 0.74; if (this.now !== 'Sword_Attack' || a.t < dt * 1.5) { this.now = this.now === 'Sword_Attack' ? '' : this.now; this.play('Sword_Attack', (a.act === 'wind' ? 0.55 : 1.5) / total, 0.08, true); } }
    else this.play('Move', 1, a.act === 'dodge' ? 0.08 : 0.16);
    const gun = a.weapon === 'rifle' || a.weapon === 'assault', walk: Clip = gun ? 'Rifle_Walk' : 'Walk', stand: Clip = gun ? 'Rifle_Idle' : a.weapon === 'none' || a.weapon === 'eben' || a.kind === 'npc' ? 'Idle' : 'Sword_Idle';
    if (stand !== this.standing) { this.standing = stand; this.blend = 0; this.fade = 0.2; } // another stance is faded to, not jumped to
    if (a.act !== 'dead') this.gait.update(dt, v, along, this.yaw, a.act === 'dodge'); this.mix(dt, walk, stand);
    for (const [k, o] of Object.entries(this.gear)) if (o) o.visible = k === 'bow' || k === 'arrow' ? false : k === a.weapon;
    if (this.gear.assault) this.gear.assault.rotation.x = a.weapon === 'assault' && a.act === 'fire' ? -0.05 * Math.max(0, 1 - a.t * 14) : 0;
    this.tip += ((a.act === 'dead' ? 1 : 0) - this.tip) * Math.min(1, dt * (a.act === 'dead' ? 3.4 : 12)); if (a.act !== 'dead') this.mixer.update(dt); else if (this.tip < 0.6) this.mixer.update(dt * 0.4);
    this.raise(dt);
    const k = this.tip * this.tip * (3 - 2 * this.tip), side = a.id % 2 ? 1 : -1;
    const lean = a.act === 'dodge' ? 0.28 : a.act === 'wind' ? -0.12 - a.tell * 0.1 : a.act === 'swing' && a.strike === 'cross' ? 0.16 : a.act === 'swing' && (a.strike === 'cleave' || a.strike === 'heavy') ? -0.18 : a.act === 'hit' ? Math.sin(Math.min(1, a.t * 5) * Math.PI) * 0.16 * side : 0;
    const gone = a.act === 'dead'; if (gone && !this.wasDead && this.w.a.motions) { this.down = this.blow > 0.2 ? 'pitched' : a.id % 5 < 3 ? 'knees' : null; this.fallen = 0; } else if (!gone) { this.down = null; this.blow = 0; } this.wasDead = gone; this.fallen += dt;
    this.root.position.set(a.x, 0.12 * k, a.z); this.root.rotation.set(0, this.yaw + Math.PI, 0); const alive = a.act === 'dead' ? 1 - this.tip : 1; this.figure.rotation.set(-side * k * 1.5 + this.gait.pitch * alive, a.act === 'swing' && a.strike === 'cross' ? 0.22 : a.act === 'swing' && a.strike === 'slash' ? -0.12 : 0, lean - this.gait.bank * alive); if (a.act === 'dead' && a.t > 7 && a.kind !== 'hero') this.root.position.y = 0.12 - (a.t - 7) * 0.25; if (this.down) { this.figure.rotation.set(0, 0, 0); this.root.position.y = Math.min(0, this.root.position.y - 0.12); }
    this.jolt.multiplyScalar(Math.exp(-7 * dt)); this.figure.rotation.x += this.jolt.y; this.figure.rotation.z -= this.jolt.x; if (this.hurts.any && a.hp >= a.max) this.hurts.heal(); if (a.act !== 'dead') this.pooled = false; this.hurts.update(dt);
    this.strafe(dt, v); this.refill();
    this.live(dt, a.act === 'idle' && v < 0.3);
    if (a.act !== 'dead' && (a.weapon === 'none' || a.weapon === 'eben')) this.relax(a.look === 'emotan' || a.look === 'idia' || a.look === 'buyer' ? 0.2 : 0.13);
    if (a.act !== 'dead' && (a.gesture ?? 0) > 0.08) this.gesture(a.gesture);
    this.perform(dt, v);
    this.shade(vanish);
  }
  private veil = -1;
  /** While vanished the hero is only a glassy outline. */
  private shade(v: number) {
    if (v === this.veil) return; this.veil = v; this.figure.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; if (v > 0) { m.userData.solid ??= m.material; this.ghost ??= new THREE.MeshStandardMaterial({ color: '#c8783a', emissive: '#3a1c60', emissiveIntensity: 0.7, transparent: true, opacity: 0.24, roughness: 0.2, metalness: 0.4, depthWrite: false }); m.material = this.ghost; m.castShadow = false; } else if (m.userData.solid) { m.material = m.userData.solid; m.castShadow = true; } });
  }
  dispose() { this.hurts.dispose(); dropBanner(this.banner); this.mixer.stopAllAction(); this.root.removeFromParent(); this.figure.traverse((o) => { const s = (o as THREE.SkinnedMesh).skeleton; s?.dispose(); }); }
}
