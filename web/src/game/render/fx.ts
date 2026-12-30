import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Bomb } from '../sim/grenade';
import * as THREE from 'three';
import level from '../world/level.json';
import type { Arrow, Point } from '../sim/match';
import { groundAt, rayWorld } from '../sim/collision';
import { GunFx, normalAt } from './gunfx';
import { arrowModel, type WeaponParts } from './weaponModels';

const MAX = 700;
type V3 = readonly [number, number, number];

class Particles {
  readonly points: THREE.Points;
  private p = new Float32Array(MAX * 3); private c = new Float32Array(MAX * 4); private s = new Float32Array(MAX);
  private v = new Float32Array(MAX * 3); private life = new Float32Array(MAX); private span = new Float32Array(MAX); private g = new Float32Array(MAX); private a = new Float32Array(MAX); private grow = new Float32Array(MAX);
  private next = 0;
  constructor(additive: boolean) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('tint', new THREE.BufferAttribute(this.c, 4)); g.setAttribute('size', new THREE.BufferAttribute(this.s, 1));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: 'attribute vec4 tint; attribute float size; varying vec4 c; void main(){ c = tint; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = size * 620.0 / max(0.15, -p.z); }',
      fragmentShader: `varying vec4 c; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float a = c.a * ${additive ? 'pow(max(0.0, 1.0 - r), 1.5)' : 'smoothstep(1.0, 0.2, r)'}; if (a < 0.004) discard; gl_FragColor = vec4(c.rgb, a); }`,
    }));
    this.points.frustumCulled = false;
  }
  emit(at: V3, vel: V3, color: V3, alpha: number, size: number, life: number, gravity: number, grow = 0) {
    const i = this.next; this.next = (i + 1) % MAX;
    this.p.set(at, i * 3); this.v.set(vel, i * 3); this.c.set([...color, alpha], i * 4);
    this.s[i] = size; this.life[i] = this.span[i] = life; this.g[i] = gravity; this.a[i] = alpha; this.grow[i] = grow;
  }
  update(dt: number) {
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) { this.s[i] = 0; continue; }
      this.life[i] -= dt; const j = i * 3, k = Math.max(0, this.life[i] / this.span[i]);
      this.v[j + 1] -= this.g[i] * dt;
      for (let n = 0; n < 3; n++) this.p[j + n] += this.v[j + n] * dt;
      if (this.p[j + 1] < 0.02 && this.g[i] > 0) { this.p[j + 1] = 0.02; this.v[j] *= 0.6; this.v[j + 2] *= 0.6; this.v[j + 1] *= -0.25; }
      this.s[i] += this.grow[i] * dt; this.c[i * 4 + 3] = this.a[i] * k;
    }
    const a = this.points.geometry.attributes;
    a.position.needsUpdate = a.tint.needsUpdate = a.size.needsUpdate = true;
  }
}

const rnd = (k: number) => (Math.random() - 0.5) * 2 * k;
const fwd = new THREE.Vector3(0, 0, -1), a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Quaternion(), m = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);

/** Whose bullet it is. Other people's are drawn a little thicker and slower, so the eye can follow one back to its gun. */
export type Side = 'own' | 'mate' | 'foe';
const TRACER = { own: { c: new THREE.Color(4, 2.3, 0.9), w: 0.8, fly: 0.06, life: 0.08 }, mate: { c: new THREE.Color(0.8, 1.5, 3), w: 0.9, fly: 0.09, life: 0.12 }, foe: { c: new THREE.Color(3.6, 0.85, 0.25), w: 1.1, fly: 0.09, life: 0.12 } };

/** Body, neck and lever in one small shape. */
const BOMB = mergeGeometries([new THREE.SphereGeometry(0.05, 14, 10).scale(1, 1.25, 1), new THREE.CylinderGeometry(0.018, 0.024, 0.035, 10).translate(0, 0.072, 0), new THREE.BoxGeometry(0.014, 0.075, 0.008).rotateX(0.3).translate(0, 0.045, 0.05)])!;

export class Fx {
  readonly root = new THREE.Group();
  private sparks = new Particles(true); private dust = new Particles(false);
  private tracers: THREE.InstancedMesh; private shots: { from: THREE.Vector3; to: THREE.Vector3; t: number; side: Side }[] = [];
  private flash = new THREE.PointLight('#ffb56a', 0, 13, 1.7);
  private arrows: THREE.Group[] = []; private stuck: THREE.Group[] = []; private lastArrow = new Map<number, THREE.Quaternion>();
  private rings: THREE.Mesh[] = []; private kegMesh: THREE.Group;
  private emberT = 0;
  private gun = new GunFx((x, z, y) => groundAt(x, z, y, 0.01));

  constructor(private parts: WeaponParts, sites: boolean, points: Point[]) {
    this.tracers = new THREE.InstancedMesh(new THREE.BoxGeometry(0.012, 0.012, 1), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }), 24);
    this.tracers.frustumCulled = false; this.tracers.count = 0; this.tracers.setColorAt(0, TRACER.own.c); // before the first compile
    this.root.add(this.sparks.points, this.dust.points, this.tracers, this.flash, this.gun.root);
    const ring = (x: number, z: number, r: number) => {
      const o = new THREE.Mesh(new THREE.RingGeometry(r - 0.09, r, 56).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#c9c4b8', transparent: true, opacity: 0.55, depthWrite: false }));
      o.position.set(x, 0.045, z); this.root.add(o); return o;
    };
    if (points.length) this.rings = points.map((p) => ring(p.x, p.z, 3.2));
    if (sites) for (const [x, z] of Object.values(level.sites)) ring(x, z, 2.4);
    this.kegMesh = new THREE.Group();
    const keg = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.46, 16), parts.wood); keg.position.y = 0.23; keg.castShadow = true;
    for (const y of [0.07, 0.39]) { const h = new THREE.Mesh(new THREE.TorusGeometry(0.203, 0.012, 6, 24).rotateX(Math.PI / 2), parts.dark); h.position.y = y; this.kegMesh.add(h); }
    this.kegMesh.add(keg); this.kegMesh.visible = false; this.root.add(this.kegMesh);
  }

  /** `own`: the player's gun, close to the camera. `ads`: how far it is raised; the flash shrinks so the target stays in view. */
  muzzle(at: THREE.Vector3, dir: V3, big: boolean, own = false, ads = 0) {
    const slim = 1 - 0.45 * ads;
    this.flash.position.copy(at); this.flash.intensity = big ? 95 : 55; this.gun.flash(at, dir, own ? (big ? 0.9 : 0.55) * slim : big ? 1.25 : 0.85);
    const p: V3 = [at.x, at.y, at.z];
    this.sparks.emit(p, [0, 0, 0], [3, 1.6, 0.6], 0.6, own ? (big ? 0.6 : 0.4) * slim : big ? 1 : 0.7, own ? 0.05 : 0.09, 0);
    for (let i = 0; i < (big ? 14 : 6); i++) this.sparks.emit(p, [dir[0] * 9 + rnd(2), dir[1] * 9 + rnd(2), dir[2] * 9 + rnd(2)], [4, 1.8, 0.5], 1, 0.022, 0.09 + Math.random() * 0.14, 4);
    for (let i = 0; i < (big ? 8 : 3); i++) this.dust.emit(p, [dir[0] * (1 + Math.random() * 2.4) + rnd(0.3), 0.25 + rnd(0.2), dir[2] * (1 + Math.random() * 2.4) + rnd(0.3)], [0.42, 0.42, 0.43], (big ? 0.26 : 0.1) * (own ? slim : 1), big ? 0.14 : 0.07, (big ? 0.8 : 0.3) + Math.random() * 0.5, -0.1, 0.5);
  }
  shell(at: THREE.Vector3, dir: V3) { this.gun.shell(at, dir); }
  /** Leave a hole where a bullet from `o` met the castle. */
  mark(o: V3, h: V3) {
    const d: V3 = [h[0] - o[0], h[1] - o[1], h[2] - o[2]], t = Math.hypot(...d); if (t < 0.05 || t > 118) return;
    const n = normalAt(o, [d[0] / t, d[1] / t, d[2] / t], t, (q) => rayWorld(...o, ...q, 120)); if (n) this.gun.hole(h, n);
  }
  tracer(from: THREE.Vector3, to: V3, side: Side = 'own') { this.shots.push({ from: from.clone(), to: new THREE.Vector3(...to), t: 0, side }); if (this.shots.length > 24) this.shots.shift(); }
  /** `close`: the player's own body, right in front of the camera, where the puff would hide the fight. */
  impact(h: V3, from: V3, flesh: boolean, close = false) {
    a.set(from[0] - h[0], from[1] - h[1], from[2] - h[2]).normalize();
    if (flesh) {
      if (!close) for (let i = 0; i < 5; i++) this.dust.emit(h, [a.x * 1.2 + rnd(0.5), 0.35 + rnd(0.4), a.z * 1.2 + rnd(0.5)], [0.34, 0.015, 0.01], 0.6, 0.09, 0.32 + Math.random() * 0.2, 0.8, 0.9); // a puff that reads at any range
      for (let i = 0; i < 11; i++) this.dust.emit(h, [a.x * 1.6 + rnd(1.3), 0.8 + rnd(1.2), a.z * 1.6 + rnd(1.3)], [0.14, 0.008, 0.006], 0.9, 0.03 + Math.random() * 0.03, 0.4 + Math.random() * 0.3, 8);
      for (let i = 0; i < 5; i++) this.sparks.emit(h, [a.x * 4 + rnd(3), 1.4 + rnd(2), a.z * 4 + rnd(3)], [4, 2.2, 0.8], 1, 0.02, 0.15, 9); // plate sparks
      return;
    }
    for (let i = 0; i < 7; i++) this.sparks.emit(h, [a.x * 3.5 + rnd(2.6), 1.2 + rnd(2), a.z * 3.5 + rnd(2.6)], [3.6, 1.9, 0.7], 1, 0.018, 0.12 + Math.random() * 0.2, 10);
    for (let i = 0; i < 6; i++) this.dust.emit(h, [a.x * 1.1 + rnd(0.6), 0.5 + rnd(0.5), a.z * 1.1 + rnd(0.6)], [0.36, 0.35, 0.34], 0.38, 0.09, 0.45 + Math.random() * 0.5, 0.6, 0.6);
  }
  explode(x: number, z: number) {
    this.flash.position.set(x, 1.4, z); this.flash.intensity = 900;
    for (let i = 0; i < 110; i++) this.sparks.emit([x, 0.6, z], [rnd(11), Math.random() * 12, rnd(11)], [6, 2.6, 0.7], 1, 0.05 + Math.random() * 0.3, 0.35 + Math.random() * 0.8, 9);
    for (let i = 0; i < 70; i++) this.dust.emit([x + rnd(1), 0.5, z + rnd(1)], [rnd(4), 0.8 + Math.random() * 3.4, rnd(4)], [0.1, 0.095, 0.09], 0.7, 0.7, 2 + Math.random() * 2.4, -0.2, 1.1);
  }
  /** A grenade: a hard flash, a ring of dirt thrown out, and smoke that hangs for a moment. */
  blast(at: V3) {
    const [x, y, z] = at; this.flash.position.set(x, y + 0.8, z); this.flash.intensity = 520;
    for (let i = 0; i < 46; i++) this.sparks.emit([x, y + 0.2, z], [rnd(9), Math.random() * 8, rnd(9)], [6, 2.8, 0.9], 1, 0.03 + Math.random() * 0.14, 0.18 + Math.random() * 0.4, 9);
    for (let i = 0; i < 26; i++) this.dust.emit([x + rnd(0.3), y + 0.15, z + rnd(0.3)], [rnd(6), 1.5 + Math.random() * 4, rnd(6)], [0.42, 0.24, 0.14], 0.8, 0.22, 0.6 + Math.random() * 0.7, 5, 0.8);
    for (let i = 0; i < 22; i++) this.dust.emit([x + rnd(0.6), y + 0.4, z + rnd(0.6)], [rnd(1.8), 0.5 + Math.random() * 1.8, rnd(1.8)], [0.2, 0.18, 0.165], 0.5, 0.5, 1.1 + Math.random() * 1.2, -0.15, 1);
  }
  private bombs = new Map<number, THREE.Mesh>();
  /** Grenades in the air and on the ground. They glide between the places the server names. */
  private roll(dt: number, list: Bomb[]) {
    for (const [id, o] of this.bombs) if (!list.some((b) => b.id === id)) { o.removeFromParent(); this.bombs.delete(id); }
    for (const b of list) {
      let o = this.bombs.get(b.id); if (!o) { o = new THREE.Mesh(BOMB, this.parts.dark); o.castShadow = true; o.position.set(b.x, b.y, b.z); this.bombs.set(b.id, o); this.root.add(o); }
      o.position.lerp(a.set(b.x, b.y, b.z), 1 - Math.exp(-26 * dt)); const v = Math.hypot(b.vx, b.vz); o.rotation.x += v * dt * 2.4; o.rotation.z += v * dt * 1.3;
    }
  }
  stick(h: V3) {
    const near = [...this.lastArrow.entries()].at(-1);
    const g = arrowModel(this.parts); g.position.set(...h); if (near) g.quaternion.copy(near[1]);
    g.translateZ(0.62); this.root.add(g); this.stuck.push(g);
    if (this.stuck.length > 20) this.stuck.shift()!.removeFromParent();
  }

  update(dt: number, arrows: Arrow[], bombs: Bomb[], points: Point[], keg: { site: string | null; x: number; z: number }, colour: (team: number) => string, eye: THREE.Vector3) {
    this.flash.intensity *= Math.exp(-(this.flash.intensity > 120 ? 6 : 34) * dt);
    this.roll(dt, bombs);
    let n = 0;
    this.shots = this.shots.filter((s) => (s.t += dt) < TRACER[s.side].life);
    for (const s of this.shots) {
      const k = TRACER[s.side], len = a.copy(s.to).sub(s.from).length(), head = Math.min(len, (s.t / k.fly) * Math.max(len, 20)), tail = Math.max(0, head - 4);
      if (head - tail < 0.1 || tail > len) continue;
      a.divideScalar(len || 1); q.setFromUnitVectors(fwd, a);
      // Thinner the closer it passes to the camera, where a streak would otherwise look like a plank.
      const near = b.copy(eye).sub(s.from), at = Math.max(tail, Math.min(head, near.dot(a))), w = k.w * Math.max(0.12, Math.min(1, near.addScaledVector(a, -at).length() / 9));
      this.tracers.setColorAt(n, k.c);
      this.tracers.setMatrixAt(n++, m.compose(b.copy(s.from).addScaledVector(a, (head + tail) / 2), q, one.set(w, w, head - tail)));
    }
    this.tracers.count = n; this.tracers.instanceMatrix.needsUpdate = true; if (this.tracers.instanceColor) this.tracers.instanceColor.needsUpdate = true;

    while (this.arrows.length < arrows.length) { const g = arrowModel(this.parts); this.arrows.push(g); this.root.add(g); }
    this.lastArrow = arrows.length ? new Map() : this.lastArrow;
    this.arrows.forEach((g, i) => {
      const r = arrows[i]; g.visible = !!r; if (!r) return;
      g.position.set(r.x, r.y, r.z); g.quaternion.setFromUnitVectors(fwd, a.set(r.vx, r.vy, r.vz).normalize()); g.translateZ(0.7);
      this.lastArrow.set(r.id, g.quaternion.clone());
    });

    points.forEach((p, i) => (this.rings[i]?.material as THREE.MeshBasicMaterial | undefined)?.color.set(colour(p.owner)));
    this.kegMesh.visible = !!keg.site;
    if (keg.site) { this.kegMesh.position.set(keg.x, 0, keg.z); this.sparks.emit([keg.x, 0.52, keg.z], [rnd(1), 1 + Math.random() * 1.5, rnd(1)], [5, 2.6, 0.8], 1, 0.03, 0.25, 5); }

    if ((this.emberT += dt) > 0.07) { // embers and smoke off the hearth and braziers
      this.emberT = 0;
      const t = level.torches[Math.floor(Math.random() * level.torches.length)];
      if (t.power > 1.3) { this.sparks.emit([t.p[0] + rnd(0.3), t.p[1] + 0.3, t.p[2] + rnd(0.3)], [0.4 + rnd(0.4), 1 + Math.random(), rnd(0.4)], [3, 1, 0.2], 1, 0.02, 1.6, -0.3); this.dust.emit([t.p[0], t.p[1] + 0.8, t.p[2]], [0.4, 0.9, 0.12], [0.13, 0.13, 0.14], 0.13, 0.5, 3.2, 0, 0.55); }
    }
    this.sparks.update(dt); this.dust.update(dt); this.gun.update(dt);
  }
}
