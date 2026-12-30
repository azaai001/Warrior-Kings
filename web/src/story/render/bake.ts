import * as THREE from 'three';
import { FINE, clock, drift } from './paint';

/**
 * Baked light. The city never moves, so its sun shadows are drawn once into a depth map and its lamps and fires once into
 * a small glow map. Both are only read while playing; live shadows are left to people.
 */
const X0 = -60, X1 = 60, Z0 = -88, Z1 = 132, GW = 120, GH = 220;
const glow = new THREE.DataTexture(new Uint8Array(GW * GH * 4), GW, GH); glow.minFilter = glow.magFilter = THREE.LinearFilter; glow.needsUpdate = true;
const U = { bkSun: { value: null as THREE.Texture | null }, bkSunM: { value: new THREE.Matrix4() }, bkSunOn: { value: 0 }, bkGlow: { value: glow }, bkFire: { value: new THREE.Vector3() }, bkTexel: { value: 1 / 2048 }, bkFine: FINE, bkSky: { value: new THREE.Color() }, bkLand: { value: new THREE.Color() } };
/** The surroundings boiled down to two colours, from above and from below, for materials that show no reflections. */
export const ENV = { sky: new THREE.Color(0.5, 0.5, 0.5), land: new THREE.Color(0.3, 0.3, 0.3) };
export function ambience(k: number) { U.bkSky.value.copy(ENV.sky).multiplyScalar(k * Math.PI); U.bkLand.value.copy(ENV.land).multiplyScalar(k * Math.PI); }

const HEAD = /* glsl */ `
uniform sampler2D bkSun, bkGlow; uniform mat4 bkSunM; uniform float bkSunOn, bkTexel, bkFine; uniform vec3 bkFire, bkSky, bkLand;
float bkSunAt(vec3 p){
  if (bkSunOn < 0.5) return 1.0; vec3 q = (bkSunM * vec4(p, 1.0)).xyz; if (min(q.x, q.y) < 0.0 || max(q.x, q.y) > 1.0 || q.z > 1.0) return 1.0;
  q.z -= 0.0007; if (bkFine < 0.5) return step(q.z, texture2D(bkSun, q.xy).r); float s = step(q.z, texture2D(bkSun, q.xy).r) * 2.0; vec2 a = vec2(1.1, 0.45) * bkTexel, b = vec2(-0.45, 1.1) * bkTexel;
  s += step(q.z, texture2D(bkSun, q.xy + a).r) + step(q.z, texture2D(bkSun, q.xy - a).r) + step(q.z, texture2D(bkSun, q.xy + b).r) + step(q.z, texture2D(bkSun, q.xy - b).r); return s / 6.0;
}
vec3 bkGlowAt(vec3 p){ vec2 g = (p.xz - vec2(${X0}.0, ${Z0}.0)) / vec2(${X1 - X0}.0, ${Z1 - Z0}.0); if (min(g.x, g.y) < 0.0 || max(g.x, g.y) > 1.0) return vec3(0.0); return vec3(1.0, 0.5, 0.2) * dot(texture2D(bkGlow, g).rgb, bkFire) * exp(-max(0.0, p.y - 3.0) * 0.28); }
`;
const SUN = 'getDirectionalLightInfo( directionalLight, directLight );', IRR = 'vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );', CHUNK = THREE.ShaderChunk.lights_fragment_begin, DIRECT = 'RE_Direct( directLight,';
if (!CHUNK.includes(SUN) || !CHUNK.includes(IRR) || !CHUNK.includes(DIRECT)) throw new Error('three.js changed its lighting chunk: update bake.ts');
const LIGHTS = `vec3 bkP3 = cameraPosition - (vec4(vViewPosition, 0.0) * viewMatrix).xyz, bkN3 = normalize((vec4(normal, 0.0) * viewMatrix).xyz); float bkLit = bkSunAt(bkP3 + bkN3 * 0.1);\n` + CHUNK.replace(SUN, `${SUN} directLight.color *= bkLit;`).replace(IRR, `${IRR} irradiance += bkGlowAt(bkP3);\n#ifdef LAMBERT\n irradiance += mix(bkLand, bkSky, 0.5 + 0.5 * bkN3.y);\n#endif`)
  // A light that is out, or a sun that is behind the wall, costs nothing.
  .replaceAll(DIRECT, `if (dot(directLight.color, vec3(1.0)) > 0.001) ${DIRECT}`);

const done = new WeakSet<THREE.Material>();
/** Teach a standard material to read the baked light. */
export function lit<T extends THREE.Material>(m: T): T {
  if (done.has(m) || !((m as unknown as THREE.MeshStandardMaterial).isMeshStandardMaterial || (m as unknown as THREE.MeshLambertMaterial).isMeshLambertMaterial)) return m; done.add(m);
  const before = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = function (s, r) { before.call(this, s, r); Object.assign(s.uniforms, U); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}`).replace('#include <lights_fragment_begin>', `if (!(dot(normal, normal) > 0.5)) normal = normalize(vViewPosition);\n${LIGHTS}`)
      // One invalid pixel would be spread over the whole screen by the bloom, so none may leave here.
      .replace('#include <opaque_fragment>', 'if (!(outgoingLight.r + outgoingLight.g + outgoingLight.b < 1000.0) || !(outgoingLight.r + outgoingLight.g + outgoingLight.b >= 0.0)) outgoingLight = diffuseColor.rgb * 0.2;\n#include <opaque_fragment>'); };
  m.customProgramCacheKey = function () { return `lit|${key.call({ onBeforeCompile: before } as THREE.Material)}`; }; m.needsUpdate = true; return m;
}
/** For a copy that kept the shader of `src`: it must not be taught the light twice. */
export const sameLight = <T extends THREE.Material>(src: THREE.Material, copy: T): T => { if (done.has(src)) done.add(copy); return copy; };
export const litAll = (root: THREE.Object3D) => root.traverse((o) => { const m = (o as THREE.Mesh).material; if (m) (Array.isArray(m) ? m : [m]).forEach(lit); });

/** A lamp or fire: x, z, strength, reach in metres. */
export type Flame = [number, number, number, number];
let target: THREE.WebGLRenderTarget | undefined;
export function bakeLight(gl: THREE.WebGLRenderer, root: THREE.Object3D, casters: Set<THREE.Object3D>, dir: THREE.Vector3, fires: Flame[], size: number) {
  // Sun: one look at the whole city from the light.
  if (target?.width !== size) { target?.dispose(); target = new THREE.WebGLRenderTarget(size, size, { depthTexture: new THREE.DepthTexture(size, size, THREE.UnsignedShortType), generateMipmaps: false }); U.bkTexel.value = 1 / size; }
  const cam = new THREE.OrthographicCamera(), v = new THREE.Vector3(), box = new THREE.Box3(); cam.position.copy(dir).multiplyScalar(200); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); const inv = cam.matrixWorld.clone().invert();
  for (const x of [X0, X1]) for (const y of [-3, 26]) for (const z of [Z0, Z1]) box.expandByPoint(v.set(x, y, z).applyMatrix4(inv));
  Object.assign(cam, { left: box.min.x, right: box.max.x, bottom: box.min.y, top: box.max.y, near: -box.max.z, far: -box.min.z }); cam.updateProjectionMatrix();
  const hidden: THREE.Object3D[] = []; root.traverse((o) => { if ((o as THREE.Mesh).isMesh && o.visible && !casters.has(o)) { hidden.push(o); o.visible = false; } });
  const stage = new THREE.Scene(), home = root.parent, old = gl.getRenderTarget(), auto = gl.shadowMap.autoUpdate; stage.overrideMaterial = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false }); stage.add(root); gl.shadowMap.autoUpdate = false;
  // Leaves are drawn second, with their picture, so that sun comes through the gaps.
  const solid = stage.overrideMaterial, cast: THREE.Mesh[] = []; root.traverse((o) => { if ((o as THREE.Mesh).isMesh && o.visible) cast.push(o as THREE.Mesh); }); const leafy = (o: THREE.Mesh) => (o.material as THREE.MeshLambertMaterial).alphaTest > 0, first = cast.find(leafy), auto2 = gl.autoClear;
  gl.setRenderTarget(target); gl.clear(); gl.autoClear = false; for (const o of cast) o.visible = !leafy(o); gl.render(stage, cam);
  if (first) { const m = (first.material as THREE.MeshLambertMaterial), leaf = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false, map: m.map, alphaTest: 0.4 }); stage.overrideMaterial = leaf; for (const o of cast) o.visible = leafy(o); gl.render(stage, cam); leaf.dispose(); stage.overrideMaterial = solid; }
  for (const o of cast) o.visible = true; gl.autoClear = auto2; gl.setRenderTarget(old); gl.shadowMap.autoUpdate = auto; home?.add(root); hidden.forEach((o) => { o.visible = true; }); stage.overrideMaterial.dispose();
  U.bkSun.value = target.depthTexture; U.bkSunOn.value = 1; U.bkSunM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
  // Fires: three channels, so neighbouring lamps can still flicker apart.
  const d = glow.image.data as Uint8Array; d.fill(0);
  fires.forEach(([x, z, power, reach], i) => { const gx = x - X0, gz = z - Z0; for (let j = Math.max(0, Math.floor(gz - reach)); j < Math.min(GH, gz + reach); j++) for (let k = Math.max(0, Math.floor(gx - reach)); k < Math.min(GW, gx + reach); k++) { const r = Math.hypot(k + 0.5 - gx, j + 0.5 - gz); if (r > reach) continue; const o = (j * GW + k) * 4 + (i % 3); d[o] = Math.min(255, d[o] + (150 * power * (1 - r / reach) ** 2) / (1 + r * r * 0.09)); } });
  glow.needsUpdate = true;
}
/** Inside the hall there is neither sun nor lamp glow. */
export function bakeNothing() { U.bkSunOn.value = 0; (glow.image.data as Uint8Array).fill(0); glow.needsUpdate = true; }
export function flicker(night: number) { const t = clock.uTime.value, k = 2.2 + night * 5.5; U.bkFire.value.set(...([0, 41, 83] as const).map((s) => k * (0.74 + 0.32 * drift(t * 5.3 + s) + 0.12 * drift(t * 13 + s * 2.3))) as [number, number, number]); }
