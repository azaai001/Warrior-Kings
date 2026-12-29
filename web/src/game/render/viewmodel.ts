import * as THREE from 'three';
import type { Models } from '../character/models';
import type { House } from './materials';
import type { Body } from '../sim/player';
import { CLEAVE, stats, type GunLoadout } from '../sim/weapons';
import { weaponModel, type WeaponModel, type WeaponParts } from './weaponModels';

const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** Drawn at 40% size and 40% distance: identical on screen, but it can never poke through a wall. */
const SCALE = 0.4;

/** Hands and weapon as seen by their owner. */
export class ViewModel {
  readonly root = new THREE.Group();
  private hold = new THREE.Group();
  private arms: THREE.Mesh[];
  private model?: WeaponModel; private key = '';
  private swayX = 0; private swayY = 0; private lastYaw = 0; private lastPitch = 0;
  private walk = 0; private kickZ = 0; private kickR = 0; private kickS = 0; private run = 0; private crouch = 0; private land = 0; private wasGrounded = true;

  constructor(private parts: WeaponParts, models: Models, house: House) {
    this.root.scale.setScalar(SCALE);
    this.arms = ([1, -1] as const).map((s) => { const a = models.arm(s, house), m = new THREE.Mesh(a.geometry, a.materials); m.frustumCulled = false; return m; });
    this.root.add(this.hold, ...this.arms);
  }
  /** Each shot drives the gun back into the shoulder and twists it a little, never the same way twice. */
  fire(big: boolean) { this.kickZ = big ? 0.1 : Math.min(0.085, this.kickZ + 0.05); this.kickR = big ? 0.16 : Math.min(0.075, this.kickR + 0.036); this.kickS = (Math.random() - 0.5) * (big ? 0.03 : 0.022); }
  /** Where spent brass leaves: the right side of the action. */
  port(out: THREE.Vector3) { return this.model ? this.model.group.localToWorld(out.set(0.025, 0.06, -0.08)) : this.muzzle(out); }
  muzzle(out: THREE.Vector3) { return this.model ? this.model.group.localToWorld(out.copy(this.model.muzzle)) : out.setFromMatrixPosition(this.root.matrixWorld); }

  /** Put a hand at `hand` with its fingers closed round `axis` (thumb end first) and the forearm towards `elbow`. */
  private reach(arm: THREE.Mesh, hand: THREE.Vector3, elbow: THREE.Vector3, axis: THREE.Vector3) {
    arm.position.copy(hand);
    const z = elbow.sub(hand).normalize(), y = axis.addScaledVector(z, -axis.dot(z)).normalize();
    arm.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, 0, 0).crossVectors(y, z), y, z));
  }

  update(b: Body, g: GunLoadout, dt: number, visible: boolean) {
    this.root.visible = visible;
    const key = JSON.stringify(g);
    if (key !== this.key) {
      this.key = key; this.hold.clear();
      this.model = weaponModel(g, this.parts);
      this.model.group.traverse((o) => { o.frustumCulled = false; });
      this.hold.add(this.model.group);
    }
    const w = this.model!, s = stats(g), speed = Math.hypot(b.vx, b.vz), ads = b.ads * b.ads * (3 - 2 * b.ads);
    const turn = (a: number, c: number) => Math.atan2(Math.sin(a - c), Math.cos(a - c));
    this.swayX = damp(this.swayX, THREE.MathUtils.clamp(turn(b.yaw, this.lastYaw) / Math.max(dt, 0.004) * 0.006, -0.05, 0.05), 9, dt);
    this.swayY = damp(this.swayY, THREE.MathUtils.clamp((b.pitch - this.lastPitch) / Math.max(dt, 0.004) * 0.006, -0.05, 0.05), 9, dt);
    this.lastYaw = b.yaw; this.lastPitch = b.pitch;
    this.kickZ = damp(this.kickZ, 0, 13, dt); this.kickR = damp(this.kickR, 0, 11, dt); this.kickS = damp(this.kickS, 0, 16, dt);
    this.run = damp(this.run, speed > 5 && b.stance === 0 && b.grounded ? 1 : 0, 9, dt);
    this.crouch = damp(this.crouch, b.stance ? 1 : 0, 10, dt);
    if (b.grounded && !this.wasGrounded) this.land = 0.05;
    this.wasGrounded = b.grounded; this.land = damp(this.land, 0, 10, dt);
    if (b.grounded && b.stance !== 2) this.walk += dt * speed * 1.75;
    const bob = Math.min(1, speed / 4) * (1 - ads * 0.88), bx = Math.sin(this.walk) * 0.014 * bob, by = -Math.abs(Math.cos(this.walk)) * 0.015 * bob, idle = Math.sin(performance.now() * 0.0013) * 0.0022 * (1 - ads);

    const p = V(0.17, -0.175, -0.36), r = new THREE.Euler(0, 0, 0, 'YXZ');
    const lower = Math.max(b.drawT / s.draw, 0);
    if (w.melee) {
      const T = b.swing, keys = b.cleave
        ? [[0, 0.24, -0.2, -0.42, 0.95, 0.25, -0.25], [0.28, 0.2, 0.2, -0.34, 1.9, 0.15, -0.1], [CLEAVE.hitAt, 0.02, -0.06, -0.55, 0.05, 0.05, 0], [0.58, -0.1, -0.4, -0.45, -0.9, 0.2, 0.1], [CLEAVE.interval, 0.24, -0.2, -0.42, 0.95, 0.25, -0.25]]
        : [[0, 0.24, -0.2, -0.42, 0.95, 0.25, -0.25], [0.09, 0.36, -0.04, -0.34, 0.75, -0.75, -1.1], [0.17, 0.02, -0.1, -0.54, 0.12, 0.25, -1.45], [0.27, -0.28, -0.2, -0.36, -0.05, 1.35, -1.5], [s.interval, 0.24, -0.2, -0.42, 0.95, 0.25, -0.25]];
      let i = 0; while (T >= 0 && i < keys.length - 2 && T > keys[i + 1][0]) i++;
      const k = T < 0 ? 0 : THREE.MathUtils.smoothstep(T, keys[i][0], keys[i + 1][0]), f = keys[i].map((v, j) => v + (keys[i + 1][j] - v) * k);
      p.set(f[1], f[2], f[3]); r.set(f[4], f[5], f[6]);
    } else if (w.bow) {
      const k = Math.max(b.charge, ads * 0.5);
      p.set(0.1 - 0.07 * k, -0.17 + 0.05 * k, -0.5 - 0.17 * k); r.set(0, 0.1 * (1 - k), -0.5 + 0.18 * k);
      w.setDraw!(b.mag[b.slot] > 0 ? b.charge : -0.001);
      p.y -= Math.sin(Math.min(1, b.reloadT / s.reload) * Math.PI) * 0.12;
    } else {
      // Held low and further out the more the view is zoomed, so the gun never hides the person being aimed at.
      p.lerp(V(0, -w.sight[0] - 0.022, (-0.2 - w.sight[1] * 0.6) * Math.max(1, s.zoom * 0.95)), ads);
      r.y = 0.045 * (1 - ads);
      if (b.reloadT > 0) { // tip up, work the action, bring it back
        const k = 1 - b.reloadT / s.reload, e = Math.min(1, k * 6) * Math.min(1, (1 - k) * 6);
        p.y -= 0.05 * e; p.x -= 0.05 * e; r.x += 0.42 * e + Math.sin(k * 22) * 0.025 * e; r.z += 0.5 * e;
      }
    }
    if (!w.melee) { p.x += -0.06 * this.run; p.y -= 0.045 * this.run; r.y += 0.62 * this.run; r.x -= 0.2 * this.run; }
    p.x += bx + this.swayX * 0.5; p.y += by + idle - this.swayY * 0.4 - lower * 0.32 - this.land; p.z += this.kickZ;
    r.x += this.kickR * (1 - 0.6 * ads) - lower * 0.7; r.y += this.swayX * 0.8; p.x += this.kickS * 0.12 * (1 - 0.7 * ads); r.z += this.kickS * 2 + this.swayX * 1.2 - bx * 1.4 - this.crouch * 0.1 * (1 - ads);
    this.hold.position.copy(p); this.hold.rotation.copy(r); this.hold.updateMatrix();

    const at = (x: number, y: number, z: number) => V(x, y, z).applyMatrix4(this.hold.matrix), dir = (x: number, y: number, z: number) => V(x, y, z).transformDirection(this.hold.matrix);
    const main = w.melee || w.bow ? at(0, 0, 0) : at(0.004, -0.03, 0.03), fore = w.bow ? w.nock!(Math.max(0, b.charge)).applyMatrix4(this.hold.matrix) : at(...w.fore);
    if (b.reloadT > 0 && !w.bow) { const k = 1 - b.reloadT / s.reload; fore.lerp(V(-0.06, -0.42, -0.2), Math.max(0, Math.sin(k * Math.PI * 2.5)) * 0.9); }
    if (w.bow) { this.reach(this.arms[0], main, V(-0.3, -0.42, 0.05), dir(0, 1, 0)); this.reach(this.arms[1], fore, V(0.42, -0.3, 0.3), dir(0, 1, 0)); } else {
      this.reach(this.arms[1], main, V(0.32, -0.42, 0.25), w.melee ? dir(0, 0, -1) : dir(0, 0.86, -0.5));
      const free = w.melee && !(b.cleave && b.swing >= 0);
      this.reach(this.arms[0], free ? V(-0.34, -0.36 + by, -0.4 + bx) : fore, V(-0.4, -0.6, 0.02), free ? V(0.3, 1, -0.2) : dir(0, 0, -1));
    }
  }
}
export const bowSpread = (charge: number) => 0.03 * (1 - charge) + 0.002;
