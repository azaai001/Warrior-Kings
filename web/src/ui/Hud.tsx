'use client';
import { useEffect, useReducer, useState, useSyncExternalStore } from 'react';
import { quit, rt } from '@/game/client/runtime';
import { useGame, type Hud as H } from '@/game/client/store';
import { live2d } from '@/game/render/Scene';
import { FULL_HP, MODES, PHASE, TEAM_NAMES } from '@/game/sim/modes';
import { Btn } from '@/game/sim/player';
import { Icon, Key, Stick, useLook } from './Keys';
import { Purse, RewardFlash, RewardSummary } from './Purse';

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const coarse = () => matchMedia('(pointer: coarse)');

/** The code of a match among friends. Pressing it copies a link that leads straight there. */
export function Invite({ held = false }: { /** The mouse is held by the fight, so nothing here can be pressed. */ held?: boolean }) {
  const code = useGame((s) => s.code), [copied, setCopied] = useState(false); if (!code) return null;
  const copy = () => { const u = new URL(location.href); u.search = `?with=${code}`; u.hash = ''; navigator.clipboard?.writeText(u.href).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }, () => {}); };
  if (held) return <p className={`${PANEL} flex min-h-11 items-center gap-2 px-3 text-lg`}><span className="short:sr-only">Friends’ code</span> <b className="tracking-widest">{code}</b><span className="text-base text-ash short:hidden">M to copy a link</span></p>;
  return <button onClick={copy} className={`${PANEL} pointer-events-auto flex min-h-11 items-center gap-2 px-3 text-lg hover:bg-night`}><span className="short:sr-only">Friends’ code</span> <b className="tracking-widest">{code}</b><span className={`text-base text-ash ${copied ? '' : 'short:sr-only'}`} aria-live="polite">{copied ? 'Link copied' : 'Copy link'}</span></button>;
}

export function Hud() {
  const h = useGame((s) => s.hud), mode = useGame((s) => s.mode), board = useGame((s) => s.scoreboard), online = useGame((s) => s.online);
  const touch = useSyncExternalStore((f) => { const m = coarse(); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, () => coarse().matches, () => false);
  const guide = useGame((s) => s.settings.guide), m = MODES[mode], over = h?.phase === PHASE.over;
  return (
    <div className="hud pointer-events-none fixed inset-0 z-10 select-none">
      <div className={`markers absolute inset-0 overflow-hidden ${over ? 'hidden' : ''}`} ref={(el) => { rt.markers = el; }} />
      <div ref={(el) => { live2d.compass = el; }} className="hurt-arcs" aria-hidden />
      <div ref={(el) => { live2d.hit = el; }} className="absolute top-1/2 left-1/2 size-7 opacity-0" aria-hidden><svg viewBox="0 0 28 28" stroke="currentColor" strokeWidth="2.4"><path d="M3 3l7 7M25 3l-7 7M3 25l7-7M25 25l-7-7" /></svg></div>
      {h && over && <Board over h={h} />}
      {h && !over && <>
        {h.scoped && <Spyglass foe={!!h.foe} />}
        {h.alive && !h.scoped && <Crosshair h={h} />}
        {h.alive && !h.melee && <Ammo h={h} touch={touch} />}
        {h.alive && h.foe && <p className="absolute top-[calc(50%+2.4rem)] left-1/2 -translate-x-1/2 text-lg leading-none font-bold whitespace-nowrap text-theirs">{h.foe}</p>}
        {guide && h.alive && !h.can && h.cover && <p className={`${PANEL} absolute top-[68%] left-1/2 -translate-x-1/2 px-3 py-1 text-lg leading-tight whitespace-nowrap short:text-base`}>{h.cover === 'near' ? <>{!touch && <b className="mr-2 bg-frost px-1.5 text-night">C</b>}{touch ? 'Crouch to take cover' : 'Take cover'}</> : 'In cover. Aim to look over'}</p>}
        <Top h={h} mode={mode} />
        <div className="absolute top-[max(0.6rem,var(--safe-top))] left-[max(0.8rem,var(--safe-left))] flex flex-col items-start gap-2">
          {!touch && <button onClick={() => rt.input?.menu()} className={`${PANEL} pointer-events-auto flex min-h-11 items-center gap-2.5 px-3 text-lg font-bold hover:bg-night`}><Icon name="menu" className="size-5" />Menu<b className="bg-frost px-1.5 text-base leading-snug text-night">M</b></button>}
          <Purse compact />
          <Invite held={!touch} />
        </div>
        <RewardFlash />
        <Feed />
        {guide && h.alive && !h.scoped && <div id="arena-edge" className="way-edge" style={{ display: 'none' }} aria-hidden />}
        <Announce />
        {h.can && h.alive && <div className="absolute top-[62%] left-1/2 w-60 -translate-x-1/2 text-center">{!touch && <p>Hold F to {h.can === 'plant' ? 'plant the keg' : 'defuse'}</p>}{h.use > 0 && <div className="mt-2 h-2 bg-night/70"><div className="h-full bg-ember" style={{ width: `${h.use * 100}%` }} /></div>}</div>}
        {!h.alive && <div className="absolute top-[58%] w-full text-center"><p className="font-display text-5xl">You have fallen</p>{h.killer && <p className="mt-1 text-xl font-bold text-theirs">{h.killer}</p>}<p className="mt-1 text-lg">{m.respawn > 0 ? (h.respawn > 0 ? `Back in ${h.respawn}` : 'Returning') : 'Watch for the next round'}</p></div>}
        {h.alive && <Vitals h={h} />}
        {touch && <Touch h={h} />}
        {board && <Board over={false} h={h} />}
        {online && <p className="absolute bottom-2 left-1/2 -translate-x-1/2 text-sm tabular-nums">{h.ping} ms</p>}
      </>}
    </div>
  );
}

/** Rounds left beside the crosshair, where the eyes already are, and how long a reload still takes. */
function Ammo({ h, touch }: { h: H; touch: boolean }) {
  const bow = h.weapon.includes('Warbow'), empty = h.mag === 0, low = h.mag <= Math.max(1, h.size * 0.25) && h.size > 1, spent = empty && h.reserve === 0;
  const note = spent ? 'Out of ammo. Swap weapon' : h.reloading || bow ? null : empty ? 'Reload' : low && h.reserve > 0 ? 'Low ammo' : low ? 'Last rounds' : null;
  return (
    <>
      <p className={`absolute top-[calc(50%+1rem)] left-[calc(50%+3.4rem)] leading-none whitespace-nowrap tabular-nums ${low || spent ? 'text-theirs' : ''}`}><b className="text-2xl">{bow ? h.mag + h.reserve : h.mag}</b><span className="text-base"> {bow ? 'arrows' : `/ ${h.reserve}`}</span></p>
      {h.reloading > 0 && !bow ? <div role="status" className={`${PANEL} absolute top-[calc(50%+4.4rem)] left-1/2 w-44 -translate-x-1/2 px-3 pt-1.5 pb-2`}><p className="flex justify-between leading-tight"><b>Reloading</b><span className="tabular-nums">{h.wait.toFixed(1)} s</span></p><div className="mt-1 h-1.5 bg-frost/20"><div className="h-full bg-ember" style={{ width: `${h.reloading * 100}%` }} /></div></div>
        : note && <p className="absolute top-[calc(50%+4.4rem)] left-1/2 -translate-x-1/2 text-lg leading-tight font-bold whitespace-nowrap text-theirs">{!touch && !spent && h.canReload && <b className="mr-2 bg-frost px-1.5 text-night [text-shadow:none]">R</b>}{note}</p>}
    </>
  );
}

/** The view down the scope: a dark tube, a soft shadow inside it, and hairs that thin towards the middle. */
function Spyglass({ foe }: { foe: boolean }) {
  return (
    <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_33vmin,#0506078c_39vmin,#050607_41.5vmin,#1c1e21_41.7vmin,#3a3d42_42.2vmin,#141518_43vmin,#050607_43.3vmin)]">
      <svg viewBox="-100 -100 200 200" className="absolute top-1/2 left-1/2 size-[83vmin] -translate-1/2" stroke="#0a0a0a" aria-hidden>
        <path d="M-100 0H-34M34 0H100M0 100V34" strokeWidth="1.5" /><path d="M-34 0H-3M3 0H34M0 34V3M0 -34V-3M-10 -1.6V1.6M-20 -1.6V1.6M10 -1.6V1.6M20 -1.6V1.6M-1.6 10H1.6M-1.6 20H1.6" strokeWidth="0.4" />
        <circle r="0.8" stroke="none" className={foe ? 'fill-theirs' : 'fill-ember'} />
      </svg>
    </div>
  );
}

function Crosshair({ h }: { h: H }) {
  if (h.melee) return <div className="absolute top-1/2 left-1/2 size-1.5 -translate-1/2 rounded-full bg-frost" />;
  const sights = h.ads > 0.6 && !h.weapon.includes('Warbow'), tint = h.foe ? 'bg-theirs' : h.blocked ? 'bg-ash' : 'bg-frost';
  if (sights) return <div className={`absolute top-1/2 left-1/2 size-1.5 -translate-1/2 rounded-full shadow-[0_0_3px_#000] ${h.foe ? 'bg-theirs' : h.blocked ? 'bg-ash' : 'bg-ember'}`} />;
  const gap = 4 + h.spread * (document.getElementById('stage')?.clientHeight ?? innerHeight) * 0.83, bar = `absolute ${tint} shadow-[0_0_2px_#000]`;
  return (
    <div className="absolute top-1/2 left-1/2 opacity-90">
      <i className={`${bar} h-0.5 w-2.5 -translate-y-1/2`} style={{ left: gap }} /><i className={`${bar} h-0.5 w-2.5 -translate-y-1/2`} style={{ right: gap }} />
      <i className={`${bar} h-2.5 w-0.5 -translate-x-1/2`} style={{ top: gap }} /><i className={`${bar} h-2.5 w-0.5 -translate-x-1/2`} style={{ bottom: gap }} />
    </div>
  );
}

const PANEL = 'bg-night/85 [text-shadow:none]';

/** Score, clock and what is being fought over, in one panel. */
function Top({ h, mode }: { h: H; mode: keyof typeof MODES }) {
  const guide = useGame((s) => s.settings.guide), roster = useGame((s) => s.roster), m = MODES[mode], mine = h.myTeam === 1 ? 1 : 0;
  const best = [...roster].sort((a, b) => b.kills - a.kills), my = roster.find((r) => r.id === h.me);
  const left = m.teams ? h.scores[mine] : my?.kills ?? 0, right = m.teams ? h.scores[1 - mine] : best.find((r) => r.id !== h.me)?.kills ?? 0;
  const c = (t: number) => (t < 0 ? 'var(--color-frost)' : t === h.myTeam ? 'var(--color-ours)' : 'var(--color-theirs)'), held = (t: number) => (t < 0 ? 'held by nobody' : t === h.myTeam ? 'held by Benin' : 'held by the enemy');
  const bar = (n: number, cls: string) => <div className="flex h-1.5 flex-1 bg-frost/20"><div className={cls} style={{ width: `${Math.min(1, n / m.limit) * 100}%` }} /></div>, label = 'sr-only text-base leading-none md:not-sr-only';
  return (
    <div className="absolute top-[max(0.6rem,var(--safe-top))] left-1/2 flex -translate-x-1/2 flex-col items-center gap-2">
      <div className={`${PANEL} w-[clamp(15rem,38cqw,26rem)] px-3 pt-2 pb-2.5`}>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center leading-none tabular-nums">
          <p className="flex items-baseline gap-2 text-ours"><b className="text-4xl leading-none short:text-3xl">{left}</b><span className={label}>{m.teams ? 'Benin' : 'You'}</span></p>
          <b className={`text-3xl leading-none short:text-2xl ${h.keg ? 'text-theirs' : ''}`}>{clock(h.timer)}</b>
          <p className="flex flex-row-reverse items-baseline gap-2 text-theirs"><b className="text-4xl leading-none short:text-3xl">{right}</b><span className={label}>{m.teams ? 'British' : 'Best rival'}</span></p>
        </div>
        <div className="mt-2 flex items-center gap-2.5">
          {bar(left, 'ml-auto bg-ours')}
          {h.points.length > 0 && <div className="flex gap-1.5">{h.points.map((p) => <div key={p.id} role="img" aria-label={`${p.id}, ${held(p.owner)}`} className="relative grid size-7 place-items-center border-2 leading-none font-bold short:size-6" style={{ borderColor: c(p.owner), color: p.progress > 0.5 ? 'var(--color-night)' : c(p.owner) }}><div className="absolute inset-x-0 bottom-0" style={{ height: `${p.progress * 100}%`, background: c(p.by) }} /><span className="relative">{p.id}</span></div>)}</div>}
          {bar(right, 'bg-theirs')}
        </div>
        {mode === 'snd' && <p className="mt-2 text-center leading-none">{h.keg ? `Keg burning at ${h.keg}` : h.attackers === h.myTeam ? 'Plant the keg at A or B' : 'Defend A and B'}</p>}
      </div>
      {guide && h.alive && <p id="arena-way" className="invisible flex items-center gap-2 px-3 py-1 text-lg leading-tight font-bold whitespace-nowrap short:text-base"><svg viewBox="0 0 24 24" className="size-5 shrink-0 text-night" fill="currentColor" aria-hidden><path d="M12 2 21 20 12 15.500 3 20z" /></svg><span className="text-night" /></p>}
    </div>
  );
}

function Vitals({ h }: { h: H }) {
  const low = h.hp < FULL_HP * 0.35, busy = h.reloading || h.charge;
  return (
    <>
      <div className={`${PANEL} absolute bottom-[max(1.4rem,var(--safe-bottom))] left-[max(1.4rem,var(--safe-left))] w-68 px-4 pt-3 pb-4 pointer-coarse:top-[max(0.6rem,var(--safe-top))] pointer-coarse:bottom-auto pointer-coarse:w-38 pointer-coarse:px-3 pointer-coarse:py-2`}>
        <p className="flex items-baseline gap-2"><b className={`text-5xl leading-none tabular-nums pointer-coarse:text-3xl pointer-coarse:leading-none ${low ? 'text-theirs' : ''}`}>{h.hp}</b><span className="text-ash">health</span></p>
        <div className="mt-2 grid grid-cols-4 gap-0.75">{[0, 1, 2, 3].map((i) => <div key={i} className="h-3.5 bg-frost/20 pointer-coarse:h-2.5"><div className={`h-full ${low ? 'bg-theirs' : 'bg-frost'}`} style={{ width: `${Math.max(0, Math.min(1, (h.hp / FULL_HP) * 4 - i)) * 100}%` }} /></div>)}</div>
        {h.armour > 0 && <div className="mt-1.5 flex items-center gap-2 leading-none text-ours pointer-coarse:text-sm"><span>Armour</span><div className="h-2 flex-1 bg-frost/20"><div className="h-full bg-ours" style={{ width: `${h.armour}%` }} /></div></div>}
        {h.shield && <p className="mt-1 leading-tight text-ours pointer-coarse:text-sm">Spawn protection</p>}
      </div>
      {/* On a touch screen the ammunition is a button, see Touch. */}
      <div className={`${PANEL} absolute right-[max(1.4rem,var(--safe-right))] bottom-[max(1.4rem,var(--safe-bottom))] px-4 py-3 text-right pointer-coarse:hidden`}>
        {!h.melee && <p className="mb-2 leading-none tabular-nums"><b className={`text-6xl leading-none ${h.mag === 0 ? 'text-theirs' : ''}`}>{h.mag}</b><span className="text-2xl text-ash"> / {h.reserve}</span></p>}
        {h.size > 1 && !h.melee && <div className="mb-2 flex h-3 gap-px" aria-hidden>{Array.from({ length: h.size }, (_, i) => <i key={i} className={`flex-1 ${i < h.mag ? (h.mag <= h.size * 0.25 ? 'bg-theirs' : 'bg-frost') : 'bg-frost/20'}`} />)}</div>}
        <p className="flex justify-end gap-1.5"><b className="bg-frost px-3 py-1 text-night">{h.weapon}</b><span className="bg-frost/15 px-3 py-1">{h.other}</span></p>
        <p className={`mt-2 flex items-center justify-end gap-1.5 text-lg leading-none ${h.bombs ? '' : 'text-ash'}`} aria-label={`Grenades: ${h.bombs}`}><b className="bg-frost px-1.5 text-base leading-snug text-night">G</b><Icon name="bomb" className="size-5" /><b className="tabular-nums">{h.bombs}</b></p>
        <div className={`mt-2 h-1.5 bg-frost/20 ${busy > 0 ? '' : 'invisible'}`}><div className="h-full bg-ember" style={{ width: `${busy * 100}%` }} /></div>
      </div>
    </>
  );
}

function Feed() {
  const feed = useGame((s) => s.feed), team = useGame((s) => s.hud?.myTeam);
  return <ul className="absolute top-3 right-4 flex flex-col items-end gap-1 text-base short:text-sm pointer-coarse:top-[calc(5.6rem+var(--safe-top))] pointer-coarse:right-auto pointer-coarse:left-[max(1.5rem,var(--safe-left))] pointer-coarse:items-start">{feed.map((f) => <li key={f.key} className={`px-2 py-0.5 [text-shadow:none] ${f.mine ? 'bg-night/90' : 'bg-night/65'}`}><b className={f.byTeam === team ? 'text-ours' : 'text-theirs'}>{f.by}</b> <span className="text-ash">{f.weapon}{f.head && ', headshot'}</span> <b className={f.toTeam === team ? 'text-ours' : 'text-theirs'}>{f.to}</b></li>)}</ul>;
}

function Announce() {
  const b = useGame((s) => s.banner);
  return b && <div key={b.key} className="banner absolute top-[29%] w-full text-center" role="status"><p className="font-display text-5xl">{b.title}</p>{b.sub && <p className="text-lg">{b.sub}</p>}</div>;
}

/** The scores. At the end of a match they wait a moment, so that the winners are seen to cheer. */
function Board({ over, h }: { over: boolean; h: H }) {
  const [open, setOpen] = useState(!over); useEffect(() => { const id = setTimeout(() => setOpen(true), 3000); return () => clearTimeout(id); }, []);
  const roster = useGame((s) => s.roster), mode = useGame((s) => s.mode), online = useGame((s) => s.online), teams = MODES[mode].teams;
  const me = roster.find((r) => r.id === h.me), sorted = [...roster].sort((a, b) => b.score - a.score || b.kills - a.kills);
  const leaders = [...roster].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
  const won = teams ? h.scores[h.myTeam] > h.scores[1 - h.myTeam] : leaders[0]?.id === h.me, tie = teams && h.scores[0] === h.scores[1];
  const table = (rows: typeof sorted, title?: string, cls = '') => (
    <table className="w-full tabular-nums">{title && <caption className={`pb-1 text-left text-xl font-bold ${cls}`}>{title}</caption>}
      <thead className="text-sm text-ash"><tr><th className="text-left font-normal">Name</th>{['Score', 'Kills', 'Deaths', 'Assists'].map((c) => <th key={c} className="w-16 text-right font-normal">{c}</th>)}</tr></thead>
      <tbody>{rows.map((r) => <tr key={r.id} className={`border-t border-frost/10 ${r.id === h.me ? 'bg-frost/15 font-bold' : ''}`}><td className="py-1">{r.name}{r.bot && <span className="font-normal text-ash"> bot</span>}</td><td className="text-right">{r.score}</td><td className="text-right">{r.kills}</td><td className="text-right">{r.deaths}</td><td className="text-right">{r.assists}</td></tr>)}</tbody></table>
  );
  const title = <h2 className="font-display text-7xl">{tie ? 'Stalemate' : won ? 'Victory' : 'Defeat'}</h2>;
  if (!open) return <div className="absolute inset-x-0 top-[12%] grid justify-items-center"><div className={`${PANEL} px-8 py-4`}>{title}</div></div>;
  return (
    <div className="pointer-events-auto absolute inset-0 z-10 grid place-items-center overflow-y-auto bg-night/85 p-4">
      <div className="flex w-full max-w-xl flex-col gap-6">
        {over && title}
        {over && <RewardSummary />}
        {teams ? [h.myTeam, 1 - h.myTeam].map((t) => <div key={t}>{table(sorted.filter((r) => r.team === t), TEAM_NAMES[t as 0 | 1], t === h.myTeam ? 'text-ours' : 'text-theirs')}</div>) : table(sorted)}
        {over && <div className="flex flex-wrap items-center gap-5"><button onClick={quit} className="bg-ember px-7 py-3 text-xl font-bold text-night hover:bg-[#f0b75f]">Back to the menu</button><p className="text-ash">{me ? `${me.score} score earned. ` : ''}{online && 'The next match starts shortly.'}</p></div>}
      </div>
    </div>
  );
}

/** Left thumb walks, right thumb looks, also while it holds Fire. */
function Touch({ h }: { h: H }) {
  const look = useLook((x, y) => rt.input?.look(x, y, useGame.getState().settings.touchLook)), [, redraw] = useReducer((n: number) => n + 1, 0);
  const set = (bits: number, on: boolean) => { if (rt.input) rt.input.touch.b = on ? rt.input.touch.b | bits : rt.input.touch.b & ~bits; };
  const hold = (bits: number) => ({ look, press: () => { rt.input?.latch(bits); set(bits, true); }, release: () => set(bits, false) }), tap = (bits: number) => ({ look, press: () => rt.input?.latch(bits) });
  const toggle = (bits: number) => ({ look, on: !!((rt.input?.touch.b ?? 0) & bits), press: () => { set(bits, !((rt.input?.touch.b ?? 0) & bits)); redraw(); } });
  const walk = (x: number, y: number) => {
    const i = rt.input; if (!i) return;
    i.touch.mx = Math.max(-1, Math.min(1, x)); i.touch.mz = Math.max(-1, Math.min(1, -y)); set(Btn.sprint, y < -0.92);
  };
  const stop = () => { if (rt.input) rt.input.touch.mx = rt.input.touch.mz = 0; set(Btn.sprint, false); };
  return (
    <div className="controls arena" onContextMenu={(e) => e.preventDefault()}>
      <div className="pointer-events-auto absolute inset-y-0 right-0 w-1/2 touch-none" onPointerDown={look.down} onPointerMove={look.move} onPointerUp={(e) => look.up(e.pointerId)} onPointerCancel={(e) => look.up(e.pointerId)} />
      <Stick className="bottom-10 left-10 border-2 border-frost/60" walk={walk} stop={stop} />
      {h.alive && <>
        <Key slot="main" icon={h.melee ? 'blade' : 'gun'} label="Fire" {...hold(Btn.fire)} />
        {h.melee ? <Key key="cleave" slot="diag" icon="heavy" label="Cleave" {...hold(Btn.aim)} /> : <Key key="aim" slot="diag" icon="aim" label="Aim" {...toggle(Btn.aim)} />}
        <Key slot="top" icon="jump" label="Jump" {...tap(Btn.jump)} />
        <Key slot="side" icon="crouch" label="Crouch" look={look} on={h.ducked} press={() => rt.input?.toggleDuck()} />
        {/* The ammunition is the reload button; it answers only when there is something to load. */}
        <button aria-label={h.melee ? h.weapon : `${h.canReload ? 'Reload, ' : ''}${h.mag} of ${h.reserve}`} aria-disabled={!h.canReload} onPointerDown={() => { if (h.canReload) rt.input?.latch(Btn.reload); }} className={`${PANEL} pointer-events-auto absolute top-[0.6rem] right-[4.4rem] flex h-14 touch-none items-center gap-2.5 px-3 tabular-nums`}>
          {h.melee ? <b className="text-lg">{h.weapon}</b> : <><span><b className={`text-3xl leading-none ${h.mag === 0 ? 'text-theirs' : ''}`}>{h.mag}</b><span className="text-lg text-ash"> / {h.reserve}</span></span><span className={h.canReload ? 'text-ember' : 'text-frost/30'}><Icon name="reload" className="size-5.5" /></span></>}
          {(h.reloading > 0 || h.charge > 0) && <span className="absolute inset-x-0 bottom-0 h-1.5 bg-night"><span className="block h-full bg-ember" style={{ width: `${(h.reloading || h.charge) * 100}%` }} /></span>}
        </button>
        <div className="absolute top-[4.4rem] right-3 flex gap-2">{h.bombs > 0 && <Key slot="row" icon="bomb" label={`Throw a grenade, ${h.bombs} left`} {...tap(Btn.bomb)} />}<Key slot="row" icon="swap" label={`Swap to ${h.other}`} look={look} press={() => { set(Btn.aim, false); rt.input?.swap(); }} /></div>
        {h.can && <Key slot="prompt" label={h.can === 'plant' ? 'Hold to plant the keg' : 'Hold to defuse'} {...hold(Btn.use)} />}
      </>}
      <button aria-label="Menu" className="pointer-events-auto absolute top-3 right-3 grid size-12 place-items-center rounded-full border-2 border-frost bg-night/60" onClick={() => useGame.getState().set({ menuOpen: true })}><Icon name="menu" /></button>
    </div>
  );
}
