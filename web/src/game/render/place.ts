import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import type { MapId } from '../sim/level';
import { CASTLE, CASTLE_PLACES } from '../world/castle';
import { TOWN, TOWN_PLACES } from '../world/town';
import type { Assets } from './assets';
import { FOG, NOISE } from './materials';
import { flames, outside, sky } from './world';

/**
 * The two maps for matches against bots, drawn from the same lists that the rules use (world/layout.ts). Their models are bought and
 * cannot be shared (scripts/models/places.mjs), so they load only when a player picks the map.
 */
export type PlaceId = Exclude<MapId, 'outpost'>;
export interface World { root: THREE.Group; update(t: number): void }
const PLACES = {
  town: { list: TOWN_PLACES, level: TOWN, ground: 'mud', land: '#b98a5a', hills: ['#b7ab93', '#c2b8a6'] },
  castle: { list: CASTLE_PLACES, level: CASTLE, ground: 'cobble', land: '#7f8a52', hills: ['#93a088', '#aab4a6'] },
} as const;

type Shader = THREE.WebGLProgramParametersWithUniforms;
/** Colours come with the models, and the fourth part of each says what the thing is made of. Grain, joints, rust and grime are added here. */
function weathered(stone: THREE.Texture, wood: THREE.Texture) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, envMapIntensity: 0.5 });
  mat.onBeforeCompile = (s: Shader) => {
    s.uniforms.uStone = { value: stone }; s.uniforms.uWood = { value: wood };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWk; varying vec3 vWn;')
      .replace('#include <fog_vertex>', `#include <fog_vertex>
        vWk = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz; vWn = mat3(modelMatrix) * mat3(instanceMatrix) * normal;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWk; varying vec3 vWn; uniform sampler2D uStone, uWood; ${NOISE}
      float wkLift = 0.0, wkRough = 0.9, wkIron = 0.0;`)
      .replace('#include <color_fragment>', `
        int wkKind = int(floor(vColor.a * 255.0 / 32.0)); vec3 wkC = vColor.rgb, wkA = abs(vWn), wkDx = dFdx(vWk), wkDy = dFdy(vWk);
        // The picture lies on whichever side the face looks to. Its slopes come from the place, so there is no seam where that changes.
        bool wkTop = wkA.y > max(wkA.x, wkA.z), wkSide = wkA.x > wkA.z;
        vec2 wkUv = wkTop ? vWk.xz : wkSide ? vWk.zy : vWk.xy, wkUx = wkTop ? wkDx.xz : wkSide ? wkDx.zy : wkDx.xy, wkUy = wkTop ? wkDy.xz : wkSide ? wkDy.zy : wkDy.xy;
        float wkBig = wkFbm(wkUv * 0.45 + 5.0), wkFine = wkFbm(wkUv * 3.1), wkLow = wkTop ? 0.0 : smoothstep(1.1, 0.0, vWk.y + wkFine * 0.7);
        if (wkKind == 1) {
          vec3 t = textureGrad(uStone, wkUv / 2.6, wkUx / 2.6, wkUy / 2.6).rgb; float l = dot(t, vec3(0.33));
          wkC = mix(wkC * (0.25 + 4.6 * l), wkC * t * 5.6, 0.55) * (0.8 + 0.4 * wkBig); wkC = mix(wkC, vec3(dot(wkC, vec3(0.36))) * vec3(0.98, 1.0, 1.03), 0.45); wkC = mix(wkC, vec3(0.13, 0.14, 0.055), wkLow * 0.45); wkLift = l * 0.09; wkRough = 0.95;
        } else if (wkKind == 2) {
          vec2 k = wkTop ? wkUv.yx : wkUv; float l = dot(textureGrad(uWood, k / 1.3, wkUx / 1.3, wkUy / 1.3).rgb, vec3(0.33)); wkC *= 0.45 + 4.2 * min(l, 0.25); wkLift = l * 0.03; wkRough = 0.85;
        } else if (wkKind == 3) {
          // Limewash gone patchy, streaks from the roof and red dust splashed up the foot.
          float run = wkTop ? 0.0 : smoothstep(0.5, 0.8, wkNoise(vec2(wkUv.x * 2.4, wkUv.y * 0.18))) * smoothstep(0.6, 2.9, vWk.y); float bare = smoothstep(0.62, 0.7, wkFbm(wkUv * 0.9 + 17.0));
          wkC *= 0.8 + 0.3 * wkBig + 0.1 * wkFine; wkC = mix(wkC, vec3(0.36, 0.31, 0.25), bare * 0.55); wkC *= 1.0 - 0.3 * run; wkC = mix(wkC, vec3(0.3, 0.14, 0.07), wkLow * 0.6); wkLift = wkFine * 0.008 - bare * 0.012; wkRough = 0.95;
        } else if (wkKind == 4) {
          float rust = smoothstep(0.5, 0.66, wkBig * 0.6 + wkFine * 0.5); wkC = mix(wkC * (0.85 + 0.25 * wkFine), vec3(0.22, 0.085, 0.035), rust * 0.65); wkRough = mix(0.5, 0.9, rust); wkIron = 0.35 * (1.0 - rust);
        } else if (wkKind == 5) { wkC *= 0.8 + 0.4 * wkFine; wkRough = 0.55; wkIron = 0.55; }
        else if (wkKind == 6) {
          vec2 k = vec2(wkUv.x * 2.6, vWk.y * 2.4); k.x += step(1.0, mod(floor(k.y), 2.0)) * 0.5; float gap = min(smoothstep(0.0, 0.12, fract(k.y)), smoothstep(0.0, 0.06, min(fract(k.x), 1.0 - fract(k.x))));
          wkC *= (0.65 + 0.7 * wkHash(floor(k))) * (0.45 + 0.55 * gap); wkRough = 0.6; wkLift = fract(k.y) * -0.02;
        } else if (wkKind == 7) {
          // Hollow clay bricks laid in mortar.
          vec2 k = wkUv / vec2(0.3, 0.2); k.x += step(1.0, mod(floor(k.y), 2.0)) * 0.5; vec2 f = fract(k); float joint = wkTop ? 0.0 : 1.0 - smoothstep(0.0, 0.05, min(f.x, 1.0 - f.x)) * smoothstep(0.0, 0.08, min(f.y, 1.0 - f.y));
          wkC *= 0.65 + 0.6 * wkHash(floor(k)) * (0.6 + 0.4 * wkFine); wkC = mix(wkC, vec3(0.3, 0.26, 0.21), joint * 0.85); wkC = mix(wkC, vec3(0.3, 0.14, 0.07), wkLow * 0.5); wkLift = -joint * 0.012; wkRough = 0.95;
        } else { wkC *= 0.86 + 0.22 * wkFine; }
        diffuseColor.rgb *= wkC * wkC * 0.55 + wkC * 0.32; // the sun here is strong: deeper colours keep their hue`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = wkRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = wkIron;')
      .replace('#include <normal_fragment_maps>', `
        { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1), near = smoothstep(26.0, 6.0, length(vViewPosition));
          normal = normalize(abs(det) * normal - sign(det) * (dFdx(wkLift) * r1 + dFdy(wkLift) * r2) * near); }`);
  };
  return mat;
}

/** Trodden earth or cobbles, with a little of the one lying over the other. */
function floor(kind: 'mud' | 'cobble', map: THREE.Texture, normalMap: THREE.Texture) {
  const mat = new THREE.MeshStandardMaterial({ map, normalMap, roughness: 0.95, metalness: 0, normalScale: new THREE.Vector2(1, 1), envMapIntensity: 0.5 });
  mat.onBeforeCompile = (s: Shader) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWk;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvWk = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWk; ${NOISE}`).replace('#include <map_fragment>', `
      vec3 wkT = texture2D(map, vMapUv).rgb; float wkL = dot(wkT, vec3(0.33)) * 5.0, wkF = wkFbm(vWk.xz * 0.21 + 4.0), wkD = wkFbm(vWk.xz * 0.5 + 40.0), wkEdge = smoothstep(24.0, 29.5, max(abs(vWk.x), abs(vWk.z)));
      ${kind === 'mud' ? `vec3 wkG = mix(vec3(0.36, 0.14, 0.06), vec3(0.52, 0.27, 0.13), smoothstep(0.3, 0.7, wkF)); wkG = mix(wkG, vec3(0.4, 0.3, 0.19), smoothstep(0.52, 0.68, wkD) * 0.7); wkG *= 0.5 + 0.5 * clamp(wkL, 0.3, 1.9);
      wkG *= 1.0 - 0.3 * smoothstep(0.62, 0.78, wkNoise(vWk.xz * 11.0)) * smoothstep(0.45, 0.6, wkF);`
    : `vec3 wkG = wkT * (0.5 + 0.4 * wkF); wkG = mix(wkG, vec3(0.2, 0.135, 0.075) * (0.5 + 0.5 * wkL), smoothstep(0.5, 0.66, wkD + wkEdge * 0.18) * 0.8);
      wkG = mix(wkG, vec3(0.42, 0.31, 0.13) * (0.4 + 0.6 * wkL), smoothstep(0.6, 0.7, wkFbm(vWk.xz * 0.33 + 71.0)) * smoothstep(0.45, 0.7, wkNoise(vWk.xz * vec2(9.0, 23.0))) * 0.7);`}
      wkG = mix(wkG, vec3(0.045, 0.04, 0.036), smoothstep(2.4, 0.8, length(vWk.xz)) * 0.75); diffuseColor.rgb *= wkG * 0.8;`);
  };
  mat.customProgramCacheKey = () => `floor-${kind}`;
  const g = new THREE.CircleGeometry(75, 64).rotateX(-Math.PI / 2), uv = g.attributes.uv, p = g.attributes.position, tile = kind === 'mud' ? 2.8 : 2.4; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / tile, p.getZ(i) / tile);
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.renderOrder = 0.5; return m;
}

const done = new Map<PlaceId, Promise<World>>();
/** Fetches a map's models once and builds it. A failed load may be tried again. */
export function loadPlace(id: PlaceId, assets: Assets, gl: THREE.WebGLRenderer): Promise<World> {
  if (!done.has(id)) done.set(id, build(id, assets, gl).catch((e) => { done.delete(id); throw e; }));
  return done.get(id)!;
}

async function build(id: PlaceId, assets: Assets, gl: THREE.WebGLRenderer): Promise<World> {
  const base = process.env.NEXT_PUBLIC_BASE_PATH ?? '', { list, level, ground, land, hills } = PLACES[id];
  const draco = new DRACOLoader().setDecoderPath(`${base}/decoders/`).setWorkerLimit(1), ktx2 = new KTX2Loader().setTranscoderPath(`${base}/decoders/`).setWorkerLimit(2).detectSupport(gl);
  const picture = async (n: string) => { const t = await ktx2.loadAsync(`${base}/assets/tex/${n}.ktx2`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
  try {
    const [model, stone, diff, nor] = await Promise.all([new GLTFLoader().setDRACOLoader(draco).loadAsync(`${base}/assets/models/place_${id}.glb`), picture('wall_diff'), ground === 'mud' ? assets.tex.mud_diff : picture('cobble_diff'), ground === 'mud' ? assets.tex.mud_nor : picture('cobble_nor')]);
    const root = new THREE.Group(), mat = weathered(stone, assets.tex.wood_diff), shapes = new Map<string, THREE.BufferGeometry>(); model.scene.updateMatrixWorld(true);
    model.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.applyMatrix4(m.matrixWorld); shapes.set(m.name, m.geometry); } });
    const by = new Map<string, typeof list>(), at = new THREE.Matrix4();
    // Filled wire baskets come in two makes.
    for (const [i, p] of list.entries()) { const kind = p.kind === 'hesco' ? (i % 2 ? 'barrier_004' : 'barrier_015') : p.kind; by.set(kind, [...(by.get(kind) ?? []), p]); }
    for (const [kind, spots] of by) {
      if (kind === 'firepit') { assets.models.firepit.updateMatrixWorld(true); assets.models.firepit.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) for (const p of spots) { const fire = new THREE.Mesh(m.geometry, m.material); fire.applyMatrix4(at.makeTranslation(p.x, p.y, p.z).multiply(m.matrixWorld)); fire.castShadow = fire.receiveShadow = true; root.add(fire); } }); continue; }
      const shape = shapes.get(kind); if (!shape) { console.warn(`place_${id}.glb has no ${kind}: build it again`); continue; }
      const m = new THREE.InstancedMesh(shape, mat, spots.length); spots.forEach((p, i) => m.setMatrixAt(i, at.makeRotationY(p.turn * Math.PI / 2).setPosition(p.x, p.y, p.z)));
      m.castShadow = !kind.startsWith('far_'); m.receiveShadow = true; root.add(m);
    }
    root.add(floor(ground, diff, nor), outside(land, hills, 74), sky(assets.sky), flames(level.torches));
    root.traverse((o) => { if (o !== root) { o.updateMatrix(); o.matrixAutoUpdate = false; } });
    return { root, update() {} };
  } finally { draco.dispose(); ktx2.dispose(); }
}
