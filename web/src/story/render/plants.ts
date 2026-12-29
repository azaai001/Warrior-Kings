import * as THREE from 'three';
import { clock } from './paint';

/**
 * Trees, palms and grass. Leaves are painted once into a picture and shown on small flat cards round a dark core, which
 * looks far more like foliage than solid shapes do and takes a quarter of the triangles.
 */
const h1 = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
type Cell = readonly [number, number, number, number];
const S = 1024, LEAF: Cell = [0, 0, 512, 512], SPRAY: Cell = [512, 0, 512, 512], FROND: Cell = [0, 512, 512, 256], GRASS: Cell = [512, 512, 256, 256], BARK: Cell = [0, 768, 256, 256], PALM_BARK: Cell = [256, 768, 256, 256], MASS: Cell = [512, 768, 256, 256];

let picture: THREE.DataTexture | undefined;
/** Every plant's surface in one picture, painted on first use. */
function atlas() {
  if (picture) return picture;
  const cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d', { willReadFrequently: true })!; let n = 0; const r = () => h1(++n * 1.37);
  const tone = (l: number, warm = 0) => `rgb(${Math.round(l * (205 + warm * 50))},${Math.round(l * 222)},${Math.round(l * (150 - warm * 60))})`;
  const leaf = (x: number, y: number, a: number, len: number, wide: number, l: number, warm = 0) => {
    g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = tone(l, warm); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * 0.4, -wide, len, 0); g.quadraticCurveTo(len * 0.4, wide, 0, 0); g.fill();
    g.fillStyle = tone(l * 0.8, warm); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * 0.4, wide, len, 0); g.lineTo(0, 0); g.fill(); g.strokeStyle = tone(Math.min(1.1, l * 1.25), warm); g.lineWidth = 1.2; g.beginPath(); g.moveTo(0, 0); g.lineTo(len * 0.92, 0); g.stroke(); g.restore();
  };
  // Two leafy twig ends: a full one and a looser one.
  for (const [c, count, reach] of [[LEAF, 150, 205], [SPRAY, 84, 212]] as const) {
    const cx = c[0] + 256, cy = c[1] + 256; g.strokeStyle = '#4a3826'; for (let i = 0; i < 9; i++) { const a = i * 0.7 + r() * 0.4, l = reach * (0.55 + r() * 0.35); g.lineWidth = 4; g.beginPath(); g.moveTo(cx, cy); g.quadraticCurveTo(cx + Math.cos(a + 0.3) * l * 0.5, cy + Math.sin(a + 0.3) * l * 0.5, cx + Math.cos(a) * l, cy + Math.sin(a) * l); g.stroke(); }
    for (let i = 0; i < count; i++) { const a = i * 2.39996, d = Math.sqrt(r()) * (reach - 38), q = i / count; leaf(cx + Math.cos(a) * d, cy + Math.sin(a) * d, a + (r() - 0.5) * 2, 40 + r() * 26, 12 + r() * 6, 0.42 + q * 0.42 + r() * 0.2, r() > 0.93 ? 1 : r() * 0.25); }
  }
  // A palm frond: rib along the middle, narrow leaflets swept towards the tip.
  g.strokeStyle = '#a89a5c'; g.lineWidth = 6; g.beginPath(); g.moveTo(4, 640); g.lineTo(500, 640); g.stroke();
  for (let i = 0; i < 62; i++) for (const s of [-1, 1]) { const t = i / 62, l = 122 * Math.min(1, 0.45 + t * 2.4) * (1 - Math.max(0, t - 0.55) * 1.5) * (0.88 + r() * 0.14); leaf(12 + t * 478, 640, s * (1.12 - t * 0.62 + (r() - 0.5) * 0.14), Math.min(l, (506 - 12 - t * 478) / Math.cos(1.12 - t * 0.62 + 0.07)), 5.6, 0.55 + r() * 0.42, r() * 0.3); }
  // Grass blades fanning from one root.
  for (let i = 0; i < 46; i++) { const lean = (r() - 0.5) * 1.5, l = 120 + r() * 118, x0 = 640 + (r() - 0.5) * 60, tip = Math.max(520, Math.min(760, x0 + lean * l * 0.72)), y1 = 766 - l * (1 - Math.abs(lean) * 0.22); g.fillStyle = tone(0.36 + (i / 46) * 0.32 + r() * 0.16, r() > 0.8 ? 0.7 : 0); g.beginPath(); g.moveTo(x0 - 4, 768); g.quadraticCurveTo(x0 + (tip - x0) * 0.25 - 4, y1 + l * 0.35, tip, y1); g.quadraticCurveTo(x0 + (tip - x0) * 0.25 + 5, y1 + l * 0.4, x0 + 4, 768); g.fill(); }
  // Bark: long broken ridges for hardwood, rings of old leaf bases for palms. Both wrap round sideways.
  g.save(); g.beginPath(); g.rect(0, 768, 256, 256); g.clip(); g.fillStyle = '#6f675c'; g.fillRect(0, 768, 256, 256);
  for (let i = 0; i < 620; i++) { const x = r() * 256, y = 760 + r() * 264, l = 18 + r() * 60, v = Math.round(48 + r() ** 1.4 * 125); g.strokeStyle = `rgba(${v + 8},${v},${v - 12},0.75)`; g.lineWidth = 1 + r() * 3.4; for (const o of [-256, 0, 256]) { g.beginPath(); g.moveTo(x + o, y); g.quadraticCurveTo(x + o + (r() - 0.5) * 9, y + l / 2, x + o + (r() - 0.5) * 8, y + l); g.stroke(); } }
  g.restore(); g.save(); g.beginPath(); g.rect(256, 768, 256, 256); g.clip(); g.fillStyle = '#85796a'; g.fillRect(256, 768, 256, 256);
  for (let k = 0; k < 8; k++) for (let i = 0; i < 9; i++) for (const o of [-256, 0, 256]) { const x = 256 + (i + (k % 2) * 0.5) * (256 / 9) + o, y = 768 + k * 32, v = 88 + h1(k * 9 + i) * 62; g.fillStyle = `rgb(${v + 8},${v},${v - 14})`; g.beginPath(); g.moveTo(x - 16, y); g.lineTo(x + 16, y); g.lineTo(x + 3, y + 27); g.lineTo(x - 3, y + 27); g.fill(); g.fillStyle = 'rgba(30,24,18,0.55)'; g.fillRect(x - 16, y - 3, 32, 4); }
  g.restore();
  // The shaded inside of a crown.
  g.save(); g.beginPath(); g.rect(512, 768, 256, 256); g.clip(); g.fillStyle = tone(0.3); g.fillRect(512, 768, 256, 256); for (let i = 0; i < 420; i++) leaf(512 + r() * 256, 768 + r() * 256, r() * 6.3, 26 + r() * 14, 8, 0.26 + r() * 0.4, r() * 0.2); g.restore();
  const d = g.getImageData(0, 0, S, S).data, out = new Uint8Array(d.length);
  for (let i = 0; i < d.length; i += 4) { const a = d[i + 3]; if (a > 40) { out[i] = d[i]; out[i + 1] = d[i + 1]; out[i + 2] = d[i + 2]; } else { out[i] = 112; out[i + 1] = 124; out[i + 2] = 78; } out[i + 3] = a; } // leaf-coloured gaps, so edges never show a dark rim
  picture = new THREE.DataTexture(out, S, S); picture.colorSpace = THREE.SRGBColorSpace; picture.generateMipmaps = true; picture.minFilter = THREE.LinearMipmapLinearFilter; picture.magFilter = THREE.LinearFilter; picture.needsUpdate = true; return picture;
}

/** Matt leaves and bark that move with the wind. */
export function foliage() {
  const m = new THREE.MeshLambertMaterial({ map: atlas(), vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = clock.uTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; float vkH(vec2 p){ p = fract(p * vec2(127.1, 311.7) + 0.13); p += dot(p, p.yx + 37.41); return fract((p.x + p.y) * p.x * 17.3); } float vkN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(vkH(i), vkH(i+vec2(1,0)), f.x), mix(vkH(i+vec2(0,1)), vkH(i+vec2(1,1)), f.x), f.y); }')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 bkO = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        #ifdef USE_INSTANCING
          bkO = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        #endif
        vec2 bkG = bkO.xz * 0.045 - uTime * vec2(0.31, 0.17); float bkS = (vkN(bkG) - 0.35) * 1.3 + (vkN(bkG * 7.0 + position.x * 3.0) - 0.5) * 0.5; transformed.x += bkS * 0.07 * position.y * position.y / (abs(position.y) + 1.0);`);
    s.fragmentShader = s.fragmentShader
      // Small copies of the picture lose their thin parts; adding a little back keeps far trees as full as near ones.
      .replace('#include <map_fragment>', `#include <map_fragment>\nvec2 bkD = max(abs(dFdx(vMapUv)), abs(dFdy(vMapUv))); diffuseColor.a *= 1.0 + max(0.0, log2(max(bkD.x, bkD.y) * ${S}.0)) * 0.28;`)
      // A leaf is lit as part of the whole crown, not by the way its card happens to face.
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
  };
  return m;
}

const V = THREE.Vector3, v3 = (x: number, y: number, z: number) => new V(x, y, z);
class Plant {
  private p: number[] = []; private n: number[] = []; private c: number[] = []; private t: number[] = []; private i: number[] = []; private col = new THREE.Color();
  private put(p: THREE.Vector3, n: THREE.Vector3, k: number, cell: Cell, u: number, v: number) { const inset = 3; this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.c.push(this.col.r * k, this.col.g * k, this.col.b * k); this.t.push((cell[0] + inset + u * (cell[2] - inset * 2)) / S, (cell[1] + inset + v * (cell[3] - inset * 2)) / S); return this.p.length / 3 - 1; }
  /** A trunk or limb through `path`. `shape` widens it by angle and by distance along. */
  tube(path: THREE.Vector3[], radius: (t: number) => number, seg: number, cell: Cell, color: string, shape: (a: number, t: number) => number = () => 1) {
    this.col.set(color); const rows: number[][] = [];
    path.forEach((p, j) => { const t = j / (path.length - 1), dir = path[Math.min(path.length - 1, j + 1)].clone().sub(path[Math.max(0, j - 1)]).normalize(), x = v3(0, 0, 1).cross(dir).normalize(); if (x.lengthSq() < 0.5) x.set(1, 0, 0); const z = dir.clone().cross(x); rows.push([]); for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2, o = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(z, Math.sin(a)); rows[j].push(this.put(p.clone().addScaledVector(o, radius(t) * shape(i === seg ? 0 : a, t)), o, 0.62 + 0.38 * Math.min(1, t * 5), cell, i / seg, j % 2)); } });
    for (let j = 1; j < rows.length; j++) for (let i = 0; i < seg; i++) { const a = rows[j - 1][i], b = rows[j - 1][i + 1], c = rows[j][i], d = rows[j][i + 1]; this.i.push(a, b, c, b, d, c); } return this;
  }
  /** The dark inside of a clump of leaves. */
  core(at: THREE.Vector3, r: number, flat: number, color: string) { this.col.set(color); const g = new THREE.IcosahedronGeometry(1, 1), P = g.attributes.position, seen = new Map<string, number>(); for (let k = 0; k < P.count; k++) { const o = v3(P.getX(k), P.getY(k), P.getZ(k)), key = `${o.x.toFixed(3)},${o.y.toFixed(3)},${o.z.toFixed(3)}`; let id = seen.get(key); if (id === undefined) { const w = r * (0.86 + 0.28 * h1(o.x * 3.1 + o.y * 7.7 + o.z * 5.3 + at.x)); seen.set(key, (id = this.put(v3(at.x + o.x * w, at.y + o.y * w * flat, at.z + o.z * w), o, 0.6 + 0.4 * (o.y * 0.5 + 0.5), MASS, 0.5 + o.x * 0.48, 0.5 + o.z * 0.48))); } this.i.push(id); } g.dispose(); return this; }
  /** One flat picture of leaves. Its corners bend back a little, so it is never a plain square. */
  card(at: THREE.Vector3, face: THREE.Vector3, light: THREE.Vector3, size: number, turn: number, cell: Cell, k: number) { const x = v3(0, 1, 0.01).cross(face).normalize(), y = face.clone().cross(x), c = Math.cos(turn), s = Math.sin(turn), X = x.clone().multiplyScalar(c).addScaledVector(y, s), Y = y.multiplyScalar(c).addScaledVector(x, -s), q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => this.put(at.clone().addScaledVector(X, (a * size) / 2).addScaledVector(Y, (b * size) / 2).addScaledVector(face, (a * b < 0 ? -1 : 0.3) * size * 0.14), light, k, cell, (a + 1) / 2, (b + 1) / 2)); this.i.push(q[0], q[1], q[2], q[0], q[2], q[3]); return this; }
  tint(color: string) { this.col.set(color); return this; }
  /** Two halves of a strip hinged along a drooping rib. */
  frond(rib: (t: number) => THREE.Vector3, wide: number, side: THREE.Vector3, steps: number, fold: number, k: number) { const rows: number[][] = []; for (let i = 0; i <= steps; i++) { const t = i / steps, p = rib(t), drop = v3(0, -fold * wide, 0), up = v3(0, 0.9, 0).addScaledVector(p.clone().setY(0).normalize(), 0.35).normalize(); rows.push([p.clone().addScaledVector(side, -wide).add(drop), p, p.clone().addScaledVector(side, wide).add(drop)].map((q, j) => this.put(q, up.clone().addScaledVector(side, (j - 1) * 0.45).normalize(), k, FROND, t, j / 2))); } for (let i = 1; i <= steps; i++) for (const j of [0, 1]) { const a = rows[i - 1][j], b = rows[i - 1][j + 1], c = rows[i][j], d = rows[i][j + 1]; this.i.push(a, b, c, b, d, c); } return this; }
  geometry() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.t, 2)); g.setIndex(this.i); g.computeBoundingSphere(); return g; }
}

/** A forest hardwood one unit tall: buttressed foot, forking limbs, a broad crown in clumps. */
export function treeGeometry(seed: number, far = false) {
  const b = new Plant(), r = (n: number) => h1(n + seed * 3.7), bend = (t: number) => v3(Math.sin(t * 2.6 + seed) * 0.018 * t, t * 0.68 - 0.02, Math.cos(t * 2.1 + seed) * 0.018 * t), BROWN = '#c4ae96';
  const levels = far ? [0, 1] : [0, 0.05, 0.13, 0.3, 0.5, 0.75, 1];
  b.tube(levels.map(bend), (t) => 0.036 * (1 - t * 0.55), far ? 5 : 11, BARK, BROWN, (a, t) => (1 + (far ? 0.25 : 0.85) * Math.exp(-t * 17) * (0.45 + 0.55 * Math.cos(a * 4 + seed))) * (1 + 0.09 * Math.sin(a * 3 + t * 5 + seed)));
  const clumps = [v3(0.01, 0.86, 0), ...Array.from({ length: 6 }, (_, i) => { const a = i * 1.047 + r(i) * 0.7, d = 0.17 + r(i + 9) * 0.09; return v3(Math.cos(a) * d, 0.66 + r(i + 20) * 0.15, Math.sin(a) * d); })], heart = v3(0, 0.62, 0);
  clumps.forEach((c, i) => {
    const size = (i ? 0.105 : 0.13) + r(i + 30) * 0.035, flat = 0.62;
    if (i && !far) { const from = bend(0.55 + r(i + 40) * 0.35), mid = from.clone().lerp(c, 0.5).add(v3(0, -0.025, 0)); b.tube([from, mid, c], (t) => 0.0145 * (1 - t * 0.7), 5, BARK, BROWN); }
    b.core(c, size * 0.72, flat, '#5d7440'); b.tint(['#7f9a4c', '#6f8f48', '#8ba04a', '#65853f'][Math.floor(r(i + 50) * 4)]);
    const cards = far ? 7 : 15; for (let k = 0; k < cards; k++) { const y = 1 - ((k + 0.5) / cards) * 1.95, w = Math.sqrt(Math.max(0, 1 - y * y)), a = k * 2.39996 + i, o = v3(Math.cos(a) * w, y, Math.sin(a) * w), p = c.clone().add(o.clone().multiply(v3(size, size * flat, size))), light = o.clone().multiplyScalar(0.6).add(p.clone().sub(heart).normalize()).add(v3(0, 0.3, 0)).normalize(), face = o.clone().add(v3(r(k + i * 20) - 0.5, r(k + i * 20 + 7) - 0.5, r(k + i * 20 + 13) - 0.5).multiplyScalar(1.1)).normalize(); b.card(p, face, light, (far ? 0.2 : 0.145) * (0.85 + r(k * 3 + i) * 0.4), r(k + i * 7) * 6.3, k % 3 ? LEAF : SPRAY, 0.62 + 0.3 * (y * 0.5 + 0.5) + 0.5 * Math.max(0, p.y - 0.62)); }
  });
  return b.geometry();
}

/** An oil palm eight metres tall. */
export function palmGeometry(seed: number) {
  const b = new Plant(), curve = new THREE.QuadraticBezierCurve3(v3(0, -0.3, 0), v3(0.3, 4, 0), v3(0, 8, 0.2));
  b.tube(curve.getPoints(12), (t) => 0.25 - t * 0.05, 9, PALM_BARK, '#a8937c', (_a, t) => 1 + 0.5 * Math.exp(-t * 16) + (t > 0.85 ? (t - 0.85) * 3.2 : 0));
  for (let i = 0; i < 24; i++) {
    const a = i * 2.39996 + seed, k = h1(i + seed * 9), q = i / 24, len = 3.1 + k * 0.9, rise = 1.25 - q * 2.1, out = v3(Math.cos(a), 0, Math.sin(a)), side = v3(-Math.sin(a), 0, Math.cos(a));
    b.tint(q > 0.88 ? '#b89a55' : k > 0.6 ? '#8ba34c' : '#6e9146'); b.frond((t) => v3(0, 7.95, 0.2).addScaledVector(out, len * t * (1 - 0.2 * t)).add(v3(0, rise * t * 1.3 - (1.7 + k * 0.7 - q * 0.6) * t * t * 1.15, 0)), 0.62, side, 6, 0.38, 0.8 + k * 0.3);
  }
  b.tint('#b06a48'); for (let i = 0; i < 4; i++) b.core(v3(Math.cos(i * 1.7) * 0.3, 7.62, 0.2 + Math.sin(i * 1.7) * 0.3), 0.19, 1.2, '#b0583a'); return b.geometry();
}

/** A tuft of grass one metre high: two crossed pictures. */
export function grassGeometry() { const b = new Plant(); b.tint('#ffffff'); for (const a of [0.3, 1.87]) b.card(v3(0, 0.48, 0), v3(Math.cos(a), 0, Math.sin(a)), v3(0, 1, 0), 1, Math.PI, GRASS, 1); return b.geometry(); }
