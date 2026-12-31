'use client';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { useGame, type Quality } from '../client/store';

const STEP_DOWN: Record<Quality, Quality | null> = { high: 'medium', medium: 'low', low: null };
/** Seconds between decisions. Measured in time, not frames, so the slowest devices are helped first. */
const WINDOW = 0.6;
/** Resolution per quality level: the least and the most, in canvas pixels per screen pixel. Both games use it. */
export const DPR = { low: [0.6, 1], medium: [0.75, 1.25], high: [1, 2] } as const;
/** The most while aiming, when the picture is enlarged and little of the world is in it. */
const AIM = { low: 1.6, medium: 2, high: 2.5 } as const;
/** How much sharper the first aim is than the view before it, and how long after an aim the resolution stays, so that quick aims do not switch it back and forth. */
const SHARPER = 1.4, LINGER = 1.2;
/** Below this a picture looks blurred, so from here down a somewhat lower frame rate is accepted before giving up more. */
const CLEAR = 0.95;

/**
 * Holds 60 frames a second by trading resolution, and 40 once that would blur the picture: at once when frames run long,
 * slowly back when they do not. If the lowest resolution of a quality level is still too slow, it moves down a level for this
 * visit, unless the player has chosen one since loading. The player's own setting is never overwritten.
 * Aiming has a resolution of its own, higher where the device can hold it, and what it learns there is kept for the next aim.
 */
export function Governor({ range, aiming }: { range: Record<Quality, readonly [number, number]>; aiming?: () => boolean }) {
  const quality = useGame((s) => s.settings.quality), setDpr = useThree((s) => s.setDpr), t = useRef({ sum: 0, n: 0, good: 0, bad: 0, skip: 2, dpr: 1, auto: null as Quality | null, first: quality, free: true, /** Resolution while aiming; 0 until the first aim. */ aim: 0, left: 0 });
  useEffect(() => {
    const c = t.current; if (quality !== c.first && quality !== c.auto) c.free = false; c.first = quality;
    c.dpr = Math.min(range[quality][1], window.devicePixelRatio); c.sum = c.n = c.good = c.bad = c.aim = c.left = 0; c.skip = 2; setDpr(c.dpr);
  }, [quality, range, setDpr]);
  useFrame(({ viewport }, dt) => {
    const c = t.current, [lo, hi] = range[quality], top = Math.min(hi, window.devicePixelRatio); if (dt > 1.5) return; // the tab was hidden
    const was = c.left > 0; c.left = aiming?.() ? LINGER : Math.max(0, c.left - dt); const aim = c.left > 0, most = Math.min(AIM[quality], window.devicePixelRatio);
    if (aim !== was) { if (aim && !c.aim) c.aim = Math.min(most, c.dpr * SHARPER); c.sum = c.n = c.good = 0; setDpr(aim ? Math.max(c.aim, c.dpr) : c.dpr); return; }
    const set = aim ? Math.max(c.aim, c.dpr) : c.dpr; if (Math.abs(viewport.dpr - set) > 0.01) { setDpr(set); c.sum = c.n = 0; return; } // the canvas goes back to its default whenever the page around it is drawn again
    c.sum += dt; c.n++; if (c.sum < WINDOW || c.n < 3) return; const ms = (c.sum / c.n) * 1000; c.sum = c.n = 0;
    if (c.skip > 0) { c.skip--; return; } // loading and compiling, not play
    if (aim && (c.aim > c.dpr + 0.01 || ms <= 18.5)) { // never below the ordinary view: too slow even for that, and the rules below take over
      const now = Math.max(c.aim, c.dpr); let to = now;
      if (ms > 18.5) { c.good = 0; to = Math.max(c.dpr, now * Math.max(0.7, Math.sqrt(16.7 / ms))); } else if (ms < 17.4 && ++c.good > 1) { c.good = 0; to = Math.min(most, now * 1.12); }
      c.aim = to; if (Math.abs(to - now) > 0.01) setDpr(to); return;
    }
    let next = c.dpr;
    const clear = Math.min(CLEAR, top), slow = c.dpr > clear + 0.01 ? 18.5 : 26;
    if (ms > slow) { c.good = 0; const want = c.dpr * Math.max(0.6, Math.sqrt((slow === 26 ? 24 : 16.7) / ms)); next = Math.max(lo, slow === 26 || ms > 40 ? want : Math.max(clear, want)); if (c.dpr <= lo + 0.01 && ms > 34) c.bad++; else c.bad = 0; }
    else { c.bad = 0; if (ms < (c.dpr < clear ? 22 : 17.4) && ++c.good > 3) { c.good = 0; next = Math.min(top, c.dpr * 1.07); } }
    if (c.bad >= 4 && c.free && STEP_DOWN[quality]) { const g = useGame.getState(); c.auto = STEP_DOWN[quality]; g.set({ settings: { ...g.settings, quality: c.auto! }, asked: g.asked ?? quality }); return; }
    if (Math.abs(next - c.dpr) > 0.01) { c.dpr = next; setDpr(next); }
  });
  return null;
}
