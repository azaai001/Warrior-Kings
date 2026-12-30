import * as THREE from 'three';
import { FLAG, FLAG_SHAPE } from '@/lib/flag';
import level from '../world/level.json';
import type { Assets, ModelName } from './assets';
import { FOG, TORCH, globals, worldMaterials } from './materials';

/** Static scenery. Everything here is merged or instanced, so the castle costs a few dozen draw calls. */
export function buildWorld(assets: Assets): THREE.Group {
  const root = new THREE.Group(), mats = worldMaterials(assets.tex);
  assets.models.castle.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const name = (o.material as THREE.Material).name, m = new THREE.Mesh(o.geometry, mats[name]);
    m.castShadow = !['ground', 'glow', 'dark'].includes(name);
    m.receiveShadow = true;
    m.applyMatrix4(o.matrixWorld);
    root.add(m);
  });
  props(assets, root);
  root.add(outside(), sky(assets.sky), flames(), ...banners());
  root.traverse((o) => { o.updateMatrix(); o.matrixAutoUpdate = false; });
  return root;
}

function props(assets: Assets, root: THREE.Group) {
  const by = new Map<ModelName, (typeof level.props)[number][]>();
  for (const p of level.props) by.set(p.model as ModelName, [...(by.get(p.model as ModelName) ?? []), p]);
  const at = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (const [name, list] of by) {
    const src = assets.models[name];
    src.updateMatrixWorld(true);
    src.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const mat = (o.material as THREE.MeshStandardMaterial).clone();
      mat.color.multiplyScalar(name === 'rock' ? 1.3 : name === 'statue' ? 0.5 : 0.75);
      mat.envMapIntensity = 0.7;
      const m = new THREE.InstancedMesh(o.geometry, mat, list.length);
      list.forEach((p, i) => {
        at.compose(new THREE.Vector3(...(p.p as [number, number, number])), q.setFromAxisAngle(up, p.r), new THREE.Vector3(p.s, p.s, p.s));
        m.setMatrixAt(i, at.multiply(o.matrixWorld));
      });
      m.castShadow = m.receiveShadow = true;
      root.add(m);
    });
  }
}

/** Snowfield, tree line and mountains beyond the walls: silhouettes, deep in fog. */
function outside() {
  const g = new THREE.Group();
  const field = new THREE.Mesh(new THREE.RingGeometry(25, 340, 48, 1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#8b939e', roughness: 1 }));
  field.position.y = -0.15;
  g.add(field);
  const tree = new THREE.ConeGeometry(1, 1, 7, 5), p = tree.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) + 0.5, k = 0.72 + 0.45 * ((y * 5) % 1) + 0.2 * Math.sin(i * 12.9); if (y > 0.02 && y < 0.98) { p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } }
  tree.translate(0, 0.5, 0); tree.computeVertexNormals();
  const n = 260, trees = new THREE.InstancedMesh(tree, new THREE.MeshStandardMaterial({ color: '#232c2b', roughness: 1 }), n), m = new THREE.Matrix4(), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996, r = 40 + ((i * 37) % 90), h = 9 + ((i * 53) % 90) / 10;
    trees.setMatrixAt(i, m.compose(new THREE.Vector3(Math.cos(a) * r, -0.5, Math.sin(a) * r), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), i), new THREE.Vector3(h * 0.24, h, h * 0.24)));
    trees.setColorAt(i, c.setScalar(0.7 + ((i * 29) % 10) / 16));
  }
  g.add(trees);
  for (const [r, h, col, seed] of [[240, 58, '#69727e', 1], [320, 98, '#7d8792', 5]] as const) {
    const seg = 160, pos: number[] = [], idx: number[] = [];
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2, y = h * (0.42 + 0.26 * Math.sin(a * 5 + seed) + 0.17 * Math.sin(a * 13 + seed * 3) + 0.09 * Math.abs(Math.sin(a * 37 + seed)));
      pos.push(Math.cos(a) * r, -6, Math.sin(a) * r, Math.cos(a) * r, Math.max(10, y), Math.sin(a) * r);
      if (i < seg) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx);
    g.add(new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: { a: { value: new THREE.Color(col) }, b: { value: FOG } }, side: THREE.DoubleSide,
      vertexShader: 'varying float h; void main(){ h = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 a, b; varying float h; void main(){ gl_FragColor = vec4(mix(b, a, smoothstep(4.0, 60.0, h) * 0.8), 1.0); }',
    })));
  }
  return g;
}

function sky(map: THREE.Texture) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(420, 40, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { map: { value: map }, fog: { value: FOG }, uTime: globals.uTime },
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D map; uniform vec3 fog; uniform float uTime; varying vec3 d;
      void main(){ vec3 n = normalize(d); vec2 uv = vec2(atan(n.z, n.x) * 0.1591549 + uTime * 0.0004, asin(n.y) * 0.3183099 + 0.5);
        // Explicit gradients would be needed at the seam; the clouds are soft enough for a fixed level.
        vec3 c = textureLod(map, uv, 0.0).rgb; c = pow(c, vec3(1.25)) * vec3(0.92, 0.97, 1.08) * 1.15;
        gl_FragColor = vec4(mix(fog, c, smoothstep(0.0, 0.32, n.y)), 1.0); }`,
  }));
  m.renderOrder = 1; m.frustumCulled = false; // last of the solid things, so hidden sky is skipped
  return m;
}

function flames() {
  const g = new THREE.InstancedBufferGeometry(), base = new THREE.PlaneGeometry(1, 1.6);
  g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv);
  g.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(level.torches.flatMap((t) => [...t.p, 0.36 + t.power * 0.2])), 4));
  g.instanceCount = level.torches.length;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: globals.uTime },
    vertexShader: `attribute vec4 at; varying vec2 v; varying float s;
      void main(){ v = uv; s = at.x * 3.1 + at.z; vec4 p = viewMatrix * vec4(at.xyz + vec3(0.0, at.w * 0.4, 0.0), 1.0);
        vec3 up = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz; p.xyz += vec3(1.0, 0.0, 0.0) * position.x * at.w + up * position.y * at.w; gl_Position = projectionMatrix * p; }`,
    fragmentShader: `uniform float uTime; varying vec2 v; varying float s;
      float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main(){ vec2 p = v; float t = uTime * 2.1 + s; float w = n(vec2(p.x * 3.0 + s, p.y * 2.4 - t)) * 0.65 + n(vec2(p.x * 7.0, p.y * 5.0 - t * 1.9)) * 0.35;
        p.x += (w - 0.5) * 0.55 * p.y; float body = 1.0 - abs(p.x - 0.5) * (2.7 + p.y * 3.4); float f = clamp(body - p.y * 0.75 + w * 0.55 - 0.12, 0.0, 1.0) * smoothstep(0.0, 0.12, v.y);
        vec3 c = mix(vec3(0.75, 0.09, 0.01), vec3(1.0, 0.5, 0.1), smoothstep(0.1, 0.45, f)); c = mix(c, vec3(1.0, 0.86, 0.5), smoothstep(0.45, 0.85, f));
        gl_FragColor = vec4(c * f * 4.2, f); }`,
  }));
  m.frustumCulled = false;
  return m;
}

/** `picture` is laid across the middle of the cloth once it has loaded. */
function emblem(field: string, ink: string, draw: (c: CanvasRenderingContext2D) => void, picture?: string) {
  const el = document.createElement('canvas'); el.width = 256; el.height = 768;
  const c = el.getContext('2d')!;
  c.fillStyle = field; c.fillRect(0, 0, 256, 768);
  c.strokeStyle = ink; c.lineWidth = 10; c.strokeRect(16, -20, 224, 768);
  c.fillStyle = ink; c.lineWidth = 12; c.lineJoin = 'round'; draw(c);
  for (let i = 0; i < 1500; i++) { c.fillStyle = `rgba(8,7,6,${Math.random() * 0.13})`; c.fillRect(Math.random() * 256, Math.random() * 768, 1 + Math.random() * 14, 1 + Math.random() * 50); }
  c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000'; // torn hem
  for (let x = 0; x < 256; x += 9) c.fillRect(x, 768 - 8 - Math.abs(Math.sin(x * 0.7) * 44) - Math.random() * 30, 9, 100);
  const t = new THREE.CanvasTexture(el); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (picture) { const img = new Image(); img.onload = () => { c.globalCompositeOperation = 'source-atop'; c.save(); c.translate(128, 340); c.rotate(Math.PI / 2); const w = 610; c.globalAlpha = 0.94; c.drawImage(img, -w / 2, -w / FLAG_SHAPE / 2, w, w / FLAG_SHAPE); c.restore(); t.needsUpdate = true; }; img.src = picture; }
  return t;
}

function banners() {
  // The garrison's Union Flag hangs from the keep. Benin's own flies over the gate its warriors took.
  const union = emblem('#16264f', '#16264f', (c) => {
    c.save(); c.beginPath(); c.rect(0, 0, 256, 768); c.clip(); const line = (colour: string, w: number, ...p: number[][]) => { c.strokeStyle = colour; c.lineWidth = w; for (const [a, b, d, e] of p) { c.beginPath(); c.moveTo(a, b); c.lineTo(d, e); c.stroke(); } };
    line('#d9d4c8', 62, [0, 0, 256, 768], [256, 0, 0, 768]); line('#98201c', 20, [0, 0, 256, 768], [256, 0, 0, 768]);
    line('#d9d4c8', 92, [128, 0, 128, 768], [0, 384, 256, 384]); line('#98201c', 54, [128, 0, 128, 768], [0, 384, 256, 384]); c.restore();
  });
  const benin = emblem('#a3161a', '#d8cfc0', () => {}, FLAG);
  return ([[union, [[-7.4, 14.2, -15.95, 0], [7.4, 14.2, -15.95, 0], [-3.4, 14.8, -15.95, 0], [3.4, 14.8, -15.95, 0]]], [benin, [[-7.3, 11, 20.62, Math.PI], [7.3, 11, 20.62, Math.PI]]]] as const).map(([map, at]) => {
    const g = new THREE.PlaneGeometry(1.5, 4.5, 8, 20); g.translate(0, -2.25, 0.12);
    const mat = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.95, alphaTest: 0.5 });
    mat.onBeforeCompile = (s) => {
      s.uniforms.uTime = globals.uTime;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>
        float wkPh = uTime * 1.7 + instanceMatrix[3][0] * 1.3; float wkK = -position.y / 4.5;
        transformed.z += wkK * (0.16 * sin(wkPh - position.y * 1.6 + position.x) + 0.1 + 0.05 * sin(wkPh * 2.3 + position.x * 5.0)); transformed.x += wkK * 0.05 * sin(wkPh * 0.8);`);
    };
    const m = new THREE.InstancedMesh(g, mat, at.length), M = new THREE.Matrix4();
    at.forEach(([x, y, z, r], i) => m.setMatrixAt(i, M.makeRotationY(r).setPosition(x, y, z)));
    m.receiveShadow = true;
    return m;
  });
}

/** Snowflakes in a box that wraps around the camera, animated entirely on the GPU. */
export function snowfall(count: number) {
  const g = new THREE.BufferGeometry(), a = new Float32Array(count * 3);
  for (let i = 0; i < a.length; i++) a[i] = Math.random();
  g.setAttribute('position', new THREE.BufferAttribute(a, 3));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uTime: globals.uTime, uScale: { value: 500 } },
    vertexShader: `uniform float uTime, uScale; varying float a;
      void main(){ vec3 box = vec3(26.0, 15.0, 26.0); vec3 p = position * box; float s = fract(position.x * 91.7);
        p += vec3(uTime * 1.1 + sin(uTime * 0.7 + s * 40.0) * 0.6, -uTime * (0.9 + s * 0.8), uTime * 0.35 + cos(uTime * 0.6 + s * 30.0) * 0.5);
        p = mod(p - cameraPosition, box) - box * 0.5 + cameraPosition; vec4 v = viewMatrix * vec4(p, 1.0); float d = -v.z;
        a = smoothstep(0.7, 2.2, d) * smoothstep(13.0, 7.0, d) * (0.3 + s * 0.5); gl_Position = projectionMatrix * v; gl_PointSize = clamp(uScale * (0.011 + s * 0.013) / max(d, 0.1), 1.0, 11.0); }`,
    fragmentShader: 'varying float a; void main(){ float r = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(0.78, 0.83, 0.9), a * smoothstep(0.5, 0.1, r)); }',
  }));
  m.frustumCulled = false;
  return m;
}

export function skyLight(shadowSize: number) {
  const sun = new THREE.DirectionalLight('#cbd8ee', 2.3);
  sun.castShadow = shadowSize > 0;
  sun.shadow.mapSize.set(shadowSize || 1, shadowSize || 1);
  const c = sun.shadow.camera; c.left = c.bottom = -19; c.right = c.top = 19; c.near = 5; c.far = 95;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.035;
  return sun;
}
/** Follow the viewer in whole shadow texels, so shadow edges do not crawl. */
export function aimSun(sun: THREE.DirectionalLight, x: number, z: number) {
  const step = 38 / sun.shadow.mapSize.x * 8, sx = Math.round(x / step) * step, sz = Math.round(z / step) * step;
  sun.target.position.set(sx, 0, sz); sun.position.set(sx + 27, 38, sz + 17);
  sun.target.updateMatrixWorld();
}

/** Two real lights ride the nearest torches, so moving things catch the fire too. */
export class TorchLights {
  readonly lights = [0, 1].map(() => new THREE.PointLight(TORCH, 0, 11, 1.8));
  update(x: number, z: number, t: number) {
    const near = level.torches.map((q) => ({ q, d: Math.hypot(q.p[0] - x, q.p[2] - z) })).sort((a, b) => a.d - b.d);
    this.lights.forEach((l, i) => {
      const { q, d } = near[i];
      l.position.set(q.p[0], q.p[1] + 0.35, q.p[2]);
      // Fade with distance so hand-over between torches is invisible.
      l.intensity = q.power * 13 * THREE.MathUtils.smoothstep(15 - d, 0, 6) * (0.88 + 0.1 * Math.sin(t * 11 + i * 4) + 0.07 * Math.sin(t * 27 + i));
    });
  }
}
