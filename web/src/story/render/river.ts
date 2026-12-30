import * as THREE from 'three';
import { CASKS, HUTS, JETTY, RIVER_PALMS, RIVER_TREES, SHEDS, SHORE } from '../sim/place';
import { RIVERSIDE, ROAD_HALF, trace } from '../sim/road';
import { litAll, type Flame } from './bake';
import { drop, eaves, hash, horizon, instanced, jar, lamp, soil, stack, thatch, type Place } from './city';
import { SHOULDER, roadSurface, roadside } from './lane';
import { foliage, grassGeometry, palmGeometry, treeGeometry } from './plants';
import { flag } from './flag';
import { Batch, at, clock, drift, flames, lathe, paint, smoke } from './paint';

const WOOD = '#5a3420', PLANK = '#8a5c34', RAFFIA = '#b08a4e', MUD = '#a0683a', LEVEL = -0.75, FAR = 92;
const LIGHTS: [number, number][] = [[-3.4, 10.6], [3.4, 10.6], [-3.4, -14], [3.4, -30]];

/** Land to the north, a muddy bank, the river bed, and the mangrove shore on the far side. */
function ground() {
  const x0 = -150, x1 = 150, z0 = -110, z1 = 150, nx = 170, nz = 190, pos: number[] = [], col: number[] = [], idx: number[] = [], c = new THREE.Color(), t = new THREE.Color();
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = x0 + ((x1 - x0) * i) / nx, z = z0 + ((z1 - z0) * j) / nz, n = hash(i * 9.1 + j * 71.7), off = Math.abs(x - RIVERSIDE.x(z)), wide = Math.abs(x) > 44 ? Math.sin(x * 0.07) * 5 : Math.sin(x * 0.4) * 0.35, near = THREE.MathUtils.smoothstep(z, SHORE - 0.6 + wide, SHORE + 5 + wide), far = THREE.MathUtils.smoothstep(z, FAR - 6 + Math.sin(x * 0.06) * 6, FAR + Math.sin(x * 0.06) * 6);
    pos.push(x, -3.2 * near * (1 - far) + (z < -64 || Math.abs(x) > 46 ? (hash(i * 3 + j) - 0.4) * 0.8 * (1 - near) * THREE.MathUtils.smoothstep(off, 3, 5) : 0) - (off < 1.75 && z < 4 ? 0.14 : 0), z); // sunk where the road is laid over it
    const yard = (1 - THREE.MathUtils.smoothstep(Math.abs(x), 26, 36)) * THREE.MathUtils.smoothstep(z, -38, -28), road = 1 - THREE.MathUtils.smoothstep(off, ROAD_HALF, 5.2 + n);
    c.set('#94803c').lerp(t.set(n > 0.6 ? '#bc9448' : '#6c7236'), 0.6); c.lerp(t.set('#b4653a').lerp(new THREE.Color('#d08a4c'), n * 0.7), yard * 0.92); c.lerp(t.set(SHOULDER), road * 0.9); c.lerp(t.set('#6a4028'), THREE.MathUtils.smoothstep(z, SHORE - 5, SHORE + 0.5) * (1 - far));
    let shade = 9; for (const h of HUTS) shade = Math.min(shade, Math.hypot(Math.max(0, Math.abs(x - h.x) - h.w / 2), Math.max(0, Math.abs(z - h.z) - h.d / 2))); c.multiplyScalar(0.64 + 0.36 * THREE.MathUtils.smoothstep(shade, 0, 2.2)); col.push(c.r, c.g, c.b);
    if (i < nx && j < nz) { const a = j * (nx + 1) + i, b = a + nx + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const mat = paint({ size: 0.85, tone: 0.6, bump: 1.1 }), all = soil(g, mat); all.add(soil(roadSurface(RIVERSIDE, -108, 7), mat)); return all;
}

/** Slow brown-green water that slides west to the sea. Waves of unrelated lengths, so no pattern shows. */
function river() {
  const m = new THREE.MeshStandardMaterial({ color: '#33543f', roughness: 0.16, metalness: 0.15 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = clock.uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vW; uniform float uTime; float rH(vec2 p){ p = fract(p * vec2(127.1, 311.7) + 0.13); p += dot(p, p.yx + 37.41); return fract((p.x + p.y) * p.x * 17.3); }
      float rN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(rH(i), rH(i+vec2(1,0)), f.x), mix(rH(i+vec2(0,1)), rH(i+vec2(1,1)), f.x), f.y); }
      float rW(vec2 p){ vec2 q = p + vec2(uTime * 0.55, 0.0); return rN(q * vec2(0.35, 0.8)) * 1.2 + rN(q * vec2(1.1, 2.3) + uTime * 0.23) * 0.5 + rN(q * vec2(3.1, 5.7) - uTime * 0.31) * 0.16; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { float k = rW(vW.xz); diffuseColor.rgb *= 0.7 + k * 0.4; float bank = smoothstep(${(SHORE + 6).toFixed(1)}, ${(SHORE + 1).toFixed(1)}, vW.z); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.23, 0.12, 0.05), bank * 0.7); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec2 e = vec2(0.09, 0.0); float a = rW(vW.xz), f = 0.5 * smoothstep(80.0, 6.0, length(vViewPosition)) + 0.07; vec3 n = normalize(vec3((a - rW(vW.xz + e.xy)) * f / e.x, 1.0, (a - rW(vW.xz + e.yx)) * f / e.x)); normal = normalize((viewMatrix * vec4(n, 0.0)).xyz); }`);
  };
  m.customProgramCacheKey = () => 'river'; const o = new THREE.Mesh(new THREE.PlaneGeometry(320, FAR - SHORE + 26).rotateX(-Math.PI / 2), m); o.position.set(0, LEVEL, (FAR + SHORE) / 2); o.receiveShadow = true; return o;
}

/** A dugout: one hollowed log, raised at both ends. */
function dugout(b: Batch, len: number, color = '#4a2a18') {
  const n = 18, seg = 9, w = 0.42, skin = (inner: boolean) => {
    const pos: number[] = [], idx: number[] = [], k = inner ? 0.84 : 1;
    for (let i = 0; i <= n; i++) { const t = i / n, u = t * 2 - 1, r = Math.max(0.02, (1 - Math.abs(u) ** 3.2)) * w * k, lift = Math.abs(u) ** 3 * 0.34; for (let j = 0; j <= seg; j++) { const a = Math.PI * (j / seg); pos.push(-Math.cos(a) * r, 0.34 + lift - Math.sin(a) * (inner ? 0.3 : 0.4) * (0.55 + 0.45 * (1 - Math.abs(u) ** 4)), u * (len / 2) * (inner ? 0.95 : 1)); if (i < n && j < seg) { const q = i * (seg + 1) + j, p = q + seg + 1; idx.push(...(inner ? [q, p, q + 1, q + 1, p, p + 1] : [q, q + 1, p, q + 1, p + 1, p])); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  b.add(skin(false), color).add(skin(true), '#7a5232'); for (const z of [-0.28, 0.02, 0.3]) b.box(0.66, 0.05, 0.16, PLANK, 0, 0.32, z * len);
  b.add(new THREE.CylinderGeometry(0.018, 0.018, 1.7, 6), PLANK, at(0.18, 0.46, 0.2, Math.PI / 2, 0.1)).box(0.14, 0.02, 0.4, PLANK, 0.27, 0.46, 1.1, 0.1);
}

const cask = (b: Batch, x: number, y: number, z: number, i = 0) => { b.add(lathe([[0.001, 0], [0.25, 0], [0.32, 0.22], [0.34, 0.42], [0.32, 0.62], [0.25, 0.84], [0.22, 0.82], [0.001, 0.82]], 14), i % 3 ? '#7a4a26' : '#8e5a30', at(x, y, z)); for (const h of [0.14, 0.3, 0.54, 0.7]) b.add(new THREE.TorusGeometry(h > 0.25 && h < 0.6 ? 0.335 : 0.3, 0.014, 5, 16), '#2c2422', at(x, y + h, z, Math.PI / 2)); };

function hut(b: Batch, roofs: Batch, h: { x: number; z: number; w: number; d: number; h: number }, i: number, y = 0) {
  (i % 3 ? roofs : b).add(stack([{ y: 0, w: h.w, d: h.d, r: 0.12 }, { y: h.h, w: h.w, d: h.d, r: 0.12 }], 24), i % 3 ? RAFFIA : MUD, at(h.x, y, h.z), (_x, v) => 0.62 + (v - y) * 0.14);
  for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) b.add(new THREE.CylinderGeometry(0.07, 0.08, h.h + 0.2, 7), WOOD, at(h.x + sx * (h.w / 2), y + h.h / 2, h.z + sz * (h.d / 2 + 0.02))); for (const k of [0.8, 1.7]) for (const sz of [-1, 1]) b.box(h.w, 0.06, 0.06, WOOD, h.x, y + k, h.z + sz * (h.d / 2 + 0.03));
  b.box(1.1, 1.9, 0.12, '#160a08', h.x, y + 0.97, h.z + h.d / 2 + 0.03); b.box(1.5, 0.12, 0.16, WOOD, h.x, y + 1.98, h.z + h.d / 2 + 0.05);
  roofs.add(thatch(h.w, h.d, 2.5 + hash(i + 2) * 0.6, 0.8), i % 2 ? '#a07a3a' : '#8a6a34', at(h.x, y + h.h - 0.05, h.z), (_x, v) => 0.6 + (v - y - h.h) * 0.2); eaves(roofs, b, h.w, h.d, 0.8, i % 2 ? '#a07a3a' : '#8a6a34', at(h.x, y + h.h - 0.08, h.z));
}

function shed(b: Batch, roofs: Batch, x: number, z: number, i: number) {
  for (const px of [-2, 2]) for (const pz of [-1.4, 1.4]) b.add(new THREE.CylinderGeometry(0.06, 0.07, 2.5, 7), WOOD, at(x + px, 1.25, z + pz)); roofs.add(thatch(4.2, 3, 1.3, 0.5), '#9a7638', at(x, 2.5, z), (_x, y) => 0.6 + (y - 2.4) * 0.25); eaves(roofs, null, 4.2, 3, 0.5, '#9a7638', at(x, 2.47, z));
  b.box(2.6, 0.1, 1.2, PLANK, x, 0.9, z); b.box(2.4, 0.8, 0.9, WOOD, x, 0.45, z);
  for (let k = 0; k < 5; k++) if (i === 1) b.box(0.42, 0.12 + (k % 3) * 0.06, 0.6, ['#c8321e', '#e8d8b0', '#1f3f96', '#e0962a', '#8e2416'][k], x - 1 + k * 0.5, 1.03, z); // cloth on one table
  if (i !== 1) for (let k = 0; k < 4; k++) b.add(lathe([[0.001, 0], [0.16, 0], [0.23, 0.15], [0.21, 0.17]], 12), '#c08a3a', at(x - 0.9 + k * 0.6, 0.95, z)).add(new THREE.IcosahedronGeometry(0.16, 1), ['#b8301a', '#d8862a', '#7a2a18', '#5a9a30'][(k + i) % 4], at(x - 0.9 + k * 0.6, 1.1, z, 0, 0, 0, [1, 0.6, 1]));
  for (let k = 0; k < 3; k++) jar(b, x + 2.6 + (k % 2) * 0.35, z - 0.6 + k * 0.55, 0.9 + hash(k + i) * 0.4, k % 2 ? '#5c2414' : '#8e3c1e');
}

/** The coast's steam launch: a long hull, one funnel, an awning, and nobody waving. */
function launch() {
  const g = new THREE.Group(), b = new Batch(), hull = stack([{ y: -0.6, w: 1.8, d: 11, r: 0.9 }, { y: 0.9, w: 3, d: 14, r: 0.9 }, { y: 1.05, w: 3.1, d: 14.2, r: 0.9 }, { y: 1.06, w: 2.7, d: 13.7, r: 0.9 }, { y: 0.8, w: 2.6, d: 13.6, r: 0.9 }, { y: 0.79, w: 0.01, d: 0.01, r: 0.9 }], 40);
  b.add(hull, '#d8d2c4', undefined, (_x, y) => (y < 0.1 ? 0.28 : 0.9)); b.box(1.7, 1.5, 3, '#6a3a20', 0, 1.5, 0.4); b.add(new THREE.CylinderGeometry(0.34, 0.36, 3.4, 16), '#1c1a1c', at(0, 3.5, -0.4)).add(new THREE.CylinderGeometry(0.38, 0.38, 0.34, 16), '#c89a3a', at(0, 4.7, -0.4));
  for (const x of [-1.15, 1.15]) for (const z of [2.2, 4.6, 6]) b.add(new THREE.CylinderGeometry(0.035, 0.035, 2, 6), '#e0d8c8', at(x, 1.9, z)); b.box(2.7, 0.06, 4.6, '#efe6d2', 0, 2.95, 4.1); b.add(new THREE.CylinderGeometry(0.03, 0.05, 4.4, 6), WOOD, at(0, 3, -5.4)).box(0.02, 0.6, 1.1, '#a8201c', 0, 4.8, -4.84);
  b.add(new THREE.CylinderGeometry(0.06, 0.08, 1.3, 10), '#3a3a40', at(0, 1.75, -4.3, Math.PI / 2 - 0.1)).box(0.3, 0.6, 0.3, '#3a3a40', 0, 1.4, -4.1); for (const z of [3, 4.4]) b.add(new THREE.CylinderGeometry(0.17, 0.2, 0.75, 10), '#1a2440', at(0.55, 1.5, z)).add(new THREE.SphereGeometry(0.13, 10, 8), '#c38e6a', at(0.55, 2, z)).add(new THREE.SphereGeometry(0.16, 10, 6), '#e8dcc0', at(0.55, 2.09, z, 0, 0, 0, [1, 0.6, 1.15]));
  g.add(b.mesh(paint({ size: 0.4, tone: 0.35 }))); return g;
}

export function buildRiver(): Place {
  const root = new THREE.Group(), solid = paint({ size: 0.42, tone: 0.36, worn: true }), straw = paint({ size: 0.42, tone: 0.75, bump: 1.6, kind: 'straw' }), metal = paint({ size: 0.16, tone: 0.4, metal: 0.8, rough: 0.42, bump: 0.6 }), leaf = foliage();
  const b = new Batch(), roofs = new Batch(), bronze = new Batch();
  HUTS.forEach((h, i) => hut(b, roofs, h, i)); SHEDS.forEach(([x, z], i) => shed(b, roofs, x, z, i)); LIGHTS.forEach(([x, z]) => lamp(b, bronze, x, z));
  CASKS.forEach(([x, z], i) => { for (let k = 0; k < 5; k++) cask(b, x - 0.72 + (k % 3) * 0.72, k > 2 ? 0.84 : 0, z + (k > 2 ? 0 : (k % 2) * 0.12 - 0.05) + 0.02, k + i); });
  // Jetty: round piles, uneven planks, a rail of rope posts
  const L = JETTY.z + 1.2 - (SHORE - 1.6); for (let k = 0; k * 0.44 < L; k++) b.box(JETTY.x * 2 + 0.2 + hash(k) * 0.35, 0.1, 0.4, k % 4 ? PLANK : '#74492a', (hash(k + 9) - 0.5) * 0.16, -0.06 + (hash(k + 3) - 0.5) * 0.02, SHORE - 1.4 + k * 0.44, (hash(k + 5) - 0.5) * 0.02);
  for (let z = SHORE; z <= JETTY.z + 1; z += 3.1) for (const s of [-1, 1]) b.add(new THREE.CylinderGeometry(0.13, 0.15, 4.6, 9), WOOD, at(s * (JETTY.x + 0.12), -1.5 + hash(z + s) * 0.25, z, 0.02 * s)); for (const s of [-1, 1]) b.box(0.16, 0.2, L, WOOD, s * 1.9, -0.22, SHORE - 1.6 + L / 2);
  // Where the road turns to mud, split palm logs are laid across it down to the jetty.
  for (const p of trace(RIVERSIDE.points, 0.27)) if (p.z > 3.6 && p.z < SHORE - 1.6) { const n = p.s * 7.7; b.add(new THREE.CylinderGeometry(0.1 + hash(n) * 0.03, 0.11 + hash(n + 1) * 0.03, 3.3 + hash(n + 2) * 0.9, 7), hash(n + 3) > 0.4 ? '#6e4c30' : '#5a3c28', at(p.x + (hash(n + 4) - 0.5) * 0.3, -0.085 + hash(n + 5) * 0.02, p.z, 0, (hash(n + 6) - 0.5) * 0.08, Math.PI / 2)); }
  // Houses on stilts over the shallows
  for (const [x, z, i] of [[-11.5, 19.5, 1], [-20, 21.5, 2], [12.5, 20, 4], [21.5, 19, 5], [30, 22, 7]] as const) { hut(b, roofs, { x, z, w: 4.8, d: 4, h: 2.2 }, i, 0.35); b.box(5.8, 0.14, 5.4, PLANK, x, 0.28, z + 0.3); for (const sx of [-2.5, 0, 2.5]) for (const sz of [-2, 2.6]) b.add(new THREE.CylinderGeometry(0.1, 0.11, 4, 7), WOOD, at(x + sx, -1.6, z + sz)); for (let k = 0; k < 12; k++) b.box(1, 0.07, 0.28, PLANK, x + (x < 0 ? 1.4 : -1.4), 0.24 - k * 0.02, z - 2.6 - k * 0.42); }
  // Fish racks, nets, and a fire under each rack
  const racks: [number, number][] = [[-22, 5], [30, -19]]; for (const [x, z] of racks) { for (const px of [-1.4, 1.4]) for (const pz of [-0.6, 0.6]) b.add(new THREE.CylinderGeometry(0.045, 0.05, 1.5, 6), WOOD, at(x + px, 0.75, z + pz)); for (let k = 0; k < 7; k++) b.box(0.05, 0.05, 1.4, PLANK, x - 1.35 + k * 0.45, 1.4, z); for (let k = 0; k < 16; k++) b.add(new THREE.SphereGeometry(0.12, 7, 5), k % 3 ? '#a88a62' : '#7a5a3a', at(x - 1.25 + (k % 8) * 0.36, 1.47, z + (k < 8 ? -0.3 : 0.3), 0, 0, 0, [0.42, 0.35, 1.5])); }
  for (const [x, z] of [[-31, 9], [15.5, 10.2]]) { for (const p of [-1.7, 1.7]) b.add(new THREE.CylinderGeometry(0.05, 0.06, 2.3, 6), WOOD, at(x + p, 1.1, z)); for (let k = 0; k < 11; k++) { b.box(3.4, 0.014, 0.014, '#d8c49a', x, 0.5 + k * 0.15, z + Math.sin(k * 0.6) * 0.08); b.box(0.014, 1.5, 0.014, '#d8c49a', x - 1.65 + k * 0.33, 1.25, z + Math.sin(k) * 0.05); } }
  const shoreBoat = new Batch(); dugout(shoreBoat, 6.4); const beached = shoreBoat.geometry(); for (const [x, z, r] of [[-14, 11, 0.5], [-17.2, 10.4, 0.25], [11.5, 11.2, -0.4]]) b.add(beached, '#d8b48a', at(x, 0.02, z, 0.02, r, 0.09), () => 0.45);
  root.add(ground(), river(), b.tiles(solid), roofs.tiles(straw), bronze.tiles(metal), horizon(), flames([...LIGHTS.map(([x, z]) => [x, 2.52, z, 0.5]), ...racks.map(([x, z]) => [x, 0.05, z, 0.5])]), smoke(racks.map(([x, z]) => [x, 1.3, z, 0.28])));

  root.add(flag(4.6, 0, 11.6, 7.5, 1.9, 0.15));

  // Forest behind, mangrove across the water
  const tint = (i: number) => new THREE.Color().setHSL(0.17 + hash(i) * 0.12, 0.3, 0.6 + hash(i + 3) * 0.28), near = RIVER_TREES.map(([x, z, h, k]) => at(x, 0, z, 0, k * 6.3, 0, h)), far: THREE.Matrix4[] = [];
  for (let i = 0; i < 330; i++) { const over = i < 150, x = (hash(i * 1.9) - 0.5) * 280, z = over ? FAR + 3 + hash(i * 2.7) * 34 + Math.sin(x * 0.06) * 6 : 6 - hash(i * 2.7) * 108, h = over ? 7 + hash(i + 9) * 9 : 12 + hash(i + 9) * 12; if (!over && Math.abs(x) < 46 && z > -70) continue; far.push(at(x, over ? -0.6 : -0.4, z, 0, i, 0, [h * 1.1, h, h * 1.1])); }
  const shapes = [treeGeometry(1), treeGeometry(7.7)], low = treeGeometry(2.6, true); shapes.forEach((g, k) => root.add(instanced(g, leaf, near.filter((_, i) => i % 2 === k), tint))); for (const side of [far.slice(0, 150), far.slice(150).filter((m) => m.elements[12] < 0), far.slice(150).filter((m) => m.elements[12] >= 0)]) root.add(instanced(low, leaf, side, tint, false));
  root.add(instanced(palmGeometry(0.4), leaf, RIVER_PALMS.map(([x, z, h], i) => at(x, 0, z, 0, i * 1.7, 0, h / 8)), tint));
  root.add(roadside(RIVERSIDE, -100, -1, leaf, instanced, (x, z) => !RIVER_TREES.some(([a, c]) => Math.hypot(x - a, z - c) < 0.8) && !HUTS.some((h) => Math.abs(x - h.x) < h.w / 2 + 0.3 && Math.abs(z - h.z) < h.d / 2 + 0.3)));
  // Reeds along the water's edge
  const reeds: THREE.Matrix4[] = []; for (let i = 0; i < 520; i++) { const x = (hash(i * 1.3) - 0.5) * 110, z = SHORE + 1.2 + hash(i * 2.1) * 2.4; if (Math.abs(x) < 4.5 || drift(x * 0.22 + 40) < 0.45) continue; { const k = 0.9 + hash(i + 7) * 0.7; reeds.push(at(x, -0.95, z, 0, i, 0, [k * 0.75, k * 1.5, k * 0.75])); } } root.add(instanced(grassGeometry(), leaf, reeds, (i) => new THREE.Color(['#8a9c62', '#98a068', '#6c8656'][i % 3]), false));

  litAll(root); const casters = new Set<THREE.Object3D>(); root.traverse((o) => { if (o.castShadow) { casters.add(o); o.castShadow = false; } o.updateMatrix(); o.matrixAutoUpdate = false; });

  // Everything that floats keeps moving, so it is added after the still parts are fixed.
  const afloat: { o: THREE.Object3D; y: number; n: number; turn: number }[] = [], float = (o: THREE.Object3D, x: number, z: number, turn: number) => { o.position.set(x, LEVEL - 0.12, z); o.rotation.y = turn; afloat.push({ o, y: LEVEL - 0.12, n: afloat.length * 17.3, turn }); root.add(o); };
  const plain = new Batch(), laden = new Batch(); dugout(plain, 6.8, '#5a3220'); dugout(laden, 8, '#4a2a18'); for (let k = 0; k < 4; k++) cask(laden, 0, 0.14, -1.9 + k * 0.85, k); const A = plain.mesh(solid), C = laden.mesh(solid); C.add(flag(0, 0.3, 3.1, 1.9, 0.62, 0.5));
  for (const [m, x, z, r] of [[A, 3.6, 18, 0.05], [C, -3.7, 23, -0.06], [A, 3.7, 27.5, 0.02], [C, 14, 38, 1.2], [A, -19, 34, 1.75], [A, 33, 47, 1.4], [C, -36, 58, 1.6]] as const) float(m.clone(), x, z, r);
  const steam = launch(); float(steam, -10, 47, Math.PI / 2 + 0.12); const puff = smoke([[-9.6, LEVEL + 5, 47, 0.4]]); root.add(puff); litAll(steam);
  for (const { o } of afloat) o.traverse((q) => { q.receiveShadow = true; q.castShadow = false; });

  const place: Place = {
    root, casters, bake: 'river', fires: [...LIGHTS.map(([x, z]): Flame => [x, z, 1, 11]), ...racks.map(([x, z]): Flame => [x, z, 0.6, 6])],
    update(f) { const t = clock.uTime.value; steam.visible = puff.visible = !!f.launch; for (const { o, y, n, turn } of afloat) { o.position.y = y + (drift(t * 0.5 + n) - 0.5) * 0.12; o.rotation.set((drift(t * 0.37 + n + 9) - 0.5) * 0.05, turn + (drift(t * 0.11 + n) - 0.5) * 0.12, (drift(t * 0.43 + n + 5) - 0.5) * 0.09); } },
    dispose: () => drop(root),
  };
  return place;
}
