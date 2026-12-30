import * as THREE from 'three';
import type { PublicPlayer } from '../sim/snapshot';
import { weaponModel, type WeaponModel, type WeaponParts } from '../render/weaponModels';
import type { FighterModel } from './models';
import { finish } from '../../economy/dress';
import { BIND, BONES, type Bone } from './skeleton';

/** Beyond this distance a fighter uses the lighter mesh. */
const FAR = 13;

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const PARENT: Partial<Record<Bone, Bone>> = { spine: 'hips', chest: 'spine', head: 'chest', armL: 'chest', foreL: 'armL', handL: 'foreL', armR: 'chest', foreR: 'armR', handR: 'foreR', thighL: 'hips', shinL: 'thighL', footL: 'shinL', thighR: 'hips', shinR: 'thighR', footR: 'shinR' };
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));

const t1 = V(), t2 = V(), t3 = V(), t4 = V(), mat = new THREE.Matrix4(), q1 = new THREE.Quaternion(), e1 = new THREE.Euler();

/** Skinned fighter posed entirely in code: feet are planted with IK, hands are IK'd onto the weapon. */
export class Rig {
  readonly root = new THREE.Group();
  readonly mesh: THREE.SkinnedMesh;
  private bones = {} as Record<Bone, THREE.Bone>;
  private pos = Object.fromEntries(BONES.map((b) => [b, V()])) as Record<Bone, THREE.Vector3>;
  private rot = Object.fromEntries(BONES.map((b) => [b, new THREE.Quaternion()])) as Record<Bone, THREE.Quaternion>;
  private phase = Math.random();
  private crouch = 0; private ads = 0; private run = 0; private bob = 0; private dead = 0; private slide = 0;
  private vx = 0; private vz = 0;
  private fall = Math.random() < 0.5 ? 1 : -1;
  private weapon?: WeaponModel;
  private recoil = 0; private flinch = 0; private twist = 0;
  private lag = 0;

  /** `blade` recolours the ada, for the player's own cosmetics. */
  constructor(private model: FighterModel, private parts: WeaponParts, private blade: string | null = null) {
    this.mesh = new THREE.SkinnedMesh(model.near, model.materials);
    for (const b of BONES) { this.bones[b] = new THREE.Bone(); const p = PARENT[b]; if (p) this.bones[p].add(this.bones[b]); }
    for (const b of BONES) { const p = PARENT[b], o = p ? BIND[p] : [0, 0, 0]; this.bones[b].position.set(BIND[b][0] - o[0], BIND[b][1] - o[1], BIND[b][2] - o[2]); }
    this.mesh.add(this.bones.hips);
    this.mesh.updateMatrixWorld(true);
    this.mesh.bind(new THREE.Skeleton(BONES.map((b) => this.bones[b])));
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    // One generous bound: skinned bounds would otherwise be recomputed from every vertex.
    this.mesh.boundingSphere = new THREE.Sphere(V(0, 0.9, 0), 1.6);
    this.root.add(this.mesh);
  }

  /** Fix something modelled in body space, standing and facing +Z, to a bone. */
  pin(o: THREE.Object3D, b: Bone) { o.position.sub(t1.set(...BIND[b])); this.bones[b].add(o); }
  kick() { this.recoil = 1; }
  /** Struck: the upper body jerks back. */
  hit(head: boolean) { this.flinch = head ? 1 : 0.65; this.twist = Math.random() - 0.5; }
  /** Where spent brass leaves: the right side of the action. */
  port(out: THREE.Vector3) { return this.weapon ? this.weapon.group.localToWorld(out.set(0.025, 0.06, -0.08)) : this.muzzle(out); }
  /** World position of the muzzle, for flashes and tracers. */
  muzzle(out: THREE.Vector3) { return this.weapon ? this.weapon.group.localToWorld(out.copy(this.weapon.muzzle)) : out.copy(this.root.position).setY(this.root.position.y + 1.4); }

  /** Point a bone's -Y along `dir` with its +Z as close to `fwd` as possible. */
  private aim(b: Bone, dir: THREE.Vector3, fwd: THREE.Vector3) {
    const y = t3.copy(dir).negate().normalize(), x = t4.crossVectors(y, fwd).normalize();
    mat.makeBasis(x, y, t2.crossVectors(x, y));
    this.rot[b].setFromRotationMatrix(mat);
  }

  private limb(up: Bone, low: Bone, end: Bone, target: THREE.Vector3, a: number, b: number, pole: THREE.Vector3, front: number) {
    const root = this.pos[up], to = t1.copy(target).sub(root), d = Math.min(a + b - 0.002, Math.max(0.12, to.length()));
    to.normalize();
    const along = (a * a - b * b + d * d) / (2 * d), out = Math.sqrt(Math.max(0, a * a - along * along));
    const side = pole.clone().addScaledVector(to, -pole.dot(to)).normalize();
    const mid = this.pos[low].copy(root).addScaledVector(to, along).addScaledVector(side, out);
    this.pos[end].copy(root).addScaledVector(to, d);
    const f = side.multiplyScalar(front);
    this.aim(up, mid.clone().sub(root), f);
    this.aim(low, this.pos[end].clone().sub(mid), f);
  }

  update(p: PublicPlayer, dt: number, distance = 0) {
    this.mesh.geometry = distance > FAR + (this.mesh.geometry === this.model.far ? -1 : 1) ? this.model.far : this.model.near;
    if (!this.weapon || this.weapon.id !== p.weapon) {
      if (this.weapon) this.root.remove(this.weapon.group);
      this.weapon = weaponModel(p.weapon, this.parts, true);
      this.weapon.group.traverse((o) => { o.castShadow = true; const m = o as THREE.Mesh; if (this.blade && p.weapon === 'ada' && m.isMesh) m.material = finish(m.material as THREE.Material, this.blade, 0.85); });
      this.root.add(this.weapon.group);
    }
    this.dead = p.alive ? 0 : Math.min(1, this.dead + dt * 1.7);
    if (p.alive && this.lag) { this.lag = 0; this.fall = Math.random() < 0.5 ? 1 : -1; }
    if (!p.alive) this.lag = 1;
    this.crouch = damp(this.crouch, p.alive ? 1.66 - p.eye : 0.35, 14, dt);
    this.slide = damp(this.slide, p.stance === 2 && p.alive ? 1 : 0, 12, dt);
    this.ads = damp(this.ads, p.ads, 16, dt);
    this.recoil = damp(this.recoil, 0, 14, dt); this.flinch = damp(this.flinch, 0, 8, dt);

    // Velocity in the fighter's own frame. The model faces +Z; the sim's yaw 0 faces -Z.
    const heading = p.yaw + Math.PI, s = Math.sin(heading), c = Math.cos(heading);
    this.vx = damp(this.vx, p.alive ? p.vx * c - p.vz * s : 0, 14, dt);
    this.vz = damp(this.vz, p.alive ? p.vx * s + p.vz * c : 0, 14, dt);
    const speed = Math.hypot(this.vx, this.vz), sprint = speed > 5.1 && this.slide < 0.3 ? 1 : 0;
    this.run = damp(this.run, sprint, 9, dt);
    const move = Math.min(1, speed / 1.2) * (1 - this.slide), stride = 0.55 + speed * 0.19, stance = 0.62 - Math.min(0.24, speed * 0.04);
    if (speed > 0.15) this.phase = (this.phase + (dt * speed * stance) / stride) % 1;

    const { pos, rot } = this;
    const sway = this.phase * Math.PI * 2;
    this.bob = move * (0.012 + speed * 0.005) * Math.cos(sway * 2);
    const lean = this.run * 0.22 + Math.max(-0.1, this.vz * 0.02) - this.slide * 0.5 + this.crouch * 0.35;
    pos.hips.set(Math.sin(sway) * 0.018 * move, 0.955 - this.crouch * 0.88 + this.slide * 0.02 + this.bob, -this.crouch * 0.12 - this.slide * 0.1);
    rot.hips.setFromEuler(e1.set(lean * 0.4, Math.sin(sway) * 0.1 * move + 0.28 * (1 - this.run), -this.vx * 0.012, 'YXZ'));
    const child = (b: Bone, p0: Bone) => pos[b].set(BIND[b][0] - BIND[p0][0], BIND[b][1] - BIND[p0][1], BIND[b][2] - BIND[p0][2]).applyQuaternion(rot[p0]).add(pos[p0]);
    child('spine', 'hips'); rot.spine.setFromEuler(e1.set(lean * 0.8 - p.pitch * 0.25, 0.3 * (1 - this.run), 0, 'YXZ'));
    child('chest', 'spine'); rot.chest.setFromEuler(e1.set(lean - this.flinch * 0.42 - p.pitch * 0.55 + Math.sin(performance.now() * 0.0016 + this.fall) * 0.012, 0.35 * (1 - this.run) - Math.sin(sway) * 0.12 * move + this.flinch * this.twist * 0.7, 0, 'YXZ'));
    child('head', 'chest'); rot.head.setFromEuler(e1.set(-p.pitch * 0.9 - this.flinch * 0.3 + this.ads * 0.12, this.ads * -0.1, this.ads * -0.14, 'YXZ'));

    // ---- legs
    for (const [T, S, F, off, side] of [['thighL', 'shinL', 'footL', 0, 1], ['thighR', 'shinR', 'footR', 0.5, -1]] as const) {
      child(T, 'hips');
      const u = (this.phase + off) % 1, inv = speed > 0.05 ? stride / speed : 0;
      const planted = u < stance, k = planted ? 0.5 - u / stance : -0.5 + (u - stance) / (1 - stance), ease = planted ? k : k * (1.5 - 2 * k * k);
      const lift = planted ? 0 : Math.sin(((u - stance) / (1 - stance)) * Math.PI) * (0.07 + speed * 0.035) * move;
      const foot = V(side * (0.12 + this.crouch * 0.1) * (1 - this.run * 0.5) + this.vx * inv * ease * move, 0.1 + lift, (side > 0 ? 0.11 : -0.12) * (1 - move) + this.vz * inv * ease * move - this.crouch * 0.05 + side * this.crouch * 0.3 * (1 - move));
      if (this.slide > 0.01) foot.lerp(V(side * 0.12, side > 0 ? 0.16 : 0.1, side > 0 ? 0.78 : 0.42), this.slide);
      this.limb(T, S, F, foot, 0.42, 0.41, V(side * 0.18, 0.1, 1), 1);
      const toe = planted ? Math.max(0, -k - 0.25) * 1.6 * move : 0.55 * move * Math.cos(((u - stance) / (1 - stance)) * Math.PI);
      rot[F].setFromEuler(e1.set(toe - this.slide * 0.7, side * 0.22, 0));
    }

    // ---- weapon and arms
    const w = this.weapon, g = w.group;
    child('armL', 'chest'); child('armR', 'chest');
    const pivot = V(0, 1.42 - this.crouch * 0.9 + this.bob, this.slide * -0.25), pitch = -p.pitch;
    const grip = V(), look = q1;
    let leftOn = true;
    if (w.melee) {
      const T = p.swing, cleave = p.cleave, key = (a: number[][]) => { // hand x,y,z then blade pitch, yaw, roll
        let i = 0; while (i < a.length - 2 && T > a[i + 1][0]) i++;
        const A = a[i], B = a[i + 1], k = THREE.MathUtils.smoothstep(T, A[0], B[0]);
        return A.slice(1).map((v, j) => v + (B[j + 1] - v) * k);
      };
      const rest = [0, -0.28, -0.3, 0.3, 0.9, 0.15, 0];
      const f = T < 0 ? rest.slice(1) : key(cleave
        ? [rest, [0.28, -0.18, 0.42, -0.08, 2.4, 0, 0], [0.42, -0.05, -0.02, 0.6, 0.1, 0, 0], [0.55, 0.08, -0.5, 0.42, -0.9, 0.3, 0], [1.05, ...rest.slice(1)]]
        : [rest, [0.1, -0.5, 0.08, 0.0, 0.7, -1.5, 1.2], [0.17, -0.12, -0.06, 0.6, 0.05, 0, 1.4], [0.26, 0.28, -0.16, 0.34, -0.1, 1.5, 1.4], [0.52, ...rest.slice(1)]]);
      grip.set(f[0], f[1], f[2]);
      look.setFromEuler(e1.set(-f[3] + pitch * 0.6, f[4], f[5], 'YXZ'));
      leftOn = cleave && T >= 0;
    } else if (w.bow) {
      const a = Math.max(this.ads * 0.4, p.charge);
      grip.set(0.06 + 0.1 * (1 - a), -0.28 + 0.27 * a, 0.42 + 0.12 * a);
      look.setFromEuler(e1.set(pitch + (1 - a) * 0.5, (1 - a) * -0.35, 0.18, 'YXZ'));
      w.setDraw?.(p.charge);
    } else {
      const a = Math.max(this.ads, 0.35) * (1 - this.run);
      grip.set(-0.13 + 0.04 * a, -0.2 + 0.13 * a - this.run * 0.06, 0.2 + 0.04 * a - this.recoil * 0.05);
      look.setFromEuler(e1.set(pitch * (1 - this.run) + this.run * 0.5 - this.recoil * 0.06, this.run * 0.85, p.reloading ? -0.5 : 0, 'YXZ'));
      if (p.reloading) look.multiply(new THREE.Quaternion().setFromEuler(e1.set(-0.45, 0, 0)));
    }
    if (!w.melee) grip.applyAxisAngle(V(1, 0, 0), pitch * (1 - this.run));
    g.position.copy(pivot).add(grip);
    // Weapon models point down -Z, the body faces +Z.
    g.quaternion.copy(look).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI));
    g.updateMatrix();

    const main = V(0, 0, 0).applyMatrix4(g.matrix), other = w.bow ? w.nock!(p.charge).applyMatrix4(g.matrix) : V(...w.fore).applyMatrix4(g.matrix);
    if (p.reloading && !w.bow) other.lerp(pos.hips.clone().add(V(0.15, 0.12, 0.16)), 0.5 + 0.5 * Math.sin(performance.now() * 0.006));
    const right = w.bow ? other : main, left = w.bow ? main : leftOn ? other : pos.hips.clone().add(V(0.3, 0.12 + 0.05 * Math.sin(sway), 0.2 - this.vz * 0.02 * Math.sin(sway)));
    for (const [A, F, H, hand, side] of [['armL', 'foreL', 'handL', left, 1], ['armR', 'foreR', 'handR', right, -1]] as const) {
      const dir = hand.clone().sub(pos[A]).normalize(), wrist = hand.clone().addScaledVector(dir, -0.06);
      this.limb(A, F, H, wrist, 0.29, 0.26, V(side * 0.75, -1, -0.35), -1);
      // Turn the fist so its fingers close round the grip, barrel or blade.
      const barrel = w.melee || (side > 0 && !w.bow), idle = side > 0 && w.melee && !leftOn;
      if (idle) rot[H].copy(rot[F]);
      else this.aim(H, t1.copy(pos[H]).sub(pos[F]), V(0, barrel ? 0 : 1, barrel ? -1 : 0).applyQuaternion(g.quaternion));
    }

    // ---- write bones as parent-relative rotations
    for (const b of BONES) {
      const p0 = PARENT[b];
      if (p0) this.bones[b].quaternion.copy(rot[p0]).invert().multiply(rot[b]); else { this.bones[b].quaternion.copy(rot[b]); this.bones[b].position.copy(pos[b]); }
    }

    this.root.position.set(p.x, p.y, p.z);
    this.root.rotation.set(0, heading, 0);
    if (this.dead > 0) { // buckle, then topple
      const k = this.dead * this.dead * (3 - 2 * this.dead), a = k * 1.5 * this.fall;
      this.root.rotateX(a);
      this.root.position.y += 0.13 * k;
      this.root.position.x -= Math.sin(heading) * 0.55 * k * this.fall; this.root.position.z -= Math.cos(heading) * 0.55 * k * this.fall;
      g.visible = this.dead < 0.6;
    } else g.visible = true;
  }

  dispose() { this.mesh.skeleton.dispose(); this.root.removeFromParent(); }
}
