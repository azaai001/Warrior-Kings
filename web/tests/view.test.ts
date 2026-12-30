import { describe, expect, it } from 'vitest';
import { rayCylinder, rayWorld, resolve } from '../src/game/sim/collision';
import { EYE, direction, newBody, stepMove, type Cmd } from '../src/game/sim/player';
import { ARENA, Shoulder, sight, solidity, turned } from '../src/game/sim/view';
import { defaultLoadout } from '../src/game/sim/weapons';
import level from '../src/game/world/level.json';
import { cameraInside } from '../src/story/sim/camera';

const open = { x: 9.5, y: 0, z: 17.5, eye: EYE.stand };
const settle = (b: typeof open, yaw: number, pitch: number, aim = 0) => { const s = new Shoulder(); return s.follow(b, yaw, pitch, { aim, sprint: 0, combat: 0 }, 1 / 60); };

describe('arena camera', () => {
  it('sits behind the right shoulder and comes closer to aim, as in the story', () => {
    const [x, y, z] = settle(open, 0, 0), near = settle(open, 0, 0, 1);
    expect(z - open.z).toBeCloseTo(3.6, 1); expect(x - open.x).toBeCloseTo(0.5, 1); expect(y).toBeGreaterThan(EYE.stand);
    expect(near[2] - open.z).toBeCloseTo(1.85, 1); expect(near[0] - open.x).toBeGreaterThan(x - open.x);
  });
  it('hits whoever the crosshair is on, at any range, though the gun is not where the camera is', () => {
    let tried = 0;
    for (const aim of [0, 1]) for (const d of [3, 6, 10, 15]) for (let yaw = -0.4; yaw <= 0.4; yaw += 0.004) {
      const foe = { id: 7, x: 9.5, y: 0, z: 17.5 - d, eye: EYE.stand }, cam = settle(open, yaw, -0.03, aim), s = sight(cam, yaw, -0.03, open, [foe]);
      if (!s.foe) continue; tried++;
      const v = direction(s.yaw, s.pitch), e = [open.x, open.y + open.eye, open.z] as const, t = rayCylinder(...e, ...v, foe.x, foe.z, 0.35, 0, foe.eye + 0.18);
      expect(t).toBeLessThan(rayWorld(...e, ...v, 60));
    }
    expect(tried).toBeGreaterThan(60);
  });
  it('never aims at anything behind the fighter', () => {
    expect(sight(settle(open, 0, 0), 0, 0, open, [{ id: 3, x: 10, y: 0, z: 19, eye: EYE.stand }]).foe).toBe(0);
  });
  it('says when a wall stands between the gun and the crosshair', () => {
    const b = { x: -7, y: 0, z: 4.85, eye: EYE.crouch }, s = sight(settle(b, 0, 0), 0, 0, b, [{ id: 4, x: -6.5, y: 0, z: -4, eye: EYE.stand }]);
    expect(s.blocked).toBe(true); expect(s.foe).toBe(0);
  });
  it('stays out of the walls wherever people stand and look', () => {
    for (const [x, z] of [...Object.values(level.spawns).flat(), ...Object.values(level.points), ...Object.values(level.sites)]) for (let yaw = 0; yaw < 6.28; yaw += 0.35) for (const pitch of [-0.6, 0, 0.6]) {
      const c = settle({ x, y: 0, z, eye: EYE.stand }, yaw, pitch); expect(cameraInside(ARENA, c[0], c[2], c[1], 0), `${x},${z} yaw ${yaw} pitch ${pitch}`).toBe(false); expect(c[1]).toBeGreaterThan(0.4);
    }
  });
  it('never crosses to the left shoulder, and fades the fighter only when they would hide the crosshair', () => {
    let faded = 0;
    for (let x = -21; x <= 21; x += 1.5) for (let z = -13; z <= 21; z += 1.5) for (let yaw = 0; yaw < 6.28; yaw += 0.52) for (const aim of [0, 1]) {
      const p = { x, z, y: 0 }; resolve(p, 0.36); const b = { ...p, eye: EYE.stand }, c = settle(b, yaw, 0, aim), side = (c[0] - b.x) * Math.cos(yaw) - (c[2] - b.z) * Math.sin(yaw), k = solidity(c, b, yaw);
      expect(side, `${x},${z} yaw ${yaw}`).toBeGreaterThan(0.05); expect(k).toBeGreaterThanOrEqual(0.2); expect(k).toBeLessThanOrEqual(1); if (k < 0.6) faded++;
    }
    expect(faded).toBeGreaterThan(0);
    for (const aim of [0, 1]) expect(solidity(settle(open, 0, 0, aim), open, 0)).toBe(1);
  });
  it('walks where the camera faces while the gun points elsewhere', () => {
    const go = (yaw: number, m: [number, number]) => { const b = Object.assign(newBody(), { x: 0, z: 18 }), l = defaultLoadout(); for (let i = 0; i < 30; i++) { const c: Cmd = { seq: i + 1, mx: m[0], mz: m[1], yaw, pitch: 0, b: 0, vt: 0 }; stepMove(b, c, l); } return b; };
    for (const m of [[0, 1], [1, 0], [0.6, 0.6]] as [number, number][]) { const a = go(1.5, m), b = go(1.5 + 0.2, turned(...m, 0.2)); expect(b.x).toBeCloseTo(a.x, 5); expect(b.z).toBeCloseTo(a.z, 5); }
  });
});
