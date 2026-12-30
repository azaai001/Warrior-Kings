/**
 * Sine, cosine, arctangent, exponential and length that give the same bits in every browser and on the server.
 * JavaScript leaves the last digits of Math.sin and its relatives to each engine, and in a fight one different digit
 * soon becomes a different fight. These use only + - * / and Math.sqrt, which the language does fix exactly.
 * The match server replays finished chapters to pay for them, so nothing in `sim` may use the Math versions.
 */
const HALF_HI = 1.5707963267341256, HALF_LO = 6.077100506506192e-11; // pi / 2 in two parts
const kSin = (x: number) => { const z = x * x; return x + x * z * (-1.66666666666666324348e-1 + z * (8.33333333332248946124e-3 + z * (-1.98412698298579493134e-4 + z * (2.75573137070700676789e-6 + z * (-2.50507602534068634195e-8 + z * 1.58969099521155010221e-10))))); };
const kCos = (x: number) => { const z = x * x; return 1 - z * 0.5 + z * z * (4.16666666666666019037e-2 + z * (-1.38888888888741095749e-3 + z * (2.48015872894767294178e-5 + z * (-2.75573143513906633035e-7 + z * (2.08757232129817482790e-9 + z * -1.13596475577881948265e-11))))); };
const turn = (x: number, shift: number) => {
  if (!(Math.abs(x) < 1e6)) return NaN;
  const n = Math.round(x * 0.6366197723675814), r = x - n * HALF_HI - n * HALF_LO, q = (((n + shift) % 4) + 4) % 4;
  return q === 0 ? kSin(r) : q === 1 ? kCos(r) : q === 2 ? -kSin(r) : -kCos(r);
};
export const sin = (x: number) => turn(x, 0);
export const cos = (x: number) => turn(x, 1);

const SERIES = [1, -1 / 3, 1 / 5, -1 / 7, 1 / 9, -1 / 11, 1 / 13, -1 / 15, 1 / 17, -1 / 19, 1 / 21], T8 = 0.41421356237309503;
/** For 0 to 1. Halving the angle first keeps the series short. */
function atan01(v: number) {
  let base = 0, x = v; if (x > T8) { base = Math.PI / 4; x = (x - 1) / (x + 1); }
  x = x / (1 + Math.sqrt(1 + x * x)); const z = x * x; let s = 0; for (let k = SERIES.length - 1; k >= 0; k--) s = s * z + SERIES[k];
  return base + 2 * x * s;
}
export function atan2(y: number, x: number) {
  const ay = Math.abs(y), ax = Math.abs(x); if (ax === 0 && ay === 0) return Object.is(x, -0) || x < 0 ? (Object.is(y, -0) ? -Math.PI : Math.PI) : y;
  let a = ay > ax ? Math.PI / 2 - atan01(ax / ay) : atan01(ay / ax); if (x < 0) a = Math.PI - a; return y < 0 || Object.is(y, -0) ? -a : a;
}
export function exp(x: number) {
  if (x < -700) return 0; if (x > 700) return Infinity;
  const n = Math.round(x * 1.4426950408889634), r = x - n * 0.6931471803691238 - n * 1.9082149292705877e-10;
  let s = 1; for (let k = 14; k > 0; k--) s = 1 + (s * r) / k;
  for (let k = Math.abs(n); k > 0; k--) s = n > 0 ? s * 2 : s / 2; return s;
}
export const hypot = (x: number, y: number, z = 0) => Math.sqrt(x * x + y * y + z * z);
