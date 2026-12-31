'use client';
import { useEffect, useRef, type PointerEvent as PE, type ReactNode } from 'react';
import { at } from '@/lib/mobile';
import { push, type Spot } from '@/lib/stick';

const P: Record<string, ReactNode> = {
  blade: <path d="M20 4 9.5 14.5M20 4l-1 5-7.5 7.500M20 4l-5 1-7.5 7.500M6 12l6 6M8.5 15.5 4 20" />,
  heavy: <path d="M13 3 4.5 13H11l-1 8 9-11h-6.500z" />,
  gun: <path d="M3 9h14l4-1v3h-6l-1 2h-3l-1 5H6l1-6H3zM17 9V7" />,
  aim: <path d="M12 2v5M12 17v5M2 12h5M17 12h5M12 19a7 7 0 1 0 0-14 7 7 0 0 0 0 14z" />,
  dodge: <path d="m5 6 6 6-6 6M13 6l6 6-6 6" />,
  swap: <path d="M4 8h15l-4-4M20 16H5l4 4" />,
  lock: <path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M12 13.500a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z" />,
  horn: <path d="M3 10v4l4 .5L18 19V5L7 9.500zM7 9.500v5M21 9.500v5M8 15l1 5h3l-1-3.8" />,
  vanish: <path d="M3 3l18 18M9.9 5.200A10 10 0 0 1 12 5c6 0 9.5 7 9.5 7a16 16 0 0 1-3 3.800M6.2 6.700A16 16 0 0 0 2.5 12S6 19 12 19a9.5 9.5 0 0 0 4.5-1.200M10 10a3 3 0 0 0 4 4" />,
  ceasefire: <path d="M12 3 4.5 6v5.500c0 4.5 3 7.8 7.5 9.5 4.5-1.7 7.5-5 7.5-9.500V6zM10 9v6M14 9v6" />,
  jump: <path d="M12 20V5M6 11l6-6 6 6" />,
  crouch: <path d="M12 4v11M6 9l6 6 6-6M5 20h14" />,
  reload: <path d="M20 12a8 8 0 1 1-2.5-5.800L20 8.500M20 3.500v5h-5" />,
  bomb: <path d="M12 21a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM10 9V6h4v3M14 6h3l1.500 4" />,
  pause: <path d="M8 5v14M16 5v14" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
};
export type IconName = 'blade' | 'heavy' | 'gun' | 'aim' | 'dodge' | 'swap' | 'lock' | 'horn' | 'vanish' | 'ceasefire' | 'jump' | 'crouch' | 'reload' | 'bomb' | 'pause' | 'menu';
export const Icon = ({ name, className = 'size-6' }: { name: IconName; className?: string }) => <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{P[name]}</svg>;

/** One finger turns the view. It may start on the open screen or on any button, so a thumb never has to let go to aim. */
export interface Look { down: (e: PE) => void; move: (e: PE) => void; up: (id: number) => void }
export function useLook(turn: (dx: number, dy: number) => void): Look {
  const eye = useRef<{ id: number; x: number; y: number } | null>(null);
  return {
    down: (e) => { if (!eye.current) eye.current = { id: e.pointerId, ...at(e) }; e.currentTarget.setPointerCapture(e.pointerId); },
    move: (e) => { const l = eye.current; if (l?.id !== e.pointerId) return; const p = at(e); turn((p.x - l.x) * 2.4, (p.y - l.y) * 2.4); l.x = p.x; l.y = p.y; },
    up: (id) => { if (eye.current?.id === id) eye.current = null; },
  };
}

/** The walking stick. It comes to wherever the thumb lands, follows a thumb that strays too far, and goes home when let go. `walk` gets the push, 1 at the edge. */
export function Stick({ className, walk, stop }: { /** Where it rests, and its rim. */ className: string; walk: (x: number, y: number) => void; stop: () => void }) {
  const held = useRef<{ id: number; base: Spot; home: Spot } | null>(null), ring = useRef<HTMLDivElement>(null), knob = useRef<HTMLDivElement>(null);
  const place = (el: HTMLElement | null, x: number, y: number) => { if (el) el.style.transform = `translate(${x}px, ${y}px)`; };
  const down = (e: PE) => {
    if (held.current || !ring.current) return;
    const r = ring.current.getBoundingClientRect(), home = at({ clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 }), base = at(e);
    held.current = { id: e.pointerId, base, home }; e.currentTarget.setPointerCapture(e.pointerId);
    place(ring.current, base.x - home.x, base.y - home.y);
  };
  const move = (e: PE) => {
    const s = held.current; if (s?.id !== e.pointerId) return;
    const p = push(s.base, at(e)), k = 38 / Math.max(1, Math.hypot(p.x, p.y)); s.base = p.base;
    place(ring.current, s.base.x - s.home.x, s.base.y - s.home.y); place(knob.current, p.x * k, p.y * k); walk(p.x, p.y);
  };
  const up = (e: PE) => { if (held.current?.id !== e.pointerId) return; held.current = null; place(ring.current, 0, 0); place(knob.current, 0, 0); stop(); };
  return <div data-stick className="pointer-events-auto absolute bottom-0 left-0 h-3/5 w-2/5 touch-none" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
    <div ref={ring} className={`absolute grid size-28 place-items-center rounded-full bg-night/40 ${className}`}><div ref={knob} className="size-12 rounded-full bg-frost/80" /></div>
  </div>;
}

/**
 * A round button. `slot` places it: "main" sits in the corner under the thumb, "side", "diag" and "top" curve around it, "row" is laid out by its parent, and "prompt" is a worded button by the left thumb.
 * Sizes and places are in globals.css.
 */
export function Key({ icon, label, slot, look, press, release, on, rest = 0, left = 0, note }: { icon?: IconName; label: string; slot: 'main' | 'side' | 'diag' | 'top' | 'row' | 'prompt'; look: Look; press: () => void; release?: () => void; on?: boolean; /** Seconds until it can be used again. */ rest?: number; /** Seconds it still works for. */ left?: number; note?: ReactNode }) {
  const held = useRef<number | null>(null), end = (id: number) => { if (held.current !== id) return; held.current = null; look.up(id); release?.(); }, last = useRef(end);
  useEffect(() => { last.current = end; });
  // A button can go away under the finger, and then no "up" ever comes.
  useEffect(() => () => { if (held.current !== null) last.current(held.current); }, []);
  const lit = on || left > 0;
  return <button aria-label={label} aria-pressed={on} data-slot={slot} className={`key ${slot === 'prompt' ? 'bg-frost px-4 text-left text-lg leading-tight font-bold text-night' : lit ? 'bg-ember/85 text-night' : 'bg-night/40'} ${rest > 0 && !lit ? 'text-ash' : ''}`}
    onPointerDown={(e) => { if (held.current !== null) return; held.current = e.pointerId; look.down(e); press(); }} onPointerMove={look.move} onPointerUp={(e) => end(e.pointerId)} onPointerCancel={(e) => end(e.pointerId)}>
    {left || rest ? <b className="text-lg tabular-nums">{left || rest}</b> : icon ? <Icon name={icon} className="size-[46%]" /> : label}
    {note !== undefined && <span className="absolute inset-x-0 bottom-[8%] text-center text-xs leading-none font-bold tabular-nums">{note}</span>}
  </button>;
}
