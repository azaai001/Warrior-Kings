import { facing, still, type Input, type World } from './world';

/** Plays like a careful beginner: walks to the marker, talks, fights whatever is close, dodges shells. */
export function pilot(w: World, n: number): Input {
  const h = w.hero, i = still(w.hero.yaw), go = (x: number, z: number, near = 0) => { const d = Math.hypot(x - h.x, z - h.z); if (d <= near) return; const [ux, uz] = w.paths.steer(h.x, h.z, x, z); i.yaw = facing(ux, uz); i.forward = 1; i.sprint = d > 6; };
  if (w.talking) { if (n % 12 === 0) { if (w.choice) i.choice = 1; else i.press.push('next'); } return i; }
  if (w.current?.type === 'horn') i.press.push('horn');
  const shell = w.shells.find((s) => s.t < 0.9 && Math.hypot(s.x - h.x, s.z - h.z) < 3.6);
  if (shell) { i.yaw = facing(h.x - shell.x, h.z - shell.z); i.forward = 1; i.sprint = true; return i; }
  const foe = w.foes().sort((a, b) => Math.hypot(a.x - h.x, a.z - h.z) - Math.hypot(b.x - h.x, b.z - h.z))[0];
  if (foe) {
    const d = Math.hypot(foe.x - h.x, foe.z - h.z); go(foe.x, foe.z, 1.5); i.yaw = facing(foe.x - h.x, foe.z - h.z); if (d > 2.2) go(foe.x, foe.z); i.attack = d < 2.4 + (foe.kind === 'cannon' ? 0.8 : 0); if (d < 2.6 && n % 36 === 0) i.press.push('heavy');
    if (w.gear.horn && !w.hornRest) i.press.push('horn'); if (w.gear.mask === 'idia' && !w.pauseRest) i.press.push('pause'); else if (w.gear.mask !== 'none' && !w.vanishRest && !w.pause) i.press.push('vanish');
    if (w.actors.some((a) => (a.act === 'wind' || (a.act === 'swing' && !a.struck)) && w.hostile(a) && Math.hypot(a.x - h.x, a.z - h.z) < 2.8) && n % 3 === 0) i.press.push('dodge');
    return i;
  }
  const m = w.marks.sort((a, b) => Math.hypot(a.at[0] - h.x, a.at[1] - h.z) - Math.hypot(b.at[0] - h.x, b.at[1] - h.z))[0];
  if (m) { go(m.at[0], m.at[1], 1.2); if (w.prompt && !w.prompt.id.startsWith('folk') && n % 6 === 0) i.press.push('use'); }
  return i;
}
