/** The bones the arena poses. Where they sit in a body comes from its model (see `frameOf` in models.ts). */
export const BONES = ['hips', 'spine', 'chest', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'] as const;
export type Bone = (typeof BONES)[number];
