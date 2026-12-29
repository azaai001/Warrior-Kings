import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type P = [number, number];
/** One arrow: gold on dark, long because the ground is seen at a slant. Points along -Z. */
function arrow() {
  const part = (grow: number, color: string, y: number) => { const g = new THREE.ShapeGeometry(new THREE.Shape([[0, 0.72 + grow * 1.6], [0.5 + grow, -0.12], [0.5 + grow, -0.62 - grow], [0, 0.2 - grow], [-0.5 - grow, -0.62 - grow], [-0.5 - grow, -0.12]].map(([x, z]) => new THREE.Vector2(x, z)))).rotateX(-Math.PI / 2).translate(0, y, 0), k = new THREE.Color(color), n = g.attributes.position.count; g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Array.from({ length: n }, () => [k.r, k.g, k.b]).flat()), 3)); return g; };
  return mergeGeometries([part(0.09, '#1c0f0c', 0), part(0, '#ffb020', 0.012)]);
}
/** Arrows on the ground that run along a walk. */
export class Trail {
  root = new THREE.Group(); private marks;
  constructor(private o: { gap?: number; start?: number; size?: number; glow?: number; count?: number } = {}) {
    const g = arrow(), c = new THREE.Color().setScalar(o.glow ?? 2.4);
    this.marks = Array.from({ length: o.count ?? 10 }, () => { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, color: c, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); m.visible = false; m.scale.setScalar(o.size ?? 1); return m; });
    this.root.add(...this.marks);
  }
  /** `walk` starts at the player. `still`: do not move the arrows. */
  update(walk: P[], time: number, still: boolean, height: (x: number, z: number) => number = () => 0) {
    const { gap = 2.4, start = 1.8 } = this.o, flow = still ? 0 : (time * 1.5) % gap, reach = start + gap * this.marks.length; let total = 0; for (let i = 1; i < walk.length; i++) total += Math.hypot(walk[i][0] - walk[i - 1][0], walk[i][1] - walk[i - 1][1]);
    let j = 1, done = 0;
    this.marks.forEach((m, i) => {
      const d = start + i * gap + flow; m.visible = total - d > 1.2; if (!m.visible) return;
      let l = Math.hypot(walk[j][0] - walk[j - 1][0], walk[j][1] - walk[j - 1][1]); while (done + l < d && j < walk.length - 1) { done += l; j++; l = Math.hypot(walk[j][0] - walk[j - 1][0], walk[j][1] - walk[j - 1][1]); }
      const a = walk[j - 1], b = walk[j], k = l ? (d - done) / l : 0, x = a[0] + (b[0] - a[0]) * k, z = a[1] + (b[1] - a[1]) * k;
      m.position.set(x, height(x, z) + 0.07, z); m.rotation.y = Math.atan2(a[0] - b[0], a[1] - b[1]);
      m.material.opacity = 0.9 * Math.min(1, still ? 1 : (d - start) / 1.2) * Math.min(1, Math.max(0, (reach - d) / 6));
    });
  }
}
/** The turning arrow and words of a direction line: an element with an svg first and a span last. */
export function showWay(el: HTMLElement | null, yaw: number, from: P, to: P | null, metres: number, foe: boolean, label = '') {
  if (!el) return; if (!to || metres < 3) { el.style.visibility = 'hidden'; return; }
  const want = Math.atan2(from[0] - to[0], from[1] - to[1]), turn = Math.atan2(Math.sin(yaw - want), Math.cos(yaw - want)), a = Math.abs(turn);
  el.style.visibility = 'visible'; el.style.color = foe ? '#ff7a5c' : ''; (el.firstElementChild as SVGElement).style.transform = `rotate(${turn}rad)`;
  const side = a < 0.45 ? 'Ahead' : a > 2.4 ? 'Behind you' : turn > 0 ? 'Right' : 'Left', t = `${label ? `${label}: ${side.toLowerCase()}` : side}, ${Math.round(metres)} m`, s = el.lastElementChild!; if (s.textContent !== t) s.textContent = t;
}
/** Where on the screen an out-of-view target's arrow goes (-1..1), on a ring that stays clear of the panels and buttons in the corners. */
export function onEdge(x: number, y: number): P { const l = Math.hypot(x / 0.86, y / 0.5) || 1; return [x / l, y / l]; }
