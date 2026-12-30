import * as THREE from 'three';
import { lookOf, type Look } from './catalog';
import { useEconomy } from './store';

export const currentLook = (): Look => lookOf(useEconomy.getState().wallet.equipped);

const made = new WeakMap<THREE.Material, Map<string, THREE.Material>>();
/** A copy of `src`, kept and shared, that also runs `patch` on its shader. The material's own shader changes stay. */
function variant<T extends THREE.Material>(src: T, key: string, program: string, patch: (s: THREE.WebGLProgramParametersWithUniforms) => void): T {
  let all = made.get(src); if (!all) made.set(src, (all = new Map()));
  let m = all.get(key) as T | undefined; if (m) return m;
  const before = src.onBeforeCompile, was = src.customProgramCacheKey;
  m = src.clone() as T;
  m.onBeforeCompile = function (s, r) { before.call(this, s, r); patch(s); };
  m.customProgramCacheKey = function () { return `${program}|${was.call({ onBeforeCompile: before } as THREE.Material)}`; };
  all.set(key, m); return m;
}

/**
 * Washes the metal of a material in a colour, keeping its scratches and dents. Skin, cloth and blood are not metal,
 * so they keep their own colour. `whole` washes everything, for a blade that is one piece.
 */
export function finish<T extends THREE.Material>(src: T, color: string | null, shine = 0.8, whole = false): T {
  if (!color) return src;
  const tint = new THREE.Color(color);
  return variant(src, `${color}|${shine}|${whole}`, whole ? 'washed' : 'plated', (s) => {
    s.uniforms.uWash = { value: tint }; s.uniforms.uShine = { value: shine };
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uWash; uniform float uShine;').replace('#include <normal_fragment_begin>', `
      { float k = ${whole ? '1.0' : 'smoothstep(0.25, 0.65, metalnessFactor)'}, l = dot(diffuseColor.rgb, vec3(0.33));
        diffuseColor.rgb = mix(diffuseColor.rgb, uWash * (0.35 + 1.5 * l), k); metalnessFactor = mix(metalnessFactor, uShine, k); }
      #include <normal_fragment_begin>`);
  });
}

/** War paint on the face of the story's warrior. `box` is the figure's own size, so the marks sit on the face whatever its scale. */
export function painted<T extends THREE.Material>(src: T, paint: Look['paint'], box: THREE.Box3): T {
  if (!paint) return src;
  const { color, mark } = paint, tint = new THREE.Color(color), size = box.getSize(new THREE.Vector3()), low = box.min.clone();
  return variant(src, `${color}|${mark}`, `paint-${mark}`, (s) => {
    Object.assign(s.uniforms, { uPaint: { value: tint }, uLow: { value: low }, uSize: { value: size } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFace; uniform vec3 uLow, uSize;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFace = vec3(position.x - uLow.x - uSize.x * 0.5, position.y - uLow.y, position.z) / uSize.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFace; uniform vec3 uPaint;').replace('#include <roughnessmap_fragment>', `
      { float x = abs(vFace.x), y = vFace.y, k = ${MARKS[mark]};
        diffuseColor.rgb = mix(diffuseColor.rgb, uPaint, 0.88 * k * step(0.0, vFace.z)); }
      #include <roughnessmap_fragment>`);
  });
}
const line = (v: string, at: number, half: number) => `(1.0 - smoothstep(${(half * 0.8).toFixed(4)}, ${half.toFixed(4)}, abs(${v} - ${at.toFixed(4)})))`;
/** Heights are fractions of the figure, measured from its feet. */
const MARKS: Record<NonNullable<Look['paint']>['mark'], string> = {
  brow: `${line('y', 0.942, 0.006)} * step(x, 0.05)`,
  stripe: `${line('x', 0.02, 0.0045)} * step(0.885, y) * step(y, 0.95)`,
  eyes: `${line('y', 0.917, 0.005)} * step(0.008, x) * step(x, 0.036)`,
};

/** Cloth worn on the back, hung from the shoulders. Modelled in body space: origin at the feet, facing +Z. */
export function bannerCloth([field, sign]: [string, string]): THREE.Mesh {
  const g = new THREE.PlaneGeometry(0.42, 0.66, 8, 8), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), down = 0.33 - p.getY(i); p.setZ(i, 0.05 * Math.cos(x * 7) + 0.02 * Math.sin(x * 22) * down - down * 0.1); }
  g.computeVertexNormals();
  const c = document.createElement('canvas'); c.width = 128; c.height = 200; const q = c.getContext('2d')!;
  q.fillStyle = field; q.fillRect(0, 0, 128, 200); q.fillStyle = sign; q.fillRect(0, 10, 128, 7); q.fillRect(0, 176, 128, 7);
  // An ada, point down, between two bars.
  q.beginPath(); q.moveTo(58, 40); q.lineTo(70, 40); q.lineTo(80, 128); q.lineTo(64, 156); q.lineTo(48, 128); q.fill(); q.fillRect(44, 34, 40, 6);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.9 })); m.name = 'banner'; m.castShadow = m.receiveShadow = true;
  m.rotation.y = Math.PI; m.position.set(0, 1.14, -0.375); return m;
}
export function dropBanner(m: THREE.Mesh | undefined) { if (!m) return; const k = m.material as THREE.MeshStandardMaterial; k.map?.dispose(); k.dispose(); m.geometry.dispose(); }
