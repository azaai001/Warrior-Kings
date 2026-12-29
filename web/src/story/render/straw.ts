import * as THREE from 'three';

/**
 * Thatch, laid strand by strand in four overlapping courses and shaded by its own thickness. It repeats in both
 * directions. Red and green hold the slope of the surface, blue the brightness (0.5 on average) and alpha slow wear.
 */
export function strawTexture(N = 512) {
  const H = new Float32Array(N * N), L = new Float32Array(N * N), out = new Uint8Array(N * N * 4), w = (v: number) => (v % N + N) % N, course = N / 4; let s = 7; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let k = 0; k < 4; k++) for (let n = 0; n < 1500; n++) {
    const x0 = r() * N, len = course * (1.05 + r() * 0.95), r0 = (r() - 0.5) * course * 0.5, slant = (r() - 0.5) * 0.12, wide = r() > 0.7 ? 3 : 2, lift = r() * 0.3, light = 0.5 + r() * 0.65;
    for (let j = 0; j < len; j++) { const t = j / len, y = w(Math.round((k + 1) * course - j + r0)); for (let q = 0; q < wide; q++) { const i = y * N + w(Math.floor(x0 + slant * j) + q), h = t + lift; if (h > H[i]) { H[i] = h; L[i] = light * (q === wide - 1 ? 0.8 : 1); } } }
  }
  let sum = 0; const at = (x: number, y: number) => H[w(y) * N + w(x)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, over = Math.max(at(x, y + 4), at(x, y + 9) - 0.08, at(x, y + 16) - 0.16) - H[i]; L[i] *= 1 - 0.68 * Math.min(1, Math.max(0, over - 0.1) * 1.7); sum += L[i]; }
  const mean = sum / (N * N), wave = (x: number, y: number) => 0.5 + 0.2 * Math.sin((x * 2 + y) * 0.01227 + 1) + 0.17 * Math.sin((y * 3 - x) * 0.01227) + 0.13 * Math.sin((x * 4 + y * 3) * 0.01227 + 2.2);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, n = (v: number) => Math.max(0, Math.min(255, 128 + v * 150)); out[i * 4] = n(at(x - 1, y) - at(x + 1, y)); out[i * 4 + 1] = n(at(x, y - 2) - at(x, y + 2)); out[i * 4 + 2] = Math.min(255, (L[i] / mean) * 127.5); out[i * 4 + 3] = wave(x, y) * 255; }
  const t = new THREE.DataTexture(out, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
