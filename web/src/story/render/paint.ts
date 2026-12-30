import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { SkyName } from '../sim/world';

export const clock = { uTime: { value: 0 } };
const h1 = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
/** Smooth noise, 0 to 1. Used wherever a sine wave would show as a loop. */
export const drift = (t: number) => { const i = Math.floor(t), f = t - i, k = f * f * (3 - 2 * f); return h1(i) * (1 - k) + h1(i + 1) * k; };
export const calm = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Smooth value noise and three octaves of it, shared by surfaces, sky, fire and smoke. */
const NOISE = /* glsl */ `
float bkH(vec2 p){ p = fract(p * vec2(127.1, 311.7) + 0.13); p += dot(p, p.yx + 37.41); return fract((p.x + p.y) * p.x * 17.3); }
float bkN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(bkH(i), bkH(i+vec2(1,0)), f.x), mix(bkH(i+vec2(0,1)), bkH(i+vec2(1,1)), f.x), f.y); }
vec3 bkH3(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
float bkF(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * bkN(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= 0.5; } return v; }`;

/** Photo-scanned surfaces, filled in by `loadStory` before any material is drawn. */
const blank = (r: number, g: number, b: number) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); t.needsUpdate = true; return t; };
export const SCANS = { earthMap: { value: blank(128, 128, 128) as THREE.Texture }, earthNor: { value: blank(128, 128, 255) as THREE.Texture }, straw: { value: blank(128, 128, 128) as THREE.Texture } };
/** 1 for relief and soft sun shadows, 0 on low graphics. */
export const FINE = { value: 1 };
/** What a surface is made of. Earth uses a scan, straw a picture of laid thatch, and small mixed objects noise. */
export type Surface = 'earth' | 'straw' | 'plain';

export interface PaintOptions { size?: number; tone?: number; bump?: number; rough?: number; metal?: number; side?: THREE.Side; kind?: Surface; /** Earth walls only: courses pressed by hand, and pale runs left by the rain. */ worn?: boolean }
/** A lit material whose colour comes from vertex (or instance) colours, given the grain, wear and relief of a real surface. `size` is the scale of the wear in metres. */
export function paint({ size = 0.5, tone = 0.55, bump = 1, rough = 0.74, metal = 0, side = THREE.FrontSide, kind = metal > 0.1 ? 'plain' : 'earth', worn = false }: PaintOptions = {}) {
  // Only metal shows reflections; dry earth, thatch and wood use the far cheaper matt shading.
  const m = metal > 0.1 ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: metal, side }) : new THREE.MeshLambertMaterial({ vertexColors: true, side }), straw = kind === 'straw', scan = (kind === 'earth' || straw) && bump > 0;
  m.onBeforeCompile = (s) => {
    if (scan) { s.uniforms.sfFine = FINE; s.uniforms.sfMap = straw ? SCANS.straw : SCANS.earthMap; if (!straw) s.uniforms.sfNor = SCANS.earthNor; }
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPw, vPn;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        mat4 bkM = modelMatrix;
        #ifdef USE_INSTANCING
          bkM = modelMatrix * instanceMatrix;
        #endif
        vPw = (bkM * vec4(transformed, 1.0)).xyz; vPn = mat3(bkM) * objectNormal;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vPw, vPn; ${scan ? `uniform sampler2D sfMap${straw ? '' : ', sfNor'}; uniform float sfFine;` : ''}\n${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 bkA = abs(normalize(vPn)), bkT, bkBi; vec2 bkP; bool bkFlat = bkA.y > ${straw ? '0.95' : '0.62'};
        if (bkFlat) { bkP = vPw.xz; bkT = vec3(1.0, 0.0, 0.0); bkBi = vec3(0.0, 0.0, 1.0); } else if (bkA.x > bkA.z) { bkP = vPw.zy; bkT = vec3(0.0, 0.0, 1.0); bkBi = vec3(0.0, 1.0, 0.0); } else { bkP = vPw.xy; bkT = vec3(1.0, 0.0, 0.0); bkBi = vec3(0.0, 1.0, 0.0); }
        float bkFoot = max(length(dFdx(vPw)), length(dFdy(vPw))), bkNear = smoothstep(${(size * 0.6).toFixed(3)}, ${(size * 0.12).toFixed(3)}, bkFoot);
        ${scan ? '' : `float bkWear = bkN(bkP / ${(size * 6).toFixed(3)}) * 0.6 + bkN(bkP / ${(size * 1.5).toFixed(3)} + 9.0) * 0.4;`}
        vec3 bkC = diffuseColor.rgb;
        ${straw ? `// Strands run down the slope: sideways along the eaves, and up by height.
        vec2 bkUv = bkP * (bkFlat || bkA.y < 0.3 ? vec2(0.625) : vec2(0.625, 0.86)); vec4 bkSt = texture2D(sfMap, bkUv); float bkWear = texture2D(sfMap, bkP * 0.11).a;
        bkC *= mix(1.0, clamp(bkSt.b * 2.0, 0.1, 2.0), ${Math.min(1, tone * 1.25).toFixed(2)}); bkC = mix(bkC, vec3(dot(bkC, vec3(0.34))) * vec3(1.02, 1.0, 0.94), 0.08 + bkWear * 0.42); // grey where the rain has been at it` : scan ? `vec2 bkUv = bkP * 0.4; const vec3 bkW3 = vec3(0.2126, 0.7152, 0.0722);
        // The same scan, much larger and turned, hides the repeat and doubles as wear. Divided by its average brightness.
        float bkBig = dot(texture2D(sfMap, bkUv.yx * 0.17 + 0.37).rgb, bkW3) * 25.6, bkG = dot(texture2D(sfMap, bkUv).rgb, bkW3) * 16.6 + bkBig * 0.35, bkWear = clamp(bkBig * bkBig * 0.5, 0.0, 1.0);
        bkC *= mix(1.0, clamp(pow(bkG, 1.9), 0.18, 1.9), ${Math.min(1, tone * 1.7).toFixed(2)});` : `bkC *= mix(1.0, 0.86 + 0.28 * bkN(bkP / ${(size * 0.35).toFixed(3)}), bkNear);`}
        bkC *= 0.66 + bkWear * 0.62;
        ${kind === 'earth' ? 'if (!bkFlat) bkC *= mix(0.66, 1.0, smoothstep(0.0, 1.3, vPw.y + bkWear * 0.7)); // splashed and damp near the ground' : ''}
        ${worn ? `if (!bkFlat) { float wU = vPw.x + vPw.z, wE = smoothstep(0.045, 0.12, diffuseColor.r); /* clay, not the dark wood in the same mesh */ float wB = smoothstep(0.4, 0.66, bkN(vec2(wU * 0.17, vPw.y * 0.4) + 21.0)) * smoothstep(1.4, 2.6, vPw.y) * wE;
          float wR = vPw.y * 17.0 + bkN(vec2(wU * 0.45, vPw.y * 0.6)) * 7.0; bkC *= 1.0 - wB * 0.3 * smoothstep(0.1, -0.9, sin(wR));
          float wD = smoothstep(0.55, 0.8, bkN(vec2(wU * 2.1, vPw.y * 0.09 + 5.0)) * 0.65 + bkN(vec2(wU * 6.3, vPw.y * 0.2)) * 0.35) * smoothstep(0.8, 3.4, vPw.y) * wE * bkN(vec2(wU * 0.31, 2.0)); bkC = mix(bkC, vec3(0.62, 0.42, 0.26), wD * 0.4); }` : ''}
        ${scan ? `bkC *= ${straw ? 'vec3(0.8, 0.76, 0.66)' : 'mix(vec3(0.66, 0.68, 0.52), vec3(0.5, 0.52, 0.46), float(bkFlat))'}; // fired earth and dry thatch, not paint` : ''}
        diffuseColor.rgb = mix(vec3(dot(bkC, vec3(0.3, 0.59, 0.11))), bkC, ${kind === 'plain' ? '0.86' : '0.74'});`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        ${scan ? `if (sfFine > 0.5) { vec3 k = ${straw ? 'bkSt.xyz' : 'texture2D(sfNor, bkUv).xyz'} * 2.0 - 1.0; normal = normalize(normal + mat3(viewMatrix) * (bkT * k.x + bkBi * k.y) * ${(bump * 1.25).toFixed(2)}); }` : ''}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = clamp(roughness * (0.88 + bkWear * 0.3), 0.05, 1.0);`);
  };
  m.customProgramCacheKey = () => `paint-${metal > 0.1}-${size}-${tone}-${bump}-${kind}-${worn}`;
  return m;
}

interface Look { top: string; high: string; mid: string; low: string; edge: string; sunDir: [number, number, number]; sun: string; sunPower: number; disc: string; ambient: number; fog: string; fogDensity: number; exposure: number; fill: string; cloud: string; shade: string; /** How much of the sky is cloud, 0 to 1. */ cover: number; /** 1 shows stars and a moon in place of the sun. */ night: number }
/**
 * Natural skies. Night is lit like a film: a bright moon and a strong blue fill, so faces and doorways always read, and
 * warm lamps against it. `ambient` is what keeps shadows from going black; do not take a night below 0.9.
 */
export const SKIES: Record<SkyName, Look> = {
  dusk: { top: '#0c1a38', high: '#1c3158', mid: '#3c5480', low: '#7d7488', edge: '#c08a68', sunDir: [-0.62, 0.52, 0.5], sun: '#b9ccf2', sunPower: 2.3, disc: '#eaf0ff', ambient: 1.4, fog: '#3a4a6a', fogDensity: 0.0058, exposure: 1.32, fill: '#93aade', cloud: '#7f90b4', shade: '#28385c', cover: 0.42, night: 1 },
  day: { top: '#4a7db0', high: '#7aa5c9', mid: '#a9c4d6', low: '#d0d6d2', edge: '#e2dacb', sunDir: [0.5, 0.75, 0.42], sun: '#fff1d8', sunPower: 3.6, disc: '#fff6e0', ambient: 0.95, fog: '#d2c8b8', fogDensity: 0.0052, exposure: 1.0, fill: '#a3bfe0', cloud: '#ffffff', shade: '#8c9cae', cover: 0.45, night: 0 },
  gold: { top: '#3a5f92', high: '#6488ae', mid: '#a5a9ac', low: '#dcb58a', edge: '#eec794', sunDir: [0.66, 0.42, 0.4], sun: '#ffd19a', sunPower: 3.5, disc: '#ffe6b8', ambient: 0.9, fog: '#cdb498', fogDensity: 0.0052, exposure: 1.04, fill: '#9db0d0', cloud: '#ffe2ba', shade: '#8d8a94', cover: 0.5, night: 0 },
  storm: { top: '#5b6b7a', high: '#76848e', mid: '#949a9a', low: '#b3a994', edge: '#c4b08f', sunDir: [0.36, 0.4, 0.74], sun: '#f0d9bc', sunPower: 2.6, disc: '#d8cdb8', ambient: 1.0, fog: '#a99c86', fogDensity: 0.0075, exposure: 1.08, fill: '#a4b0be', cloud: '#a2a7a8', shade: '#3c444c', cover: 0.85, night: 0 },
  fire: { top: '#10131f', high: '#22222e', mid: '#443336', low: '#8a4a2c', edge: '#c86a30', sunDir: [-0.4, 0.55, -0.5], sun: '#ffb27a', sunPower: 2.3, disc: '#d8a890', ambient: 1.15, fog: '#5c4840', fogDensity: 0.0095, exposure: 1.28, fill: '#8b93bc', cloud: '#8a5844', shade: '#26222a', cover: 0.7, night: 0.35 },
  dawn: { top: '#4a78b0', high: '#7fa2c8', mid: '#b9bfcc', low: '#eac6a4', edge: '#f6d8a8', sunDir: [0.7, 0.5, 0.35], sun: '#ffe4ba', sunPower: 3.4, disc: '#fff4d8', ambient: 1.0, fog: '#d3c8bc', fogDensity: 0.0045, exposure: 1.03, fill: '#b0c4e6', cloud: '#fff0dc', shade: '#a0a4b4', cover: 0.38, night: 0 },
  lamplight: { top: '#0a0c18', high: '#10142a', mid: '#1a1c34', low: '#222034', edge: '#2a2434', sunDir: [0.1, 0.95, 0.2], sun: '#ffce90', sunPower: 0.0, disc: '#000000', ambient: 1.05, fog: '#2a2420', fogDensity: 0.006, exposure: 1.4, fill: '#d8c4a8', cloud: '#10142a', shade: '#0a0c18', cover: 0, night: 1 },
};

export function skyDome() {
  const c = () => ({ value: new THREE.Color() }), u = { a: c(), b: c(), c: c(), dd: c(), e: c(), disc: c(), lit: c(), shade: c(), dir: { value: new THREE.Vector3() }, cover: { value: 0.4 }, night: { value: 0 }, uTime: clock.uTime };
  const m = new THREE.Mesh(new THREE.SphereGeometry(400, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: u, vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `uniform vec3 a, b, c, dd, e, disc, lit, shade, dir; uniform float cover, night, uTime; varying vec3 d; ${NOISE}
      vec3 ramp(float y){ vec3 k = mix(e, dd, smoothstep(-0.02, 0.07, y)); k = mix(k, c, smoothstep(0.04, 0.2, y)); k = mix(k, b, smoothstep(0.16, 0.42, y)); return mix(k, a, smoothstep(0.36, 0.85, y)); }
      void main(){ vec3 n = normalize(d); float g = dot(n, dir), day = 1.0 - night; vec3 k = ramp(n.y);
        k += disc * (pow(max(g, 0.0), 6.0) * 0.1 + pow(max(g, 0.0), 90.0) * 0.3) * mix(1.0, 0.45, night);
        // Clouds on a flat layer overhead, lit from the side the light is on.
        float up = smoothstep(0.015, 0.2, n.y), body = 0.0;
        if (n.y > 0.0) { vec2 p = n.xz / (n.y + 0.14) * 0.9 + uTime * vec2(0.0045, 0.0018); p += vec2(bkN(p * 1.7), bkN(p * 1.7 + 5.2)) * 0.35;
          float f = bkF(p), t = 0.78 - cover * 0.55; body = smoothstep(t, t + 0.24, f) * up; float s = clamp((f - bkF(p + normalize(dir.xz) * 0.16)) * 3.2 + 0.55, 0.0, 1.0);
          k = mix(k, mix(shade, lit, s) + disc * pow(max(g, 0.0), 10.0) * 0.25 * day, body * 0.88); }
        // Stars, one to a cell, and the disc itself behind the clouds.
        vec2 q = vec2(atan(n.x, n.z) * 105.0, n.y * 120.0), id = floor(q); vec3 h = bkH3(id); float star = step(0.982, h.x) * smoothstep(0.2, 0.0, length(q - id - 0.25 - h.yz * 0.5));
        k += vec3(0.8, 0.88, 1.0) * star * (0.35 + 1.4 * h.y * h.y) * night * up * (1.0 - body);
        float edge = mix(0.99965, 0.99935, night), face = smoothstep(edge, edge + 0.00012, g); k += disc * face * mix(7.0, 1.5 - 0.5 * bkF(n.xy * 60.0), night) * (1.0 - body * 0.85);
        k += (bkH(gl_FragCoord.xy) - 0.5) / 255.0; // hides banding in the dark
        gl_FragColor = vec4(k, 1.0); }`,
  }));
  m.renderOrder = 2; m.frustumCulled = false; // after everything solid, so only the sky that shows is worked out
  return { mesh: m, set(l: Look) { u.a.value.set(l.top); u.b.value.set(l.high); u.c.value.set(l.mid); u.dd.value.set(l.low); u.e.value.set(l.edge); u.disc.value.set(l.disc); u.lit.value.set(l.cloud); u.shade.value.set(l.shade); u.cover.value = l.cover; u.night.value = l.night; u.dir.value.set(...l.sunDir).normalize(); } };
}

/** Split a large mesh by where its triangles stand. */
export function tiles(g: THREE.BufferGeometry, cell: number): THREE.BufferGeometry[] {
  const P = g.attributes.position, I = g.index!, bins = new Map<string, number[]>();
  for (let i = 0; i < I.count; i += 3) { const a = I.getX(i), b = I.getX(i + 1), c = I.getX(i + 2), k = `${Math.floor((P.getX(a) + P.getX(b) + P.getX(c)) / 3 / cell)},${Math.floor((P.getZ(a) + P.getZ(b) + P.getZ(c)) / 3 / cell)}`; let l = bins.get(k); if (!l) bins.set(k, (l = [])); l.push(a, b, c); }
  const out = [...bins.values()].map((list) => {
    const to = new Map<number, number>(), idx = list.map((v) => { let n = to.get(v); if (n === undefined) to.set(v, (n = to.size)); return n; }), q = new THREE.BufferGeometry();
    for (const [name, at] of Object.entries(g.attributes)) { const n = at.itemSize, src = at.array, d = new Float32Array(to.size * n); for (const [from, i] of to) for (let k = 0; k < n; k++) d[i * n + k] = src[from * n + k]; q.setAttribute(name, new THREE.BufferAttribute(d, n)); }
    q.setIndex(idx); q.computeBoundingSphere(); return q;
  });
  g.dispose(); return out;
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
  /** The same as `mesh`, cut into squares of ground so that whatever is behind the camera is skipped. */
  tiles(mat: THREE.Material, cell = 32) { const g = new THREE.Group(); for (const q of tiles(this.geometry(), cell)) { const m = new THREE.Mesh(q, mat); m.castShadow = m.receiveShadow = true; g.add(m); } return g; }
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
    fragmentShader: `uniform float uTime; varying vec2 v; varying float s; ${NOISE}
      void main(){ vec2 p = v; float t = uTime * 2.1 + s; float w = bkN(vec2(p.x * 3.0 + s, p.y * 2.4 - t)) * 0.65 + bkN(vec2(p.x * 7.0, p.y * 5.0 - t * 1.9)) * 0.35;
        p.x += (w - 0.5) * 0.55 * p.y; float f = clamp(1.0 - abs(p.x - 0.5) * (2.2 + p.y * 2.3) - p.y * 0.75 + w * 0.55 - 0.12, 0.0, 1.0) * smoothstep(0.0, 0.12, v.y);
        vec3 c = mix(vec3(0.8, 0.07, 0.01), vec3(1.0, 0.46, 0.08), smoothstep(0.1, 0.4, f)); c = mix(c, vec3(1.0, 0.86, 0.45), smoothstep(0.45, 0.8, f)); gl_FragColor = vec4(c * f * 2.1, f); }`,
  }));
  m.frustumCulled = false; return m;
}
/** Slow columns of smoke. */
export function smoke(list: number[][]) {
  const n = 9, g = new THREE.InstancedBufferGeometry(), base = new THREE.PlaneGeometry(1, 1), rows: number[] = [], ph: number[] = [];
  for (const [x, y, z, s] of list) for (let i = 0; i < n; i++) { rows.push(x, y, z, s); ph.push(i / n + ((x * 7.3) % 1)); }
  g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv); g.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(rows), 4)); g.setAttribute('ph', new THREE.InstancedBufferAttribute(new Float32Array(ph), 1)); g.instanceCount = ph.length;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: clock,
    vertexShader: `attribute vec4 at; attribute float ph; uniform float uTime; varying vec2 v; varying float k, q; void main(){ v = uv; float life = ph + uTime * 0.045, turn = floor(life); k = fract(life); q = ph * 37.0 + at.x + fract(sin(turn * 12.9898 + ph * 78.233) * 43758.5453) * 40.0; /* a new shape and path every time */ float r = at.w * (1.0 + k * 4.0);
      vec4 p = viewMatrix * vec4(at.xyz + vec3(k * k * 9.0 + sin(q + k * 5.0), at.w + k * 24.0, k * 3.0), 1.0); float c = cos(q), s = sin(q); p.xy += mat2(c, s, -s, c) * position.xy * r * 2.0; gl_Position = projectionMatrix * p; }`,
    fragmentShader: `varying vec2 v; varying float k, q; ${NOISE} void main(){ vec2 p = v - 0.5; float r = length(p) * 2.0; float s = bkF(p * 3.2 + q + k * 1.5); float a = smoothstep(1.0, 0.15, r + (s - 0.5) * 1.1) * smoothstep(0.0, 0.12, k) * smoothstep(1.0, 0.45, k) * 0.62;
      vec3 c = mix(vec3(0.34, 0.15, 0.07), vec3(0.075, 0.072, 0.075), smoothstep(0.0, 0.3, k)) * (0.5 + s * 1.1); gl_FragColor = vec4(c, a); }`,
  }));
  m.frustumCulled = false; return m;
}
