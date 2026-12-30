import * as THREE from 'three';
import type { Assets, TextureName } from './assets';

/** Shared animated uniforms. `uTime` drives every flame, banner and snowflake. */
export const globals = { uTime: { value: 0 } };

export const FOG = new THREE.Color('#79828d');
export const TORCH = new THREE.Color(1.0, 0.42, 0.13);

const NOISE = /* glsl */ `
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

/** Adds baked AO + torch light, and lets snow settle on open upward-facing surfaces. */
function bake(mat: THREE.MeshStandardMaterial, { snow = 0, ground }: { snow?: number; ground?: Assets['tex'] } = {}) {
  mat.onBeforeCompile = (s: Shader) => {
    s.uniforms.uTime = globals.uTime;
    s.uniforms.uTorch = { value: TORCH };
    if (ground) {
      s.uniforms.mudMap = { value: ground.mud_diff };
      s.uniforms.mudNor = { value: ground.mud_nor };
      s.uniforms.mudArm = { value: ground.mud_arm };
    }
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 _bake;\nvarying vec2 vBake;\nvarying vec3 vWk;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvBake = _bake;\nvWk = (modelMatrix * vec4(transformed, 1.0)).xyz;');

    let f = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vBake; varying vec3 vWk; uniform float uTime; uniform vec3 uTorch;
      ${ground ? 'uniform sampler2D mudMap, mudNor, mudArm;' : ''}
      ${NOISE}`);

    if (ground) {
      f = f.replace('#include <map_fragment>', `
        float wkN = wkFbm(vWk.xz * 0.16 + 4.0);
        float wkR = length(vWk.xz);
        // Paving survives near the keep steps and the hearth; traffic has churned the rest to mud.
        float wkPaved = smoothstep(9.0, 3.0, wkR) + smoothstep(-7.0, -13.0, vWk.z) * smoothstep(9.0, 5.0, abs(vWk.x)) + smoothstep(3.4, 1.6, abs(vWk.x + sin(vWk.z * 0.4))) * 0.75;
        vec3 wkC = texture2D(map, vMapUv).rgb, wkM = texture2D(mudMap, vWk.xz * 0.31).rgb;
        float wkH = dot(wkC, vec3(0.33));
        float wkMud = smoothstep(0.35, 0.65, wkN + 0.42 - wkPaved * 0.55 - wkH * 0.45);
        float wkLow = smoothstep(0.5, 0.66, wkFbm(vWk.xz * 0.33 + 19.0)) * wkMud;
        float wkEdge = smoothstep(17.0, 23.0, max(abs(vWk.x), abs(vWk.z)));
        float wkSnow = smoothstep(0.50, 0.68, wkFbm(vWk.xz * 0.45 + 40.0) + wkEdge * 0.3 - (1.0 - vBake.x) * 0.45 - vBake.y * 0.5 - (1.0 - smoothstep(2.0, 6.5, wkR)) * 0.4);
        wkSnow *= 0.55 + 0.45 * smoothstep(0.25, 0.6, wkNoise(vWk.xz * 9.0));
        float wkWet = smoothstep(0.35, 0.9, wkLow) * (1.0 - wkSnow);
        vec3 wkG = mix(wkC * vec3(0.62, 0.63, 0.66), wkM * vec3(0.62, 0.56, 0.52), wkMud);
        wkG *= mix(1.0, 0.42, wkWet);
        diffuseColor.rgb *= mix(wkG, vec3(0.62, 0.66, 0.72), wkSnow);`)
        .replace('#include <roughnessmap_fragment>', `
        float roughnessFactor = mix(texture2D(roughnessMap, vRoughnessMapUv).g, texture2D(mudArm, vWk.xz * 0.31).g, wkMud);
        roughnessFactor = mix(mix(roughnessFactor * 0.82, 0.06, wkWet), 0.8, wkSnow);`)
        .replace('#include <normal_fragment_maps>', `
        vec3 wkNn = mix(texture2D(normalMap, vNormalMapUv).xyz, texture2D(mudNor, vWk.xz * 0.31).xyz, wkMud) * 2.0 - 1.0;
        wkNn.xy *= normalScale * (1.0 - wkWet * 0.94) * (1.0 - wkSnow * 0.6);
        normal = normalize(tbn * wkNn);`);
    } else if (snow) {
      f = f.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float wkUp = inverseTransformDirection(normal, viewMatrix).y;
        float wkS = smoothstep(0.35, 0.8, wkUp + (wkFbm(vWk.xz * 1.7 + vWk.y) - 0.5) * 0.7) * smoothstep(0.45, 0.85, vBake.x) * ${snow.toFixed(2)};
        // Damp streaks and grime creeping up from the ground.
        float wkDamp = smoothstep(2.6, 0.0, vWk.y + wkFbm(vec2(vWk.x + vWk.z, vWk.y * 0.4) * 0.9) * 2.0);
        float wkStreak = smoothstep(0.5, 0.75, wkFbm(vec2((vWk.x + vWk.z) * 1.3, vWk.y * 0.11)));
        diffuseColor.rgb *= 1.0 - 0.42 * wkDamp - 0.3 * wkStreak;
        roughnessFactor *= 1.0 - 0.3 * wkDamp;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.66, 0.72), wkS);
        roughnessFactor = mix(roughnessFactor, 0.85, wkS);`);
    }
    f = f.replace('#include <lights_fragment_begin>', LIGHTS).replace('#include <aomap_fragment>', `#include <aomap_fragment>
      float wkAo = vBake.x * vBake.x;
      reflectedLight.indirectDiffuse *= wkAo;
      reflectedLight.indirectSpecular *= mix(wkAo, 1.0, 0.15);
      float wkFl = 0.88 + 0.08 * sin(uTime * 9.0 + floor(vWk.x * 0.09) * 5.0) + 0.06 * sin(uTime * 23.0 + floor(vWk.z * 0.09) * 9.0);
      reflectedLight.indirectDiffuse += uTorch * vBake.y * 9.0 * wkFl * diffuseColor.rgb * RECIPROCAL_PI;`);
    s.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => `bake-${snow}-${!!ground}`;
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
    wall: bake(pbr(tex, 'wall', 2.6, { ...dielectric, color: '#a9adb3', normalScale: new THREE.Vector2(1.4, 1.4) }), { snow: 0.9 }),
    trim: bake(pbr(tex, 'wall', 4.4, { ...dielectric, color: '#8f949b' }), { snow: 0.95 }),
    wood: bake(pbr(tex, 'wood', 1.9, { ...dielectric, color: '#d2c3b0' }), { snow: 0.8 }),
    roof: bake(pbr(tex, 'roof', 2.2, { ...dielectric, color: '#9a9ea6' }), { snow: 1 }),
    ground: bake(pbr(tex, 'cobble', 2.4, { ...dielectric, normalScale: new THREE.Vector2(1.3, 1.3) }), { ground: tex }),
    iron: bake(pbr(tex, 'steel', 0.6, { color: '#3b3a3a', roughness: 1.5 })),
    dark: new THREE.MeshBasicMaterial({ color: '#040506' }),
    glow: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.15, 0.36) }),
  };
}

export type House = 'varrow' | 'ashmark';

/** A set baked in Blender: colour, normal, and occlusion/roughness/metalness in one map. */
export function bakedMaterial(tex: Assets['tex'], diff: TextureName, set: 'fighters' | 'forged' | 'rifle' | 'kit', props: THREE.MeshStandardMaterialParameters = {}) {
  const arm = tex[`${set}_arm`];
  return new THREE.MeshStandardMaterial({ map: tex[diff], normalMap: tex[`${set}_nor`], aoMap: arm, roughnessMap: arm, metalnessMap: arm, roughness: 1, metalness: 1, ...props });
}

/**
 * Lifts a fighter off the dark stone: a little light of their own, and a coloured edge that grows with distance. It is part
 * of the surface, so it never shows through a wall.
 */
export function outlined<T extends THREE.MeshStandardMaterial>(src: T, foe: boolean): T {
  const m = src.clone() as T;
  m.onBeforeCompile = (s: Shader) => {
    s.uniforms.uRim = { value: foe ? new THREE.Color(1.0, 0.2, 0.09) : new THREE.Color(0.16, 0.42, 1.0) };
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRim;').replace('#include <opaque_fragment>', `
      float wkFar = smoothstep(3.0, 20.0, length(vViewPosition)), wkRim = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.4);
      outgoingLight += diffuseColor.rgb * (0.14 + 0.5 * wkFar) + uRim * (wkRim * (0.25 + 0.4 * wkFar) + 0.025 * wkFar);
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'outlined';
  return m;
}

/** Lets a surface thin out in a fine dot pattern. Unlike blending, it needs no sorting and never shows the inside of the body. */
export function fading<T extends THREE.MeshStandardMaterial>(src: T, solid: { value: number }): T {
  const m = src.clone() as T;
  m.onBeforeCompile = (s: Shader) => {
    s.uniforms.uSolid = solid;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSolid;').replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      if (uSolid < 0.995 && fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) > uSolid) discard;`);
  };
  m.customProgramCacheKey = () => 'fading';
  return m;
}

/** Shared by every fighter; mail and fur are tinted per house through vertex colours. */
export function fighterMaterials(tex: Assets['tex']) {
  const face = (n: 'faceA' | 'faceB' | 'faceC') => new THREE.MeshStandardMaterial({ map: tex[`${n}_diff`], normalMap: tex[`${n}_nor`], color: '#cdbbae', roughness: 0.62, metalness: 0 });
  const house = (h: House) => bakedMaterial(tex, `fighters_${h}`, 'fighters', { side: THREE.DoubleSide, envMapIntensity: 1.25 });
  return {
    varrow: house('varrow'), ashmark: house('ashmark'), faceA: face('faceA'), faceB: face('faceB'), faceC: face('faceC'),
    mail: pbr(tex, 'mail', 0.085, { vertexColors: true, side: THREE.DoubleSide, normalScale: new THREE.Vector2(1.5, 1.5), envMapIntensity: 1.3 }),
    fur: new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1, metalness: 0 }),
  };
}
