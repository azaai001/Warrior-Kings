import * as THREE from 'three';
import { FLAG, FLAG_SHAPE } from '@/lib/flag';
import { at, clock } from './paint';

let cloth: THREE.MeshStandardMaterial | undefined, wood: THREE.MeshStandardMaterial | undefined;
/** One material for every flag. The free end swings most; the hoist stays on the pole. */
function material() {
  if (cloth) return cloth;
  const map = new THREE.TextureLoader().load(FLAG); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  cloth = new THREE.MeshStandardMaterial({ map, roughness: 0.85, side: THREE.DoubleSide });
  cloth.onBeforeCompile = (s) => {
    s.uniforms.uTime = clock.uTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      uniform float uTime;
      float flagZ(vec2 p, float n){ float k = uv.x; return k * (0.11 * sin(p.x * 2.3 - uTime * 4.1 + n) + 0.05 * sin(p.x * 4.7 + p.y * 1.3 - uTime * 6.7 + n * 2.0)); }`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      float flagN = modelMatrix[3].x * 0.7 + modelMatrix[3].z; float flagA = flagZ(position.xy, flagN);
      objectNormal = normalize(vec3((flagA - flagZ(position.xy + vec2(0.05, 0.0), flagN)) / 0.05, (flagA - flagZ(position.xy + vec2(0.0, 0.05), flagN)) / 0.05, 1.0));`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.z += flagA; transformed.y -= uv.x * uv.x * 0.12;');
  };
  cloth.customProgramCacheKey = () => 'flag'; return cloth;
}

/** A flag `h` metres high on a pole `pole` metres tall. Turn it with rotation.y; the cloth flies towards +x. */
export function flag(x: number, y: number, z: number, pole: number, h: number, turn = 0) {
  const g = new THREE.Group(), w = h * FLAG_SHAPE, r = Math.max(0.02, pole * 0.008); wood ??= new THREE.MeshStandardMaterial({ color: '#4c2616', roughness: 0.8 });
  const c = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 18, 6).applyMatrix4(at(w / 2 + r, pole - h / 2 - 0.1, 0)), material()), p = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.8, r * 1.2, pole, 8).applyMatrix4(at(0, pole / 2, 0)), wood);
  c.receiveShadow = p.receiveShadow = true; g.add(p, c); g.position.set(x, y, z); g.rotation.y = turn; return g;
}
