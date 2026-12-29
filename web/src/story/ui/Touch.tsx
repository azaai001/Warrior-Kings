'use client';
import { useEffect, useRef, useSyncExternalStore, type PointerEvent as PE } from 'react';
import { at } from '@/lib/mobile';
import { Icon, Key, useLook } from '@/ui/Keys';
import { ctl } from '../input';
import type { Hud } from '../store';

const query = () => matchMedia('(pointer: coarse)');
export const useCoarse = () => useSyncExternalStore((f) => { const m = query(); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, () => query().matches, () => false);

/** Left thumb walks, right thumb looks, also while it holds Attack. Push the stick to its edge to run. */
export function Touch({ h }: { h: Hud }) {
  const stick = useRef<{ id: number; x: number; y: number } | null>(null), knob = useRef<HTMLDivElement>(null), look = useLook((x, y) => ctl.input?.look(x, y));
  useEffect(() => () => { ctl.input?.clear(); }, []); // a thumb may still be down when a scene interrupts
  const walk = (e: PE) => {
    const s = stick.current, t = ctl.input?.touch; if (!s || s.id !== e.pointerId || !t) return;
    const p = at(e), x = (p.x - s.x) / 55, y = (p.y - s.y) / 55, n = Math.hypot(x, y), k = n > 1 ? 1 / n : 1;
    t.strafe = x * k; t.forward = -y * k; t.sprint = n > 1.15;
    if (knob.current) knob.current.style.transform = `translate(${x * k * 38}px, ${y * k * 38}px)`;
  };
  const stop = (e: PE) => { if (stick.current?.id !== e.pointerId) return; stick.current = null; const t = ctl.input?.touch; if (t) { t.strafe = t.forward = 0; t.sprint = false; } if (knob.current) knob.current.style.transform = ''; };
  const attack = (on: boolean) => { if (ctl.input) ctl.input.touch.attack = on; };
  const tap = (press: string) => () => ctl.input?.tap(press), blade = h.weapon === 'ada' || h.weapon === 'eben', gun = h.weapon === 'rifle' || h.weapon === 'assault';
  return <div className="controls" onContextMenu={(e) => e.preventDefault()}>
    <div className="pointer-events-auto absolute inset-y-0 right-0 w-1/2 touch-none" onPointerDown={look.down} onPointerMove={look.move} onPointerUp={(e) => look.up(e.pointerId)} onPointerCancel={(e) => look.up(e.pointerId)} />
    <div className="pointer-events-auto absolute bottom-0 left-0 h-3/5 w-2/5 touch-none" onPointerDown={(e) => { if (stick.current) return; stick.current = { id: e.pointerId, ...at(e) }; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={walk} onPointerUp={stop} onPointerCancel={stop}>
      <div className="absolute bottom-8 left-6 grid size-28 place-items-center rounded-full border border-frost/40 bg-night/40"><div ref={knob} className="size-12 rounded-full bg-frost/55" /></div>
    </div>
    {!h.ghost && <>
      {h.arms.length > 0 && <Key slot="main" icon={h.reload > 0 ? 'reload' : gun ? 'gun' : 'blade'} label={h.reload > 0 ? 'Reloading' : 'Attack'} look={look} press={() => attack(true)} release={() => attack(false)} note={h.weapon === 'assault' ? h.mag : undefined} />}
      <Key slot="side" icon="dodge" label="Dodge" look={look} press={tap('dodge')} />
      {blade && <Key slot="diag" icon="heavy" label="Heavy" look={look} press={tap('heavy')} />}
      {gun && <Key slot="diag" icon="aim" label="Aim" on={h.aiming} look={look} press={() => { if (ctl.input) ctl.input.touch.aim = !ctl.input.touch.aim; }} />}
      {h.arms.length > 1 && <Key slot="top" icon="swap" label="Switch weapon" look={look} press={tap('cycle')} />}
      {/* Used now and then: out of the way, and only when they can do something. */}
      <div className="absolute top-[4.6rem] right-4 flex flex-row-reverse gap-2">
        {h.horn && <Key slot="row" icon="horn" label="Horn" rest={h.hornRest} look={look} press={tap('horn')} />}
        {h.mask !== 'none' && <Key slot="row" icon="vanish" label="Vanish" left={h.vanish} rest={h.vanishRest} look={look} press={tap('vanish')} />}
        {h.mask === 'idia' && <Key slot="row" icon="ceasefire" label="Stop fire" left={h.pause} rest={h.pauseRest} look={look} press={tap('pause')} />}
        {h.near && h.arms.length > 0 && <Key slot="row" icon="lock" label="Lock" on={h.lock} look={look} press={tap('lock')} />}
      </div>
    </>}
    {h.prompt && <Key slot="prompt" label={h.prompt} look={look} press={tap('use')} />}
    <button aria-label="Pause" className="pointer-events-auto absolute top-4 right-4 grid size-12 place-items-center rounded-full border border-white/40 bg-night/40" onClick={() => ctl.input?.pause(true)}><Icon name="pause" /></button>
  </div>;
}
