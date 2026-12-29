'use client';
import { at } from '@/lib/mobile';
import { useReducer, useRef, useSyncExternalStore, type PointerEvent as PE } from 'react';
import { quit, rt } from '@/game/client/runtime';
import { useGame, type Hud as H } from '@/game/client/store';
import { live2d } from '@/game/render/Scene';
import { FULL_HP, MODES, PHASE, TEAM_NAMES } from '@/game/sim/modes';
import { Btn } from '@/game/sim/player';
import { Icon, Key, useLook } from './Keys';

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const coarse = () => matchMedia('(pointer: coarse)');

export function Hud() {
  const h = useGame((s) => s.hud), mode = useGame((s) => s.mode), board = useGame((s) => s.scoreboard), online = useGame((s) => s.online);
  const touch = useSyncExternalStore((f) => { const m = coarse(); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, () => coarse().matches, () => false);
  const guide = useGame((s) => s.settings.guide), m = MODES[mode], over = h?.phase === PHASE.over;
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
        {guide && h.alive && !h.scoped && <div id="arena-edge" className="way-edge" style={{ display: 'none' }} aria-hidden />}
        <Announce />
        {h.can && h.alive && <div className="absolute top-[62%] left-1/2 w-60 -translate-x-1/2 text-center">{!touch && <p>Hold F to {h.can === 'plant' ? 'plant the keg' : 'defuse'}</p>}{h.use > 0 && <div className="mt-2 h-2 bg-night/70"><div className="h-full bg-ember" style={{ width: `${h.use * 100}%` }} /></div>}</div>}
        {!h.alive && <div className="absolute top-[58%] w-full text-center"><p className="font-display text-5xl">You have fallen</p><p className="mt-1 text-lg">{m.respawn > 0 ? (h.respawn > 0 ? `Back in ${h.respawn}` : 'Returning') : 'Watch for the next round'}</p></div>}
        {h.alive && <Vitals h={h} />}
        {touch && <Touch h={h} />}
        {board && <Board over={false} h={h} />}
        <p className="absolute bottom-2 left-1/2 -translate-x-1/2 text-xs text-frost/60 tabular-nums">{h.fps} FPS{online && `, ${h.ping} ms`}</p>
      </>}
    </div>
  );
}

function Crosshair({ h }: { h: H }) {
  if (h.melee) return <div className="absolute top-1/2 left-1/2 size-1.5 -translate-1/2 rounded-full bg-frost" />;
  const gap = 4 + h.spread * (document.getElementById('stage')?.clientHeight ?? innerHeight) * 0.75, bar = 'absolute bg-frost shadow-[0_0_2px_#000]';
  return (
    <div className="absolute top-1/2 left-1/2 transition-opacity duration-100" style={{ opacity: h.ads > 0.6 && !h.weapon.includes('Warbow') ? 0 : 0.9 }}>
      <i className={`${bar} h-0.5 w-2.5 -translate-y-1/2`} style={{ left: gap }} /><i className={`${bar} h-0.5 w-2.5 -translate-y-1/2`} style={{ right: gap }} />
      <i className={`${bar} h-2.5 w-0.5 -translate-x-1/2`} style={{ top: gap }} /><i className={`${bar} h-2.5 w-0.5 -translate-x-1/2`} style={{ bottom: gap }} />
    </div>
  );
}

function Top({ h, mode }: { h: H; mode: keyof typeof MODES }) {
  const guide = useGame((s) => s.settings.guide), roster = useGame((s) => s.roster), m = MODES[mode], mine = h.myTeam === 1 ? 1 : 0;
  const best = [...roster].sort((a, b) => b.kills - a.kills), my = roster.find((r) => r.id === h.me);
  const left = m.teams ? h.scores[mine] : my?.kills ?? 0, right = m.teams ? h.scores[1 - mine] : best.find((r) => r.id !== h.me)?.kills ?? 0;
  return (
    <div className="absolute top-3 left-1/2 flex -translate-x-1/2 flex-col items-center gap-1 pt-[var(--safe-top)]">
      <div className="flex items-center gap-5 tabular-nums"><span className="w-14 text-right text-4xl font-bold text-ours">{left}</span><span className={`text-2xl ${h.keg ? 'text-theirs' : ''}`}>{clock(h.timer)}</span><span className="w-14 text-4xl font-bold text-theirs">{right}</span></div>
      <p className="text-sm whitespace-nowrap">{mode === 'snd' ? (h.keg ? `Keg burning at ${h.keg}` : h.attackers === h.myTeam ? 'Plant the keg at A or B' : 'Defend A and B') : m.teams ? `${TEAM_NAMES[mine]}, first to ${m.limit}` : `First to ${m.limit}`}</p>
      {guide && h.alive && <p id="arena-way" className="invisible flex items-center gap-2 text-lg font-bold whitespace-nowrap text-ember"><svg viewBox="0 0 24 24" className="size-6 shrink-0" fill="currentColor" stroke="#0d1014" strokeWidth="1.5" strokeLinejoin="round" aria-hidden><path d="M12 2 21 20 12 15.500 3 20z" /></svg><span /></p>}
      {h.points.length > 0 && <div className="mt-1 flex gap-3">{h.points.map((p) => { const c = (t: number) => (t < 0 ? '#d9d4c8' : t === h.myTeam ? 'var(--color-ours)' : 'var(--color-theirs)'); return <div key={p.id} className="relative grid size-8 place-items-center border-2 bg-night/60 font-bold" style={{ borderColor: c(p.owner), color: c(p.owner) }}><div className="absolute inset-x-0 bottom-0 opacity-35" style={{ height: `${p.progress * 100}%`, background: c(p.by) }} /><span className="relative">{p.id}</span></div>; })}</div>}
    </div>
  );
}

function Vitals({ h }: { h: H }) {
  return (
    <>
      <div className="absolute bottom-6 left-6 w-52 pb-[var(--safe-bottom)] pointer-coarse:top-[max(0.75rem,var(--safe-top))] pointer-coarse:left-[max(1.5rem,var(--safe-left))] pointer-coarse:bottom-auto pointer-coarse:w-32">
        <div className="text-4xl font-bold tabular-nums">{h.hp}</div>
        <div className="mt-1 h-2 bg-night/70"><div className={`h-full transition-[width] ${h.hp < FULL_HP * 0.35 ? 'bg-theirs' : 'bg-frost'}`} style={{ width: `${(h.hp / FULL_HP) * 100}%` }} /></div>
        {h.shield && <p className="mt-1 text-sm text-ours">Spawn protection</p>}
      </div>
      <div className="absolute right-6 bottom-6 text-right pb-[var(--safe-bottom)] pointer-coarse:top-[max(0.75rem,var(--safe-top))] pointer-coarse:right-[calc(4.25rem+var(--safe-right))] pointer-coarse:bottom-auto">
        {!h.melee && <div className="tabular-nums"><span className={`text-5xl font-bold ${h.mag === 0 ? 'text-theirs' : ''}`}>{h.mag}</span><span className="text-2xl text-frost/75"> / {h.reserve}</span></div>}
        <p className="text-lg">{h.weapon}</p><p className="text-sm text-frost/65 pointer-coarse:hidden">{h.other}</p>
        {(h.reloading > 0 || h.charge > 0) && <div className="mt-1 ml-auto h-1.5 w-40 bg-night/70"><div className="h-full bg-ember" style={{ width: `${(h.reloading || h.charge) * 100}%` }} /></div>}
      </div>
    </>
  );
}

function Feed() {
  const feed = useGame((s) => s.feed), team = useGame((s) => s.hud?.myTeam);
  return <ul className="absolute top-3 right-4 flex flex-col items-end gap-1 text-sm pointer-coarse:top-[calc(5rem+var(--safe-top))] pointer-coarse:right-auto pointer-coarse:left-[max(1.5rem,var(--safe-left))] pointer-coarse:items-start">{feed.map((f) => <li key={f.key} className={`px-2 py-0.5 ${f.mine ? 'bg-night/75' : 'bg-night/35'}`}><b className={f.byTeam === team ? 'text-ours' : 'text-theirs'}>{f.by}</b> <span className="text-frost/75">{f.weapon}{f.head && ', headshot'}</span> <b className={f.toTeam === team ? 'text-ours' : 'text-theirs'}>{f.to}</b></li>)}</ul>;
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
function Touch({ h }: { h: H }) {
  const stick = useRef<{ id: number; x: number; y: number } | null>(null), knob = useRef<HTMLDivElement>(null), look = useLook((x, y) => rt.input?.look(x, y)), [, redraw] = useReducer((n: number) => n + 1, 0);
  const set = (bits: number, on: boolean) => { if (rt.input) rt.input.touch.b = on ? rt.input.touch.b | bits : rt.input.touch.b & ~bits; };
  const hold = (bits: number) => ({ look, press: () => { rt.input?.latch(bits); set(bits, true); }, release: () => set(bits, false) }), tap = (bits: number) => ({ look, press: () => rt.input?.latch(bits) });
  const toggle = (bits: number) => ({ look, on: !!((rt.input?.touch.b ?? 0) & bits), press: () => { set(bits, !((rt.input?.touch.b ?? 0) & bits)); redraw(); } });
  const move = (e: PE) => {
    const s = stick.current, i = rt.input; if (!s || s.id !== e.pointerId || !i) return;
    const p = at(e), dx = Math.max(-1, Math.min(1, (p.x - s.x) / 55)), dy = Math.max(-1, Math.min(1, (p.y - s.y) / 55));
    i.touch.mx = dx; i.touch.mz = -dy; if (dy < -0.92) i.touch.b |= Btn.sprint; else i.touch.b &= ~Btn.sprint;
    if (knob.current) knob.current.style.transform = `translate(${dx * 38}px, ${dy * 38}px)`;
  };
  const drop = () => { stick.current = null; if (rt.input) { rt.input.touch.mx = rt.input.touch.mz = 0; rt.input.touch.b &= ~Btn.sprint; } if (knob.current) knob.current.style.transform = ''; };
  return (
    <div className="controls arena" onContextMenu={(e) => e.preventDefault()}>
      <div className="pointer-events-auto absolute inset-y-0 right-0 w-1/2 touch-none" onPointerDown={look.down} onPointerMove={look.move} onPointerUp={(e) => look.up(e.pointerId)} onPointerCancel={(e) => look.up(e.pointerId)} />
      <div className="pointer-events-auto absolute bottom-0 left-0 h-3/5 w-2/5 touch-none" onPointerDown={(e) => { stick.current = { id: e.pointerId, ...at(e) }; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={move} onPointerUp={drop} onPointerCancel={drop}>
        <div className="absolute bottom-10 left-10 grid size-28 place-items-center rounded-full border border-frost/30 bg-night/30"><div ref={knob} className="size-12 rounded-full bg-frost/45" /></div>
      </div>
      {h.alive && <>
        <Key slot="main" icon={h.melee ? 'blade' : 'gun'} label="Fire" {...hold(Btn.fire)} />
        {h.melee ? <Key key="cleave" slot="diag" icon="heavy" label="Cleave" {...hold(Btn.aim)} /> : <Key key="aim" slot="diag" icon="aim" label="Aim" {...toggle(Btn.aim)} />}
        <Key slot="top" icon="jump" label="Jump" {...tap(Btn.jump)} />
        <Key slot="side" icon="crouch" label="Crouch" {...toggle(Btn.crouch)} />
        {/* Under the ammunition they belong to; Reload only when there is something to load. */}
        <div className="absolute top-[5.6rem] right-4 flex flex-row-reverse gap-2">
          <Key slot="row" icon="swap" label={`Swap to ${h.other}`} look={look} press={() => { set(Btn.aim, false); rt.input?.swap(); }} />
          {h.canReload && <Key slot="row" icon="reload" label="Reload" {...tap(Btn.reload)} />}
        </div>
        {h.can && <Key slot="prompt" label={h.can === 'plant' ? 'Hold to plant the keg' : 'Hold to defuse'} {...hold(Btn.use)} />}
      </>}
      <button aria-label="Menu" className="pointer-events-auto absolute top-3 right-3 grid size-12 place-items-center rounded-full border border-white/40 bg-night/40" onClick={() => useGame.getState().set({ menuOpen: true })}><Icon name="menu" /></button>
    </div>
  );
}
