import * as THREE from 'three';
import type { PublicPlayer } from '../sim/snapshot';
import { weaponModel, type WeaponModel, type WeaponParts } from '../render/weaponModels';
import type { FighterModel } from './models';
import { finish } from '../../economy/dress';
import { WEAPONS } from '../sim/weapons';
import type { GunLoadout, Loadout } from '../sim/weapons';
import { BOLT, BOLT_TIME, BROKEN, CYLINDER, HINGE, MAGAZINE, RELOADS, SHELLS, BOX, STANAG, between, dropped, pumped, swung, contactOf, landing, letGo, stanceOf, step, type Drill, type HandKey } from './moves';
import { pose, type Down, type Motion, type Motions } from './motion';
import { BONES, type Bone } from './skeleton';

/** Beyond this distance a fighter uses the lighter mesh. */
const FAR = 13;

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const PARENT: Partial<Record<Bone, Bone>> = { spine: 'hips', chest: 'spine', head: 'chest', armL: 'chest', foreL: 'armL', handL: 'foreL', armR: 'chest', foreR: 'armR', handR: 'foreR', thighL: 'hips', shinL: 'thighL', footL: 'shinL', thighR: 'hips', shinR: 'thighR', footR: 'shinR' };
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));

const smooth = (v: number, a: number, b: number) => THREE.MathUtils.smoothstep(v, a, b), clamp = THREE.MathUtils.clamp;
const UP = V(0, 1, 0), t1 = V(), t2 = V(), t3 = V(), t4 = V(), mat = new THREE.Matrix4(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), e1 = new THREE.Euler();

/** Where a player's own view sits against the modelled eyes: a little up and forward, so broad shoulders and their armour stay out of the sights. */
const PERCH = V(0, 0.17, 0.07);

/** How thick the body is about each joint: what keeps it out of the ground when it lies there. Feet stand on their soles, see `ankle`. */
const THICK: Partial<Record<Bone, number>> = { hips: 0.12, spine: 0.12, chest: 0.13, head: 0.05, armL: 0.08, armR: 0.08, foreL: 0.05, foreR: 0.05, handL: 0.04, handR: 0.04, shinL: 0.07, shinR: 0.07 };
/** What the winners do, one after another, and the losers. */
const GLAD: readonly Motion[] = ['cheer', 'pump'], SORRY: readonly Motion[] = ['grieve'];
const acted = pose();

const same = (a: GunLoadout, l: Loadout) => [l.primary, l.secondary].some((b) => a.id === b.id && a.optic === b.optic && a.barrel === b.barrel && a.magazine === b.magazine);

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
  private up = 0; private hot = 0; private draw = 0; private bolt = 9; private load = -1; private loadK = 0;
  private air = 0; private land = 9; private grounded = true; private turn = 0; private gait = 1;
  /** Standing, the feet keep their ground while the body turns above them, then step round. */
  private feet = 0; private pace = 9; private heading?: number; private spin = 0; private bank = 0; private halt = 9; private going = false; private drop = { depth: 0, time: 0.36 };

  /** `blade` recolours the ada, for the player's own cosmetics. Without `motions` a fighter topples stiffly and takes victory and defeat alike. */
  constructor(private model: FighterModel, private parts: WeaponParts, private blade: string | null = null, private motions: Motions | null = null) {
    this.mesh = new THREE.SkinnedMesh(model.near, model.materials);
    for (const b of BONES) { this.bones[b] = new THREE.Bone(); const p = PARENT[b]; if (p) this.bones[p].add(this.bones[b]); }
    for (const b of BONES) { const p = PARENT[b]; this.bones[b].position.copy(model.frame.joints[b]); if (p) this.bones[b].position.sub(model.frame.joints[p]); }
    for (const [mid, end, [a, b]] of [['foreL', 'handL', model.frame.arm], ['foreR', 'handR', model.frame.arm], ['shinL', 'footL', model.frame.leg], ['shinR', 'footR', model.frame.leg]] as const) { this.bones[mid].position.set(0, -a, 0); this.bones[end].position.set(0, -b, 0); } // limbs hang straight, whatever the bind pose
    this.mesh.add(this.bones.hips);
    this.mesh.updateMatrixWorld(true);
    const all = BONES.map((b) => this.bones[b]), inverses = [...model.frame.inverses];
    model.frame.drape?.forEach((c, i) => { // loose cloth: a chain of bones from the hips
      let from: THREE.Object3D = this.bones.hips, at = model.frame.joints.hips; const bones = c.slice(0, -1).map((h) => { const b = new THREE.Bone(); b.position.copy(h).sub(at); from.add(b); from = b; at = h; all.push(b); inverses.push(new THREE.Matrix4().makeTranslation(-h.x, -h.y, -h.z)); return b; });
      this.drapes.push({ bones, start: c[0].clone().sub(model.frame.joints.hips), long: bones.map((_, k) => c[k].distanceTo(c[k + 1])), side: i ? -1 : 1, now: bones.map(() => 0), speed: bones.map(() => 0) });
    });
    this.mesh.bind(new THREE.Skeleton(all, inverses), new THREE.Matrix4());
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    // One generous bound: skinned bounds would otherwise be recomputed from every vertex.
    this.mesh.boundingSphere = new THREE.Sphere(V(0, 0.9, 0), 1.6);
    this.root.add(this.mesh);
  }

  private drapes: { bones: THREE.Bone[]; start: THREE.Vector3; long: number[]; side: 1 | -1; now: number[]; speed: number[] }[] = [];
  /** Cloth hangs straight down, unless a leg on its side of the body holds it off or it reaches the ground, where it lies. It swings to rest. Angles are about the hips, forward from their own down. */
  private drape(dt: number, ground: number) {
    const { rot, root } = this, hips = q1.copy(root.quaternion).multiply(rot.hips), down = t1.set(0, -1, 0).applyQuaternion(q2.copy(hips).invert()), flat = Math.hypot(down.y, down.z), fall = flat > 0.25 ? Math.atan2(down.z, -down.y) : 0;
    const own = q2.copy(rot.hips).invert(), bend = (b: Bone) => { t2.set(0, -1, 0).applyQuaternion(rot[b]).applyQuaternion(own); return Math.atan2(t2.z, -t2.y); }, thighs = [bend('thighL'), bend('thighR')], shins = [bend('shinL'), bend('shinR')];
    const ax = t3.set(0, -1, 0).applyQuaternion(hips).y, az = t4.set(0, 0, 1).applyQuaternion(hips).y, trail = clamp(this.vz * 0.05, -0.2, 0.35); // how much a step down or forward along the hips takes one down in the world
    for (const d of this.drapes) {
      root.updateMatrix(); let y = t2.copy(d.start).applyQuaternion(rot.hips).add(this.pos.hips).applyMatrix4(root.matrix).y - ground, before = 0;
      d.bones.forEach((b, k) => {
        const legs = k < 2 ? thighs : shins, leg = clamp(d.side > 0 ? Math.max(...legs) : Math.min(...legs), -1.9, 1.9), off = (a: number) => (d.side > 0 ? Math.max(a, leg) : Math.min(a, leg));
        d.speed[k] += ((off(fall - trail) - d.now[k]) * 170 - d.speed[k] * 15) * dt; let a = off(d.now[k] + d.speed[k] * dt); const drop = (v: number) => (ax * Math.cos(v) + az * Math.sin(v)) * d.long[k];
        if (y + drop(a) < 0.03) for (let i = 1; i <= 36; i++) { const out = a + d.side * i * 0.09, back = a - d.side * i * 0.09, way = drop(out) > drop(back) ? 0.09 : -0.09; let clear = a + d.side * way * i, under = clear - d.side * way; if (y + drop(clear) < 0.03 && i < 36) continue; for (let n = 0; n < 8; n++) { const half = (clear + under) / 2; if (y + drop(half) >= 0.03) clear = half; else under = half; } a = clear; d.speed[k] = 0; break; } // just touching
        d.now[k] = a; b.quaternion.setFromAxisAngle(t2.set(1, 0, 0), before - a); y += drop(a); before = a;
      });
    }
  }
  /** Fix something modelled in the body's own space to a bone. */
  pin(o: THREE.Object3D, b: Bone) { const g = new THREE.Group(); g.matrixAutoUpdate = false; g.matrix.copy(this.model.frame.inverses[BONES.indexOf(b)]); g.add(o); this.bones[b].add(g); }
  /** Puts on what `make` gives, or takes it off. Hidden from the wearer's own eyes, where it would fill the picture. */
  armour(on: boolean, make: () => THREE.Object3D) { if (on && !this.plate) this.pin((this.plate = make()), 'chest'); if (this.plate) this.plate.visible = on && !this.first; }
  private plate: THREE.Object3D | null = null;
  kick() { this.recoil = 1; this.hot = 1.3; if (this.weapon?.id === 'longrifle') this.bolt = 0; }
  /** Struck: the upper body jerks back. */
  hit(head: boolean, from?: [number, number]) {
    this.flinch = head ? 1 : 0.65; const h = this.heading ?? 0; let x = 0, z = 1;
    if (from) { const dx = from[0] - this.root.position.x, dz = from[1] - this.root.position.z, d = Math.hypot(dx, dz) || 1; x = (dx * Math.cos(h) - dz * Math.sin(h)) / d; z = (dx * Math.sin(h) + dz * Math.cos(h)) / d; }
    this.blow = [x, z]; this.twist = x * 0.5 + (Math.random() - 0.5) * 0.5;
  }
  /** Which side the last blow came from, seen by this fighter: to the left, and to the front. The body is thrown the other way. */
  private blow: [number, number] = [0, 1];
  /** How the round ended for this fighter, while there is nothing left to do but show it. */
  mood: 'won' | 'lost' | null = null;
  private down: Down | null = null; private fallen = 0; private show = 0; private played = 0; private turnOf = Math.floor(Math.random() * 4);
  /** The gun after the hand has let it go, where the world is and not the body: from here, to there, in so many seconds. */
  private loose: { t: number; from: THREE.Vector3; to: THREE.Vector3; turn: THREE.Quaternion; flat: THREE.Quaternion } | null = null;
  /** It drops out of the hand to that side of the body, clear of the arms, and lies there on its flank until the fighter is back. */
  private letFall(dt: number, ground: number) {
    const g = this.weapon!.group, { root } = this; root.updateMatrix(); q1.copy(root.quaternion).invert();
    if (!this.loose) {
      const from = g.position.clone().applyMatrix4(root.matrix), turn = root.quaternion.clone().multiply(g.quaternion), side = this.weapon!.bow ? 1 : -1, h = this.heading ?? 0;
      const out = side * ((from.x - root.position.x) * Math.cos(h) - (from.z - root.position.z) * Math.sin(h)), push = side * Math.max(0, 0.68 - out), to = from.clone().add(t1.set(Math.cos(h) * push, 0, -Math.sin(h) * push));
      // The barrel keeps its heading; the flank that is nearer the ground goes down.
      const ahead = V(0, 0, -1).applyQuaternion(turn).setY(0), up = V(1, 0, 0).applyQuaternion(turn).y < 0 ? -1 : 1; if (ahead.lengthSq() < 0.01) ahead.set(Math.sin(h), 0, Math.cos(h)); ahead.normalize();
      const x = V(0, up, 0), z = ahead.negate(), flat = new THREE.Quaternion().setFromRotationMatrix(mat.makeBasis(x, z.clone().cross(x), z));
      g.position.set(0, 0, 0); g.quaternion.identity(); g.updateMatrixWorld(true); const inv = g.matrixWorld.clone().invert(), box = new THREE.Box3(), part = new THREE.Box3();
      g.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); box.union(part.copy(m.geometry.boundingBox!).applyMatrix4(mat.multiplyMatrices(inv, m.matrixWorld))); });
      to.y = box.isEmpty() ? 0.03 : up > 0 ? -box.min.x : box.max.x; this.loose = { t: 0, from, to, turn, flat };
    }
    const l = this.loose, s = letGo(l.from.y - ground - l.to.y, (l.t += dt)); g.visible = true;
    g.position.lerpVectors(l.from, l.to, s.k).setY(ground + l.to.y + s.y).sub(root.position).applyQuaternion(q1); g.quaternion.copy(q1).multiply(q2.copy(l.turn).slerp(l.flat, smooth(s.k, 0, 1)));
  }
  /** Lay what was acted over the pose, as far as `k`, with the body on the ground and the gun still in the hand that held it. */
  private act(k: number) {
    const { pos, rot } = this, { joints, arm, leg, ankle, handed } = { ...this.model.frame, handed: this.weapon!.bow ? 'handL' : 'handR' } as const, g = this.weapon!.group;
    const held = q3.copy(rot[handed]).invert(), at = g.position.clone().sub(pos[handed]).applyQuaternion(held), as = held.clone().multiply(g.quaternion);
    BONES.forEach((b, i) => rot[b].slerp(acted.turn[i], k)); pos.hips.x += (acted.way[0] - pos.hips.x) * k; pos.hips.z += (acted.way[1] - pos.hips.z) * k;
    let low = Infinity;
    for (const b of BONES) {
      const p = PARENT[b]; if (p) { const long = b.startsWith('fore') ? arm[0] : b.startsWith('hand') ? arm[1] : b.startsWith('shin') ? leg[0] : b.startsWith('foot') ? leg[1] : 0; if (long) pos[b].set(0, -long, 0); else pos[b].copy(joints[b]).sub(joints[p]); pos[b].applyQuaternion(rot[p]).add(pos[p]); }
      if (b.startsWith('foot')) { for (const z of [-0.06, 0.15]) low = Math.min(low, pos[b].y + t1.set(0, -ankle, z).applyQuaternion(rot[b]).y); } else if (THICK[b]) low = Math.min(low, pos[b].y - THICK[b]);
    }
    const lift = -low * k; for (const b of BONES) pos[b].y += lift;
    g.quaternion.copy(rot[handed]).multiply(as); g.position.copy(at.applyQuaternion(rot[handed]).add(pos[handed])); g.updateMatrix();
  }
  /** The left arm throws. */
  toss() { this.throwT = 0; }
  private throwT = 9;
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

  /** The magazine is in the gun, or in the hand at `at`, or out of sight at the belt. */
  private carry(m: THREE.Object3D, at: THREE.Vector3, g: THREE.Group) {
    const t = this.load, M = this.weapon!.id === 'carbine' ? STANAG : this.weapon!.id === 'marksman' ? BOX : MAGAZINE, held = t > M.out && t < M.in; m.visible = !(t > M.gone && t < M.fresh);
    if (held) m.position.copy(at).applyMatrix4(mat.copy(g.matrix).invert()).sub(t1.fromArray(M.at)); else m.position.set(0, 0, 0);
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

  /** What the player's own guns are fitted with. Their gun is always drawn in full; of others, only its kind is known. */
  gear: Loadout | null = null;
  private fitted: GunLoadout | null = null;
  /** The gun in hand is the mesh with its moving part. */
  private full = false;
  private arm(id: PublicPlayer['weapon'], full: boolean) {
    if (this.weapon) this.root.remove(this.weapon.group);
    const l = this.gear; this.fitted = l ? (l.primary.id === id ? l.primary : l.secondary.id === id ? l.secondary : null) : null;
    this.weapon = weaponModel(this.fitted ?? id, this.parts, !full); this.full = full;
    this.weapon.group.traverse((o) => { o.castShadow = true; const m = o as THREE.Mesh; if (this.blade && id === 'ada' && m.isMesh) m.material = finish(m.material as THREE.Material, this.blade, 0.85); });
    this.root.add(this.weapon.group);
  }

  /** Seen through this fighter's own eyes: the head is not drawn and the weapon is carried where they can see it. */
  first = false;
  /** Bring the body under a camera at its eyes, and while aiming bring the sights onto the middle of the picture. */
  under(eye: THREE.Vector3, ahead: THREE.Vector3) {
    this.root.updateMatrixWorld(true); const w = this.weapon!, at = t1.copy(this.model.frame.eye).applyQuaternion(this.rot.head).add(this.pos.head).add(PERCH); this.root.localToWorld(at); const move = t2.copy(eye).sub(at);
    if (!w.melee && !w.bow) { const s = w.group.localToWorld(t3.set(0, w.sight[0], 0)).add(move).sub(eye), k = this.up * this.ads * (1 - this.loadK); move.addScaledVector(s.addScaledVector(ahead, -s.dot(ahead)), -k); }
    this.root.position.add(move); this.root.updateMatrixWorld(true);
  }

  /** `loaded` is how far a reload has come, 0..1, when it is known; otherwise it is timed from here. */
  update(p: PublicPlayer, dt: number, distance = 0, loaded = -1) {
    dt = Math.min(dt, 0.05);
    this.mesh.geometry = distance > FAR + (this.mesh.geometry === this.model.far ? -1 : 1) ? this.model.far : this.model.near;
    this.mesh.castShadow = distance < 22; // farther shadows fall outside the live shadow's reach
    // ---- reload and weapon in hand
    const drilling = p.reloading && p.alive;
    if (!this.weapon || this.weapon.id !== p.weapon) { this.draw = this.weapon ? 1 : 0; this.bolt = 9; this.load = -1; this.loadK = 0; this.arm(p.weapon, !!this.gear); }
    else if (this.fitted && this.gear && !same(this.fitted, this.gear)) this.arm(p.weapon, true); // refitted between lives
    if (!drilling) { this.load = -1; if (this.full && this.weapon!.moves && distance > FAR + 2) this.arm(p.weapon, false); }
    else {
      if (this.load < 0) { this.load = 0; if (this.weapon!.moves && distance < FAR && !this.full) this.arm(p.weapon, true); } // its magazine comes out, its pump slides, or it opens
      this.load = loaded >= 0 ? loaded : Math.min(1, this.load + dt / WEAPONS[p.weapon].reload); this.bolt = 9;
    }
    this.loadK = damp(this.loadK, drilling ? 1 : 0, 22, dt); this.bolt += dt; this.draw = damp(this.draw, 0, 9, dt);
    this.dead = p.alive ? 0 : Math.min(1, this.dead + dt * 1.7);
    if (p.alive) { this.down = null; this.fallen = 0; } else { if (!this.lag) this.fallen = 0; if (!this.lag && this.motions) this.down = this.blow[1] < -0.2 ? 'pitched' : Math.random() < 0.55 ? 'knees' : null; if (!this.lag && this.motions && !this.down) this.fall = -1; this.fallen += dt; } // from the front, thrown back or brought to the knees
    if (p.alive && this.lag) { this.lag = 0; this.fall = Math.random() < 0.5 ? 1 : -1; }
    if (!p.alive) this.lag = 1;
    this.throwT += dt;
    if (p.grounded && !this.grounded && this.air > 0.35) { this.land = 0; this.drop = landing(Math.hypot(p.vx, p.vz), this.air); }
    this.grounded = p.grounded; this.air = damp(this.air, p.grounded || !p.alive ? 0 : 1, p.grounded ? 16 : 9, dt); this.land += dt;
    const dip = this.land < this.drop.time ? Math.sin((this.land / this.drop.time) * Math.PI) * this.drop.depth : 0;
    this.crouch = damp(this.crouch, p.alive ? 1.66 - p.eye : this.dead < 0.5 ? 0.35 : 0.04, p.alive ? 14 : 8, dt);
    const crouch = this.crouch + dip * (1 - Math.min(1, this.crouch));
    this.slide = damp(this.slide, p.stance === 2 && p.alive ? 1 : 0, 12, dt);
    this.ads = damp(this.ads, p.ads, 16, dt); this.hot = Math.max(0, this.hot - dt);
    this.up = damp(this.up, drilling ? 0 : Math.max(this.ads, this.hot > 0 ? 0.85 : 0), this.hot > 0 ? 24 : 10, dt);
    this.recoil = damp(this.recoil, 0, 14, dt); this.flinch = damp(this.flinch, 0, 8, dt);

    // Velocity in the fighter's own frame. The model faces +Z; the sim's yaw 0 faces -Z.
    const heading = p.yaw + Math.PI, s = Math.sin(heading), c = Math.cos(heading);
    const toX = p.alive ? p.vx * c - p.vz * s : 0, toZ = p.alive ? p.vx * s + p.vz * c : 0, push = clamp((toZ - this.vz) * 0.06, -0.16, 0.16), veer = clamp((toX - this.vx) * 0.05, -0.12, 0.12);
    this.vx = damp(this.vx, toX, 12, dt); this.vz = damp(this.vz, toZ, 12, dt);
    const speed = Math.hypot(this.vx, this.vz), sprint = speed > 5.1 && this.slide < 0.3 ? 1 : 0;
    this.run = damp(this.run, sprint, 9, dt);
    const move = smooth(speed, 0.1, 1.3) * (1 - this.slide) * (1 - this.air), run = smooth(speed, 2.2, 4.6), stance = stanceOf(speed), contact = contactOf(speed) * (1 - crouch * 0.2);
    if (speed > 0.12) this.phase = (this.phase + (dt * speed * stance) / contact) % 1;
    // Coming to a stop from a run, the foot that is behind steps up beside the other instead of sliding there.
    if (speed > 1.6) this.going = true; else if (this.going && speed < 0.9) { this.going = false; this.halt = 0; } this.halt += dt; const trail = this.phase < 0.5 ? -1 : 1;
    // Hips swing towards the way of travel; walking backwards they turn the other way, so the feet never cross.
    const back = this.vz < -0.4 ? -1 : 1; this.gait = damp(this.gait, back, 9, dt);
    this.turn = damp(this.turn, speed > 0.4 ? clamp(Math.atan2(this.vx * back, Math.abs(this.vz) + 0.001), -1.2, 1.2) * 0.72 * (1 - this.slide) : 0, 9, dt);
    // Turning on the spot.
    const spin = this.heading === undefined ? 0 : Math.atan2(Math.sin(heading - this.heading), Math.cos(heading - this.heading)); this.heading = heading;
    // Into a turn the whole body leans, more the faster it goes; a raised gun keeps it upright. Kept small, so the head stays where the server looks for a hit.
    this.bank = damp(this.bank, p.grounded ? clamp(this.spin * speed * 0.005, -0.075, 0.075) * (this.vz > 0 ? 1 : -1) * (1 - this.up * 0.7) * (1 - this.slide) : 0, 7, dt);
    this.spin = damp(this.spin, dt > 0 ? clamp(spin / dt, -6, 6) : 0, 12, dt);
    if (speed > 0.3 || !p.alive || this.air > 0.3) { this.feet = damp(this.feet, 0, 12, dt); this.pace = 9; }
    else {
      this.feet = clamp(this.feet - spin, -1, 1);
      if (this.pace > 0.42 && Math.abs(this.feet) > 0.55) this.pace = 0;
      if (this.pace < 0.42) { this.pace += dt; this.feet = damp(this.feet, 0, 11, dt); }
    }

    const { pos, rot } = this, { joints, arm, leg, hips, ankle, apart, hold, eye } = this.model.frame, w = this.weapon!, g = w.group;
    const face = w.melee ? 1 : -1; // a shot is taken with the left shoulder forward
    const TAU = Math.PI * 2, wave = Math.cos(this.phase * TAU), over = Math.cos((this.phase - stance / 2) * TAU), beat = Math.cos((this.phase - stance / 2) * TAU * 2), clock = performance.now() * 0.001;
    // A walk rises over the planted leg; a run sinks onto it and floats between.
    this.bob = move * beat * (0.017 * (1 - run) - (0.02 + 0.004 * this.run) * run);
    const still = (1 - move) * (1 - this.dead), breath = Math.sin(clock * 1.55 + this.fall * 2) * still, shift = Math.sin(clock * 0.43 + this.fall) * still;
    // Crouched, the hips stay well off the ground and the body leans over them, on one knee when still: the head is as low as if it sat, which is where a hit is looked for.
    const squat = 1 - this.slide, lean = this.run * 0.2 + clamp(this.vz * 0.02, -0.08, 0.1) + push - this.slide * 0.5 + crouch * (0.35 + 0.6 * squat), open = 1 - this.run;
    const gait = this.gait * move, set = 0.28 * face * open * (1 - move * 0.6);
    pos.hips.set((0.02 - 0.008 * run) * over * move + shift * 0.018, hips - crouch * (0.88 - 0.19 * squat) + this.slide * 0.02 + this.bob - move * (0.02 + 0.012 * run) - this.air * 0.03, -crouch * (0.12 + 0.24 * squat) - this.slide * 0.1);
    rot.hips.setFromEuler(e1.set(lean * 0.4, set + this.turn + this.feet * 0.6 - wave * (0.1 + 0.08 * run) * gait, -this.vx * 0.012 + over * 0.045 * move + shift * 0.02, 'YXZ'));
    const child = (b: Bone, p0: Bone) => pos[b].copy(joints[b]).sub(joints[p0]).applyQuaternion(rot[p0]).add(pos[p0]);
    child('spine', 'hips'); rot.spine.setFromEuler(e1.set(lean * 0.8 - p.pitch * 0.25 + breath * 0.006, 0.3 * face * open + this.turn * 0.45 + this.feet * 0.25, -over * 0.02 * move - veer * 0.6, 'YXZ'));
    const guard = w.melee ? 1 : 0.45; // both hands on a gun hold the shoulders still
    child('chest', 'spine'); rot.chest.setFromEuler(e1.set(lean - this.flinch * 0.42 * this.blow[1] - p.pitch * 0.55 + breath * 0.014 + dip * 0.5 - this.recoil * 0.035, (w.melee ? 0.35 : -0.42) * open + this.turn * 0.1 + wave * (0.12 + 0.12 * run) * gait * guard + this.flinch * this.twist * 0.7 - this.spin * 0.012, -this.vx * 0.014 - veer - over * 0.015 * move + this.flinch * 0.36 * this.blow[0], 'YXZ'));
    const watch = drilling ? this.loadK * smooth(this.load, 0.02, 0.15) * (1 - smooth(this.load, 0.75, 0.95)) : 0; // eyes on the work
    child('head', 'chest'); rot.head.setFromEuler(e1.set(-p.pitch * 0.9 - this.flinch * 0.3 + this.up * 0.07 + watch * 0.34 + this.run * 0.06, this.up * -0.1 + watch * 0.12 + clamp(this.spin * 0.03, -0.18, 0.18), this.up * -0.09 + veer * 0.4, 'YXZ'));

    // ---- legs
    const way = speed > 0.05 ? 1 / speed : 0, dx = this.vx * way, dz = this.vz * way, roll = this.gait > 0 ? this.gait * Math.abs(dz) + (1 - Math.abs(dz)) * 0.45 : this.gait * 0.35;
    for (const [T, S, F, off, side] of [['thighL', 'shinL', 'footL', 0, 1], ['thighR', 'shinR', 'footR', 0.5, -1]] as const) {
      child(T, 'hips');
      const q = step((this.phase + off) % 1, stance, run), along = q.along * contact * move, wide = apart * (1 - 0.35 * run * Math.abs(dz) * move) + crouch * 0.08;
      let toe = q.pitch * roll * move, y = ankle + q.lift * move * (roll > 0.4 ? 1 : 0.55);
      // Turning on the spot, first one foot steps and then the other.
      const lifted = this.pace < 0.42 ? Math.max(0, Math.sin((this.pace / 0.42) * TAU) * (Math.sign(this.feet || 1) * side)) : 0; y += lifted * 0.06 * (1 - move); if (this.halt < 0.28 && side === trail) y += Math.sin((this.halt / 0.28) * Math.PI) * 0.09 * (1 - this.air);
      const foot = V(side * wide + dx * along, 0, (side > 0 ? 0.11 : -0.12) * (1 - move) + dz * along - crouch * (0.05 + 0.1 * squat * move) + crouch * (side > 0 ? 0.24 : -0.62) * (1 - move));
      // The foot rolls over its ball to push off, and over its heel as it lands.
      y += toe > 0 ? Math.sin(toe) * 0.14 : Math.sin(-toe) * 0.05; if (toe > 0) foot.z += (1 - Math.cos(toe)) * 0.14 * Math.sign(this.gait);
      foot.y = y; foot.applyAxisAngle(UP, this.feet);
      if (this.air > 0.01) { foot.lerp(V(side * (apart + 0.03), ankle + (side > 0 ? 0.26 : 0.13), side > 0 ? 0.17 : -0.24), this.air); toe += ((side > 0 ? 0.25 : 0.65) - toe) * this.air; }
      if (this.slide > 0.01) foot.lerp(V(side * 0.12, side > 0 ? 0.16 : 0.1, side > 0 ? 0.78 : 0.42), this.slide);
      const point = this.turn * 0.9 + this.feet + side * 0.2 * (1 - 0.6 * move);
      this.limb(T, S, F, foot, ...leg, V(side * 0.16 + Math.sin(this.turn + this.feet), 0.1, 1), 1);
      rot[F].setFromEuler(e1.set(toe * (1 - this.slide) - this.slide * 0.7, point, 0, 'YXZ'));
    }

    // ---- weapon and arms
    child('armL', 'chest'); child('armR', 'chest');
    const pivot = V(shift * 0.01, 1.42 - crouch * 0.9 + this.bob * 0.7 + breath * 0.004, this.slide * -0.25), pitch = -p.pitch;
    const drill: Drill | null = this.loadK > 0.02 && this.load >= 0 ? (w.shells ? SHELLS : w.id === 'revolver' ? CYLINDER : w.id === 'sawnoff' ? BROKEN : RELOADS[p.weapon]) ?? null : this.bolt < BOLT_TIME && w.id === 'longrifle' ? BOLT : null, T0 = drill === BOLT ? this.bolt / BOLT_TIME : this.load, much = drill === BOLT ? 1 : this.loadK;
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
      const pump = T < 0 ? wave * gait * (0.05 + 0.13 * run) : 0; // the sword arm swings with the stride
      grip.set(f[0], f[1] + Math.abs(pump) * 0.25, f[2] + pump);
      look.setFromEuler(e1.set(-f[3] + pitch * 0.6 - pump * 0.8, f[4], f[5], 'YXZ'));
      leftOn = cleave && T >= 0; if (this.first) { grip.y += 0.16; grip.z += 0.14; grip.add(PERCH); }
    } else if (w.bow) {
      const a = Math.max(this.ads * 0.4, p.charge);
      grip.set(0.06 + 0.1 * (1 - a), -0.28 + 0.27 * a, 0.42 + 0.12 * a);
      look.setFromEuler(e1.set(pitch + (1 - a) * 0.5, (1 - a) * -0.35, 0.18, 'YXZ'));
      w.setDraw?.(p.reloading ? -1 : p.charge); grip.applyAxisAngle(V(1, 0, 0), pitch * (1 - this.run)); if (this.first) { grip.y += 0.1 * (1 - a); grip.z += 0.06; grip.add(PERCH); }
    } else {
      // At rest the muzzle hangs low; in a fight the stock comes up until the sights are before the eye.
      const a = this.up * (1 - this.run), low = this.first ? 0 : (1 - this.up) * (1 - this.run), jog = wave * gait * run;
      grip.set(-0.17 + jog * 0.012, -0.2 - low * 0.05 - this.run * 0.05 + Math.abs(jog) * 0.012, 0.29 - this.recoil * 0.05);
      look.setFromEuler(e1.set(pitch * open + this.run * (this.first ? 0.25 : 0.5) + low * 0.3 - this.recoil * 0.06 + breath * 0.008 + jog * 0.03, this.run * (0.85 + jog * 0.09) + low * 0.2 - clamp(this.spin * 0.02, -0.12, 0.12), jog * 0.05, 'YXZ'));
      grip.applyAxisAngle(V(1, 0, 0), pitch * open);
      if (a > 0.01 || this.first) {
        const from = eye.clone().applyQuaternion(rot.head).add(pos.head).sub(pivot); if (this.first) from.add(PERCH); const at = from.clone().sub(V(0.012, w.sight[0] + 0.008, -(w.sight[1] + 0.1) + this.recoil * 0.045).applyQuaternion(look));
        // Through one's own eyes the gun rides low on the right, drops a little at a run, and swings with the stride.
        if (this.first) { grip.copy(from).add(V(-0.115 + jog * 0.014, -0.17 - w.sight[0] * 0.4 - this.run * 0.05 + Math.abs(jog) * 0.012 + breath * 0.002, 0.27 - this.recoil * 0.05).applyAxisAngle(V(1, 0, 0), pitch * open)); grip.lerp(at, this.ads * a); } else grip.lerp(at, a);
      }
    }
    if (this.draw > 0.01) { grip.y -= this.draw * 0.32; grip.z -= this.draw * 0.06; look.premultiply(q2.setFromEuler(e1.set(this.draw * 0.9, 0, 0))); } // brought up from the hip
    if (drill) {
      const [A, B, k] = between(drill.gun, T0), v = (i: number) => ((A[i] as number) + ((B[i] as number) - (A[i] as number)) * k) * much;
      grip.x += v(1); grip.y += v(2); grip.z += v(3); look.multiply(q2.setFromEuler(e1.set(v(4), v(5), v(6), 'YXZ')));
    }
    g.position.copy(pivot).add(grip);
    if (w.melee && this.first) { const S = pos.armR, far = g.position.distanceTo(S), reach = (arm[0] + arm[1]) * 0.98 + hold.handR.length() * 0.8; if (far > reach) g.position.sub(S).multiplyScalar(reach / far).add(S); } // the hand never leaves the handle
    // Weapon models point down -Z, the body faces +Z.
    g.quaternion.copy(look).multiply(q2.setFromAxisAngle(UP, Math.PI));
    g.updateMatrix();

    const main = V(0, 0, 0).applyMatrix4(g.matrix), other = w.bow ? w.nock!(p.charge).applyMatrix4(g.matrix) : V(...w.fore).applyMatrix4(g.matrix), sway = -wave * gait;
    const right = w.bow ? other : main, left = w.bow ? main : leftOn ? other : pos.hips.clone().add(V(0.3, 0.12 + 0.07 * run + 0.05 * Math.abs(sway), 0.14 + 0.08 * run + sway * (0.1 + 0.16 * run)));
    /** Where a drill wants a hand, and how much it is still on its own hold there. */
    const busy = (keys: readonly HandKey[], home: THREE.Vector3): number => {
      const [A, B, k] = between(keys, T0), at = ([, space, x = 0, y = 0, z = 0]: HandKey) => space === 'home' ? home.clone() : space === 'gun' ? V(x, y, z).applyMatrix4(g.matrix) : V(x, y, z).add(pos[space]);
      const go = at(A).lerp(at(B), k), own = (A[1] === 'home' ? 1 - k : 0) + (B[1] === 'home' ? k : 0); home.lerp(go, much); return 1 - (1 - own) * much;
    };
    for (const [A, F, H, hand, side] of [['armL', 'foreL', 'handL', left, 1], ['armR', 'foreR', 'handR', right, -1]] as const) {
      if (this.dead > 0.35) { // the grip is gone: the arms fall open
        this.limb(A, F, H, hand.clone().lerp(V(side * 0.52, side * this.fall > 0 ? 1.7 : 1.02, 0.04), Math.min(1, (this.dead - 0.35) * 2.2)), ...arm, V(side, -0.4, 0), -1); rot[H].copy(rot[F]);
        continue;
      }
      if (side > 0 && this.throwT < 0.5) { // drawn back past the ear, then flung forward
        const T = this.throwT / 0.5, S = pos[A], keys = [[0, 0.1, -0.2, 0.25], [0.35, 0.18, 0.36, -0.2], [0.62, 0.02, 0.3, 0.46], [1, -0.04, -0.12, 0.42]]; let i = 0; while (i < 2 && T > keys[i + 1][0]) i++;
        const a = keys[i], b = keys[i + 1], k = THREE.MathUtils.smoothstep(T, a[0], b[0]), at = V(S.x + a[1] + (b[1] - a[1]) * k, S.y + a[2] + (b[2] - a[2]) * k, S.z + a[3] + (b[3] - a[3]) * k).lerp(hand, Math.max(0, (T - 0.8) / 0.2));
        this.limb(A, F, H, at, ...arm, V(0.75, -0.6, -0.35), -1); rot[H].copy(rot[F]); continue;
      }
      if (w.melee) { // the hand keeps in line with its forearm
        const idle = side > 0 && !leftOn, dir = hand.clone().sub(pos[A]).normalize();
        this.aim(H, dir, V(0, 0, -1).applyQuaternion(g.quaternion));
        this.limb(A, F, H, idle ? hand : hold[H].clone().applyQuaternion(rot[H]).negate().add(hand), ...arm, V(side * 0.75, -1, -0.35), -1);
        if (idle) rot[H].copy(rot[F]);
        continue;
      }
      // Guns and bows: the right hand and the bow hand stand up behind the grip, the left lies under the barrel with its fingers across.
      const under = side > 0 && !w.bow, at = hand.clone();
      this.aim(H, (under ? V(0.8, 0.12, -0.6) : V(side * 0.12, -0.12, -1)).applyQuaternion(g.quaternion), (under ? V(0, 0, -1) : V(0, 1, 0)).applyQuaternion(g.quaternion));
      if (under) { const wrist = hold[H].clone().applyQuaternion(rot[H]).negate(), reach = (arm[0] + arm[1]) * 0.97; for (let k = 1; k > 0.4 && t1.copy(at).add(wrist).distanceTo(pos[A]) > reach; k -= 0.04) at.lerpVectors(main, hand, k); } // no further out than the arm goes
      if (drill) {
        const own = busy(side > 0 ? drill.left : drill.right, at);
        if (own < 0.999) { q3.copy(rot[H]); this.aim(H, at.clone().sub(pos[A]).normalize(), V(-side * 0.25, 1, 0.1)); rot[H].slerp(q3, own); }
        if (side > 0 && w.magazine) this.carry(w.magazine, at, g);
      }
      this.limb(A, F, H, hold[H].clone().applyQuaternion(rot[H]).negate().add(at), ...arm, V(side * 0.75, -1, -0.35), -1);
    }
    if (w.pump) w.pump.position.z = drill === SHELLS ? pumped(T0) : 0;
    if (w.drum) w.drum.position.x = drill === CYLINDER ? -swung(T0) : 0;
    if (w.barrels) { const a = drill === BROKEN ? -dropped(T0) : 0, [y, z] = HINGE; w.barrels.rotation.x = a; w.barrels.position.set(0, y - y * Math.cos(a) + z * Math.sin(a), z - y * Math.sin(a) - z * Math.cos(a)); }
    if (w.magazine && !drill) { w.magazine.position.set(0, 0, 0); w.magazine.visible = true; }

    // ---- what was acted: going down, and how the end of a round is taken
    const idle = this.mood && this.motions && p.alive && !this.first && p.grounded && speed < 0.4 && this.hot === 0 && !drilling && p.ads < 0.2 && p.swing < 0 && p.stance === 0; this.show = damp(this.show, idle ? 1 : 0, idle ? 5 : 12, dt);
    if (this.down) { this.motions!.down(this.down, this.fallen, acted); this.act(Math.min(1, this.fallen * 9)); }
    else if (this.show > 0.01 && this.motions) {
      const list = this.mood === 'lost' ? SORRY : GLAD, now = list[this.turnOf % list.length], long = this.motions.length(now); this.played += dt; this.motions.at(now, this.played, acted, list === SORRY);
      acted.way[0] = acted.way[1] = 0; this.act(this.show * (list === SORRY ? 1 : THREE.MathUtils.smoothstep(this.played, 0, 0.3) * (1 - THREE.MathUtils.smoothstep(this.played, long - 0.35, long))));
      if (list === GLAD && this.played > long) { this.played = 0; this.turnOf++; }
    } else this.played = 0;

    this.bones.head.scale.setScalar(this.first && p.alive ? 0.001 : 1);
    // ---- write bones as parent-relative rotations
    for (const b of BONES) {
      const p0 = PARENT[b];
      if (p0) this.bones[b].quaternion.copy(rot[p0]).invert().multiply(rot[b]); else { this.bones[b].quaternion.copy(rot[b]); this.bones[b].position.copy(pos[b]); }
    }

    this.root.position.set(p.x, p.y, p.z);
    this.root.rotation.set(0, heading, -this.bank * (1 - this.dead));
    if (this.dead > 0 && !this.down) { // buckle, then topple
      const k = this.dead * this.dead * (3 - 2 * this.dead), a = k * 1.5 * this.fall;
      this.root.rotateX(a);
      this.root.position.y += 0.13 * k;
      this.root.position.x -= Math.sin(heading) * 0.55 * k * this.fall; this.root.position.z -= Math.cos(heading) * 0.55 * k * this.fall;
    }
    if (p.alive) { this.loose = null; g.visible = true; } else if (this.loose || this.fallen > 0.28) this.letFall(dt, p.y);
    if (this.drapes.length) this.drape(dt, p.y);
  }

  dispose() { this.mesh.skeleton.dispose(); this.root.removeFromParent(); }
}
