export const XP = { kill: 100, headshot: 25, assist: 40, capture: 150, plant: 200, defuse: 200, finish: 150, win: 400 } as const;
export const MAX_LEVEL = 30;

/** Total XP needed to reach a level. */
export const xpForLevel = (level: number) => 250 * (level - 1) * (level + 2);
export function levelFor(xp: number) {
  let l = 1;
  while (l < MAX_LEVEL && xp >= xpForLevel(l + 1)) l++;
  return l;
}
export function levelProgress(xp: number) {
  const level = levelFor(xp);
  if (level === MAX_LEVEL) return { level, into: 1, need: 1, fraction: 1 };
  const a = xpForLevel(level), b = xpForLevel(level + 1);
  return { level, into: xp - a, need: b - a, fraction: (xp - a) / (b - a) };
}
