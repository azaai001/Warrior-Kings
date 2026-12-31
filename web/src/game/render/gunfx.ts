import * as THREE from 'three';

type V3 = readonly [number, number, number];
const SHELLS = 40, HOLES = 72, FLASHES = 6;
const rnd = (k: number) => (Math.random() - 0.5) * 2 * k;

function image(n: number, f: (x: number, y: number) => [number, number]) {
  const d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const [k, a] = f((x + 0.5) / n * 2 - 1, (y + 0.5) / n * 2 - 1), i = (y * n + x) * 4; d[i] = d[i + 1] = d[i + 2] = Math.max(0, Math.min(255, k * 255)); d[i + 3] = Math.max(0, Math.min(255, a * 255)); }
  const t = new THREE.DataTexture(d, n, n); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
/** Burning gas seen from the front: a hot core and uneven spikes. */
const star = () => image(256, (x, y) => { const r = Math.hypot(x, y), a = Math.atan2(y, x), spike = 0.36 + 0.3 * Math.abs(Math.cos(a * 2.5 + 0.4)) ** 6 + 0.16 * Math.abs(Math.sin(a * 4.5 + 1)) ** 4, k = Math.max(0, 1 - r / spike); return [1, Math.min(1, k * k * 2.6 + Math.max(0, 0.3 - r) * 2)]; });
/** The same from the side: a tongue that leaves the barrel and tapers. */
const tongue = () => image(256, (x, y) => { const t = (y + 1) / 2, w = 0.5 * Math.sin(Math.min(1, t * 1.25 + 0.12) * Math.PI) ** 0.7 * (1 - t * 0.45), k = Math.max(0, 1 - Math.abs(x) / Math.max(0.02, w)); return [1, k * (1 - t) ** 0.8 * (0.8 + 0.2 * Math.sin(t * 40))]; });
/** A chipped hole: dark centre, pale broken rim. */
const chip = () => image(48, (x, y) => { const a = Math.atan2(y, x), r = Math.hypot(x, y) * (1 + 0.16 * Math.sin(a * 5 + 1) + 0.1 * Math.sin(a * 11)); return [r < 0.34 ? 0.02 : 0.42, r < 0.34 ? 0.96 : Math.max(0, 1 - (r - 0.34) / 0.5) * 0.55]; });

let shared: { star: THREE.Texture; tongue: THREE.Texture; chip: THREE.Texture } | undefined;
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), D = new THREE.Vector3(), E = new THREE.Euler(), UP = new THREE.Vector3(0, 1, 0), FRONT = new THREE.Vector3(0, 0, 1);

/** Muzzle flash, ejected brass and bullet holes. Used by the arena and the story. */
export class GunFx {
  readonly root = new THREE.Group();
  private flashes: { g: THREE.Group; m: THREE.MeshBasicMaterial[]; t: number }[]; private nextFlash = 0;
  private shells: THREE.InstancedMesh; private brass = Array.from({ length: SHELLS }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Vector3(), w: new THREE.Vector3(), life: 0, size: 1 })); private nextShell = 0;
  private holes: THREE.InstancedMesh; private nextHole = 0;

  constructor(/** Height of the ground under a point. */ private floor: (x: number, z: number, y: number) => number = () => 0) {
    const tex = (shared ??= { star: star(), tongue: tongue(), chip: chip() }), fire = (map: THREE.Texture) => new THREE.MeshBasicMaterial({ map, color: new THREE.Color(7, 4.1, 1.7), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const front = new THREE.PlaneGeometry(1, 1), side = new THREE.PlaneGeometry(0.5, 1.5).rotateX(Math.PI / 2).translate(0, 0, 0.68);
    this.flashes = Array.from({ length: FLASHES }, () => { const m = [fire(tex.star), fire(tex.tongue)], g = new THREE.Group(), b = new THREE.Mesh(side, m[1]); b.rotation.z = Math.PI / 2; g.add(new THREE.Mesh(front, m[0]), new THREE.Mesh(side, m[1]), b); g.visible = false; return { g, m, t: 1 }; });
    this.shells = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0058, 0.0062, 0.036, 8), new THREE.MeshStandardMaterial({ color: '#c79a45', metalness: 1, roughness: 0.28 }), SHELLS); this.shells.count = 0;
    this.holes = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex.chip, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), HOLES); this.holes.count = 0;
    this.shells.frustumCulled = this.holes.frustumCulled = false;
    this.root.add(this.shells, this.holes, ...this.flashes.map((f) => f.g));
  }
  flash(at: THREE.Vector3, dir: V3, size: number) {
    const f = this.flashes[this.nextFlash++ % FLASHES]; f.t = 0; f.g.visible = true; f.g.position.copy(at);
    f.g.quaternion.setFromUnitVectors(FRONT, D.set(...dir).normalize()).multiply(Q.setFromAxisAngle(FRONT, Math.random() * 6.3)); f.g.scale.setScalar(size * (0.75 + Math.random() * 0.5));
    for (const m of f.m) m.opacity = 1;
  }
  /** Brass thrown to the right of `dir`, starting at the ejection port. */
  shell(at: THREE.Vector3, dir: V3, scale = 1) { // `scale` below 1 is for the first-person gun, which is drawn small and close
    const i = this.nextShell++ % SHELLS, b = this.brass[i], l = Math.hypot(dir[0], dir[2]) || 1, rx = -dir[2] / l, rz = dir[0] / l, k = 1.6 + Math.random() * 1.1;
    b.p.copy(at); b.v.set(rx * k - dir[0] * 0.4 + rnd(0.25), 1.5 + Math.random() * 0.9, rz * k - dir[2] * 0.4 + rnd(0.25)); b.r.set(rnd(3), rnd(3), rnd(3)); b.w.set(rnd(26), rnd(12), rnd(26)); b.life = 5; b.size = scale; b.v.multiplyScalar(0.55 + 0.45 * scale);
    this.shells.count = Math.min(SHELLS, this.nextShell);
  }
  hole(at: V3, normal: THREE.Vector3, size = 0.075) {
    const i = this.nextHole++ % HOLES; Q.setFromUnitVectors(FRONT, normal).multiply(new THREE.Quaternion().setFromAxisAngle(FRONT, Math.random() * 6.3));
    this.holes.setMatrixAt(i, M.compose(P.set(...at).addScaledVector(normal, 0.006), Q, S.setScalar(size * (0.8 + Math.random() * 0.5)))); this.holes.count = Math.min(HOLES, this.nextHole); this.holes.instanceMatrix.needsUpdate = true;
  }
  update(dt: number) {
    // A flash is drawn for at least one frame, however slow, and gone within three at 60 a second.
    for (const f of this.flashes) if (f.g.visible) { if (f.t > 0.045) { f.g.visible = false; continue; } for (const m of f.m) m.opacity = 1 - f.t / 0.06; f.t += dt; }
    if (!this.shells.count) return;
    for (let i = 0; i < this.shells.count; i++) {
      const b = this.brass[i]; b.life -= dt;
      if (b.life > 0 && b.v.lengthSq() > 0) {
        b.v.y -= 9.8 * dt; b.p.addScaledVector(b.v, dt); b.r.addScaledVector(b.w, dt); const y = this.floor(b.p.x, b.p.z, b.p.y) + 0.007;
        if (b.p.y < y) { b.p.y = y; if (Math.abs(b.v.y) < 0.7) { b.v.set(0, 0, 0); b.r.x = Math.PI / 2; b.r.z = 0; } else { b.v.y *= -0.32; b.v.x *= 0.5; b.v.z *= 0.5; b.w.multiplyScalar(0.5); } }
      }
      this.shells.setMatrixAt(i, M.compose(b.p, Q.setFromEuler(E.set(b.r.x, b.r.y, b.r.z)), S.setScalar(b.life > 0 ? (b.size += (1 - b.size) * Math.min(1, dt * 3)) : 0)));
    }
    this.shells.instanceMatrix.needsUpdate = true;
  }
}
/** The slope of what a ray hit, from two neighbouring rays. Null at an edge, where a mark would hang in the air. */
export function normalAt(o: V3, d: V3, t: number, cast: (d: V3) => number): THREE.Vector3 | null {
  const f = new THREE.Vector3(...d), u = new THREE.Vector3().crossVectors(f, Math.abs(f.y) > 0.9 ? FRONT : UP).normalize(), v = new THREE.Vector3().crossVectors(u, f), k = 0.05 / Math.max(t, 0.5);
  const hit = (a: THREE.Vector3) => { const q = a.clone().multiplyScalar(k).add(f).normalize(), s = cast([q.x, q.y, q.z]); return q.multiplyScalar(s).add(P.set(...o)); };
  const p = f.clone().multiplyScalar(t).add(P.set(...o)), a = hit(u).sub(p), b = hit(v).sub(p); if (a.length() > 0.6 || b.length() > 0.6) return null;
  const n = a.cross(b).normalize(); return n.dot(f) > 0 ? n.negate() : n;
}
