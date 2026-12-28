'use client';
import { useEffect, useRef, useSyncExternalStore, type PointerEvent as PE } from 'react';
import { at } from '@/lib/mobile';
import { ctl } from '../input';
import type { Hud } from '../store';

const query = () => matchMedia('(pointer: coarse)');
export const useCoarse = () => useSyncExternalStore((f) => { const m = query(); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, () => query().matches, () => false);

const ROUND = 'pointer-events-auto absolute grid touch-none select-none place-items-center rounded-full border border-frost/50 bg-night/65 text-center text-sm leading-tight font-bold active:bg-(--color-coral)';
const Tap = ({ press, label, cls, off }: { press: string; label: string; cls: string; off?: boolean }) => <button className={`${ROUND} ${cls} ${off ? 'text-ash' : ''}`} onPointerDown={() => ctl.input?.tap(press)}>{label}</button>;
const rest = (name: string, on: number, wait: number) => (on || wait ? `${name} ${on || wait}` : name);

/** Left thumb walks, right thumb looks, also while it holds Attack. Push the stick to its edge to run. */
export function Touch({ h, names }: { h: Hud; names: Record<string, string> }) {
  const stick = useRef<{ id: number; x: number; y: number } | null>(null), eye = useRef<{ id: number; x: number; y: number } | null>(null), knob = useRef<HTMLDivElement>(null);
  useEffect(() => () => { ctl.input?.clear(); }, []); // a thumb may still be down when a scene interrupts
  const walk = (e: PE) => {
    const s = stick.current, t = ctl.input?.touch; if (!s || s.id !== e.pointerId || !t) return;
    const p = at(e), x = (p.x - s.x) / 55, y = (p.y - s.y) / 55, n = Math.hypot(x, y), k = n > 1 ? 1 / n : 1;
    t.strafe = x * k; t.forward = -y * k; t.sprint = n > 1.15;
    if (knob.current) knob.current.style.transform = `translate(${x * k * 38}px, ${y * k * 38}px)`;
  };
  const stop = (e: PE) => { if (stick.current?.id !== e.pointerId) return; stick.current = null; const t = ctl.input?.touch; if (t) { t.strafe = t.forward = 0; t.sprint = false; } if (knob.current) knob.current.style.transform = ''; };
  const lift = (e: PE) => { if (eye.current?.id === e.pointerId) eye.current = null; };
  const aimDown = (e: PE) => { if (eye.current) return; eye.current = { id: e.pointerId, ...at(e) }; e.currentTarget.setPointerCapture(e.pointerId); };
  const aimMove = (e: PE) => { const l = eye.current; if (l?.id !== e.pointerId) return; const p = at(e); ctl.input?.look((p.x - l.x) * 2.4, (p.y - l.y) * 2.4); l.x = p.x; l.y = p.y; };
  const attack = (on: boolean) => { if (ctl.input) ctl.input.touch.attack = on; };
  return <div className="controls" onContextMenu={(e) => e.preventDefault()}>
    <div className="pointer-events-auto absolute inset-y-0 right-0 w-1/2 touch-none" onPointerDown={aimDown} onPointerMove={aimMove} onPointerUp={lift} onPointerCancel={lift} />
    <div className="pointer-events-auto absolute bottom-0 left-0 h-3/5 w-2/5 touch-none" onPointerDown={(e) => { if (stick.current) return; stick.current = { id: e.pointerId, ...at(e) }; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={walk} onPointerUp={stop} onPointerCancel={stop}>
      <div className="absolute bottom-8 left-6 grid size-28 place-items-center rounded-full border border-frost/40 bg-night/40"><div ref={knob} className="size-12 rounded-full bg-frost/55" /></div>
    </div>
    {!h.ghost && <>
      {h.arms.length > 0 && <button className={`${ROUND} right-5 bottom-16 size-20 text-base`} onPointerDown={(e) => { aimDown(e); e.currentTarget.setPointerCapture(e.pointerId); attack(true); }} onPointerMove={aimMove} onPointerUp={(e) => { lift(e); attack(false); }} onPointerCancel={(e) => { lift(e); attack(false); }}>{h.reload > 0 ? 'Reload' : 'Attack'}</button>}
      {(h.weapon === 'ada' || h.weapon === 'eben') && <Tap press="heavy" label="Heavy" cls="right-[7.4rem] bottom-[7.6rem] size-14" />}
      {(h.weapon === 'rifle' || h.weapon === 'assault') && <button className={`${ROUND} right-28 bottom-28 size-14 ${h.aiming ? 'bg-ember text-night' : ''}`} onPointerDown={() => { if (ctl.input) ctl.input.touch.aim = !ctl.input.touch.aim; }}>Aim</button>}
      <Tap press="dodge" label="Dodge" cls="right-28 bottom-10 size-14" />
      <Tap press="lock" label="Lock" cls="right-[11.4rem] bottom-16 size-12 text-xs" />
      {h.arms.length > 1 && <Tap press="cycle" label={h.weapon === 'assault' ? `${names[h.weapon]} ${h.mag}` : names[h.weapon] || 'Swap'} cls="right-5 bottom-40 size-14" />}
      {h.horn && <Tap press="horn" label={rest('Horn', 0, h.hornRest)} off={h.hornRest > 0} cls="right-24 bottom-46 size-14 short:right-48 short:bottom-10" />}
      {h.mask !== 'none' && <Tap press="vanish" label={rest('Vanish', h.vanish, h.vanishRest)} off={h.vanishRest > 0 && !h.vanish} cls="right-5 bottom-58 size-14 short:right-48 short:bottom-28" />}
      {h.mask === 'idia' && <Tap press="pause" label={rest('Stop fire', h.pause, h.pauseRest)} off={h.pauseRest > 0 && !h.pause} cls="right-24 bottom-64 size-14 short:right-48 short:bottom-46" />}
    </>}
    {h.prompt && <button className="pointer-events-auto absolute top-[36%] left-[max(0.75rem,var(--safe-left))] min-h-12 max-w-[34cqw] touch-none bg-frost px-4 py-2 text-left text-lg leading-tight font-bold text-night" onPointerDown={() => ctl.input?.tap('use')}>{h.prompt}</button>}
    <button className="pointer-events-auto absolute top-4 right-4 min-h-11 border border-frost/50 bg-night/65 px-4 font-bold" onClick={() => ctl.input?.pause(true)}>Pause</button>
  </div>;
}
