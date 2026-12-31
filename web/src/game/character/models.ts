import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { currentLook, finish, painted } from '@/economy/dress';
import { lighter } from '@/story/render/lod';
import { B, OUTFITS, cloths, deepSkin, neckOf, sew, trim } from '@/story/render/tailor';
import type { Assets } from '../render/assets';
import { fading, outlined } from '../render/materials';
import { BONES, type Bone } from './skeleton';

/** The story's people, cut to the arena's skeleton: Benin's warriors on one side, British soldiers on the other. */
export type Look = 'asoro' | 'warrior' | 'champion' | 'soldierA' | 'soldierB' | 'officer';
/** How a fighter is drawn for this player: outlined as an enemy or a comrade, or plain for the player's own. */
export type Side = 'foe' | 'mate' | 'self';
/** An officer for every four soldiers, and a champion for every three warriors. */
export const lookFor = (side: 0 | 1, id: number): Look => (side === 0 ? (id % 3 === 0 ? 'champion' : 'warrior') : id % 4 === 0 ? 'officer' : id % 2 ? 'soldierA' : 'soldierB');
const TINTS = ['#d2cac4', '#b9b4b8', '#dcc4a8', '#c4b0a0', '#a8a4a0'];

type Joints = Record<Bone, THREE.Vector3>; type P3 = [number, number, number];
/** How the arena's poses fit a body: where its joints are, the length of its limbs, what brings each part from its bind pose to hang straight down, and where each closed hand holds, from its wrist. */
export interface Frame { joints: Joints; inverses: THREE.Matrix4[]; arm: [number, number]; leg: [number, number]; hips: number; ankle: number; apart: number; /** The aiming eye, from the head's joint. */ eye: THREE.Vector3; hold: { handL: THREE.Vector3; handR: THREE.Vector3 }; /** Hinges of loose cloth, from belt to hem: in front, then behind. Each but the last is one more bone, after the usual ones. */ drape?: THREE.Vector3[][] }
export interface FighterModel { near: THREE.BufferGeometry; far: THREE.BufferGeometry; materials: THREE.Material[]; frame: Frame }

/** The arena's bones, and the joint of the story's skeleton that each one turns about. */
const AT: Record<Bone, string> = { hips: B.hips, spine: B.s1, chest: B.s3, head: B.head, armL: B.uL, foreL: B.fL, handL: B.hL, armR: B.uR, foreR: B.fR, handR: B.hR, thighL: B.tL, shinL: B.cL, footL: B.pL, thighR: B.tR, shinR: B.cR, footR: B.pR };
/** What moves with which bone, for joints the arena does not have. */
const FOLLOW: Record<string, Bone> = { 'root': 'hips', [B.s2]: 'spine', [B.neck]: 'head', 'DEF-shoulder.L': 'chest', 'DEF-shoulder.R': 'chest', 'DEF-forearm_twist.R': 'foreR', 'weapon.L': 'handL', 'weapon.R': 'handR', 'rifle.R': 'handR', bow_string: 'handL', bow_arrow: 'handL', 'DEF-toe.L': 'footL', 'DEF-toe.R': 'footR' };
const LIMBS: Partial<Record<Bone, Bone>> = { armL: 'foreL', foreL: 'handL', handL: 'handL', armR: 'foreR', foreR: 'handR', handR: 'handR', thighL: 'shinL', shinL: 'footL', thighR: 'shinR', shinR: 'footR' };
const DOWN = new THREE.Vector3(0, -1, 0);

/** `fists` and `eye` are where the closed hands hold and the right eye sits, in the body's own space. */
function frameOf(raw: Joints, fists: Record<'handL' | 'handR', THREE.Vector3>, sight: THREE.Vector3, w: number): Frame {
  const len = (a: Bone, b: Bone) => raw[a].distanceTo(raw[b]);
  const inverses = BONES.map((b) => {
    const end = LIMBS[b], q = new THREE.Quaternion(); // a hand keeps in line with its forearm
    if (end) { const from = b === end ? raw[b === 'handL' ? 'foreL' : 'foreR'] : raw[b]; q.setFromUnitVectors(raw[end].clone().sub(from).normalize(), DOWN); }
    return new THREE.Matrix4().makeRotationFromQuaternion(q).multiply(new THREE.Matrix4().makeTranslation(-raw[b].x, -raw[b].y, -raw[b].z));
  });
  // The story's people stand a little behind their own feet; the arena turns a body about its hips.
  const z = raw.hips.z, joints = Object.fromEntries(BONES.map((b) => [b, raw[b].clone().setZ(raw[b].z - z)])) as Joints;
  const hold = (b: 'handL' | 'handR') => fists[b].clone().applyMatrix4(inverses[BONES.indexOf(b)]);
  const eye = sight.clone().sub(raw.head);
  return { eye, hold: { handL: hold('handL'), handR: hold('handR') }, joints, inverses, arm: [len('armL', 'foreL'), len('foreL', 'handL')], leg: [len('thighL', 'shinL'), len('shinL', 'footL')], hips: joints.hips.y - 0.02, ankle: joints.footL.y, apart: 0.17 * w };
}

/** Plain float copy with every attribute a fighter has, following the arena's bones. */
function fit(src: THREE.BufferGeometry, map: number[] | number, [w, h]: [number, number]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), n = src.attributes.position.count, k = [w, h, w];
  const copy = (name: string, size: number, or: number, f = (v: number, _i: number) => v) => { const a = src.attributes[name], out = new Float32Array(n * size); for (let i = 0; i < n; i++) for (let j = 0; j < size; j++) out[i * size + j] = a ? f(a.getComponent(i, j), j) : or; g.setAttribute(name, new THREE.BufferAttribute(out, size)); };
  copy('position', 3, 0, (v, i) => v * k[i]); copy('normal', 3, 0); copy('uv', 2, 0); copy('color', 3, 1);
  const joints = new Uint8Array(n * 4), weights = new Float32Array(n * 4), J = src.attributes.skinIndex, W = src.attributes.skinWeight;
  for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { joints[i * 4 + j] = typeof map === 'number' ? map : map[J.getComponent(i, j)]; weights[i * 4 + j] = typeof map === 'number' ? (j ? 0 : 1) : W.getComponent(i, j); }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(joints, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
  g.setIndex(src.index ? Array.from(src.index.array) : Array.from({ length: n }, (_, i) => i)); return g;
}

export class Models {
  /** How solid the player's own fighter is drawn: 1, or less when it is between the camera and the fight. */
  readonly solid = { value: 1 };
  private cut = new Map<Look, Omit<FighterModel, 'materials'> & { slots: number[] }>(); private made = new Map<string, THREE.Material>();
  private bones: string[]; private body: THREE.SkinnedMesh; private cloth: THREE.MeshStandardMaterial[]; private map: number[]; private box: THREE.Box3;

  constructor(private assets: Assets) {
    let body: THREE.SkinnedMesh | undefined; assets.people.warrior.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh && (o.userData.name ?? o.name) === 'Warrior') body = o as THREE.SkinnedMesh; });
    if (!body) throw new Error('warrior.glb has no Warrior'); this.body = body;
    this.bones = body.skeleton.bones.map((b) => b.userData.name ?? b.name);
    const own = new Map(BONES.map((b, i) => [AT[b], i])); this.map = this.bones.map((n) => own.get(n) ?? BONES.indexOf(FOLLOW[n] ?? 'hips'));
    body.geometry.computeBoundingBox(); this.box = body.geometry.boundingBox!;
    this.cloth = cloths({ hide: assets.tex.leather_nor, beads: assets.tex.mail_nor, beadsArm: assets.tex.mail_arm });
  }

  private shape(look: Look) {
    const old = this.cut.get(look); if (old) return old;
    if (look === 'champion') { // comes already cut to the arena's bones, from scripts/models/champion.py
      const { geometry, frame: { joints, hold, eye, drape } } = this.assets.champion!, v = (a: P3) => new THREE.Vector3(...a), near = fit(geometry, Array.from({ length: BONES.length + 6 }, (_, i) => i), [1, 1]); near.addGroup(0, near.index!.count, 0);
      const model = { near, far: lighter(near), frame: { ...frameOf(Object.fromEntries(BONES.map((b) => [b, v(joints[b])])) as Joints, { handL: v(hold.handL), handR: v(hold.handR) }, v(eye), 1), drape: drape?.map((c) => c.map(v)) }, slots: [0] }; this.cut.set(look, model); return model;
    }
    const o = OUTFITS[look], scale: [number, number] = o?.scale ?? [1, 1], [w, h] = scale, joint = (n: string) => new THREE.Vector3().setFromMatrixPosition(this.body.skeleton.boneInverses[this.bones.indexOf(n)].clone().invert());
    // Slot 0 is the armoured body or the head; the rest are the tailor's stuffs.
    const parts = [{ g: o ? fit(this.assets.people.heads.get(o.head)!.geometry, BONES.indexOf('head'), scale) : fit(this.body.geometry, this.map, scale), groups: null as THREE.BufferGeometry['groups'] | null }];
    if (o || look === 'asoro') { const c = o ? sew(this.bones, look) : trim(this.bones); parts.push({ g: fit(c, this.map, scale), groups: c.groups }); }
    const near = mergeGeometries(parts.map((p) => p.g))!, slots: number[] = []; let at = 0;
    for (const { g, groups } of parts) { for (const q of groups ?? [{ start: 0, count: g.index!.count, materialIndex: -1 }]) { near.addGroup(at + q.start, q.count, slots.length); slots.push(q.materialIndex! + 1); } at += g.index!.count; }
    const model = { near, far: lighter(near), frame: frameOf(Object.fromEntries(BONES.map((b) => [b, joint(AT[b]).multiply(new THREE.Vector3(w, h, w))])) as Joints, { handL: new THREE.Vector3(0.386 * w, 0.82 * h, -0.008 * w), handR: new THREE.Vector3(-0.386 * w, 0.82 * h, -0.008 * w) }, new THREE.Vector3(-0.034 * w, 1.7 * h, 0.035 * w), w), slots }; this.cut.set(look, model); return model;
  }

  /** `id` picks a warrior's shade. The player's own finery and that of comrades comes from the purse. */
  fighter(look: Look, id: number, side: Side): FighterModel {
    if (look === 'champion') {
      if (!this.assets.champion) return this.fighter('warrior', id, side);
      const { slots: _, ...model } = this.shape(look), key = `champion|${side}`; let m = this.made.get(key) as THREE.MeshStandardMaterial | undefined;
      if (!m) this.made.set(key, (m = side === 'self' ? fading(this.assets.champion.material, this.solid) : outlined(this.assets.champion.material, side === 'foe')));
      return { ...model, materials: [side === 'mate' ? finish(m, currentLook().allies, 0.7) : m] };
    }
    const { slots, ...model } = this.shape(look), o = OUTFITS[look], wear = currentLook();
    const materials = slots.map((s) => {
      const tint = !s && look === 'warrior' ? TINTS[id % TINTS.length] : '', key = `${s ? s : o?.head ?? 'body'}|${tint}|${side}`; let m = this.made.get(key) as THREE.MeshStandardMaterial | undefined;
      if (!m) {
        const src = s ? this.cloth[s - 1] : ((o ? this.assets.people.heads.get(o.head)! : this.body).material as THREE.MeshStandardMaterial).clone();
        if (!s && !o) deepSkin(src, neckOf(this.box)); if (tint) src.color.set(tint);
        m = side === 'self' ? fading(src, this.solid) : outlined(src, side === 'foe'); this.made.set(key, m);
      }
      if (s || o) return m;
      return side === 'self' ? painted(finish(m, wear.armor, wear.metal), wear.paint, this.box) : side === 'mate' ? finish(m, wear.allies, 0.7) : m;
    });
    return { ...model, materials };
  }
}
