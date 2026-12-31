'use client';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Bloom, EffectComposer, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { sound } from '@/game/client/audio';
import { partOf } from '../../game/client/flesh';
import { useGame } from '@/game/client/store';
import { GunFx } from '@/game/render/gunfx';
import { DPR, Governor } from '@/game/render/Governor';
import { Trail, onEdge, showWay } from '@/game/render/trail';
import { LensEffect, lens } from '@/game/render/lens';
import { GradeEffect, grade } from '@/game/render/PostFx';
import { StoryInput, ctl } from '../input';
import { CHAPTERS } from '../sim/chapters';
import { pilot } from '../sim/pilot';
import { VOICES } from '../sim/people';
import { cameraInside } from '../sim/camera';
import { ASSAULT, fieldOfView, followRate, lockTarget, rig, spring, still, World, type Chapter, type Item, type SkyName } from '../sim/world';
import { isFolk } from '../sim/town';
import { voiceFor } from '../sim/script';
import { SHORT, STEP, Tape, mayRetry, seedOf, tidy } from '../sim/tape';
import { useStory, type Hud } from '../store';
import { Body, Wardrobe, loadStory, type StoryAssets } from './cast';
import { cosmeticKey, showFlash, useEconomy } from '@/economy/store';
import { Blood, goreClock } from './gore';
import { ambience, bakeLight, bakeNothing, flicker, litAll } from './bake';
import { buildPlace, jar, type Place } from './city';
import { buildRiver } from './river';
import { JETTY, SHORE } from '../sim/place';
import { Batch, FINE, SKIES, at, calm, clock, drift, lathe, paint, skyDome } from './paint';
import { bronzeHead, tusk } from './sculpt';

const REACH = 15;
const ALIAS: Record<string, string> = { ovonramwen: 'oba', caster: 'smith' };
const TITLE: Chapter = { ...CHAPTERS[0], id: 'title', sky: 'gold', start: [0, 25, Math.PI], arms: ['ada'], hero: { name: '', look: 'asoro' }, flags: { works: 4, heads: 5 }, cast: [], beats: [{ type: 'hold', seconds: 1e9, task: '', from: [[0, 0]], crowd: 0 }] };
const pool = <T extends THREE.Object3D>(n: number, f: () => T) => Array.from({ length: n }, () => { const o = f(); o.visible = false; return o; });
const strokeRing = (r: number, color: string) => { const b = new Batch(); for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2 + (i % 3) * 0.05; b.add(new THREE.BoxGeometry(r * 0.32, 0.015, 0.07 + (i % 3) * 0.035), color, at(Math.cos(a) * r, 0.03 + (i % 2) * 0.012, Math.sin(a) * r, 0, -a + Math.PI / 2 + ((i * 7) % 5) * 0.05 - 0.1, 0)); } return b.geometry(); };

/** One soft, uneven puff of smoke. */
function puffTexture() {
  const n = 64, d = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = (x / n - 0.5) * 2, v = (y / n - 0.5) * 2, a = Math.atan2(v, u), r = Math.hypot(u, v) * (1 + 0.1 * Math.sin(a * 3 + 1) + 0.06 * Math.sin(a * 7)), k = 0.86 + 0.1 * Math.sin(u * 5 + Math.sin(v * 6)) + 0.04 * r1(x, y), i = (y * n + x) * 4; d[i] = d[i + 1] = d[i + 2] = 255 * k; d[i + 3] = 255 * THREE.MathUtils.smoothstep(1 - r, 0.02, 0.85) * (0.7 + 0.3 * k); }
  const t = new THREE.DataTexture(d, n, n); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
const r1 = (x: number, y: number) => { const s = Math.sin(x * 12.9 + y * 78.2) * 43758.5; return s - Math.floor(s); };

/** Everything that changes during play and is not a person: pickups, smoke, cannon, rings. */
class Effects {
  readonly gun = new GunFx();
  readonly blood = new Blood(() => useGame.getState().settings.quality === 'low');
  root = new THREE.Group(); private items = new Map<Item, THREE.Object3D>(); private caches = new Map<string, THREE.Object3D>(); private cannons = new Map<number, THREE.Group>(); private puffs; private tracers; private rings; private lights; private marker; private lane = new Trail(); private route: [number, number][] = []; private wayT = 0; private aura; private n = 0; private trails; private tells; private sparks;
  private solid = paint({ size: 0.12, tone: 0.4 }); private glow = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, color: new THREE.Color(1.7, 1.5, 1.2) });
  constructor(private w: Wardrobe) {
    const soft = puffTexture();
    this.puffs = pool(86, () => Object.assign(new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, transparent: true, depthWrite: false })), { v: new THREE.Vector3(), life: 0, max: 1, r: 1, grow: 1 }));
    this.tracers = pool(28, () => Object.assign(new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2, 0.9), transparent: true, depthWrite: false })), { life: 0 }));
    const ring = strokeRing(1, '#ffffff'); this.rings = pool(5, () => new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ color: '#ff4a1c', transparent: true, opacity: 0.8, depthWrite: false }))); this.lights = pool(2, () => Object.assign(new THREE.PointLight('#ffb060', 0, 16, 1.6), { life: 0 })); this.lights.forEach((l) => { l.visible = true; });
    this.marker = new THREE.Mesh(strokeRing(1, '#ffc040'), this.glow); this.marker.visible = false;
    this.aura = new THREE.Mesh(strokeRing(1.1, '#ffffff'), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false })); this.aura.visible = false; { const c = this.aura.geometry.attributes.color, k = new THREE.Color(), s = ['#c87a30', '#8e3a1c', '#3a5a9a', '#e8a030', '#c02a1c', '#5a2a8a']; for (let i = 0; i < c.count; i++) { k.set(s[Math.floor(i / 24) % 6]); c.setXYZ(i, k.r, k.g, k.b); } }
    this.trails = pool(6, () => Object.assign(new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.035, 5, 18, Math.PI * 0.92), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, 1.35, 0.55), transparent: true, opacity: 0.0, depthWrite: false, side: THREE.DoubleSide })), { life: 0 }));
    this.tells = pool(10, () => new THREE.Mesh(strokeRing(1.15, '#ffb040'), new THREE.MeshBasicMaterial({ color: '#ffb040', transparent: true, opacity: 0.7, depthWrite: false })));
    this.sparks = pool(18, () => Object.assign(new THREE.Mesh(new THREE.OctahedronGeometry(0.045), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.7, 0.6), transparent: true, depthWrite: false })), { life: 0, v: new THREE.Vector3() }));
    this.root.add(...this.puffs, ...this.tracers, ...this.rings, ...this.lights, ...this.trails, ...this.tells, ...this.sparks, this.lane.root, this.marker, this.aura, this.blood.root, this.gun.root);
  }
  trail(x: number, z: number, yaw: number, kind: string) {
    const m = this.trails[this.n++ % this.trails.length], heavy = kind === 'cleave' || kind === 'heavy';
    m.visible = true; m.life = heavy ? 0.22 : 0.14; m.position.set(x - Math.sin(yaw) * 0.35, heavy ? 1.05 : 1.22, z - Math.cos(yaw) * 0.35);
    m.rotation.set(kind === 'cross' ? 0.9 : kind === 'slash' ? -0.55 : 0.15, yaw + (kind === 'cross' ? 0.7 : -0.35), kind === 'counter' ? 1.1 : 0.2);
    m.scale.setScalar(heavy ? 1.25 : 1); (m.material as THREE.MeshBasicMaterial).opacity = 0.85; (m.material as THREE.MeshBasicMaterial).color.set(heavy ? '#f0c060' : '#f6ead2');
  }
  spark(p: [number, number, number], n: number) { for (let i = 0; i < n; i++) { const m = this.sparks[this.n++ % this.sparks.length], a = Math.random() * 6.3; m.visible = true; m.life = 0.16 + Math.random() * 0.1; m.position.set(p[0], p[1], p[2]); m.v.set(Math.cos(a) * 3.4, 1.2 + Math.random() * 2, Math.sin(a) * 3.4); } }
  burst(p: [number, number, number], n: number, color: string, r: number, speed: number, life: number, up = 0.6, glow = 0) { for (let i = 0; i < n; i++) { const m = this.puffs[this.n++ % this.puffs.length], a = Math.random() * 6.3, k = Math.random() * speed; m.visible = true; m.position.set(p[0] + (Math.random() - 0.5) * r, p[1] + (Math.random() - 0.5) * r * 0.5, p[2] + (Math.random() - 0.5) * r); m.v.set(Math.cos(a) * k, up * speed * Math.random(), Math.sin(a) * k); m.life = m.max = life * (0.6 + Math.random() * 0.6); m.r = r * (0.35 + Math.random() * 0.4); m.grow = 2.2; m.material.rotation = a; m.material.color.set(color).multiplyScalar(glow ? 1 + glow * 1.6 : 0.8); } }
  flash(p: [number, number, number], power: number) { const l = this.lights[this.n++ % 2]; l.position.set(p[0], p[1] + 0.3, p[2]); l.intensity = power; l.life = 0.12; }
  trace(a: [number, number, number], b: [number, number, number]) { const m = this.tracers[this.n++ % this.tracers.length], A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A); m.visible = true; m.position.copy(A).addScaledVector(D, 0.5); m.scale.z = D.length(); m.lookAt(m.position.clone().add(D)); m.life = 0.09; }
  private model(i: Item): THREE.Object3D {
    const g = new THREE.Group(), b = new Batch(), mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, y: number, s = 1) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; m.scale.setScalar(s); m.castShadow = true; g.add(m); return m; }, plinth = (h = 0.85) => b.add(lathe([[0.001, 0], [0.34, 0], [0.32, 0.1], [0.22, 0.16], [0.2, h - 0.1], [0.3, h], [0.001, h]], 16), '#8a3a1c');
    switch (i.look) {
      case 'stake': b.box(0.09, 1.7, 0.09, '#5a3018', 0, 0.85, 0).box(0.7, 0.42, 0.02, '#c8321e', 0.38, 1.42, 0).box(0.7, 0.08, 0.025, '#e8b040', 0.38, 1.42, 0); break;
      case 'bronze': if (i.id === 'head' || i.id === 'home') break; plinth(0.5); mesh(bronzeHead(), this.w.bronze, 0.5, 1.35); break;
      case 'coral': plinth(); for (let k = 0; k < 4; k++) b.add(new THREE.TorusGeometry(0.16 - k * 0.02, 0.022, 8, 30), k % 2 ? '#e8862a' : '#d02a18', at(0, 0.89 + k * 0.045, 0, Math.PI / 2)); break;
      case 'gourd': b.add(lathe([[0.001, 0], [0.12, 0.01], [0.21, 0.12], [0.2, 0.24], [0.09, 0.34], [0.11, 0.44], [0.07, 0.54], [0.03, 0.62], [0.001, 0.62]], 20), '#c08030', at(0, 0, 0)).add(new THREE.TorusGeometry(0.095, 0.015, 6, 20), '#c8321e', at(0, 0.34, 0, Math.PI / 2)); break;
      case 'horn': { plinth(); const t = mesh(tusk(0.9, 0.055), new THREE.MeshStandardMaterial({ color: '#e8d4a4', roughness: 0.45 }), 0.98); t.rotation.set(Math.PI / 2, 0, 0.3); t.position.z = -0.4; break; }
      case 'jars': for (const [x, z, s] of [[0, 0, 1.3], [0.55, 0.2, 1], [-0.45, 0.3, 1.1], [0.1, 0.6, 0.85]]) jar(b, x, z, s, '#7a2e18'); break;
      case 'ada': plinth(0.6); break;
      case 'standard': b.box(0.12, 4.2, 0.12, '#4a2818', 0, 2.1, 0).box(1.5, 0.09, 0.09, '#4a2818', 0, 3.9, 0).box(1.3, 1.9, 0.03, '#3a2a5a', 0, 2.9, 0).box(1.3, 0.2, 0.04, '#e0a030', 0, 2.2, 0).box(0.5, 0.5, 0.045, '#e0a030', 0, 3.1, 0, 0, 0, 0.785); break;
      case 'mask-warrior': plinth(1.1); mesh(this.w.a.war, this.w.bronze, 1.32, 1.7); break; case 'mask-idia': plinth(1.1); mesh(this.w.a.idia, this.w.gold, 1.34, 1.8); break;
      case 'cowries': b.add(lathe([[0.001, 0], [0.16, 0], [0.18, 0.06], [0.12, 0.1], [0.001, 0.1]], 12), '#6a3a18'); for (let k = 0; k < 5; k++) b.add(new THREE.SphereGeometry(0.045, 8, 6), '#f3e2b8', at((k - 2) * 0.05, 0.14, (k % 2) * 0.04)); break;
    }
    if (!b.empty) { const m = b.mesh(this.solid); g.add(m); }
    const r = new THREE.Mesh(strokeRing(i.look === 'spark' ? 0.5 : 0.8, '#ffc040'), this.glow); r.position.y = 0.02; g.add(r); if (i.look === 'spark') { const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.075), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.7, 0.6) })); s.position.y = i.id === 'map' ? 2 : 1.5; g.add(s); }
    if (i.look === 'mask-idia' || i.look === 'mask-warrior') { g.rotation.y = i.look === 'mask-idia' ? 0.2 : -Math.PI / 2; }
    litAll(g); g.position.set(i.at[0], 0, i.at[1]); return g;
  }
  private cannon() { const b = new Batch(); b.add(new THREE.CylinderGeometry(0.11, 0.17, 1.9, 18), '#a8762e', at(0, 0.92, -0.55, Math.PI / 2 - 0.06, 0, 0)); for (const z of [-1.45, -0.9, 0, 0.35]) b.add(new THREE.TorusGeometry(z < -1 ? 0.13 : 0.16, 0.022, 7, 22), '#c8923c', at(0, 0.92 - z * 0.06, z)); b.box(0.24, 0.2, 2.2, '#3a2a20', 0, 0.58, 0.75, 0, 0.22); for (const s of [-1, 1]) { b.add(new THREE.TorusGeometry(0.56, 0.055, 8, 30), '#4a3020', at(s * 0.55, 0.6, 0, 0, Math.PI / 2)).add(new THREE.TorusGeometry(0.6, 0.02, 6, 30), '#2a2a30', at(s * 0.55, 0.6, 0, 0, Math.PI / 2)); for (let k = 0; k < 6; k++) b.box(0.05, 1.08, 0.05, '#4a3020', s * 0.55, 0.6, 0, 0, k * 0.524); b.add(new THREE.CylinderGeometry(0.09, 0.09, 0.16, 12), '#2a2a30', at(s * 0.55, 0.6, 0, 0, 0, Math.PI / 2)); } b.box(1.1, 0.1, 0.1, '#3a2a20', 0, 0.6, 0); const g = new THREE.Group(); g.add(b.mesh(this.solid)); return g; }
  /** Arrows on the ground along the walk to the next goal, round corners and through gates. */
  private lead(w: World, dt: number) {
    const g = useGame.getState().settings.guide && useStory.getState().screen === 'playing' ? w.guide : null, h = w.hero, far = g ? Math.hypot(g.at[0] - h.x, g.at[1] - h.z) : 0, on = !!g && far > (g.foe ? 16 : 4);
    this.wayT -= dt; if (!on) { this.route = []; this.wayT = 0; } else if (this.wayT <= 0) { this.wayT = 0.15; this.route = w.paths.route(h.x, h.z, g.at[0], g.at[1]); }
    this.lane.update(on ? [[h.x, h.z], ...this.route] : [], clock.uTime.value, calm());
  }
  /** Which way to walk first: a point a few steps along the route. */
  ahead(w: World): [number, number] | null { return this.route[Math.min(6, this.route.length - 1)] ?? w.guide?.at ?? null; }
  update(w: World, dt: number) {
    this.blood.update(dt); this.gun.update(dt);
    for (const [i, o] of this.items) if (!w.items.includes(i)) { o.removeFromParent(); this.items.delete(i); }
    for (const i of w.items) if (!this.items.has(i)) { const o = this.model(i); this.items.set(i, o); this.root.add(o); }
    for (const [id, o] of this.caches) if (!w.caches.some((c) => c.id === id)) { o.removeFromParent(); this.caches.delete(id); }
    for (const c of w.caches) if (!this.caches.has(c.id)) { const o = this.model({ id: c.id, at: c.at, look: 'cowries', label: 'Cowrie cache' }); this.caches.set(c.id, o); this.root.add(o); }
    const guns = w.actors.filter((a) => a.kind === 'cannon'), ids = new Set(guns.map((g) => g.id)); for (const [id, o] of this.cannons) if (!ids.has(id)) { o.removeFromParent(); this.cannons.delete(id); }
    for (const a of guns) { let o = this.cannons.get(a.id); if (!o) { this.cannons.set(a.id, (o = this.cannon())); this.root.add(o); } const kick = a.act === 'fire' ? Math.max(0, 1 - a.t * 2.2) * 0.5 : 0; o.position.set(a.x + Math.sin(a.yaw) * kick, 0, a.z + Math.cos(a.yaw) * kick); o.rotation.set(0, a.yaw, a.act === 'dead' ? 0.5 : 0); }
    this.rings.forEach((r, i) => { const s = w.shells[i]; r.visible = !!s; if (s) { const k = 1 - s.t / s.total; r.position.set(s.x, 0.04, s.z); r.scale.set(3.1 * (1.25 - k * 0.25), 1, 3.1 * (1.25 - k * 0.25)); (r.material as THREE.MeshBasicMaterial).opacity = 0.35 + k * 0.6; } });
    const b = w.current; this.marker.visible = !!b && !w.talking && b.type === 'go'; if (b?.type === 'go') { this.marker.position.set(b.to[0], 0.02, b.to[1]); this.marker.scale.set((b.r ?? 3) * 0.7, 1, (b.r ?? 3) * 0.7); }
    this.lead(w, dt);
    this.aura.visible = w.vanish > 0 || w.pause > 0; this.aura.position.set(w.hero.x, 0, w.hero.z);
    const winding = w.actors.filter((a) => a.hp > 0 && a.act === 'wind' && w.hostile(a));
    this.tells.forEach((r, i) => { const a = winding[i]; r.visible = !!a; if (a) { r.position.set(a.x - Math.sin(a.yaw) * 1.15, 0.04, a.z - Math.cos(a.yaw) * 1.15); r.scale.setScalar(0.7 + a.tell * 0.7); (r.material as THREE.MeshBasicMaterial).opacity = 0.25 + a.tell * 0.6; (r.material as THREE.MeshBasicMaterial).color.set(a.tell > 0.72 ? '#ff4a1c' : '#ffb040'); } });
    if (w.hero.act === 'swing' && w.hero.t < 0.05) this.trail(w.hero.x, w.hero.z, w.hero.yaw, w.hero.strike || 'slash');
    if ((w.sky === 'fire' || w.sky === 'storm') && w.foes().length > 2 && Math.random() < dt * 3) this.burst([w.hero.x + (Math.random() - 0.5) * 10, 0.4, w.hero.z + (Math.random() - 0.5) * 10], 2, w.sky === 'fire' ? '#ff7a20' : '#c8b8a0', 0.35, 0.8, 0.9, 0.7, w.sky === 'fire' ? 0.8 : 0);
    for (const m of this.puffs) if (m.life > 0) { m.life -= dt; const k = 1 - m.life / m.max; m.position.addScaledVector(m.v, dt); m.v.multiplyScalar(1 - dt * 2); m.scale.setScalar(2 * m.r * (0.5 + k * m.grow)); m.material.opacity = 0.6 * (1 - k) ** 1.4; if (m.life <= 0) m.visible = false; }
    for (const m of this.tracers) if (m.life > 0) { m.life -= dt; m.material.opacity = Math.max(0, m.life / 0.09); if (m.life <= 0) m.visible = false; } for (const l of this.lights) { l.life -= dt; if (l.life <= 0) l.intensity *= Math.exp(-22 * dt); }
    for (const m of this.trails) if (m.life > 0) { m.life -= dt; (m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, m.life * 4); m.rotation.z += dt * 2.4; if (m.life <= 0) m.visible = false; }
    for (const m of this.sparks) if (m.life > 0) { m.life -= dt; m.position.addScaledVector(m.v, dt); m.v.y -= 8 * dt; (m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, m.life * 6); if (m.life <= 0) m.visible = false; }
  }
}

function hud(w: World): Hud {
  const h = w.hero, c = (v: number) => Math.ceil(v * 2) / 2, talk = w.lines?.[Math.min(w.line, w.lines.length - 1)] ?? null;
  return { hp: Math.ceil(h.hp), weapon: h.weapon, arms: w.arms, mag: w.mag, reserve: w.reserve, reload: h.weapon === 'rifle' || h.weapon === 'assault' ? c(w.reload) : 0, task: w.task, left: w.current?.type === 'fight' ? w.foes().length : w.items.length, prompt: w.talking ? null : (w.prompt?.label ?? null), boss: w.boss?.name && w.boss.hp > 0 ? { name: w.boss.name, hp: Math.round((w.boss.hp / w.boss.max) * 50) / 50 } : null, hold: w.current?.type === 'hold' && w.chapter.id !== 'title' ? Math.ceil(w.hold) : 0, mask: w.gear.mask, horn: w.gear.horn, hornRest: Math.ceil(w.hornRest), vanishRest: Math.ceil(w.vanishRest), pauseRest: Math.ceil(w.pauseRest), vanish: Math.ceil(w.vanish), pause: Math.ceil(w.pause), aiming: w.aim > 0.4, near: !!lockTarget(h, w.foes(), 0, 0), lock: !!w.lock, ghost: !!w.chapter.ghost, fallen: w.fallen, line: talk, voice: talk ? voiceFor(talk[0], w.speaker?.look) : '', lineKey: `${w.beat}.${w.line}.${talk?.[1] ?? ''}`, choice: w.choice, tell: w.tell ? w.tell.text[w.line] : null, marks: w.marks.length };
}

function Stage({ assets }: { assets: StoryAssets }) {
  const { gl, scene, camera, setFrameloop, advance } = useThree(), quality = useGame((s) => s.settings.quality), screen = useStory((s) => s.screen), run = useStory((s) => s.run), chapter = useStory((s) => s.chapter);
  const wardrobe = useMemo(() => new Wardrobe(assets), [assets]), dome = useMemo(() => skyDome(), []), fx = useMemo(() => new Effects(wardrobe), [wardrobe]);
  const sun = useMemo(() => { const l = new THREE.DirectionalLight(); l.castShadow = true; /* people only: the city's shadows are baked */ const n = quality === 'low' ? 512 : 1024; l.shadow.mapSize.set(n, n); const c = l.shadow.camera; c.left = c.bottom = -REACH; c.right = c.top = REACH; c.near = 5; c.far = 130; l.shadow.bias = -0.0005; l.shadow.normalBias = 0.05; return l; }, [quality]), fill = useMemo(() => new THREE.HemisphereLight('#ffffff', '#5a4636', 0.5), []);
  const st = useRef({ blur: 0, world: null as World | null, /** Kept for a signed-in player, so the server can check the run. */ tape: null as Tape | null, bodies: new Map<number, Body>(), place: null as Place | null, at: '', sky: '' as SkyName | '', people: new THREE.Group(), last: '', acc: 0, t: 0, scene: 0, key: '', shake: 0, step: 0, beat: 0, eye: new THREE.Vector3(), look: new THREE.Vector3(), fade: 1, baked: '' });

  useEffect(() => { const s = st.current; scene.environment = assets.env; scene.fog = new THREE.FogExp2('#000', 0.006); scene.add(dome.mesh, sun, sun.target, fill, s.people, fx.root); camera.rotation.order = 'YXZ'; return () => { for (const o of [dome.mesh, sun, sun.target, fill, s.people, fx.root]) o.removeFromParent(); }; }, [assets, scene, camera, dome, sun, fill, fx]);
  useEffect(() => {
    const s = st.current, c = screen === 'playing' ? CHAPTERS[chapter] : TITLE; if (screen === 'end') return;
    const player = screen === 'playing' ? useEconomy.getState().player : null, run = player ? crypto.randomUUID() : String(Math.random()); s.tape = player ? new Tape(player, run) : null;
    const w = (s.world = new World(c, screen === 'playing' ? seedOf(player ?? '', run) : undefined)); { const { chapters, caches } = useEconomy.getState().wallet; w.replay = chapters.includes(c.id); w.caches = w.caches.filter((q) => !caches.includes(q.id)); } for (const b of s.bodies.values()) b.dispose(); s.bodies.clear(); fx.blood.clear(); s.sky = ''; s.last = ''; s.fade = 1; s.t = 0;
    const where = c.room ? 'hall' : c.river ? 'river' : 'city'; fx.blood.wet = c.river ? (x, z) => z > SHORE && (Math.abs(x) > JETTY.x || z > JETTY.z) : (x, z) => z > 46.6 && z < 59.6 && Math.abs(x) > 3.4;
    if (s.at !== where) { s.place?.dispose(); s.place = c.river ? buildRiver() : buildPlace(!!c.room, assets.eben.clone()); s.baked = ''; s.at = where; scene.add(s.place.root); }
    if (ctl.input) { ctl.input.yaw = c.start[2]; ctl.input.pitch = -0.08; ctl.input.clear(); } w.turn = null;
    let on = true; const ready = () => { if (on) useStory.getState().set({ ready: true }); }; const id = setTimeout(() => { gl.compileAsync(scene, camera).then(ready, ready); }, 60);
    if (new URLSearchParams(location.search).has('debug')) Object.assign(window, { story: { w, st: s, useStory, ctl, camera, gl, scene, setFrameloop, advance, skip(beat: number, extra = 0) { let n = 0, k = 0; for (; n < 60000 && !w.finished && (w.beat < beat || k < extra); n++) { if (w.beat >= beat) k++; w.step(1 / 60, pilot(w, n)); if (w.fallen) w.retry(); } w.sfx = []; s.t = 0; if (ctl.input) ctl.input.yaw = w.hero.yaw; w.turn = null; return `beat ${w.beat} ${w.current?.type}`; } } });
    return () => { on = false; clearTimeout(id); };
  }, [run, screen, chapter, assets, scene, camera, gl, fx]);

  useFrame((_, raw) => {
    const s = st.current, w = s.world, g = useStory.getState(), cam = camera as THREE.PerspectiveCamera; if (!w || !s.place) return;
    const dt = Math.min(raw, 0.1), playing = g.screen === 'playing', paused = g.paused; if (!paused) { clock.uTime.value += dt; s.t += dt; }
    if (playing && !paused && ctl.input) {
      const read = ctl.input.read(), i = tidy(read); if (mayRetry(w) && (read.retry || (w.fallen && w.hero.t > 1.2 && i.press.includes('next')))) { if (s.tape) s.tape.retry(w); else w.retry(); }
      s.acc = Math.min(0.1, s.acc + dt); let first = true; while (s.acc >= 1 / 60) { s.acc -= 1 / 60; const now = first ? i : { ...i, press: [], choice: undefined }; if (s.tape) s.tape.step(w, now); else w.step(STEP, now); first = false; if (w.toast) g.set({ toast: { text: w.toast, key: performance.now() } }); } if (first && (i.press.length || i.choice !== undefined)) { if (s.tape) s.tape.step(w, i, true); else w.step(SHORT, i); }
      if (w.turn !== null) { ctl.input.yaw = w.turn; w.turn = null; }
      if (w.finished) { g.finish(w.chapter.id, w, s.tape); if (document.pointerLockElement) document.exitPointerLock(); return; }
      const h = hud(w), k = JSON.stringify(h, (q, v) => (q === 'choice' ? !!v : v)); if (k !== s.last) { s.last = k; g.set({ hud: h }); }
    } else if (!playing) { s.acc = Math.min(0.1, s.acc + dt); while (s.acc >= 1 / 60) { s.acc -= 1 / 60; w.step(1 / 60, still(w.hero.yaw)); } }
    if (paused) return;
    goreClock(dt); sound.around(w.chapter.room ? 'room' : w.chapter.river || w.hero.z > 46 ? 'open' : 'street'); noises(w, fx, s); score(w, s, dt, playing);

    // Sky, light and place
    if (s.sky !== w.sky) { s.sky = w.sky; const k = SKIES[w.sky]; dome.set(k); sun.color.set(k.sun); sun.intensity = k.sunPower; fill.color.set(k.fill); fill.intensity = k.ambient * 0.95; scene.environmentIntensity = k.ambient * 0.5; ambience(k.ambient * 0.5); (scene.fog as THREE.FogExp2).color.set(k.fog); (scene.fog as THREE.FogExp2).density = k.fogDensity; }
    FINE.value = quality === 'low' ? 0 : 1;
    gl.toneMappingExposure = SKIES[w.sky].exposure * useGame.getState().settings.brightness; grade.hurt(playing && !w.talking ? Math.min(1, Math.max(0, 0.7 - w.hero.hp / 70) + (w.hero.act === 'hit' ? 0.35 : 0)) : 0);
    const look = SKIES[w.sky], h = w.hero, dir = new THREE.Vector3(...look.sunDir).normalize();

    // People. Those behind the camera are moved but not drawn.
    const face = cam.rotation.y;
    const dressed = cosmeticKey();
    for (const [id, b] of s.bodies) if (!w.actors.some((a) => a.id === id && a.look === b.a.look) || (b.dress && b.dress !== dressed)) { b.dispose(); s.bodies.delete(id); }
    const folk = w.actors.filter((a) => isFolk(a)).map((a) => ({ a, d: Math.hypot(a.x - h.x, a.z - h.z) })).sort((p, q) => p.d - q.d);
    const shown = new Set(folk.filter((p, i) => i < (quality === 'low' ? 7 : 12) && p.d < 34).map((p) => p.a.id));
    for (const a of w.actors) { if (a.kind === 'cannon' || (a === h && w.chapter.ghost)) continue; let b = s.bodies.get(a.id); if (!b) { b = new Body(wardrobe, a); s.bodies.set(a.id, b); s.people.add(b.root); } const folkBody = isFolk(a); if (folkBody && !shown.has(a.id)) { b.root.visible = false; continue; } b.root.visible = a === h || Math.hypot(a.x - cam.position.x, a.z - cam.position.z) < 5 || (cam.position.x - a.x) * Math.sin(face) + (cam.position.z - a.z) * Math.cos(face) > 0; if (a === h) { b.aiming = w.aim > 0.3 && !w.talking; b.reload = w.reload <= 0 || h.act === 'dead' ? -1 : h.weapon === 'assault' ? Math.max(0, 1 - w.reload / ASSAULT.reload) : h.weapon === 'rifle' && w.reload < 1.9 ? 1 - w.reload / 1.9 : -1; /* the shot is seen out first */ b.wear(w.gear.mask); b.update(dt, w.vanish > 0 ? 1 : 0); } else { b.distance(Math.hypot(a.x - cam.position.x, a.z - cam.position.z)); b.update(dt); } const pool = b.rest(); if (pool) fx.blood.stain(pool.x, pool.z, 0.5 + Math.random() * 0.25, 5, 40); }
    fx.update(w, dt);

    // Camera: directed in scenes, over the shoulder in play
    for (const a of w.actors) a.face = undefined;
    const eye = new THREE.Vector3(), aim = new THREE.Vector3(); let field = 58, cut = false;
    const key = w.tell ? `t${w.beat}` : w.lines ? `l${w.beat}.${w.lines[Math.min(w.line, w.lines.length - 1)][0]}` : 'play'; if (key !== s.key) { cut = s.key !== '' && key !== 'play' ? true : s.key.startsWith('t'); s.key = key; s.scene = 0; if (cut) s.fade = key.startsWith('t') || s.key === 'play' ? 0.9 : 0.25; } s.scene += dt;
    if (!playing) { const k = calm() ? 1 : 1 - Math.exp(-s.t / 9); /* one slow approach that comes to rest */ eye.set(-0.6 - 0.5 * (1 - k), 1.35 + 0.5 * (1 - k), 28.9 + 2.6 * (1 - k)); aim.set(-1.25, 1.5, 24); field = 44; h.face = Math.PI + 0.25; }
    else if (w.tell) { const q = w.tell.shot, d = q.drift ?? [0, 0, 0], k = calm() ? 0.5 : 1 - Math.exp(-s.scene / 14); eye.set(q.from[0] + d[0] * k, q.from[1] + d[1] * k, q.from[2] + d[2] * k); aim.set(...q.to); field = 50; }
    else if (w.lines) {
      const voice = w.lines[Math.min(w.line, w.lines.length - 1)][0], mate = w.speaker, other = (mate && voice === w.lines[0][0] ? mate : null) ?? w.actors.find((a) => a !== h && !isFolk(a) && (a.tag === voice || a.tag === ALIAS[voice] || a.name === VOICES[voice])) ?? (voice === 'warrior' ? w.actors.filter((a) => a !== h && a.look === 'warrior' && a.hp > 0).sort((p, q) => Math.hypot(p.x - h.x, p.z - h.z) - Math.hypot(q.x - h.x, q.z - h.z))[0] : null) ?? null, heroic = !other;
      if (w.chapter.ghost) { eye.set(h.x, 1.66, h.z); const y = ctl.input?.yaw ?? 0, p = ctl.input?.pitch ?? 0; aim.set(h.x - Math.sin(y) * 4, 1.66 + Math.sin(p) * 4, h.z - Math.cos(y) * 4); }
      else { const near = mate ?? w.actors.filter((a) => a.kind === 'npc' && a.hp > 0 && !isFolk(a)).sort((p, q) => Math.hypot(p.x - h.x, p.z - h.z) - Math.hypot(q.x - h.x, q.z - h.z))[0], who = other ?? h, to = other ? h : near && Math.hypot(near.x - h.x, near.z - h.z) < 9 ? near : null, fx0 = to ? to.x - who.x : -Math.sin(who.yaw), fz0 = to ? to.z - who.z : -Math.cos(who.yaw), l = Math.hypot(fx0, fz0) || 1, ux = fx0 / l, uz = fz0 / l, side = heroic ? -1 : 1, dist = 2.35; eye.set(who.x + ux * dist - uz * 0.85 * side, 1.66, who.z + uz * dist + ux * 0.85 * side); aim.set(who.x - uz * 0.32 * side, 1.52, who.z + ux * 0.32 * side); who.face = Math.atan2(-ux, -uz); field = 36; }
    } else if (w.chapter.ghost) { const y = ctl.input?.yaw ?? 0, p = ctl.input?.pitch ?? 0; eye.set(h.x, 1.66, h.z); aim.set(h.x - Math.sin(y) * Math.cos(p), 1.66 + Math.sin(p), h.z - Math.cos(y) * Math.cos(p)); field = 62; }
    else { const y = ctl.input?.yaw ?? 0, p = (ctl.input?.pitch ?? 0) + w.kick, foe = w.lock ? w.foes().find((a) => a.id === w.lock) : lockTarget(h, w.foes(), y, 0), framed = w.lock || (w.combat > 0.35 && foe) ? foe : null, c = rig(h.x, h.z, y, p, w.aim, w.map, { combat: w.combat, sprint: w.sprinting, lockX: framed?.x, lockZ: framed?.z }); eye.set(c.x, c.y, c.z); const behind = (c.x - h.x) * Math.sin(y) + (c.z - h.z) * Math.cos(y); if (behind > 0.55) aim.set(c.x - Math.sin(y) * Math.cos(p), c.y + Math.sin(p), c.z - Math.cos(y) * Math.cos(p)); else aim.set(h.x, 1.5, h.z); if (framed) { aim.x += (framed.x - aim.x) * 0.28; aim.z += (framed.z - aim.z) * 0.28; aim.y += (1.45 - aim.y) * 0.18; } field = fieldOfView({ aim: w.aim, sprint: w.sprinting, tactical: w.tactical, combat: w.combat, calm: calm() }); if (w.fallen) { eye.y += 1.4 * Math.min(1, h.t); } }
    if (cut || s.t < 0.2 || w.tell) { s.eye.copy(eye); s.look.copy(aim); } else { const rate = followRate(false, playing && !w.lines ? w.combat : 0); s.eye.x = spring(s.eye.x, eye.x, dt, rate); s.eye.y = spring(s.eye.y, eye.y, dt, rate); s.eye.z = spring(s.eye.z, eye.z, dt, rate); s.look.x = spring(s.look.x, aim.x, dt, rate + 2); s.look.y = spring(s.look.y, aim.y, dt, rate + 2); s.look.z = spring(s.look.z, aim.z, dt, rate + 2); if (playing && !w.lines && cameraInside(w.map, s.eye.x, s.eye.z, s.eye.y)) s.eye.copy(eye); }
    s.shake *= Math.exp(-6 * dt); const q = calm() ? 0 : s.shake * 0.16; cam.position.copy(s.eye).add(new THREE.Vector3((drift(s.t * 17) - 0.5) * q, (drift(s.t * 19 + 70) - 0.5) * q, 0)); const watched = playing && !w.chapter.ghost && (w.lines || w.tell), hand = watched && !calm() ? 0.022 : 0; cam.position.x += (drift(s.t * 0.55 + 11) - 0.5) * hand; cam.position.y += (drift(s.t * 0.7 + 43) - 0.5) * hand; /* held in the hand, not on a stand */ cam.lookAt(s.look);
    { const far = cam.position.distanceTo(w.lines ? EYES.set(s.look.x, cam.position.y, s.look.z) : s.look), aimed = playing && !watched ? w.aim : 0; s.blur = cut ? (watched ? 1 : 0) : spring(s.blur, watched ? 1 : 0, dt, 5); lens.set(s.blur * (w.lines ? 0.9 : 0.45), far, aimed); }
    if (ctl.input) ctl.input.zoom = Math.max(1, Math.tan((31 * Math.PI) / 180) / Math.tan((cam.fov * Math.PI) / 360));
    if (Math.abs(cam.fov - field) > 0.05) { cam.fov += (field - cam.fov) * (cut ? 1 : Math.min(1, dt * 12)); cam.updateProjectionMatrix(); }
    const cx = w.tell ? s.look.x : h.x, cz = w.tell ? Math.min(60, s.look.z) : h.z, snap = ((REACH * 2) / sun.shadow.mapSize.x) * 8, sx = Math.round(cx / snap) * snap, sz = Math.round(cz / snap) * snap; sun.target.position.set(sx, 0, sz); sun.position.set(sx, 0, sz).addScaledVector(dir, 62); sun.target.updateMatrixWorld();
    s.place.update(w.flags, dt); flicker(w.sky === 'dusk' || w.sky === 'fire' ? 0.62 : 0.1); const baked = `${w.sky}|${quality}|${s.place.bake}`; if (baked !== s.baked) { s.baked = baked; if (w.chapter.room) bakeNothing(); else bakeLight(gl, s.place.root, s.place.casters, dir, s.place.fires, quality === 'low' ? 1024 : 2048); } sound.listen(h.x, h.z, ctl.input?.yaw ?? 0);
    marks(w, cam, gl.domElement); way(w, fx, ctl.input?.yaw ?? 0); { const el = document.getElementById('story-cross'); if (el) el.style.setProperty('--gap', `${(5 + (1 - w.aim) * 9 + w.kick * 130).toFixed(1)}px`); }
    s.fade = Math.max(0, s.fade - dt * 1.6); const v = document.getElementById('story-fade'); if (v) v.style.opacity = String(Math.min(1, s.fade));
  }, -1);
  return null;
}

const DIR = new THREE.Vector3(), OUT = new THREE.Vector3(), HIT = new THREE.Vector3();
/** Blood, marks and sound for one blow that landed on a person. */
function wound(w: World, fx: Effects, s: { shake: number; bodies: Map<number, Body> }, e: World['sfx'][number]) {
  if (!e.wound || !e.at) return; const { id, blade, head, power, killed, dir } = e.wound, body = s.bodies.get(id), me = id === w.hero.id, big = Math.min(1, power / 80);
  sound.flesh(e.at, { blade, part: me && !blade ? 'self' : partOf(head, e.at[1]), power, killed }); if (!body) return;
  DIR.set(...dir).normalize(); HIT.set(...e.at); if (!e.wound.head && blade) HIT.y += (Math.random() - 0.5) * 0.4;
  if (body.a.look === 'champion') sound.clang(e.at, 0.1);
  const p = body.strike({ at: HIT, dir: DIR, blade, power }), at: [number, number, number] = [p.x, p.y, p.z], n = (blade ? 28 : 9) + Math.round(big * 12) + (killed ? 8 : 0);
  fx.burst(at, killed || head ? 5 : 3, '#5a0808', 0.1 + big * 0.1, 1.5, 0.4, 0.4);
  if (me) { fx.blood.spray(p, DIR, 5, 1.6, 0.6); return; }
  if (blade) { OUT.set(-DIR.z, 0.35, DIR.x).multiplyScalar(Math.random() < 0.5 ? 1 : -1); OUT.y = 0.35; OUT.addScaledVector(DIR, 0.5); fx.blood.spray(p, OUT, n, 3.6, 0.45); const by = w.actors.find((a) => a.weapon !== 'none' && a.act === 'swing' && Math.hypot(a.x - body.a.x, a.z - body.a.z) < 3.4 && a.id !== id); if (by) s.bodies.get(by.id)?.bloody(); }
  else { fx.blood.spray(p, OUT.copy(DIR).negate(), Math.ceil(n * 0.4), 2, 0.55); fx.blood.spray(p.addScaledVector(DIR, 0.3), DIR, Math.ceil(n * 0.6), 4.4, 0.3); }
}
const BARREL = new THREE.Vector3(), PORT = new THREE.Vector3(), SKYWARD = new THREE.Vector3(0, 1, 0);
/** Smoke, fire, brass and tracer for one shot, from the barrel that fired it. */
function shot(w: World, fx: Effects, s: { bodies: Map<number, Body> }, e: World['sfx'][number], mine: boolean) {
  if (!e.at || !e.to) return; const by = mine ? w.hero : w.actors.find((a) => a.act === 'fire' && Math.hypot(a.x - e.at![0], a.z - e.at![2]) < 1.1), body = by && s.bodies.get(by.id);
  const at = body ? body.muzzle(BARREL) : BARREL.set(...e.at), p: [number, number, number] = [at.x, at.y, at.z], d: [number, number, number] = [e.to[0] - p[0], e.to[1] - p[1], e.to[2] - p[2]], l = Math.hypot(...d) || 1; d[0] /= l; d[1] /= l; d[2] /= l;
  fx.gun.flash(at, d, e.auto ? 0.5 : 0.85); fx.flash(p, e.auto ? 30 : 42); fx.trace(p, e.to); fx.burst(p, e.auto ? 1 : 5, '#b9b6b0', e.auto ? 0.16 : 0.4, e.auto ? 0.8 : 1.2, e.auto ? 0.45 : 1.1, 0.6);
  if (e.auto) fx.gun.shell(PORT.copy(at).addScaledVector(DIR.set(...d), -0.72), d);
  if (e.into === 'wall') { fx.burst(e.to, e.auto ? 4 : 7, '#8f7c68', 0.16, 2.6, 0.45, 0.8); fx.spark(e.to, 2); if (e.to[1] < 0.06) fx.gun.hole([e.to[0], 0.03, e.to[2]], SKYWARD, 0.13); sound.strike(e.to, false); } else if (e.into === 'metal') { fx.burst(e.to, 6, '#ffb040', 0.08, 4, 0.2, 0.9, 1); sound.strike(e.to, true); }
}
/** The mark over the crosshair when a bullet lands: white for a hit, red for a head or a kill. */
function hitmark(strong: boolean) { const el = document.getElementById('story-hit'); if (!el) return; el.style.color = strong ? '#ff5a3c' : '#fff'; el.getAnimations().forEach((a) => a.cancel()); el.animate([{ opacity: 1, transform: 'scale(1.3)' }, { opacity: 0, transform: 'scale(0.95)' }], { duration: strong ? 340 : 220, easing: 'ease-out' }); sound.marker(strong); }
function noises(w: World, fx: Effects, s: { shake: number; step: number; bodies: Map<number, Body> }) {
  let mine = false;
  const paid = w.sfx.reduce((n, e) => n + (e.pay ?? 0), 0); if (paid) showFlash(paid, 0, w.sfx.some((e) => e.pay && e.type === 'pickup') ? 'Cowrie cache' : 'Invaders defeated');
  for (const e of w.sfx) switch (e.type) {
    case 'swing': sound.swing(e.at); break; case 'slash': sound.slash(e.kind ?? 'slash', e.at); break; case 'cleave': sound.slash(e.kind ?? 'cleave', e.at); if (!calm()) s.shake = Math.max(s.shake, e.big ? 0.7 : 0.4); break;
    case 'dodge': sound.whoosh(true); sound.dust([w.hero.x, 0.2, w.hero.z]); break; case 'dust': if (e.at) fx.burst(e.at, 7, '#a8623a', 0.45, 1.6, 0.45, 0.5); break;
    case 'spark': if (e.at) { fx.spark(e.at, e.big ? 8 : 5); fx.burst(e.at, e.big ? 6 : 3, '#ffb040', 0.1, 3.2, 0.18, 0.8, 1); } sound.spark(e.at, !!e.big); break;
    case 'windup': sound.whoosh(true, e.at); break;
    case 'wound': if (mine && e.wound && !e.wound.blade) { hitmark(e.wound.head || e.wound.killed); mine = false; } wound(w, fx, s, e); break;
    case 'hit': if (!calm() && (!e.at || Math.hypot(e.at[0] - w.hero.x, e.at[2] - w.hero.z) < 3)) s.shake = Math.max(s.shake, e.big ? 0.85 : 0.5); break;
    case 'shot': sound.gun(!!e.auto, e.at, e.left); if (e.near) sound.whiz(); mine = !!e.at && e.at[0] === w.hero.x && e.at[2] === w.hero.z; shot(w, fx, s, e, mine); if (mine && e.into === 'metal') hitmark(false); if (!calm()) { if (e.big) s.shake = 0.8; else if (mine) s.shake = Math.max(s.shake, 0.34); } break;
    case 'reload': sound.reload(e.auto ? ASSAULT.reload : 2.3); break; case 'hurt': sound.hurt(); if (!calm()) s.shake = 1; break; case 'fall': sound.thud(e.at, 0.5); if (e.at) fx.burst([e.at[0], 0.2, e.at[2]], 6, '#a8623a', 0.6, 1.5, 0.9); break;
    case 'cannon': sound.boom(); if (e.at) { fx.burst([e.at[0], 1.1, e.at[2] - 1.5], 9, '#d8d0c8', 0.9, 2.6, 1.8); fx.flash(e.at, 90); } if (!calm()) s.shake = Math.max(s.shake, 1.1); break;
    case 'boom': sound.boom(); if (e.at) { fx.burst(e.at, 14, '#7a3a20', 1.1, 5, 1.2, 1.5); fx.burst(e.at, 8, '#ff7a20', 0.8, 3, 0.4, 1, 1); fx.flash(e.at, 120); if (!calm()) s.shake = Math.max(s.shake, 3 / (1 + 0.12 * Math.hypot(e.at[0] - w.hero.x, e.at[2] - w.hero.z))); } break;
    case 'horn': sound.horn(); fx.flash([w.hero.x, 1.6, w.hero.z], 60); break; case 'vanish': sound.whoosh(true); fx.burst([w.hero.x, 1, w.hero.z], 12, '#c87a30', 0.8, 2, 0.8); break; case 'pause': sound.horn(); sound.killed(); fx.burst([w.hero.x, 1, w.hero.z], 14, '#5a3ac0', 0.9, 4, 0.9, 0.8, 0.4); fx.flash([w.hero.x, 1.6, w.hero.z], 90); break;
    case 'pickup': sound.marker(false); break; case 'clang': sound.clang(e.at, 0.12); break; case 'done': sound.killed(); break;
  }
  w.sfx = [];
  const v = Math.hypot(w.hero.vx, w.hero.vz); if (!w.talking && v > 0.6 && (s.step += v / 60) > (v > 4.4 ? 2.3 : 1.35)) { s.step = 0; sound.step(undefined, v > 4.4); }
}
/**
 * Drums that are played, not looped. The bell keeps the 12-beat timeline so the pulse is clear, but the drums under it
 * are chosen stroke by stroke: phrases build, answer, break off and rest, and get denser as more enemies close in.
 */
const BELL = [1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 0, 1], STRONG = [1, 0.05, 0.12, 0.3, 0.1, 0.12, 0.75, 0.08, 0.2, 0.5, 0.1, 0.3];
const band = { fill: 0, rest: 0, lean: 0.5, last: 0 };
function score(w: World, s: { beat: number }, dt: number, playing: boolean) {
  const foes = w.talking ? 0 : w.foes().length, hot = foes > 0;
  if (playing && hot && !w.fallen) sound.mood(0.3, 1); else sound.mood(w.chapter.room ? 0.4 : 1, 0);
  if (!playing || sound.themed) return; const before = Math.floor(s.beat); s.beat += dt * (hot ? 7.7 + 0.9 * drift(s.beat * 0.02) + Math.min(foes, 8) * 0.08 : 3.6 + drift(s.beat * 0.05)); const n = Math.floor(s.beat); if (n === before) return;
  const k = n % 12, R = Math.random, touch = 0.75 + R() * 0.4;
  if (k === 0) { band.lean = Math.min(0.95, Math.max(0.15, band.lean + (R() - 0.5) * 0.5)); band.fill = R() < 0.22 ? 3 + Math.floor(R() * 4) : 0; band.rest = !band.fill && R() < 0.15 ? 1 : 0; }
  if (!hot) { if (w.chapter.room) return; const gap = n - band.last; if (gap > 6 && R() < 0.13 + gap * 0.012) { band.last = n; sound.drum(R() < 0.7 ? 'low' : 'high', (0.07 + R() * 0.08) * (w.talking ? 0.6 : 1)); } return; }
  if (BELL[k] && !(band.rest && k > 5) && R() < 0.93) sound.drum('bell', 0.055 * touch); if (band.rest && k > 3) return;
  const push = 0.55 + Math.min(foes, 8) * 0.06; if (R() < STRONG[k] * (0.7 + band.lean * 0.5)) sound.drum('low', 0.36 * touch);
  if (band.fill && k >= 12 - band.fill) sound.drum('high', (0.1 + 0.1 * (k - 11 + band.fill) / band.fill) * touch); else if (R() < (1 - STRONG[k]) * band.lean * push) sound.drum('high', 0.13 * touch);
}

const probe = new THREE.Vector3();
/** A diamond over each goal in view. Out of view it becomes an arrow at the edge of the picture; in a fight, a red one for the nearest enemy. */
function marks(w: World, cam: THREE.Camera, el: HTMLElement) {
  const box = document.getElementById('story-marks'); if (!box) return;
  const g = w.guide, on = useGame.getState().settings.guide, list = g?.foe ? (on ? [{ at: g.at, foe: true }] : []) : w.marks.map((m) => ({ at: m.at, foe: false })), W = el.clientWidth, H = el.clientHeight;
  while (box.children.length < list.length) { const d = document.createElement('div'); d.append(document.createElement('i'), document.createElement('span')); box.append(d); }
  [...box.children].forEach((c, i) => {
    const d = c as HTMLElement, m = list[i]; if (!m) { d.style.display = 'none'; return; }
    probe.set(m.at[0], 2.35, m.at[1]).project(cam); const back = probe.z > 1; let x = probe.x, y = probe.y; if (back) { x = -x; y = -1; }
    const k = Math.max(Math.abs(x) / 0.9, Math.abs(y) / 0.8, back ? 1.01 : 0), edge = k > 1; if (edge) { [x, y] = onEdge(x, y); }
    if (m.foe && !edge) { d.style.display = 'none'; return; }
    d.style.display = 'block'; d.className = `${edge ? 'edge' : ''} ${m.foe ? 'foe' : ''}`; d.style.transform = `translate(${((x + 1) / 2) * W}px, ${((1 - y) / 2) * H}px)`;
    (d.firstChild as HTMLElement).style.transform = edge ? `rotate(${Math.atan2(x * W, y * H)}rad)` : '';
    const n = Math.hypot(m.at[0] - w.hero.x, m.at[1] - w.hero.z), t = n < 3 ? '' : `${Math.round(n)} m`; if (d.lastChild!.textContent !== t) d.lastChild!.textContent = t;
  });
}
/** The arrow and words under the goal: which way to turn, and how far it is. */
function way(w: World, fx: Effects, yaw: number) {
  const g = w.guide, h = w.hero; showWay(document.getElementById('story-way'), yaw, [h.x, h.z], g && fx.ahead(w), g ? Math.hypot(g.at[0] - h.x, g.at[1] - h.z) : 0, !!g?.foe);
}

const EYES = new THREE.Vector3();
function Loader() {
  const gl = useThree((s) => s.gl), quality = useGame((s) => s.settings.quality), [assets, setAssets] = useState<StoryAssets | null>(null);
  useEffect(() => { let on = true; const input = (ctl.input = new StoryInput(gl.domElement)); loadStory(gl, (p) => useStory.getState().set({ loaded: p })).then((a) => { if (on) setAssets(a); }).catch((e) => { console.error(e); useStory.getState().set({ error: 'Some game files failed to load. Reload the page to try again.' }); }); return () => { on = false; sound.around(null); input.dispose(); if (ctl.input === input) ctl.input = null; }; }, [gl]);
  const film = useMemo(() => (grade.effect = new GradeEffect(false)), []), glass = useMemo(() => (lens.effect = new LensEffect()), []);
  if (!assets) return null;
  return <><Stage assets={assets} />{quality === 'low' ? <EffectComposer multisampling={0}><ToneMapping mode={ToneMappingMode.ACES_FILMIC} /><primitive object={film} /><Vignette offset={0.25} darkness={0.4} /></EffectComposer> : <EffectComposer multisampling={0}><Bloom intensity={0.45} luminanceThreshold={1.05} luminanceSmoothing={0.3} mipmapBlur levels={5} /><ToneMapping mode={ToneMappingMode.ACES_FILMIC} /><SMAA /><primitive object={glass} /><primitive object={film} /><Vignette offset={0.25} darkness={0.4} /></EffectComposer>}<Governor range={DPR} /></>;
}
export default function StoryCanvas() { return <Canvas resize={{ offsetSize: true }} shadows={{ type: THREE.PCFShadowMap }} gl={{ antialias: false, stencil: false, powerPreference: 'high-performance' }} camera={{ fov: 50, near: 0.08, far: 900 }} style={{ position: 'fixed', inset: 0 }}><Loader /></Canvas>; }
