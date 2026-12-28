'use client';
import { useRef, useSyncExternalStore, type PointerEvent as PE } from 'react';
import { quit, rt } from '@/game/client/runtime';
import { useGame, type Hud as H } from '@/game/client/store';
import { live2d } from '@/game/render/Scene';
import { MODES, PHASE, TEAM_NAMES } from '@/game/sim/modes';
import { Btn } from '@/game/sim/player';

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const coarse = () => matchMedia('(pointer: coarse)');

export function Hud() {
  const h = useGame((s) => s.hud), mode = useGame((s) => s.mode), board = useGame((s) => s.scoreboard), online = useGame((s) => s.online);
  const touch = useSyncExternalStore((f) => { const m = coarse(); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, () => coarse().matches, () => false);
  const m = MODES[mode], over = h?.phase === PHASE.over;
  return (
    <div className="hud pointer-events-none fixed inset-0 z-10 select-none">
      <div className={`markers absolute inset-0 overflow-hidden ${over ? 'hidden' : ''}`} ref={(el) => { rt.markers = el; }} />
      <div ref={(el) => { live2d.compass = el; }} className="absolute top-1/2 left-1/2 size-64 opacity-0"><div className="mx-auto h-3 w-20 bg-theirs [clip-path:polygon(50%_0,100%_100%,50%_65%,0_100%)]" /></div>
      <div ref={(el) => { live2d.hit = el; }} className="absolute top-1/2 left-1/2 size-7 opacity-0" aria-hidden><svg viewBox="0 0 28 28" stroke="currentColor" strokeWidth="2.4"><path d="M3 3l7 7M25 3l-7 7M3 25l7-7M25 25l-7-7" /></svg></div>
      {h && over && <Board over h={h} />}
      {h && !over && <>
        {h.scoped && <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_0,transparent_37vmin,#050607_38vmin)]"><div className="absolute top-1/2 left-1/2 h-px w-[74vmin] -translate-x-1/2 bg-black/80" /><div className="absolute top-1/2 left-1/2 h-[74vmin] w-px -translate-y-1/2 bg-black/80" /></div>}
        {h.alive && !h.scoped && <Crosshair h={h} />}
        <Top h={h} mode={mode} />
        <Feed />
        <Announce />
        {h.can && h.alive && <div className="absolute top-[62%] left-1/2 w-60 -translate-x-1/2 text-center"><p>Hold {touch ? 'Use' : 'F'} to {h.can === 'plant' ? 'plant the keg' : 'defuse'}</p>{h.use > 0 && <div className="mt-2 h-2 bg-night/70"><div className="h-full bg-ember" style={{ width: `${h.use * 100}%` }} /></div>}</div>}
        {!h.alive && <div className="absolute top-[58%] w-full text-center"><p className="font-display text-5xl">You have fallen</p><p className="mt-1 text-lg">{m.respawn > 0 ? (h.respawn > 0 ? `Back in ${h.respawn}` : 'Returning') : 'Watch for the next round'}</p></div>}
        {h.alive && <Vitals h={h} />}
        {touch && <Touch />}
        {board && <Board over={false} h={h} />}
        <p className="absolute bottom-2 left-1/2 -translate-x-1/2 text-xs text-frost/60 tabular-nums">{h.fps} FPS{online && `, ${h.ping} ms`}</p>
      </>}
    </div>
  );
}

function Crosshair({ h }: { h: H }) {
  if (h.melee) return <div className="absolute top-1/2 left-1/2 size-1.5 -translate-1/2 rounded-full bg-frost" />;
  const gap = 4 + h.spread * innerHeight * 0.75, bar = 'absolute bg-frost shadow-[0_0_2px_#000]';
  return (
    <div className="absolute top-1/2 left-1/2 transition-opacity duration-100" style={{ opacity: h.ads > 0.6 && !h.weapon.includes('Warbow') ? 0 : 0.9 }}>
      <i className={`${bar} h-0.5 w-2.5 -translate-y-1/2`} style={{ left: gap }} /><i className={`${bar} h-0.5 w-2.5 -translate-y-1/2`} style={{ right: gap }} />
      <i className={`${bar} h-2.5 w-0.5 -translate-x-1/2`} style={{ top: gap }} /><i className={`${bar} h-2.5 w-0.5 -translate-x-1/2`} style={{ bottom: gap }} />
    </div>
  );
}

function Top({ h, mode }: { h: H; mode: keyof typeof MODES }) {
  const roster = useGame((s) => s.roster), m = MODES[mode], mine = h.myTeam === 1 ? 1 : 0;
  const best = [...roster].sort((a, b) => b.kills - a.kills), my = roster.find((r) => r.id === h.me);
  const left = m.teams ? h.scores[mine] : my?.kills ?? 0, right = m.teams ? h.scores[1 - mine] : best.find((r) => r.id !== h.me)?.kills ?? 0;
  return (
    <div className="absolute top-3 left-1/2 flex -translate-x-1/2 flex-col items-center gap-1 pt-[env(safe-area-inset-top)]">
      <div className="flex items-center gap-5 tabular-nums"><span className="w-14 text-right text-4xl font-bold text-ours">{left}</span><span className={`text-2xl ${h.keg ? 'text-theirs' : ''}`}>{clock(h.timer)}</span><span className="w-14 text-4xl font-bold text-theirs">{right}</span></div>
      <p className="text-sm whitespace-nowrap">{mode === 'snd' ? (h.keg ? `Keg burning at ${h.keg}` : h.attackers === h.myTeam ? 'Plant the keg at A or B' : 'Defend A and B') : m.teams ? `${TEAM_NAMES[mine]}, first to ${m.limit}` : `First to ${m.limit}`}</p>
      {h.points.length > 0 && <div className="mt-1 flex gap-3">{h.points.map((p) => { const c = (t: number) => (t < 0 ? '#d9d4c8' : t === h.myTeam ? 'var(--color-ours)' : 'var(--color-theirs)'); return <div key={p.id} className="relative grid size-8 place-items-center border-2 bg-night/60 font-bold" style={{ borderColor: c(p.owner), color: c(p.owner) }}><div className="absolute inset-x-0 bottom-0 opacity-35" style={{ height: `${p.progress * 100}%`, background: c(p.by) }} /><span className="relative">{p.id}</span></div>; })}</div>}
    </div>
  );
}

function Vitals({ h }: { h: H }) {
  return (
    <>
      <div className="absolute bottom-6 left-6 w-52 pb-[env(safe-area-inset-bottom)] pointer-coarse:top-[max(0.75rem,env(safe-area-inset-top))] pointer-coarse:left-[max(1.5rem,env(safe-area-inset-left))] pointer-coarse:bottom-auto pointer-coarse:w-32">
        <div className="text-4xl font-bold tabular-nums">{h.hp}</div>
        <div className="mt-1 h-2 bg-night/70"><div className={`h-full transition-[width] ${h.hp < 35 ? 'bg-theirs' : 'bg-frost'}`} style={{ width: `${h.hp}%` }} /></div>
        {h.shield && <p className="mt-1 text-sm text-ours">Spawn protection</p>}
      </div>
      <div className="absolute right-6 bottom-6 text-right pb-[env(safe-area-inset-bottom)] pointer-coarse:top-[max(0.75rem,env(safe-area-inset-top))] pointer-coarse:right-[calc(4.25rem+env(safe-area-inset-right))] pointer-coarse:bottom-auto">
        {!h.melee && <div className="tabular-nums"><span className={`text-5xl font-bold ${h.mag === 0 ? 'text-theirs' : ''}`}>{h.mag}</span><span className="text-2xl text-frost/75"> / {h.reserve}</span></div>}
        <p className="text-lg">{h.weapon}</p><p className="text-sm text-frost/65 pointer-coarse:hidden">{h.other}</p>
        {(h.reloading > 0 || h.charge > 0) && <div className="mt-1 ml-auto h-1.5 w-40 bg-night/70"><div className="h-full bg-ember" style={{ width: `${(h.reloading || h.charge) * 100}%` }} /></div>}
      </div>
    </>
  );
}

function Feed() {
  const feed = useGame((s) => s.feed), team = useGame((s) => s.hud?.myTeam);
  return <ul className="absolute top-3 right-4 flex flex-col items-end gap-1 text-sm pointer-coarse:top-20">{feed.map((f) => <li key={f.key} className={`px-2 py-0.5 ${f.mine ? 'bg-night/75' : 'bg-night/35'}`}><b className={f.byTeam === team ? 'text-ours' : 'text-theirs'}>{f.by}</b> <span className="text-frost/75">{f.weapon}{f.head && ', headshot'}</span> <b className={f.toTeam === team ? 'text-ours' : 'text-theirs'}>{f.to}</b></li>)}</ul>;
}

function Announce() {
  const b = useGame((s) => s.banner);
  return b && <div key={b.key} className="banner absolute top-[29%] w-full text-center" role="status"><p className="font-display text-5xl">{b.title}</p>{b.sub && <p className="text-lg">{b.sub}</p>}</div>;
}

function Board({ over, h }: { over: boolean; h: H }) {
  const roster = useGame((s) => s.roster), mode = useGame((s) => s.mode), online = useGame((s) => s.online), teams = MODES[mode].teams;
  const me = roster.find((r) => r.id === h.me), sorted = [...roster].sort((a, b) => b.score - a.score || b.kills - a.kills);
  const leaders = [...roster].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
  const won = teams ? h.scores[h.myTeam] > h.scores[1 - h.myTeam] : leaders[0]?.id === h.me, tie = teams && h.scores[0] === h.scores[1];
  const table = (rows: typeof sorted, title?: string, cls = '') => (
    <table className="w-full tabular-nums">{title && <caption className={`pb-1 text-left text-xl font-bold ${cls}`}>{title}</caption>}
      <thead className="text-sm text-ash"><tr><th className="text-left font-normal">Name</th>{['Score', 'Kills', 'Deaths', 'Assists'].map((c) => <th key={c} className="w-16 text-right font-normal">{c}</th>)}</tr></thead>
      <tbody>{rows.map((r) => <tr key={r.id} className={`border-t border-frost/10 ${r.id === h.me ? 'bg-frost/15 font-bold' : ''}`}><td className="py-1">{r.name}{r.bot && <span className="font-normal text-ash"> bot</span>}</td><td className="text-right">{r.score}</td><td className="text-right">{r.kills}</td><td className="text-right">{r.deaths}</td><td className="text-right">{r.assists}</td></tr>)}</tbody></table>
  );
  return (
    <div className="pointer-events-auto absolute inset-0 z-10 grid place-items-center overflow-y-auto bg-night/85 p-4">
      <div className="flex w-full max-w-xl flex-col gap-6">
        {over && <h2 className="font-display text-7xl">{tie ? 'Stalemate' : won ? 'Victory' : 'Defeat'}</h2>}
        {teams ? [h.myTeam, 1 - h.myTeam].map((t) => <div key={t}>{table(sorted.filter((r) => r.team === t), TEAM_NAMES[t as 0 | 1], t === h.myTeam ? 'text-ours' : 'text-theirs')}</div>) : table(sorted)}
        {over && <div className="flex flex-wrap items-center gap-5"><button onClick={quit} className="bg-ember px-7 py-3 text-xl font-bold text-night hover:bg-[#f5a066]">Back to the hall</button><p className="text-ash">{me ? `${me.score} score earned. ` : ''}{online && 'The next match starts shortly.'}</p></div>}
      </div>
    </div>
  );
}

/** Left thumb walks, right thumb looks, also while it holds Fire. */
function Touch() {
  const stick = useRef<{ id: number; x: number; y: number } | null>(null), look = useRef<{ id: number; x: number; y: number } | null>(null), knob = useRef<HTMLDivElement>(null);
  const lookDown = (e: PE) => { if (look.current) return; look.current = { id: e.pointerId, x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); };
  const lookMove = (e: PE) => { const l = look.current; if (l?.id !== e.pointerId) return; rt.input?.look((e.clientX - l.x) * 2.4, (e.clientY - l.y) * 2.4); l.x = e.clientX; l.y = e.clientY; };
  const lookUp = (e: PE) => { if (look.current?.id === e.pointerId) look.current = null; };
  const button = (label: string, bits: number, cls: string, mode: 'hold' | 'tap' | 'toggle' = 'hold') => (
    <button className={`pointer-events-auto absolute grid touch-none place-items-center rounded-full border border-frost/40 bg-night/45 text-sm active:bg-frost/30 ${cls}`}
      onPointerMove={lookMove}
      onPointerDown={(e) => { const i = rt.input; if (!i) return; if (bits === Btn.fire) lookDown(e); e.currentTarget.setPointerCapture(e.pointerId); if (mode === 'toggle') i.touch.b ^= bits; else { i.latch(bits); if (mode === 'hold') i.touch.b |= bits; } }}
      onPointerUp={(e) => { lookUp(e); if (rt.input && mode === 'hold') rt.input.touch.b &= ~bits; }} onPointerCancel={(e) => { lookUp(e); if (rt.input && mode === 'hold') rt.input.touch.b &= ~bits; }}>{label}</button>
  );
  const move = (e: PE) => {
    const s = stick.current, i = rt.input; if (!s || s.id !== e.pointerId || !i) return;
    const dx = Math.max(-1, Math.min(1, (e.clientX - s.x) / 55)), dy = Math.max(-1, Math.min(1, (e.clientY - s.y) / 55));
    i.touch.mx = dx; i.touch.mz = -dy; if (dy < -0.92) i.touch.b |= Btn.sprint; else i.touch.b &= ~Btn.sprint;
    if (knob.current) knob.current.style.transform = `translate(${dx * 38}px, ${dy * 38}px)`;
  };
  const drop = () => { stick.current = null; if (rt.input) { rt.input.touch.mx = rt.input.touch.mz = 0; rt.input.touch.b &= ~Btn.sprint; } if (knob.current) knob.current.style.transform = ''; };
  return (
    <div className="controls" onContextMenu={(e) => e.preventDefault()}>
      <div className="pointer-events-auto absolute inset-y-0 right-0 w-1/2 touch-none" onPointerDown={lookDown} onPointerMove={lookMove} onPointerUp={lookUp} onPointerCancel={lookUp} />
      <div className="pointer-events-auto absolute bottom-0 left-0 h-3/5 w-2/5 touch-none" onPointerDown={(e) => { stick.current = { id: e.pointerId, x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={move} onPointerUp={drop} onPointerCancel={drop}>
        <div className="absolute bottom-10 left-10 grid size-28 place-items-center rounded-full border border-frost/30 bg-night/30"><div ref={knob} className="size-12 rounded-full bg-frost/45" /></div>
      </div>
      {button('Fire', Btn.fire, 'right-6 bottom-20 size-20')}{button('Aim', Btn.aim, 'right-28 bottom-28 size-16', 'toggle')}{button('Jump', Btn.jump, 'right-6 bottom-44 size-14', 'tap')}{button('Crouch', Btn.crouch, 'right-28 bottom-10 size-14', 'toggle')}{button('Reload', Btn.reload, 'right-24 bottom-48 size-14', 'tap')}{button('Use', Btn.use, 'right-48 bottom-10 size-14')}
      <button className="pointer-events-auto absolute right-48 bottom-28 grid size-14 touch-none place-items-center rounded-full border border-frost/40 bg-night/45 text-sm" onPointerDown={() => rt.input?.swap()}>Swap</button>
      <button className="pointer-events-auto absolute top-3 right-3 size-11 border border-frost/40 bg-night/45 text-sm" onClick={() => useGame.getState().set({ menuOpen: true })}>Menu</button>
    </div>
  );
}
