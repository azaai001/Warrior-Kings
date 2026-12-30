/**
 * Builds the arena, an earth-walled fort, and bakes its lighting offline.
 *
 * Output: public/assets/models/castle.glb   Draco mesh, one primitive per material, with a custom
 *                                           _BAKE attribute: x = sky visibility (AO), y = torch light
 *         src/game/world/level.json         colliders, torches and prop placement shared by sim + view
 *
 * Coordinates are metres, +Y up, north (the keep) is -Z, the gate is +Z.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { KHRDracoMeshCompression } from '@gltf-transform/extensions';
import { draco, weld } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';

const ROOT = path.resolve(import.meta.dirname, '..');
const AO_RAYS = 40;
const AO_DISTANCE = 11;
const TORCH_RADIUS = 13;

const parts = {};
const colliders = { boxes: [], circles: [] };
const torches = [];
const props = [];

/** What the game itself dresses: `cover` as sandbags, `crates` as ammunition boxes. Their shapes still shade the bake ('hidden'). */
const dress = { cover: [], crates: [] };

const part = (m) => (parts[m] ??= { pos: [], nor: [], uv: [], idx: [] });
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** Smooth position-based noise: displaced faces keep meeting at their shared edges. */
const wob = (p, f = 0.9) =>
  Math.sin(p.x * 1.7 * f + p.y * 2.3 * f) * Math.cos(p.z * 1.9 * f - p.y * 1.1 * f) + 0.5 * Math.sin(p.x * 4.1 * f - p.z * 3.7 * f + p.y * 5.3 * f);
const ROUGHNESS = { wall: 0.045, trim: 0.03, wood: 0.012, roof: 0.05 };

/** Bilinear patch, tessellated so the vertex bake has somewhere to live. */
function patch(m, a, b, c, d, { step = 1.1, uv } = {}) {
  const g = part(m);
  const nu = Math.max(1, Math.round(a.distanceTo(b) / step)), nv = Math.max(1, Math.round(a.distanceTo(d) / step));
  const n = b.clone().sub(a).cross(d.clone().sub(a)).normalize();
  const base = g.pos.length / 3, k = ROUGHNESS[m] ?? 0;
  const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const s = i / nu, t = j / nv;
    const p = a.clone().lerp(b, s).lerp(d.clone().lerp(c, s), t);
    const q = uv ? uv(p) : ay > ax && ay > az ? [p.x, p.z] : ax > az ? [p.z, p.y] : [p.x, p.y];
    const w = wob(p) * k;
    g.pos.push(p.x + w, p.y + w * 0.6, p.z + w);
    g.nor.push(n.x, n.y, n.z);
    g.uv.push(q[0], q[1]);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const o = base + j * (nu + 1) + i;
    g.idx.push(o, o + 1, o + nu + 2, o, o + nu + 2, o + nu + 1);
  }
}

/** Box centred on x/z, sitting on y. `batter` slopes the sides inwards. */
function box(m, x, y, z, w, h, d, { batter = 0, rot = 0, bottom = false, solid = false, step, vertical = false } = {}) {
  const c = Math.cos(rot), s = Math.sin(rot);
  const P = (lx, ly, lz) => { const f = 1 - batter * ly; lx *= f; lz *= f; return V(x + lx * c + lz * s, y + ly * h, z - lx * s + lz * c); };
  const a = w / 2, b = d / 2, o = { step, uv: vertical ? (p) => [p.y, p.x + p.z] : undefined };
  patch(m, P(-a, 0, b), P(a, 0, b), P(a, 1, b), P(-a, 1, b), o);
  patch(m, P(a, 0, -b), P(-a, 0, -b), P(-a, 1, -b), P(a, 1, -b), o);
  patch(m, P(a, 0, b), P(a, 0, -b), P(a, 1, -b), P(a, 1, b), o);
  patch(m, P(-a, 0, -b), P(-a, 0, b), P(-a, 1, b), P(-a, 1, -b), o);
  patch(m, P(-a, 1, b), P(a, 1, b), P(a, 1, -b), P(-a, 1, -b), o);
  if (bottom) patch(m, P(-a, 0, -b), P(a, 0, -b), P(a, 0, b), P(-a, 0, b), o);
  if (solid) colliders.boxes.push([x - a, z - b, x + a, z + b, y + h]);
}

/** Beam between two points with a square section. */
function beam(m, a, b, t) {
  const dir = b.clone().sub(a), len = dir.length();
  const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.normalize());
  const P = (x, y, z) => V(x * t / 2, y * len, z * t / 2).applyQuaternion(q).add(a);
  const f = [[-1, 1, 1, 1], [1, -1, -1, -1], [1, 1, 1, -1], [-1, -1, -1, 1]];
  for (const [x0, z0, x1, z1] of f) {
    const g = part(m), before = g.uv.length;
    patch(m, P(x0, 0, z0), P(x1, 0, z1), P(x1, 1, z1), P(x0, 1, z0), { step: 1.2 });
    for (let i = before, k = 0; i < g.uv.length; i += 2, k++) { g.uv[i] = (k % 2) * t; g.uv[i + 1] = Math.floor(k / 2) * 1.2; }
  }
}

function lathe(m, x, z, profile, seg, step = 1.1) {
  const g = part(m), k = ROUGHNESS[m] ?? 0;
  for (let r = 0; r < profile.length - 1; r++) {
    const [r0, y0] = profile[r], [r1, y1] = profile[r + 1];
    const nv = Math.max(1, Math.round(Math.hypot(r1 - r0, y1 - y0) / step)), base = g.pos.length / 3;
    const n = new THREE.Vector2(y1 - y0, r0 - r1).normalize();
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= seg; i++) {
      const t = j / nv, a = (i / seg) * Math.PI * 2, R = r0 + (r1 - r0) * t, y = y0 + (y1 - y0) * t;
      const p = V(x + Math.sin(a) * R, y, z + Math.cos(a) * R), w = wob(p) * k;
      g.pos.push(p.x + w, p.y, p.z + w);
      g.nor.push(Math.sin(a) * n.x, n.y, Math.cos(a) * n.x);
      g.uv.push((i / seg) * Math.PI * 2 * Math.max(r0, r1), Math.abs(y1 - y0) > 0.3 ? Math.hypot(r1 - r0, y1 - y0) * t + y0 : R);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < seg; i++) {
      const o = base + j * (seg + 1) + i;
      g.idx.push(o, o + 1, o + seg + 2, o, o + seg + 2, o + seg + 1);
    }
  }
}

function torch(x, y, z, nx, nz, power = 1) {
  torches.push({ p: [x + nx * 0.42, y + 0.42, z + nz * 0.42], power });
  beam('iron', V(x, y - 0.1, z), V(x + nx * 0.4, y - 0.1, z + nz * 0.4), 0.06);
  beam('wood', V(x + nx * 0.36, y - 0.45, z + nz * 0.36), V(x + nx * 0.42, y + 0.25, z + nz * 0.42), 0.09);
  box('iron', x + nx * 0.42, y + 0.12, z + nz * 0.42, 0.17, 0.16, 0.17, { step: 1 });
}

function brazier(x, z) {
  lathe('iron', x, z, [[0.1, 0.72], [0.42, 0.95], [0.46, 1.12], [0.38, 1.1], [0.0, 0.98]], 10);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; beam('iron', V(x + Math.sin(a) * 0.45, 0, z + Math.cos(a) * 0.45), V(x + Math.sin(a) * 0.22, 0.95, z + Math.cos(a) * 0.22), 0.055); }
  torches.push({ p: [x, 1.25, z], power: 1.5 });
  colliders.circles.push([x, z, 0.45, 1.15]);
}

/** The rain-worn, uneven top of an earth wall. */
function cap(axis, at, from, to, h, t) {
  const g = part('wall'), base = g.pos.length / 3, n = Math.round((to - from) / 0.7), m = 8;
  for (let i = 0; i <= n; i++) {
    const u = from + ((to - from) * i) / n, H = 0.55 + 0.28 * Math.sin(u * 0.61 + at) + 0.2 * Math.sin(u * 1.73 + at * 2) + 0.1 * Math.sin(u * 4.1);
    for (let k = 0; k <= m; k++) {
      const a = (k / m) * Math.PI, c = Math.cos(a), e = Math.sin(a), o = Math.sign(c) * Math.abs(c) ** 0.6 * (t / 2), y = h - 0.03 + H * e ** 0.6, N = V(0, e, c * 0.8).normalize();
      if (axis === 'x') { g.pos.push(u, y, at + o); g.nor.push(0, N.y, N.z); } else { g.pos.push(at + o, y, u); g.nor.push(N.z, N.y, 0); }
      g.uv.push(u, y + o);
      if (i < n && k < m) { const q = base + i * (m + 1) + k, w = q + m + 1; g.idx.push(...(axis === 'x' ? [q, w, q + 1, q + 1, w, w + 1] : [q, q + 1, w, q + 1, w + 1, w])); }
    }
  }
}

/** Earth curtain wall along x or z. `face` points into the courtyard. */
function curtain(axis, at, from, to, face, h = 8, t = 2.4) {
  const len = to - from, mid = (from + to) / 2;
  const B = (m, u, y, off, w, hh, d, o) => (axis === 'x' ? box(m, u, y, at + off, w, hh, d, o) : box(m, at + off, y, u, d, hh, w, o));
  B('wall', mid, 0, 0, len, h, t, { solid: true });
  B('trim', mid, 0, face * 0.18, len, 0.7, t, {});                       // plinth
  B('trim', mid, h - 0.35, face * 0.12, len, 0.3, t + 0.1, { bottom: true }); // string course
  cap(axis, at, from, to, h, t);
  for (let u = from + 5.5; u < to - 3; u += 7) B('wall', u, 0, face * (t / 2 + 0.35), 1.3, h - 1.6, 0.9, { batter: 0.25, solid: true });
}

function tower(x, z, r, h) {
  lathe('trim', x, z, [[r + 0.45, 0], [r + 0.3, 1], [r, 1.5]], 28);
  lathe('wall', x, z, [[r, 1.4], [r * 0.97, h]], 28);
  lathe('trim', x, z, [[r * 0.97, h - 0.7], [r + 0.45, h], [r + 0.45, h + 0.35], [r - 0.2, h + 0.35]], 28);
  lathe('wall', x, z, [[r + 0.3, h + 0.3], [r * 0.92, h + 1], [r * 0.6, h + 1.7], [0.02, h + 1.95]], 28, 0.8);
  for (let k = 0; k < 6; k++) { const a = k * 1.05 + 0.4; box('dark', x + Math.sin(a) * r * 0.985, h * 0.45 + (k % 2) * h * 0.22, z + Math.cos(a) * r * 0.985, 0.18, 1.3, 0.12, { rot: a }); }
  colliders.circles.push([x, z, r + 0.2, h]);
}

/** Pointed-arch opening: columns of masonry above the curve plus voussoirs that hide the steps. */
function arch(x, z, width, spring, top, depth, face) {
  const R = width / 2, N = 16;
  const curve = (u) => spring + R * 1.25 * Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 1.7));
  for (let i = 0; i < N; i++) {
    const u0 = -1 + (2 * i) / N, um = u0 + 1 / N, y = Math.min(curve(u0), curve(u0 + 2 / N));
    box('wall', x + um * R, y, z, width / N, top - y, depth, { bottom: true });
  }
  const M = 15;
  for (let i = 0; i < M; i++) {
    const a = Math.PI * ((i + 0.5) / M), u = Math.cos(a), uu = Math.sign(u) * Math.abs(u) ** (2 / 1.7);
    const y = curve(uu), slope = Math.atan2(curve(uu + 0.02) - curve(uu - 0.02), 0.04 * R);
    const c = V(x + uu * R, y + 0.12, z + face * (depth / 2 + 0.04)), q = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), slope);
    const g = part('trim'), start = g.pos.length;
    box('trim', 0, -0.32, 0, 0.62, 0.72, 0.3, { bottom: true });
    for (let k = start; k < g.pos.length; k += 3) {
      const p = V(g.pos[k], g.pos[k + 1], g.pos[k + 2]).applyQuaternion(q).add(c), nn = V(g.nor[k], g.nor[k + 1], g.nor[k + 2]).applyQuaternion(q);
      g.pos.splice(k, 3, p.x, p.y, p.z); g.nor.splice(k, 3, nn.x, nn.y, nn.z);
    }
  }
}

function litWindow(x, y, z, w, h, rot, lit) {
  const s = Math.sin(rot), c = Math.cos(rot);
  box(lit ? 'glow' : 'dark', x, y, z, w, h, 0.1, { rot });
  box('trim', x + s * 0.06, y - 0.2, z + c * 0.06, w + 0.5, 0.2, 0.34, { rot, bottom: true });
  box('trim', x + s * 0.06, y + h, z + c * 0.06, w + 0.5, 0.28, 0.34, { rot, bottom: true });
  for (const k of [-1, 1]) box('trim', x + s * 0.06 + c * k * (w / 2 + 0.12), y, z + c * 0.06 - s * k * (w / 2 + 0.12), 0.24, h, 0.3, { rot });
  box('iron', x + s * 0.08, y, z + c * 0.08, 0.05, h, 0.05, { rot });
}

// ---------------------------------------------------------------- layout
const S = 24; // half-size of the courtyard, to the wall centre line

curtain('z', -S, -S, S, 1);
curtain('z', S, -S, S, -1);
curtain('x', -S, -S, S, 1);
curtain('x', S, -S, -7.5, -1);
curtain('x', S, 7.5, S, -1);
for (const [x, z, h] of [[-S, -S, 15], [S, -S, 13], [-S, S, 12], [S, S, 14]]) tower(x, z, 4.2, h);

// Gatehouse
for (const s of [-1, 1]) {
  box('wall', s * 5.6, 0, S, 4.6, 12.5, 6.4, { batter: 0.03, solid: true });
  box('trim', s * 5.6, 0, S, 5, 1, 6.8, {});
  box('trim', s * 5.6, 12.4, S, 5.1, 0.4, 6.9, { bottom: true });
  for (let i = 0; i < 3; i++) for (const e of [-1, 1]) { box('wall', s * 5.6 + (i - 1) * 1.8, 12.8, S + e * 3.1, 0.9, 1.2, 0.7, { batter: 0.6 }); box('wall', s * 5.6 + e * 2.2, 12.8, S + (i - 1) * 2.2, 0.7, 1.2, 0.9, { batter: 0.6 }); }
  litWindow(s * 5.6, 6.2, S - 3.22, 0.7, 1.7, Math.PI, true);
  torch(s * 4.6, 2.9, S - 3.3, 0, -1);
}
arch(0, S, 6.6, 3.2, 10.5, 5, -1);
box('trim', 0, 10.4, S, 6.8, 0.35, 5.4, { bottom: true });
for (let i = 0; i < 4; i++) box('wall', -2.6 + i * 1.75, 10.75, S - 2.3, 0.9, 1.1, 0.7, { batter: 0.6 });
for (let i = 0; i < 9; i++) beam('iron', V(-3 + i * 0.75, 0, S + 1), V(-3 + i * 0.75, 8, S + 1), 0.11); // portcullis, down
for (let i = 0; i < 9; i++) beam('iron', V(-3.3, 0.4 + i * 0.8, S + 1), V(3.3, 0.4 + i * 0.8, S + 1), 0.1);
colliders.boxes.push([-3.4, S + 0.8, 3.4, S + 3, 12]);

// Keep
const KZ = -20.5;
box('wall', 0, 0, KZ, 20, 17, 9, { batter: 0.03, solid: true });
box('trim', 0, 0, KZ, 20.6, 1.3, 9.6, {});
box('trim', 0, 8.6, KZ, 20.1, 0.35, 9.1, { bottom: true });
box('trim', 0, 16.8, KZ, 20.4, 0.5, 9.4, { bottom: true });
for (let i = 0; i < 11; i++) box('wall', -9.4 + i * 1.88, 17.3, KZ + 4.2, 1, 1.5, 0.9, { batter: 0.65 });
for (const s of [-1, 1]) {
  box('wall', s * 9.6, 0, KZ + 4, 3.4, 20.5, 3.4, { batter: 0.04, solid: true });
  box('trim', s * 9.6, 20.4, KZ + 4, 3.8, 0.4, 3.8, { bottom: true });
  for (let i = 0; i < 4; i++) box('wall', s * 9.6 + (i % 2 ? 1 : -1) * 1.3, 20.8, KZ + 4 + (i < 2 ? 1 : -1) * 1.3, 1.1, 1.5, 1.1, { batter: 0.65 });
  box('wall', s * 3.4, 0, KZ + 4.9, 1.5, 7.2, 1.6, { batter: 0.12, solid: true });
  litWindow(s * 5.9, 10.2, KZ + 4.42, 1, 2.6, 0, true);
  litWindow(s * 5.9, 4.4, KZ + 4.46, 0.35, 1.8, 0, false);
  torch(s * 3.4, 3.1, KZ + 5.65, 0, 1, 1.2);
}
litWindow(0, 10.2, KZ + 4.42, 1.5, 3.2, 0, true);
patch('roof', V(-9, 17.4, KZ + 3.6), V(9, 17.4, KZ + 3.6), V(7.5, 23, KZ), V(-7.5, 23, KZ), { step: 1 });
patch('roof', V(9, 17.4, KZ - 3.6), V(-9, 17.4, KZ - 3.6), V(-7.5, 23, KZ), V(7.5, 23, KZ), { step: 1 });
for (const s of [-1, 1]) patch('wall', V(s * 9, 17.4, KZ + s * 3.6), V(s * 9, 17.4, KZ - s * 3.6), V(s * 7.5, 23, KZ), V(s * 7.5, 23, KZ));
for (let i = 0; i < 4; i++) box('trim', 0, i * 0.17, KZ + 5.4 - i * 0.02, 5.2 - i * 0.05, 0.17, 2.6 - i * 0.55, {}); // steps
for (let i = 0; i < 4; i++) { const w = 2.6 - i * 0.025, d = 1.3 - i * 0.275; colliders.boxes.push([-w, KZ + 5.4 - d, w, KZ + 5.4 + d, (i + 1) * 0.17]); }

/** Open-fronted timber building against a side wall. */
function lodge(side, z0, z1) {
  const back = side * (S - 1.2), front = side * (S - 6), n = 4;
  for (let i = 0; i <= n; i++) {
    const z = z0 + ((z1 - z0) * i) / n;
    beam('wood', V(front, 0, z), V(front, 3, z), 0.26);
    beam('wood', V(front, 2.9, z), V(back, 5, z), 0.2);
    colliders.circles.push([front, z, 0.18, 3]);
    if (i < n) { beam('wood', V(front, 2.2, z), V(front, 2.95, z + 0.8), 0.13); beam('wood', V(front, 2.2, z + (z1 - z0) / n), V(front, 2.95, z + (z1 - z0) / n - 0.8), 0.13); }
  }
  beam('wood', V(front, 3, z0 - 0.4), V(front, 3, z1 + 0.4), 0.26);
  const e = 0.7, A = V(front - side * e, 2.95, z0 - 0.5), B = V(front - side * e, 2.95, z1 + 0.5), C = V(back, 5.35, z1 + 0.5), D = V(back, 5.35, z0 - 0.5);
  const uv = (p) => [p.z, Math.abs(p.x) * 1.1];
  if (side < 0) { patch('roof', A, D, C, B, { step: 0.8, uv }); } else { patch('roof', A, B, C, D, { step: 0.8, uv }); } // face up
  const dn = V(0, -0.12, 0), a = A.clone().add(dn), b = B.clone().add(dn), c = C.clone().add(dn), d = D.clone().add(dn);
  if (side < 0) patch('wood', a, b, c, d, { step: 1 }); else patch('wood', a, d, c, b, { step: 1 });
  beam('wood', a, b, 0.16);
  for (const z of [z0, z1]) box('wood', (front + back) / 2, 0, z, Math.abs(back - front), 2.6, 0.12, { vertical: true, solid: true });
  torch(back, 2.5, (z0 + z1) / 2, -side, 0, 0.9);
}
lodge(-1, -8, 6);
lodge(1, 2, 15);

// Smithy furniture, workbenches, weapon racks
box('wood', -20.8, 0.8, -1, 1.3, 0.14, 3.6, { bottom: true });
for (const [x, z] of [[-21.3, -2.6], [-20.3, -2.6], [-21.3, 0.6], [-20.3, 0.6]]) beam('wood', V(x, 0, z), V(x, 0.8, z), 0.14);
colliders.boxes.push([-21.5, -2.8, -20.1, 0.8, 0.94]);
for (const z of [6, 10]) { beam('wood', V(21.6, 1.5, z - 1.4), V(21.6, 1.5, z + 1.4), 0.12); beam('wood', V(21.6, 0, z - 1.4), V(21.6, 1.7, z - 1.4), 0.12); beam('wood', V(21.6, 0, z + 1.4), V(21.6, 1.7, z + 1.4), 0.12); }

// Gallows-like hoist and a stone well give the yard some mid-ground
lathe('trim', 11, -8, [[1.35, 0], [1.3, 0.95], [1.42, 0.95], [1.42, 1.12], [1.0, 1.12], [1.0, 0.1]], 18, 0.6);
colliders.circles.push([11, -8, 1.42, 1.12]);
for (const s of [-1, 1]) beam('wood', V(11 + s * 1.25, 0.9, -8), V(11 + s * 1.25, 3, -8), 0.18);
beam('wood', V(9.5, 2.95, -8), V(12.5, 2.95, -8), 0.16);
beam('wood', V(9.8, 1.8, -8), V(12.2, 1.8, -8), 0.22);
patch('roof', V(9.4, 2.9, -6.9), V(12.6, 2.9, -6.9), V(12.6, 3.7, -8), V(9.4, 3.7, -8), { step: 0.8 });
patch('roof', V(12.6, 2.9, -9.1), V(9.4, 2.9, -9.1), V(9.4, 3.7, -8), V(12.6, 3.7, -8), { step: 0.8 });

// Two stake barricades by the gate, and the launching rail, which the game draws
for (const [x, z, r, rail] of [[-9, 15, 0.5, true], [9.5, 16, -0.4], [-13, 10, 0.2]]) {
  if (!rail) {
    for (let i = 0; i < 6; i++) { const u = (i - 2.5) * 0.55, c = Math.cos(r), s = Math.sin(r); beam('wood', V(x + u * c, 0, z - u * s), V(x + u * c + s * 1.1, 1.55, z - u * s + c * 1.1), 0.13); }
    beam('wood', V(x - 1.7 * Math.cos(r) + Math.sin(r) * 0.5, 0.75, z + 1.7 * Math.sin(r) + Math.cos(r) * 0.5), V(x + 1.7 * Math.cos(r) + Math.sin(r) * 0.5, 0.75, z - 1.7 * Math.sin(r) + Math.cos(r) * 0.5), 0.12);
  }
  for (const u of [-1.1, 0, 1.1]) colliders.circles.push([x + u * Math.cos(r) + Math.sin(r) * 0.5, z - u * Math.sin(r) + Math.cos(r) * 0.5, 0.6, 1.3]);
}

// Cover: sandbags, ruined walls and stacked crates break up the long sight lines across the yard
for (const [x, z, w, d, h] of [[-7, 4, 4, 0.8, 1.2], [7, -2.5, 0.8, 4, 1.25], [-6, -5.5, 0.8, 3.4, 2.3], [5.2, 10, 4.4, 0.8, 2.3], [-10.5, 14, 3.6, 0.8, 1.2], [-13, -10, 3.8, 0.8, 2.2], [15, -3, 3, 0.8, 1.2], [1, -5, 3, 0.7, 1.15], [-1.5, 10.5, 0.8, 3, 1.25]]) {
  const low = h < 1.5; box(low ? 'hidden' : 'wall', x, 0, z, w, h, d, { batter: 0.04, solid: true, step: 0.7 }); if (low) { dress.cover.push([x, z, w, d, h]); continue; }
  const along = w > d, L = Math.max(w, d);
  for (let i = 0; i < 4; i++) { const u = (i / 3 - 0.5) * (L - 0.7), hh = 0.12 + 0.3 * Math.abs(Math.sin(i * 7.3 + x)); box('trim', along ? x + u : x, h, along ? z : z + u, along ? 0.72 : 0.6, hh, along ? 0.6 : 0.72, { step: 0.7 }); }
}
const crate = (x, y, z, s) => { box('hidden', x, y, z, s, s, s, { solid: true, step: 0.7 }); dress.crates.push([x, y, z, s]); };
for (const [x, z, s] of [[-12, 7, 1.3], [-12.2, 8.4, 1.1], [3.4, -8.4, 1.2], [14, 1.2, 1.4], [15.3, 1.5, 1], [-3.2, 16, 1.3], [17.5, -9.5, 1.4], [6.2, 5, 1.1], [-16, -13, 1.2]]) crate(x, 0, z, s);
crate(-12, 1.3, 7, 0.9);

brazier(-6.5, -9.5); brazier(6.5, -9.5); brazier(-8.5, 8.5); brazier(13, 6);
torches.push({ p: [0, 0.55, 0], power: 2.4 });
colliders.circles.push([0, 0, 0.95, 0.3]);
torch(-S + 1.25, 3, 13.5, 1, 0); torch(S - 1.25, 3, -13, -1, 0); torch(-S + 1.25, 3, -14, 1, 0);

const prop = (model, x, z, { y = 0, r = 0, s = 1, solid = 0, h = 1 } = {}) => { props.push({ model, p: [x, y, z], r, s }); if (solid) colliders.circles.push([x, z, solid, h]); };
prop('firepit', 0, 0, { s: 1.25 });
prop('door', 0, KZ + 4.62, { y: 0.68, s: 1.45 });
for (const s of [-1, 1]) prop('statue', s * 6.1, -13.9, { s: 1.5, r: 0, solid: 0.8, h: 2.6 });
for (const [x, z, y, r] of [[-19.6, 4.6, 0, 0.3], [-20.5, 4.9, 0, 1.2], [-20.1, 3.8, 0, 2], [19.8, 3.2, 0, 1], [20.8, 3.1, 0, 2.4], [20.3, 4, 0, 0], [-21.6, 17, 0, 0], [-20.6, 17.8, 0, 1.7], [15.5, -14.6, 0, 0.8], [16.4, -14.2, 0, 2.6]]) prop('barrel', x, z, { y, r, solid: 0.4, h: 0.87 });
for (const [x, z, r] of [[9.2, -7.2, 0.4], [-19.4, 1.6, 1], [18.9, 13.4, 2]]) prop('bucket', x, z, { r });
for (const [x, z, s, r] of [[-15, -16, 1.5, 0.3], [-13.6, -17, 0.9, 2], [17.5, 18, 1.4, 1], [12.5, 19.5, 1.1, 4], [-16.5, 19.5, 1.3, 3], [18.8, -4, 0.9, 5]]) prop('rock', x, z, { s: s * 5, r, solid: 0.62 * s, h: 0.62 * s });

for (const s of [-1, 1]) prop('shield', s * 5, KZ + 4.72, { y: 2.9, s: 1.15 });
for (const z of [6, 10]) for (let i = 0; i < 4; i++) prop(i % 2 ? 'hammer' : 'axe', 21.45, z - 1 + i * 0.66, { y: i % 2 ? 0.35 : 0.55, s: i % 2 ? 2 : 1.6, r: Math.PI / 2 });

// ---------------------------------------------------------------- ground
const groundHeight = (x, z) => {
  const flat = Math.max(0, 1 - Math.hypot(x, z) / 3);
  return -0.05 + 0.035 * Math.sin(x * 0.8 + z * 0.3) * Math.cos(z * 0.7) * (1 - flat) + 0.02 * Math.sin(x * 2.1 - z * 1.7);
};
{
  const g = part('ground'), n = 104, half = 26, o = 0;
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const x = -half + (2 * half * i) / n, z = -half + (2 * half * j) / n, y = groundHeight(x, z), e = 0.05;
    const nn = V(groundHeight(x - e, z) - groundHeight(x + e, z), 2 * e, groundHeight(x, z - e) - groundHeight(x, z + e)).normalize();
    g.pos.push(x, y, z); g.nor.push(nn.x, nn.y, nn.z); g.uv.push(x, z);
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = o + j * (n + 1) + i; g.idx.push(a, a + n + 1, a + n + 2, a, a + n + 2, a + 1); }
}

// ---------------------------------------------------------------- bake
const all = Object.values(parts);
const total = all.reduce((s, g) => s + g.pos.length, 0);
const occ = new THREE.BufferGeometry();
{
  const pos = new Float32Array(total), idx = [];
  let o = 0;
  for (const g of all) { pos.set(g.pos, o); for (const i of g.idx) idx.push(i + o / 3); o += g.pos.length; }
  occ.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  occ.setIndex(idx);
}
const bvh = new MeshBVH(occ);
const dirs = Array.from({ length: AO_RAYS }, (_, i) => { // cosine-weighted, stratified
  const u = (i + 0.5) / AO_RAYS, a = i * 2.399963, r = Math.sqrt(u);
  return V(r * Math.cos(a), Math.sqrt(1 - u), r * Math.sin(a));
});
const ray = new THREE.Ray(), up = V(0, 1, 0), q = new THREE.Quaternion(), t0 = Date.now();
for (const g of all) {
  g.bake = [];
  for (let i = 0; i < g.pos.length; i += 3) {
    const n = V(g.nor[i], g.nor[i + 1], g.nor[i + 2]);
    const p = V(g.pos[i], g.pos[i + 1], g.pos[i + 2]).addScaledVector(n, 0.07);
    q.setFromUnitVectors(up, n);
    let sky = 0;
    for (const d of dirs) {
      ray.origin.copy(p); ray.direction.copy(d).applyQuaternion(q);
      const hit = bvh.raycastFirst(ray, THREE.DoubleSide, 0, AO_DISTANCE);
      sky += hit ? 0.55 * (hit.distance / AO_DISTANCE) ** 0.8 : 1;
    }
    let fire = 0;
    for (const t of torches) {
      const l = V(...t.p).sub(p), d = l.length();
      if (d > TORCH_RADIUS) continue;
      l.divideScalar(d);
      const wrap = Math.max(0, n.dot(l) * 0.85 + 0.15);
      if (!wrap) continue;
      ray.origin.copy(p); ray.direction.copy(l);
      const blocked = bvh.raycastFirst(ray, THREE.DoubleSide, 0, Math.max(0.01, d - 0.5));
      fire += ((blocked ? 0.06 : 1) * t.power * wrap * (1 - (d / TORCH_RADIUS) ** 4) ** 2) / (d * d + 0.35);
    }
    g.bake.push(sky / AO_RAYS, Math.min(1, fire / 2)); // decoded with *2 in the shader
  }
}

// ---------------------------------------------------------------- export
const doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene();
let tris = 0;
for (const [name, g] of Object.entries(parts)) {
  if (name === 'hidden') continue;
  const acc = (type, A, d) => doc.createAccessor().setType(type).setArray(new A(d)).setBuffer(buffer);
  const prim = doc.createPrimitive().setMaterial(doc.createMaterial(name))
    .setIndices(acc('SCALAR', Uint32Array, g.idx)).setAttribute('POSITION', acc('VEC3', Float32Array, g.pos))
    .setAttribute('NORMAL', acc('VEC3', Float32Array, g.nor)).setAttribute('TEXCOORD_0', acc('VEC2', Float32Array, g.uv))
    .setAttribute('_BAKE', acc('VEC2', Float32Array, g.bake));
  scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)));
  tris += g.idx.length / 3;
}
doc.createExtension(KHRDracoMeshCompression).setRequired(true);
await doc.transform(weld(), draco({ quantizePosition: 14, quantizeNormal: 8, quantizeTexcoord: 13, quantizeGeneric: 8 }));
const io = new NodeIO().registerExtensions([KHRDracoMeshCompression]).registerDependencies({ 'draco3d.encoder': await draco3d.createEncoderModule(), 'draco3d.decoder': await draco3d.createDecoderModule() });
await mkdir(path.join(ROOT, 'public/assets/models'), { recursive: true });
const glb = await io.writeBinary(doc);
await writeFile(path.join(ROOT, 'public/assets/models/castle.glb'), glb);
const round = (v) => JSON.parse(JSON.stringify(v, (_, x) => (typeof x === 'number' ? Math.round(x * 1000) / 1000 : x)));
await writeFile(path.join(ROOT, 'src/game/world/level.json'), JSON.stringify(round({ bounds: S - 1.4,
  spawns: { keep: [[-3, -12], [0, -12.4], [3, -12], [-9, -14], [9, -13.6], [5.4, -11.8]], gate: [[-2.4, 19.5], [0, 20.5], [2.4, 19.5], [-8, 19.5], [8, 19], [0, 17.5]],
    any: [[-3, -12], [3, -12], [-18, -12], [18, -16], [-19, 12], [19, 17], [0, 20], [-8, 19], [8, 19], [-18, -2], [17, 8], [-14, 2], [10, 1]] },
  points: { A: [-14.5, -4], B: [0.8, 5], C: [14.5, 9] }, sites: { A: [-14.5, -4], B: [11.5, -4.5] }, colliders, torches, props, dress })));
console.log(`${total / 3} verts, ${tris} tris, ${(glb.length / 1024).toFixed(0)} KB, baked in ${((Date.now() - t0) / 1000).toFixed(1)}s, ${torches.length} torches`);
