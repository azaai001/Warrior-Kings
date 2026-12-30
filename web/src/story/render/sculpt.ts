import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { at, lathe } from './paint';

const bump = (x: number, y: number, cx: number, cy: number, sx: number, sy: number) => Math.exp(-(((x - cx) / sx) ** 2) - ((y - cy) / sy) ** 2);

/** A calm face in the manner of Benin court casting: almond eyes, broad nose, full lips. Faces +Z, about 0.25 m tall. */
export function face(n = 84, { marks = true, open = false } = {}) {
  const g = new THREE.SphereGeometry(1, n, n, 0, Math.PI * 2, open ? 0.3 : 0, open ? 2.55 : Math.PI), p = g.attributes.position;
  g.rotateY(-Math.PI / 2);
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const f = THREE.MathUtils.smoothstep(z, 0.05, 0.45), ax = Math.abs(x);
    let d = 0;
    d += 0.2 * bump(x, y, 0, -0.1, 0.11 + 0.06 * Math.max(0, -y), 0.17) + 0.13 * bump(x, y, 0, 0.08, 0.075, 0.2) + 0.07 * bump(ax, y, 0.13, -0.15, 0.07, 0.065);  // nose
    d -= 0.1 * bump(ax, y, 0.34, 0.13, 0.2, 0.115); d += 0.075 * bump(ax, y, 0.34, 0.12, 0.125, 0.062);                                                          // sockets and eyes
    d += 0.03 * bump(ax, y, 0.34, 0.195 - 0.35 * (ax - 0.34) ** 2, 0.17, 0.018) + 0.026 * bump(ax, y, 0.34, 0.05 + 0.3 * (ax - 0.34) ** 2, 0.16, 0.016);                    // lids
    d += 0.05 * bump(ax, y, 0.32, 0.3, 0.22, 0.05);                                                                                                               // brow
    d += 0.1 * bump(x, y, 0, -0.38, 0.2, 0.052) + 0.105 * bump(x, y, 0, -0.485, 0.17, 0.055) - 0.05 * bump(x, y, 0, -0.432, 0.2, 0.014);                            // lips
    d += 0.05 * bump(x, y, 0, -0.76, 0.22, 0.12) + 0.045 * bump(ax, y, 0.46, -0.18, 0.2, 0.2);                                                                    // chin and cheeks
    if (marks) d += 0.035 * bump(ax, y, 0.09, 0.5, 0.022, 0.12);
    const ear = 0.13 * bump(ax, y, 0.97, 0.02, 0.1, 0.16) * (z > -0.3 && z < 0.25 ? 1 : 0);
    const k = 1 + d * f; x = x * (1 - 0.13 * Math.max(0, -y) ** 2) + Math.sign(x) * ear; p.setXYZ(i, x * 0.082, y * 0.125, z * k * 0.088);
  }
  g.computeVertexNormals(); g.deleteAttribute('uv');
  return g;
}
const strip = (g: THREE.BufferGeometry, m?: THREE.Matrix4) => { const f = g.index ? g : g; f.deleteAttribute('uv'); if (m) f.applyMatrix4(m); return f.index ? f.toNonIndexed() : f; };

/** Commemorative head: high ringed collar, beaded cap, and a socket for a tusk. Base at the origin. */
export function bronzeHead() {
  const parts = [strip(face(64), at(0, 0.27, 0))];
  for (let i = 0; i < 9; i++) parts.push(strip(new THREE.TorusGeometry(0.083 - i * 0.0005, 0.0095, 8, 40), at(0, 0.075 + i * 0.0165, 0, Math.PI / 2)));
  parts.push(strip(lathe([[0.001, 0], [0.105, 0], [0.108, 0.03], [0.09, 0.05], [0.076, 0.07], [0.076, 0.22]], 40)));
  const bead = new THREE.SphereGeometry(0.0085, 7, 5);
  for (let r = 0; r < 6; r++) for (let i = 0; i < 26 - r * 2; i++) { const a = (i / (26 - r * 2)) * Math.PI * 2, y = 0.335 + r * 0.012, q = 0.084 * Math.sqrt(Math.max(0.05, 1 - ((y - 0.27) / 0.128) ** 2)) + 0.004; parts.push(strip(bead.clone(), at(Math.sin(a) * q, y, Math.cos(a) * q * 1.05))); }
  for (const s of [-1, 1]) for (let k = 0; k < 9; k++) parts.push(strip(bead.clone(), at(s * 0.088, 0.33 - k * 0.0165, 0.018)));
  return mergeGeometries(parts)!;
}
/** The supreme mask: gold, crowned with small heads, collar curving under the chin. Centre of the face at the origin. */
export function idiaMask() {
  const parts = [strip(face(96, { open: true }))], tiny = face(16, { marks: false }), bead = new THREE.SphereGeometry(0.0058, 6, 5);
  for (let i = 0; i < 11; i++) { const a = -1.15 + (i / 10) * 2.3; parts.push(strip(tiny.clone(), at(Math.sin(a) * 0.083, 0.098 + Math.cos(a) * 0.052, 0.018, 0, 0, -a * 0.75, 0.21))); }
  for (let r = 0; r < 4; r++) for (let i = 0; i < 24; i++) { const a = -1.4 + (i / 23) * 2.8, y = 0.079 + r * 0.0105 + Math.cos(a) * 0.012; parts.push(strip(bead.clone(), at(Math.sin(a) * (0.08 - r * 0.008), y, Math.cos(a) * (0.074 - r * 0.008) + 0.004))); }
  for (let r = 0; r < 4; r++) for (let i = 0; i < 30; i++) { const a = -1.75 + (i / 29) * 3.5, R = 0.088 + r * 0.0098; parts.push(strip(bead.clone(), at(Math.sin(a) * R * 0.9, -0.03 - Math.cos(a) * R * 1.08, 0.028 - r * 0.004, 0, 0, 0, r % 2 ? 0.8 : 1.15))); }
  return mergeGeometries(parts)!;
}
/** Bronze war mask: broader and plainer, with a crest and side flanges. */
export function warMask() {
  const parts = [strip(face(72, { marks: false, open: true }), at(0, 0, 0, 0, 0, 0, [1.08, 1.04, 1.06]))];
  for (let i = 0; i < 13; i++) { const a = -1.2 + (i / 12) * 2.4; parts.push(strip(new THREE.ConeGeometry(0.009, 0.055 + 0.03 * Math.cos(a), 5), at(Math.sin(a) * 0.09, 0.1 + Math.cos(a) * 0.052, 0.01, 0, 0, -a * 0.8))); }
  for (let r = 0; r < 3; r++) parts.push(strip(new THREE.TorusGeometry(0.082 - r * 0.006, 0.0045, 6, 40, Math.PI), at(0, 0.085 + r * 0.011, 0.012, -0.5, 0, 0)));
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) parts.push(strip(new THREE.TorusGeometry(0.017, 0.004, 6, 16), at(s * 0.096, 0.03 - k * 0.034, 0.012, 0, 0.5 * s)));
  return mergeGeometries(parts)!;
}
/** Carved ivory: a tapering curve. */
export function tusk(len = 1.1, r = 0.05) {
  const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, len * 0.6, -len * 0.05), new THREE.Vector3(0, len, len * 0.38)), g = new THREE.TubeGeometry(c, 26, r, 12), p = g.attributes.position, t = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { const k = Math.floor(i / 13) / 26; c.getPoint(k, t); const q = (1 - k * 0.86) * (1 + 0.05 * Math.sin(k * 70)); p.setXYZ(i, t.x + (p.getX(i) - t.x) * q, t.y + (p.getY(i) - t.y) * q, t.z + (p.getZ(i) - t.z) * q); }
  g.computeVertexNormals(); return g;
}

/** Relief for the palace plaques: a warrior with shield and blade between two attendants, on a quatrefoil ground. */
export function plaqueTextures() {
  const W = 256, H = 384, el = document.createElement('canvas'); el.width = W; el.height = H; const c = el.getContext('2d', { willReadFrequently: true })!;
  c.fillStyle = '#404040'; c.fillRect(0, 0, W, H);
  c.fillStyle = '#525252'; for (let y = 0; y < 13; y++) for (let x = 0; x < 9; x++) for (const [a, b] of [[4, 0], [-4, 0], [0, 4], [0, -4]]) { c.beginPath(); c.arc(x * 32 + (y % 2) * 16 + a, y * 32 + b, 4.4, 0, 7); c.fill(); }
  const fig = (x: number, y: number, s: number, big: boolean) => {
    const col = (v: number) => { c.fillStyle = `rgb(${v},${v},${v})`; }, e = (cx: number, cy: number, rx: number, ry: number, v: number) => { col(v); c.beginPath(); c.ellipse(x + cx * s, y + cy * s, rx * s, ry * s, 0, 0, 7); c.fill(); }, b = (bx: number, by: number, w: number, h: number, v: number) => { col(v); c.fillRect(x + bx * s, y + by * s, w * s, h * s); };
    b(-9, 62, 7, 26, 150); b(2, 62, 7, 26, 150); e(-7, 89, 7, 3, 165); e(6, 89, 7, 3, 165); b(-15, 34, 30, 32, 165); for (let i = 0; i < 5; i++) b(-15 + i * 6.4, 36, 2, 28, 120); b(-13, 14, 26, 22, 185); for (let i = 0; i < 4; i++) b(-12, 15 + i * 3.6, 24, 1.6, 225);
    b(-21, 16, 7, 24, 165); b(14, 16, 7, 24, 165); e(0, 3, 10, 12, 210); e(-4, 1, 2.4, 1.4, 245); e(4, 1, 2.4, 1.4, 245); b(-1.4, 1, 2.8, 6, 240); b(-4, 9, 8, 2, 238); b(-11, -11, 22, 7, 225); b(-3, -20, 6, 10, 215);
    if (big) { col(195); c.beginPath(); c.moveTo(x - 38 * s, y + 18 * s); c.quadraticCurveTo(x - 26 * s, y + 10 * s, x - 14 * s, y + 18 * s); c.lineTo(x - 16 * s, y + 58 * s); c.quadraticCurveTo(x - 26 * s, y + 66 * s, x - 36 * s, y + 58 * s); c.fill(); for (let i = 0; i < 4; i++) { col(140); c.fillRect(x - 35 * s, y + (24 + i * 9) * s, 18 * s, 2 * s); } b(20, -22, 3, 60, 220); e(21.5, -26, 7, 14, 235); }
  };
  fig(128, 110, 2.5, true); fig(38, 214, 1.35, false); fig(220, 214, 1.35, false);
  c.strokeStyle = '#a0a0a0'; c.lineWidth = 10; c.strokeRect(5, 5, W - 10, H - 10);
  c.filter = 'blur(1.6px)'; c.drawImage(el, 0, 0); const h = c.getImageData(0, 0, W, H).data, nd = new Uint8Array(W * H * 4), cd = new Uint8Array(W * H * 4), at2 = (x: number, y: number) => h[(((y + H) % H) * W + ((x + W) % W)) * 4] / 255;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = (at2(x - 1, y) - at2(x + 1, y)) * 5, b = (at2(x, y + 1) - at2(x, y - 1)) * 5, l = Math.hypot(a, b, 1), o = ((H - 1 - y) * W + x) * 4, k = 0.42 + at2(x, y) * 0.75; nd.set([127 + (a / l) * 127, 127 + (b / l) * 127, 127 + 127 / l, 255], o); cd.set([Math.min(255, 188 * k), Math.min(255, 122 * k), Math.min(255, 56 * k), 255], o); }
  const tex = (d: Uint8Array, srgb: boolean) => { const t = new THREE.DataTexture(d, W, H); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  return { map: tex(cd, true), normalMap: tex(nd, false) };
}

/** Bronze that has stood in the rain: verdigris in the hollows and in runs, bare metal where the relief is high. `age` is 0 to 1. */
export function patina(m: THREE.MeshStandardMaterial, age: number) {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPt;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 ptW = vec4(position, 1.0);
      #ifdef USE_INSTANCING
        ptW = instanceMatrix * ptW;
      #endif
      vPt = (modelMatrix * ptW).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vPt; float ptH(vec2 p){ p = fract(p * vec2(127.1, 311.7) + 0.13); p += dot(p, p.yx + 37.41); return fract((p.x + p.y) * p.x * 17.3); }
      float ptN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(ptH(i), ptH(i+vec2(1,0)), f.x), mix(ptH(i+vec2(0,1)), ptH(i+vec2(1,1)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec2 ptP = vec2(vPt.x + vPt.z, vPt.y); float ptL = dot(diffuseColor.rgb, vec3(0.33)), ptG = clamp((ptN(ptP * 5.0) * 0.5 + ptN(ptP * vec2(17.0, 4.0)) * 0.5 - 0.5) * 1.6 + ${(0.2 + age * 0.75).toFixed(2)} - smoothstep(0.12, 0.42, ptL) * 0.5, 0.0, 1.0);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.105, 0.205, 0.16) * (0.3 + ptL * 3.4), ptG);`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - ptG * 0.85;').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.9, ptG);');
  };
  m.customProgramCacheKey = () => `patina-${age}`; return m;
}
