import * as THREE from 'three';
import type { Assets, TextureName } from './assets';

/** Shared animated uniforms. `uTime` drives every flame, banner and speck of dust. */
export const globals = { uTime: { value: 0 } };

/** Dust in the air: distance fades to it, and so does the foot of the sky. */
export const FOG = new THREE.Color('#d9cdb9');
export const TORCH = new THREE.Color(1.0, 0.42, 0.13);

export const NOISE = /* glsl */ `
float wkHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float wkNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(wkHash(i), wkHash(i+vec2(1,0)), f.x), mix(wkHash(i+vec2(0,1)), wkHash(i+vec2(1,1)), f.x), f.y); }
float wkFbm(vec2 p){ return wkNoise(p)*0.55 + wkNoise(p*2.7+3.1)*0.3 + wkNoise(p*6.1+7.7)*0.15; }
`;

/**
 * Point lights follow the nearest torches so fighters are lit by them. Baked surfaces already hold that
 * diffuse light, so they keep only the moving specular glint.
 */
const LIGHTS = (() => {
  const chunk = THREE.ShaderChunk.lights_fragment_begin;
  const point = '#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )', spot = '#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )';
  if (!chunk.includes(point) || !chunk.includes(spot)) { console.warn('three.js light chunk changed: baked torch light will be doubled'); return chunk; }
  // Lights that are out cost nothing.
  return chunk.replaceAll('RE_Direct( directLight,', 'if (dot(directLight.color, vec3(1.0)) > 0.001) RE_Direct( directLight,').replace(point, `vec3 wkDiffuse = reflectedLight.directDiffuse;\n${point}`).replace(spot, `reflectedLight.directDiffuse = wkDiffuse;\n${spot}`);
})();

type Shader = THREE.WebGLProgramParametersWithUniforms;

type Kind = 'earth' | 'ground' | 'tin' | 'plain';
/** Adds baked shade and torch light, and what weather does to each kind of surface. */
function bake(mat: THREE.MeshStandardMaterial, kind: Kind = 'plain') {
  mat.onBeforeCompile = (s: Shader) => {
    s.uniforms.uTime = globals.uTime;
    s.uniforms.uTorch = { value: TORCH };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 _bake;\nvarying vec2 vBake;\nvarying vec3 vWk;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvBake = _bake;\nvWk = (modelMatrix * vec4(transformed, 1.0)).xyz;');

    let f = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vBake; varying vec3 vWk; uniform float uTime; uniform vec3 uTorch;
      ${NOISE}
      // A pair of wheel tracks across the yard: how deep, and the bars of the tread.
      vec2 wkTrack(vec2 p, float at, float bend, float turn){ float c = cos(turn), s = sin(turn); p = vec2(c * p.x + s * p.y, -s * p.x + c * p.y); float o = abs(p.x - at - bend * sin(p.y * 0.16 + at)) - 0.82, k = smoothstep(0.2, 0.12, abs(o)); return vec2(k, k * smoothstep(-0.2, 0.5, sin(p.y * 42.0 + abs(o) * 26.0))); }`);

    if (kind === 'ground') {
      f = f.replace('#include <map_fragment>', `
        vec3 wkA = texture2D(map, vMapUv).rgb, wkB = texture2D(map, vMapUv.yx * 0.23 + 0.4).rgb;
        float wkL = dot(wkA, vec3(0.33)) * 5.0, wkBig = dot(wkB, vec3(0.33)) * 5.0, wkF = wkFbm(vWk.xz * 0.21 + 4.0), wkR = max(abs(vWk.x), abs(vWk.z));
        // Red laterite, paler where it is trodden, with grey-brown gravel in drifts and straw-coloured ground by the walls.
        vec3 wkG = mix(vec3(0.37, 0.115, 0.042), vec3(0.52, 0.215, 0.092), smoothstep(0.3, 0.7, wkF));
        float wkGrit = smoothstep(0.57, 0.68, wkFbm(vWk.xz * 0.27 + 31.0)) * smoothstep(0.35, 0.6, wkNoise(vWk.xz * 13.0) * 0.6 + wkNoise(vWk.xz * 29.0) * 0.4);
        float wkDry = smoothstep(0.5, 0.72, wkFbm(vWk.xz * 0.4 + 60.0) + smoothstep(16.0, 22.0, wkR) * 0.3);
        wkG = mix(wkG, vec3(0.43, 0.27, 0.125), wkDry * 0.75); wkG = mix(wkG, vec3(0.13, 0.095, 0.08), wkGrit * 0.8);
        vec2 wkT = max(max(wkTrack(vWk.xz, 1.2, 2.4, 0.0), wkTrack(vWk.xz, -2.5, 1.5, 0.75)), wkTrack(vWk.xz, 4.0, 2.0, -0.6)); wkT *= smoothstep(0.25, 0.5, wkFbm(vWk.xz * 0.5 + 12.0));
        wkG *= (0.55 + 0.45 * clamp(wkL, 0.3, 2.0)) * (0.72 + 0.28 * clamp(wkBig, 0.4, 1.8)) * (1.0 - 0.24 * wkT.x - 0.2 * wkT.y);
        float wkAsh = smoothstep(2.6, 0.8, length(vWk.xz)); wkG = mix(wkG, vec3(0.05, 0.042, 0.038), wkAsh * 0.75);
        diffuseColor.rgb *= wkG;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = 0.93;')
        .replace('#include <normal_fragment_maps>', `
        vec3 wkNn = texture2D(normalMap, vNormalMapUv).xyz * 2.0 - 1.0; wkNn.xy *= normalScale * (1.0 - 0.5 * wkT.x); wkNn.y += (wkT.y - 0.5 * wkT.x) * 0.5;
        normal = normalize(tbn * wkNn);`);
    } else if (kind === 'earth') {
      f = f.replace('#include <map_fragment>', `
        float wkL = dot(texture2D(map, vMapUv).rgb, vec3(0.33)) * 5.0, wkU = vWk.x + vWk.z, wkFlat = smoothstep(0.55, 0.85, abs(normalize(cross(dFdx(vWk), dFdy(vWk))).y));
        float wkBig = wkFbm(vec2(wkU * 0.23, vWk.y * 0.3) + 3.0), wkFine = wkFbm(vec2(wkU, vWk.y) * 2.3);
        vec3 wkG = mix(vec3(0.27, 0.105, 0.045), vec3(0.46, 0.225, 0.105), smoothstep(0.28, 0.72, wkBig)) * (0.6 + 0.4 * clamp(wkL, 0.3, 1.8));
        // Pressed into courses by hand: ribs that fade in and out, worn smooth low down.
        float wkBand = smoothstep(1.9, 3.0, vWk.y + wkBig * 1.4) * smoothstep(0.42, 0.66, wkFbm(vec2(wkU * 0.13, vWk.y * 0.21) + 21.0)) * (0.35 + 0.65 * wkNoise(vec2(wkU * 0.9, vWk.y * 1.3))) * (1.0 - wkFlat);
        float wkRib = vWk.y * 19.0 + wkNoise(vec2(wkU * 0.45, vWk.y * 0.6)) * 7.0; wkG *= 1.0 - wkBand * 0.22 * smoothstep(0.1, -0.9, sin(wkRib));
        // Pale runs where rain has carried clay down from the top, and cracks where it has dried.
        float wkRun = smoothstep(0.56, 0.78, wkNoise(vec2(wkU * 2.1, vWk.y * 0.09 + 5.0)) * 0.65 + wkNoise(vec2(wkU * 6.3, vWk.y * 0.2)) * 0.35) * smoothstep(1.2, 6.5, vWk.y + wkFine * 2.0) * (1.0 - wkFlat);
        wkG = mix(wkG, vec3(0.56, 0.37, 0.215), wkRun * 0.42 * wkNoise(vec2(wkU * 0.31, 2.0)) * 1.6);
        float wkCrack = smoothstep(0.014, 0.0, abs(wkFbm(vec2(wkU, vWk.y) * 0.8 + 9.0) - 0.5)) * smoothstep(0.45, 0.6, wkFbm(vec2(wkU, vWk.y) * 0.35)) * (1.0 - wkFlat); wkG *= 1.0 - 0.55 * wkCrack;
        float wkFoot = smoothstep(1.5, 0.0, vWk.y + wkFine * 0.9); wkG = mix(wkG, vec3(0.3, 0.1, 0.04) * (0.6 + 0.4 * wkL), wkFoot * 0.6);
        diffuseColor.rgb *= mix(wkG, vec3(0.5, 0.3, 0.155) * (0.7 + 0.3 * wkL), wkFlat * 0.6);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(normal + (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz * (cos(wkRib) * 0.36 * wkBand));`);
    } else if (kind === 'tin') {
      // Corrugated sheets: waves across the slope, an overlap every few metres, rust from the edges.
      f = f.replace('#include <map_fragment>', `
        float wkWave = vMapUv.x * 62.0, wkSheet = fract(vMapUv.x * 0.9), wkRust = smoothstep(0.5, 0.75, wkFbm(vMapUv * vec2(2.1, 5.0) + 7.0)); vec3 wkG = mix(vec3(0.47, 0.42, 0.355), vec3(0.62, 0.55, 0.46), wkFbm(vMapUv * 3.0));
        wkG = mix(wkG, vec3(0.25, 0.1, 0.05), wkRust * 0.5) * (0.82 + 0.18 * sin(wkWave)); wkG *= 1.0 - 0.4 * smoothstep(0.03, 0.0, wkSheet); diffuseColor.rgb *= wkG;`)
        .replace('#include <normal_fragment_maps>', 'normal = normalize(tbn * vec3(-cos(wkWave) * 0.55, 0.0, 1.0));');
    }
    f = f.replace('#include <lights_fragment_begin>', LIGHTS).replace('#include <aomap_fragment>', `#include <aomap_fragment>
      float wkAo = mix(0.22, 1.0, vBake.x * vBake.x); // red ground throws light back into every corner
      reflectedLight.indirectDiffuse *= wkAo;
      reflectedLight.indirectSpecular *= mix(wkAo, 1.0, 0.15);
      float wkFl = 0.88 + 0.08 * sin(uTime * 9.0 + floor(vWk.x * 0.09) * 5.0) + 0.06 * sin(uTime * 23.0 + floor(vWk.z * 0.09) * 9.0);
      reflectedLight.indirectDiffuse += uTorch * vBake.y * 1.6 * wkFl * diffuseColor.rgb * RECIPROCAL_PI;`);
    s.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => `bake-${kind}`;
  return mat;
}

function pbr(tex: Assets['tex'], name: string, tile: number, props: THREE.MeshStandardMaterialParameters = {}) {
  const get = (k: string) => {
    const t = tex[`${name}_${k}` as TextureName]?.clone();
    t?.repeat.set(1 / tile, 1 / tile);
    return t ?? null;
  };
  const arm = get('arm');
  return new THREE.MeshStandardMaterial({ map: get('diff'), normalMap: get('nor'), roughnessMap: arm, metalnessMap: arm, roughness: 1, metalness: 1, ...props });
}

export function worldMaterials(tex: Assets['tex']): Record<string, THREE.Material> {
  const dielectric = { metalness: 0, metalnessMap: null };
  return {
    wall: bake(pbr(tex, 'mud', 2.9, { ...dielectric, roughnessMap: null, roughness: 0.95, normalScale: new THREE.Vector2(0.8, 0.8) }), 'earth'),
    trim: bake(pbr(tex, 'mud', 2.1, { ...dielectric, roughnessMap: null, roughness: 0.95, color: '#d8cfc8' }), 'earth'),
    wood: bake(pbr(tex, 'wood', 1.9, { ...dielectric, color: '#e6c9a0' })),
    roof: bake(pbr(tex, 'roof', 2.2, { roughnessMap: null, metalnessMap: null, metalness: 0.25, roughness: 0.6 }), 'tin'),
    ground: bake(pbr(tex, 'mud', 2.6, { ...dielectric, normalScale: new THREE.Vector2(1.1, 1.1) }), 'ground'),
    iron: bake(pbr(tex, 'steel', 0.6, { color: '#3b3a3a', roughness: 1.5 })),
    dark: new THREE.MeshBasicMaterial({ color: '#0b0604' }),
    glow: new THREE.MeshBasicMaterial({ color: '#1a0e08' }), // by day a window is only a dark room,
  };
}

/** A set baked in Blender: colour, normal, and occlusion/roughness/metalness in one map. */
export function bakedMaterial(tex: Assets['tex'], diff: TextureName, set: 'forged' | 'rifle' | 'kit', props: THREE.MeshStandardMaterialParameters = {}) {
  const arm = tex[`${set}_arm`];
  return new THREE.MeshStandardMaterial({ map: tex[diff], normalMap: tex[`${set}_nor`], aoMap: arm, roughnessMap: arm, metalnessMap: arm, roughness: 1, metalness: 1, ...props });
}

/**
 * Lifts a fighter off the earth walls: a little light of their own, and a coloured edge that grows with distance. It is part
 * of the surface, so it never shows through a wall.
 */
export function outlined<T extends THREE.MeshStandardMaterial>(src: T, foe: boolean): T {
  const m = src.clone() as T, before = src.onBeforeCompile, key = src.customProgramCacheKey();
  m.onBeforeCompile = (s: Shader, r) => {
    before.call(src, s, r);
    s.uniforms.uRim = { value: foe ? new THREE.Color(1.0, 0.2, 0.09) : new THREE.Color(0.16, 0.42, 1.0) };
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRim;').replace('#include <opaque_fragment>', `
      float wkFar = smoothstep(3.0, 20.0, length(vViewPosition)), wkRim = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.4);
      outgoingLight += diffuseColor.rgb * (0.14 + 0.5 * wkFar) + uRim * (wkRim * (0.25 + 0.4 * wkFar) + 0.025 * wkFar);
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `outlined|${key}`;
  return m;
}

/** Lets a surface thin out in a fine dot pattern. Unlike blending, it needs no sorting and never shows the inside of the body. */
export function fading<T extends THREE.MeshStandardMaterial>(src: T, solid: { value: number }): T {
  const m = src.clone() as T, before = src.onBeforeCompile, key = src.customProgramCacheKey();
  m.onBeforeCompile = (s: Shader, r) => {
    before.call(src, s, r);
    s.uniforms.uSolid = solid;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSolid;').replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      if (uSolid < 0.995 && fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) > uSolid) discard;`);
  };
  m.customProgramCacheKey = () => `fading|${key}`;
  return m;
}
