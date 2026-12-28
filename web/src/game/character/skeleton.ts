export const BONES = ['hips', 'spine', 'chest', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'] as const;
export type Bone = (typeof BONES)[number];
/** Bind pose: standing, arms down, facing +Z, right hand at -X. Metres. */
export const BIND: Record<Bone, [number, number, number]> = {
  hips: [0, 0.98, 0], spine: [0, 1.12, 0], chest: [0, 1.3, 0], head: [0, 1.56, 0],
  armL: [0.205, 1.45, 0], foreL: [0.205, 1.16, 0], handL: [0.205, 0.9, 0], armR: [-0.205, 1.45, 0], foreR: [-0.205, 1.16, 0], handR: [-0.205, 0.9, 0],
  thighL: [0.1, 0.93, 0], shinL: [0.1, 0.51, 0], footL: [0.1, 0.1, 0], thighR: [-0.1, 0.93, 0], shinR: [-0.1, 0.51, 0], footR: [-0.1, 0.1, 0],
};
