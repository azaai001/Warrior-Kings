import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { SkyName } from '../sim/world';

export const clock = { uTime: { value: 0 } };
const h1 = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
/** Smooth noise, 0 to 1. Used wherever a sine wave would show as a loop. */
export const drift = (t: number) => { const i = Math.floor(t), f = t - i, k = f * f * (3 - 2 * f); return h1(i) * (1 - k) + h1(i + 1) * k; };
export const calm = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Brush strokes: jittered, overlapping cells in three layers. Returns tone, hue, and paint thickness. Nothing repeats. */
const BRUSH = /* glsl */ `
float bkH(vec2 p){ p = fract(p * vec2(127.1, 311.7) + 0.13); p += dot(p, p.yx + 37.41); return fract((p.x + p.y) * p.x * 17.3); }
float bkN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(bkH(i), bkH(i+vec2(1,0)), f.x), mix(bkH(i+vec2(0,1)), bkH(i+vec2(1,1)), f.x), f.y); }
vec3 bkH3(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
vec3 bkStroke(vec2 p, float ang, float size, float wander){
  // Front layer first; the one below is only needed where the canvas still shows.
  vec3 o = vec3(0.0); float left = 1.0;
  for (int l = 1; l >= 0; l--) {
    float fl = float(l); vec2 q = p / (size * (1.0 - fl * 0.28)) + fl * 17.3, id = floor(q); float best = -1.0; vec3 hit = vec3(0.0); vec2 uv = vec2(0.0);
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 c = id + vec2(float(i), float(j)); vec2 d = q - c - 0.5; if (dot(d, d) > 2.7) continue; vec3 h = bkH3(c + fl * 71.0); if (h.x < best || h.z < fl * 0.3) continue;
      d -= (h.yz - 0.5) * 0.9; if (dot(d, d) > 1.05) continue; float a = ang + (sin(c.x * 0.31 + c.y * 0.17) + sin(c.y * 0.43 - c.x * 0.13 + 2.0)) * 0.2 * wander + (h.y - 0.5) * 0.6, cs = cos(a), sn = sin(a);
      d = vec2(cs * d.x + sn * d.y, -sn * d.x + cs * d.y); d.y += d.x * d.x * (h.z - 0.5) * 0.5; d /= vec2(1.0, 0.36);
      if (max(abs(d.x) + d.y * d.y * 0.25, abs(d.y)) < 1.0) { best = h.x; hit = h; uv = d; }
    }
    if (best < 0.0) continue;
    float br = bkN(vec2(uv.x * 1.6 + hit.y * 50.0, uv.y * 6.5 + hit.z * 90.0)), e = max(abs(uv.x), abs(uv.y));
    float m = smoothstep(1.0, 0.9, e + (br - 0.5) * 0.25) * left; o += m * vec3(hit.y * 0.86 + br * 0.14, hit.z, 0.4 + 0.45 * br + 0.35 * smoothstep(0.55, 0.88, e) * smoothstep(1.0, 0.92, e)); left -= m;
    if (left < 0.02) break;
  }
  return o + left * vec3(0.5, 0.5, 0.0);
}`;

export interface PaintOptions { size?: number; hue?: number; tone?: number; bump?: number; sway?: boolean; rough?: number; metal?: number; side?: THREE.Side }
/** A lit material whose colour comes from vertex (or instance) colours, broken into thick strokes. */
export function paint({ size = 0.5, hue = 0.5, tone = 0.55, bump = 1, sway = false, rough = 0.74, metal = 0, side = THREE.FrontSide }: PaintOptions = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: metal, side });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = clock.uTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPw, vPn; uniform float uTime; float vkH(vec2 p){ p = fract(p * vec2(127.1, 311.7) + 0.13); p += dot(p, p.yx + 37.41); return fract((p.x + p.y) * p.x * 17.3); } float vkN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(vkH(i), vkH(i+vec2(1,0)), f.x), mix(vkH(i+vec2(0,1)), vkH(i+vec2(1,1)), f.x), f.y); }')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        mat4 bkM = modelMatrix;
        #ifdef USE_INSTANCING
          bkM = modelMatrix * instanceMatrix;
        #endif
        ${sway ? 'vec4 bkO = bkM * vec4(0.0, 0.0, 0.0, 1.0); vec2 bkG = bkO.xz * 0.045 - uTime * vec2(0.31, 0.17); float bkS = (vkN(bkG) - 0.35) * 1.3 + (vkN(bkG * 7.0 + position.x) - 0.5) * 0.5; transformed.x += bkS * 0.07 * position.y * position.y / (abs(position.y) + 1.0);' : ''}
        vPw = (bkM * vec4(transformed, 1.0)).xyz; vPn = mat3(bkM) * objectNormal;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vPw, vPn;\n${BRUSH}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 bkA = abs(normalize(vPn)); vec2 bkP; float bkAng;
        if (bkA.y > 0.62) { bkP = vPw.xz; bkAng = bkN(vPw.xz * 0.07) * 5.0; } else if (bkA.x > bkA.z) { bkP = vPw.zy; bkAng = 0.12; } else { bkP = vPw.xy; bkAng = -0.1; }
        float bkFar = smoothstep(75.0, 12.0, length(vViewPosition)); vec2 bkW = vec2(length(dFdx(vPw)), length(dFdy(vPw))); float bkSee = smoothstep(0.75, 0.16, max(bkW.x, bkW.y) / ${size.toFixed(3)});
        vec3 bkB = vec3(0.5, 0.5, 0.0); if (bkSee > 0.01) bkB = mix(bkB, bkStroke(bkP, bkAng, ${size.toFixed(3)}, 1.6), bkSee);
        vec3 bkC = diffuseColor.rgb * mix(1.0, 0.62 + bkB.x * 0.76, ${tone.toFixed(2)} * (0.45 + 0.55 * bkFar) * 1.5);
        bkC *= mix(vec3(1.0), mix(vec3(1.34, 0.98, 0.62), vec3(0.72, 0.92, 1.42), bkB.y), ${hue.toFixed(2)});
        diffuseColor.rgb = mix(vec3(dot(bkC, vec3(0.3, 0.59, 0.11))), bkC, 1.16);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float h = bkB.z * ${(0.034 * bump * size * 2).toFixed(4)} * bkFar; vec3 sx = dFdx(vViewPosition), sy = dFdy(vViewPosition); vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
          vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2); float lim = length(g) / max(abs(det), 1e-9); g *= min(1.0, 0.9 / max(lim, 1e-4)); normal = normalize(abs(det) * normal + g); }`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness * (1.05 - bkB.z * 0.34);`);
  };
  m.customProgramCacheKey = () => `paint-${size}-${hue}-${tone}-${bump}-${sway}`;
  return m;
}

interface Look { top: string; high: string; mid: string; low: string; edge: string; sunDir: [number, number, number]; sun: string; sunPower: number; disc: string; ambient: number; fog: string; fogDensity: number; exposure: number; fill: string }
/** Deep blue and violet above red, orange and gold: each chapter keeps the order and moves the light. */
export const SKIES: Record<SkyName, Look> = {
  dusk: { top: '#0b1440', high: '#33206a', mid: '#8a2a4e', low: '#d65a2a', edge: '#f0a03c', sunDir: [-0.62, 0.34, 0.5], sun: '#ff9a5c', sunPower: 2.1, disc: '#ffb45a', ambient: 0.62, fog: '#7a4256', fogDensity: 0.0085, exposure: 1.1, fill: '#4a55a8' },
  day: { top: '#143a94', high: '#2b63b8', mid: '#6b6fbe', low: '#f0975a', edge: '#f8c860', sunDir: [0.5, 0.75, 0.42], sun: '#ffe3b0', sunPower: 3.1, disc: '#fff0b8', ambient: 0.85, fog: '#c9a488', fogDensity: 0.0055, exposure: 1.0, fill: '#5f86d8' },
  gold: { top: '#1c2a78', high: '#5a3a94', mid: '#d0584a', low: '#f39a34', edge: '#fbd05a', sunDir: [0.66, 0.42, 0.4], sun: '#ffc070', sunPower: 3.0, disc: '#ffe08a', ambient: 0.75, fog: '#cf8a5e', fogDensity: 0.0065, exposure: 1.03, fill: '#6a62c0' },
  storm: { top: '#101a4c', high: '#3b2670', mid: '#a32c3c', low: '#e2561e', edge: '#f7a92e', sunDir: [0.36, 0.4, 0.74], sun: '#ffab66', sunPower: 2.8, disc: '#ffc45c', ambient: 0.68, fog: '#a35a4c', fogDensity: 0.0075, exposure: 1.06, fill: '#5a56b4' },
  fire: { top: '#120a24', high: '#3a1236', mid: '#8a1a1c', low: '#d43c10', edge: '#ff8a1c', sunDir: [-0.4, 0.55, -0.5], sun: '#ff8650', sunPower: 1.7, disc: '#ff7a3a', ambient: 0.5, fog: '#7c2c1e', fogDensity: 0.012, exposure: 1.15, fill: '#5a3a80' },
  dawn: { top: '#2a56b0', high: '#6a78cc', mid: '#e08a94', low: '#fbb25c', edge: '#ffe08c', sunDir: [0.7, 0.5, 0.35], sun: '#ffdca0', sunPower: 3.0, disc: '#fff4c8', ambient: 0.95, fog: '#e0b498', fogDensity: 0.005, exposure: 1.02, fill: '#86a0e8' },
  lamplight: { top: '#0a0c18', high: '#10142a', mid: '#1a1c34', low: '#222034', edge: '#2a2434', sunDir: [0.1, 0.95, 0.2], sun: '#ffce90', sunPower: 0.0, disc: '#000000', ambient: 0.26, fog: '#120e10', fogDensity: 0.01, exposure: 1.1, fill: '#3a4470' },
};

export function skyDome() {
  const c = () => ({ value: new THREE.Color() }), u = { a: c(), b: c(), c: c(), d: c(), e: c(), disc: c(), dir: { value: new THREE.Vector3() } };
  const m = new THREE.Mesh(new THREE.SphereGeometry(400, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: u, vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `uniform vec3 a, b, c, d2, e, disc, dir; varying vec3 d; ${BRUSH}
      vec3 ramp(float y){ vec3 k = mix(e, d2, smoothstep(-0.02, 0.09, y)); k = mix(k, c, smoothstep(0.07, 0.22, y)); k = mix(k, b, smoothstep(0.2, 0.42, y)); return mix(k, a, smoothstep(0.4, 0.8, y)); }
      void main(){ vec3 n = normalize(d); float el = asin(clamp(n.y, -1.0, 1.0));
        // Two half cylinders and a plane overhead; the joins wander, so strokes never pinch or show an edge.
        float wob = bkN(vec2(el * 16.0, n.x * 9.0)) - 0.5; bool back = n.z < -0.3 + wob * 0.3; float az = back ? atan(n.x, -n.z) : atan(n.x, n.z); vec2 p1 = vec2(az * 9.0 + (back ? 60.0 : 0.0), el * 11.0), p2 = n.xz / max(0.25, n.y + 0.35) * 9.0 + 140.0;
        vec3 s = n.y > 0.74 + wob * 0.1 ? bkStroke(p2, 0.6, 1.5, 3.4) : bkStroke(p1, 0.06, 1.3, 2.2);
        float swirl = bkN(n.xz * 2.6 + vec2(n.y * 5.0, 9.0)) - 0.5;
        vec3 k = ramp(n.y + (s.x - 0.5) * 0.13 + swirl * 0.16);
        k = mix(k, ramp(clamp(n.y + (s.y - 0.5) * 0.5, 0.0, 1.0)), step(0.8, s.y) * 0.55);
        k *= 0.78 + s.x * 0.4 + s.z * 0.2;
        float g = dot(n, dir); k += disc * (smoothstep(0.9, 1.0, g + (s.x - 0.5) * 0.02) * 0.5 + smoothstep(0.9955, 0.997, g + (s.x - 0.5) * 0.0016) * 1.5);
        gl_FragColor = vec4(k, 1.0); }`.replaceAll('d2', 'dd'),
  }));
  (m.material as THREE.ShaderMaterial).uniforms = { a: u.a, b: u.b, c: u.c, dd: u.d, e: u.e, disc: u.disc, dir: u.dir };
  m.renderOrder = -1; m.frustumCulled = false;
  return { mesh: m, set(l: Look) { u.a.value.set(l.top); u.b.value.set(l.high); u.c.value.set(l.mid); u.d.value.set(l.low); u.e.value.set(l.edge); u.disc.value.set(l.disc); u.dir.value.set(...l.sunDir).normalize(); } };
}

/** Collects simple shapes with flat colours into one mesh per material. */
export class Batch {
  private p: number[] = []; private n: number[] = []; private c: number[] = []; private col = new THREE.Color();
  add(g: THREE.BufferGeometry, color: string | THREE.Color, m?: THREE.Matrix4, shade?: (x: number, y: number, z: number) => number) {
    const f = g.index ? g.toNonIndexed() : g.clone(); const flip = m && m.determinant() < 0;
    if (m) f.applyMatrix4(m);
    const P = f.attributes.position, N = f.attributes.normal; this.col.set(color);
    for (let i = 0; i < P.count; i++) { const j = flip ? i - (i % 3) + [0, 2, 1][i % 3] : i, k = shade ? shade(P.getX(j), P.getY(j), P.getZ(j)) : 1; this.p.push(P.getX(j), P.getY(j), P.getZ(j)); this.n.push(N.getX(j), N.getY(j), N.getZ(j)); this.c.push(this.col.r * k, this.col.g * k, this.col.b * k); }
    return this;
  }
  box(w: number, h: number, d: number, color: string, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) { return this.add(new THREE.BoxGeometry(w, h, d), color, at(x, y, z, rx, ry, rz)); }
  geometry() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); if (!this.p.length) return g; const m = mergeVertices(g, 1e-4); m.computeBoundingSphere(); return m; }
  get empty() { return !this.p.length; }
  mesh(mat: THREE.Material, cast = true) { const m = new THREE.Mesh(this.geometry(), mat); m.castShadow = cast; m.receiveShadow = true; return m; }
}
export const at = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s: number | [number, number, number] = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s));
export const lathe = (pts: [number, number][], seg = 18) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);

/** Fire sprites. `list` holds x, y, z, size. */
export function flames(list: number[][]) {
  const g = new THREE.InstancedBufferGeometry(), base = new THREE.PlaneGeometry(1, 1.6);
  g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv); g.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(list.flat()), 4)); g.instanceCount = list.length;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: clock,
    vertexShader: `attribute vec4 at; varying vec2 v; varying float s; void main(){ v = uv; s = at.x * 3.1 + at.z; vec4 p = viewMatrix * vec4(at.xyz + vec3(0.0, at.w * 0.55, 0.0), 1.0); vec3 up = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz; p.xyz += vec3(1.0, 0.0, 0.0) * position.x * at.w + up * position.y * at.w; gl_Position = projectionMatrix * p; }`,
    fragmentShader: `uniform float uTime; varying vec2 v; varying float s; ${BRUSH}
      void main(){ vec2 p = v; float t = uTime * 2.1 + s; float w = bkN(vec2(p.x * 3.0 + s, p.y * 2.4 - t)) * 0.65 + bkN(vec2(p.x * 7.0, p.y * 5.0 - t * 1.9)) * 0.35;
        p.x += (w - 0.5) * 0.55 * p.y; float f = clamp(1.0 - abs(p.x - 0.5) * (2.2 + p.y * 2.3) - p.y * 0.75 + w * 0.55 - 0.12, 0.0, 1.0) * smoothstep(0.0, 0.12, v.y);
        vec3 c = mix(vec3(0.8, 0.07, 0.01), vec3(1.0, 0.46, 0.08), smoothstep(0.1, 0.4, f)); c = mix(c, vec3(1.0, 0.86, 0.45), smoothstep(0.45, 0.8, f)); gl_FragColor = vec4(c * f * 2.1, f); }`,
  }));
  m.frustumCulled = false; return m;
}
/** Slow columns of painted smoke. */
export function smoke(list: number[][]) {
  const n = 9, g = new THREE.InstancedBufferGeometry(), base = new THREE.PlaneGeometry(1, 1), rows: number[] = [], ph: number[] = [];
  for (const [x, y, z, s] of list) for (let i = 0; i < n; i++) { rows.push(x, y, z, s); ph.push(i / n + ((x * 7.3) % 1)); }
  g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv); g.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(rows), 4)); g.setAttribute('ph', new THREE.InstancedBufferAttribute(new Float32Array(ph), 1)); g.instanceCount = ph.length;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: clock,
    vertexShader: `attribute vec4 at; attribute float ph; uniform float uTime; varying vec2 v; varying float k, q; void main(){ v = uv; float life = ph + uTime * 0.045, turn = floor(life); k = fract(life); q = ph * 37.0 + at.x + fract(sin(turn * 12.9898 + ph * 78.233) * 43758.5453) * 40.0; /* a new shape and path every time */ float r = at.w * (1.0 + k * 4.0);
      vec4 p = viewMatrix * vec4(at.xyz + vec3(k * k * 9.0 + sin(q + k * 5.0), at.w + k * 24.0, k * 3.0), 1.0); float c = cos(q), s = sin(q); p.xy += mat2(c, s, -s, c) * position.xy * r * 2.0; gl_Position = projectionMatrix * p; }`,
    fragmentShader: `varying vec2 v; varying float k, q; ${BRUSH} void main(){ vec2 p = v - 0.5; float r = length(p) * 2.0; vec3 s = bkStroke(p * 3.0 + q, 0.6, 0.8, 5.0); float a = smoothstep(1.0, 0.35, r + (s.x - 0.5) * 0.5) * smoothstep(0.0, 0.12, k) * smoothstep(1.0, 0.45, k) * 0.62;
      vec3 c = mix(vec3(0.5, 0.13, 0.05), vec3(0.055, 0.045, 0.07), smoothstep(0.0, 0.3, k)) * (0.6 + s.x * 0.8); gl_FragColor = vec4(c, a); }`,
  }));
  m.frustumCulled = false; return m;
}
