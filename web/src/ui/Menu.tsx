'use client';
import { useEffect, useState, type ReactNode } from 'react';
import { MATCH_SERVER, play } from '@/game/client/runtime';
import { useGame } from '@/game/client/store';
import { MODES, MODE_IDS, type ModeId } from '@/game/sim/modes';
import { MAPS, OPEN_MAPS } from '@/game/sim/level';
import { levelProgress } from '@/game/sim/progression';
import { WEAPONS } from '@/game/sim/weapons';
import { cloud, type LeaderRow } from '@/lib/cloud';
import { Armoury } from './Armoury';
import { SettingsPanel } from './Settings';
import { Market } from './Market';
import { Purse } from './Purse';
import { STORY } from '@/lib/mobile';
import { makeCode, readCode } from '@/game/sim/code';

/** The same picture as the app icon. */
const LOGO = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/icon-192.png`;
const TABS = ['Play', 'Armoury', 'Market', 'Record', 'Settings'] as const;

const EDGE = 'pl-[max(1.5rem,var(--safe-left))] pr-[max(1.5rem,var(--safe-right))] sm:pl-[max(2.75rem,var(--safe-left))] sm:pr-[max(2.75rem,var(--safe-right))]';

export function Menu() {
  const [tab, setTab] = useState<(typeof TABS)[number]>('Play');
  const { loaded, ready, error, career, set } = useGame();
  const p = levelProgress(career.xp), playing = tab === 'Play';
  return (
    <main className={`fixed inset-0 flex flex-col overflow-y-auto ${playing ? 'bg-[linear-gradient(to_bottom,rgb(28_15_12/0.88)_0,rgb(28_15_12/0.2)_28%,rgb(28_15_12/0.38)_48%,rgb(28_15_12/0.82)_72%,rgb(28_15_12/0.96)_100%)]' : 'bg-night/90'}`}>
      <header className={`${EDGE} flex flex-wrap items-center justify-between gap-x-6 gap-y-1 pt-[max(0.75rem,var(--safe-top))] pb-2 sm:pt-[max(1.25rem,var(--safe-top))] short:pt-[max(0.6rem,var(--safe-top))]`}>
        <div className="flex items-center gap-3">
          <img src={LOGO} alt="" width={52} height={52} className="size-13 short:size-10" />
          <h1 className="font-display text-2xl leading-none md:text-3xl short:text-2xl">Warrior Kings</h1>
        </div>
        <nav className="flex gap-x-3 max-md:order-last max-md:w-full md:gap-x-6" aria-label="Main">
          <a href={STORY} className="flex min-h-11 items-center border-b-3 border-transparent px-1 text-lg text-ash hover:text-frost md:text-xl short:text-lg">Story</a>
          {TABS.map((t) => <button key={t} onClick={() => setTab(t)} aria-current={t === tab ? 'page' : undefined} className={`min-h-11 border-b-3 px-1 text-lg transition-colors md:text-xl short:text-lg ${t === tab ? 'border-ember font-bold text-frost' : 'border-transparent text-ash hover:text-frost'}`}>{t}</button>)}
        </nav>
        <div className="flex items-center gap-3">
          <Purse compact />
          <span className="font-bold">Level {p.level}</span>
          <div className="hidden h-2 w-28 bg-frost/25 lg:block short:hidden"><div className="h-full bg-ember" style={{ width: `${p.fraction * 100}%` }} /></div>
          <span className="hidden text-ash tabular-nums lg:inline short:hidden">{p.fraction < 1 ? `${p.into} / ${p.need}` : 'Max'}</span>
        </div>
      </header>
      {error && <p role="alert" className="mx-[max(1.5rem,var(--safe-left))] flex items-center justify-between gap-4 bg-theirs px-4 py-2 font-bold text-night">{error}<button onClick={() => set({ error: null })} className="min-h-11 shrink-0 underline underline-offset-4">Dismiss</button></p>}
      {playing ? <Play armoury={() => setTab('Armoury')} loading={ready ? null : <div className="mt-3 max-w-sm" role="status"><div className="mb-1">{loaded < 1 ? `Loading, ${Math.round(loaded * 100)}%` : 'Opening the gate'}</div><div className="h-1.5 bg-frost/25"><div className="h-full bg-ember transition-[width]" style={{ width: `${loaded * 100}%` }} /></div></div>} />
        : tab === 'Market' ? <div className="relative min-h-0 flex-1"><Market onBack={() => setTab('Play')} /></div> : <section className={`${EDGE} min-h-0 flex-1 overflow-y-auto pt-5 pb-10`}><div className="max-w-2xl">{tab === 'Armoury' ? <Armoury /> : tab === 'Record' ? <Record /> : <SettingsPanel />}</div></section>}
    </main>
  );
}

const KEYS = [['WASD', 'Move'], ['Shift', 'Sprint'], ['C', 'Crouch, take cover'], ['V', 'See through your own eyes'], ['Space', 'Jump'], ['Left mouse', 'Fire'], ['Right mouse', 'Aim'], ['R', 'Reload'], ['G', 'Throw a grenade'], ['1, 2 or wheel', 'Switch weapon'], ['F', 'Plant or defuse'], ['Tab', 'Scores'], ['M or Esc', 'Menu']];

/** The chosen mode is spelled out over the map; choosing and starting stay in one row at the foot of the screen, always in view. */
function Play({ armoury, loading }: { armoury: () => void; loading: ReactNode }) {
  const { mode, map, set, ready, screen, loadout } = useGame(), busy = !ready || screen === 'joining', m = MODES[mode];
  return (
    <>
      <div className={`${EDGE} flex min-h-32 flex-1 overflow-y-auto`}>
        <div className="mt-auto flex w-full items-end justify-between gap-8 py-5 short:py-3">
          <div>
            <h2 className="font-display text-[clamp(2.1rem,5.9cqw,4.5rem)] leading-none text-balance">{m.name}</h2>
            <p className="mt-2 text-lg md:text-xl short:mt-1.5 short:text-lg">{m.blurb}</p>
            {OPEN_MAPS.length > 1 && <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 short:mt-1"><div role="radiogroup" aria-label="Where to fight" className="flex">{OPEN_MAPS.map((id) => <button key={id} role="radio" aria-checked={id === map} disabled={screen === 'joining'} onClick={() => set({ map: id, error: null })} className={`min-h-11 border-2 px-3 font-bold not-first:-ml-0.5 sm:px-4 ${id === map ? 'z-1 border-frost bg-frost text-night' : 'border-ash bg-night/60 hover:border-frost'}`}>{MAPS[id].name}</button>)}</div>{MATCH_SERVER && map !== 'outpost' && <span className="text-ash">Against bots only. Online matches are at the Outpost.</span>}</div>}
            <p className="mt-2 max-w-xl text-ash short:hidden">{MAPS[map].about}</p>
            <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 short:mt-0"><span><span className="text-ash">You carry</span> <b>{WEAPONS[loadout.primary.id].name}</b> <span className="text-ash">and</span> <b>{WEAPONS[loadout.secondary.id].name}</b></span><button onClick={armoury} className="min-h-11 border-2 border-ash bg-night/60 px-4 font-bold hover:border-frost short:border-0 short:bg-transparent short:px-1 short:underline short:underline-offset-4">Change</button></p>
            {MATCH_SERVER && <Friends busy={busy} mode={mode} />}
            {loading}
          </div>
          <dl aria-label="Controls" className="hidden shrink-0 grid-cols-[auto_1fr] gap-x-4 gap-y-0.5 bg-night/85 px-4 py-3 text-[0.95rem] md:grid short:hidden pointer-coarse:hidden">{KEYS.map(([k, v]) => <div key={k} className="contents"><dt className="font-bold">{k}</dt><dd className="text-ash">{v}</dd></div>)}</dl>
        </div>
      </div>
      <div className={`${EDGE} flex shrink-0 gap-2 max-[30rem]:flex-wrap pb-[max(1.25rem,var(--safe-bottom))] sm:gap-3 md:pb-[max(2.25rem,var(--safe-bottom))] short:gap-2 short:pb-[max(1.25rem,var(--safe-bottom))]`}>
        <div role="radiogroup" aria-label="Game mode" className="grid min-w-0 flex-1 grid-cols-2 max-[30rem]:basis-full gap-2 min-[30rem]:grid-cols-[repeat(4,auto)] lg:gap-3 short:gap-1.5">
          {MODE_IDS.map((id: ModeId) => <button key={id} role="radio" aria-checked={id === mode} onClick={() => set({ mode: id })} className={`min-h-11 px-2 text-left text-sm sm:min-h-14 leading-tight font-bold transition-colors md:min-h-20 md:text-base lg:px-3 lg:text-xl short:min-h-15 short:px-1.5 short:text-[0.8rem] sm:short:px-2 sm:short:text-sm lg:short:text-base ${id === mode ? 'bg-frost text-night' : 'bg-clay hover:bg-[#623a2c]'}`}>{MODES[id].name}</button>)}
        </div>
        {MATCH_SERVER && <button disabled={busy} onClick={() => void play(mode, true)} className="min-h-14 border-2 border-frost bg-night/80 px-2 max-[30rem]:flex-1 text-base leading-tight font-bold transition-colors hover:bg-clay disabled:opacity-45 sm:max-w-28 lg:max-w-40 lg:px-4 lg:text-lg short:max-w-24 short:px-2 short:text-sm lg:short:max-w-28 lg:short:text-base">{screen === 'joining' ? 'Finding a match' : 'Find online match'}</button>}
        <button disabled={busy} onClick={() => void play(mode, false)} className="min-h-14 shrink-0 max-[30rem]:flex-1 min-[30rem]:max-w-32 bg-ember px-3 text-lg leading-tight font-bold text-night transition-colors hover:bg-[#f0b75f] disabled:opacity-45 lg:max-w-none lg:px-9 lg:text-2xl short:max-w-24 sm:short:max-w-28 short:px-2 short:text-base lg:short:max-w-none lg:short:px-5 lg:short:text-lg">Play against bots</button>
      </div>
    </>
  );
}

/** Open a match for friends, or join theirs. An invitation link fills the code in. */
function Friends({ busy, mode }: { busy: boolean; mode: ModeId }) {
  const [typed, setTyped] = useState(''), [open, setOpen] = useState(false), code = readCode(typed);
  useEffect(() => { const c = readCode(new URLSearchParams(location.search).get('with')); if (c) { setTyped(c); setOpen(true); } }, []);
  const go = 'min-h-11 border-2 border-ash bg-night/60 px-4 font-bold hover:border-frost disabled:opacity-45';
  if (!open) return <button onClick={() => setOpen(true)} className={`${go} mt-3 short:mt-1`}>Play with friends</button>;
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (code && !busy) void play(mode, true, { code, make: false }); }} className="mt-3 flex flex-wrap items-center gap-2 short:mt-1">
      <button type="button" disabled={busy} onClick={() => void play(mode, true, { code: makeCode(), make: true })} className={go}>Open a match for friends</button>
      <label className="flex items-center gap-2"><span>or join with a code</span><input value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={8} autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="ABC23" className="min-h-11 w-28 border border-frost/30 bg-night/60 px-3 text-lg font-bold uppercase" /></label>
      <button disabled={busy || !code} className={go}>Join</button>
    </form>
  );
}

function Record() {
  const { career: c, account } = useGame();
  const [rows, setRows] = useState<LeaderRow[] | null>(null), [failed, setFailed] = useState(false), [email, setEmail] = useState(''), [note, setNote] = useState('');
  useEffect(() => { if (cloud.enabled) cloud.leaderboard().then(setRows).catch(() => setFailed(true)); }, []);
  const stats: [string, string | number][] = [['Level', levelProgress(c.xp).level], ['Matches', c.matches], ['Wins', c.wins], ['Kills', c.kills], ['Deaths', c.deaths], ['Kills per death', (c.kills / Math.max(1, c.deaths)).toFixed(2)], ['Headshots', c.headshots]];
  return (
    <div className="flex flex-col gap-8">
      <dl className="grid grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-3">{stats.map(([k, v]) => <div key={k}><dt className="text-ash">{k}</dt><dd className="text-3xl font-bold tabular-nums">{v}</dd></div>)}</dl>
      {!cloud.enabled && <p className="text-ash">Progress is saved in this browser. Accounts and the leaderboard appear once a Supabase project is connected.</p>}
      {cloud.enabled && (account
        ? <p className="flex flex-wrap items-center gap-4 text-ash">Signed in as {account}<button className="border-b border-ash text-frost" onClick={() => void cloud.signOut()}>Sign out</button></p>
        : <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); cloud.signIn(email).then(() => setNote('Check your inbox for a sign-in link.')).catch((x: Error) => setNote(x.message)); }}>
            <label className="flex flex-col gap-1">Sign in to keep online progress. An account starts its own purse: what you earned as a guest stays in this browser.<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className="w-72 border border-frost/30 bg-night/60 px-3 py-2" /></label>
            <button className="border-2 border-frost/40 px-5 py-2 font-bold hover:border-frost">Email me a link</button>{note && <p role="status" className="w-full text-ash">{note}</p>}
          </form>)}
      {cloud.enabled && (failed ? <p className="text-ash">The leaderboard could not be loaded.</p> : rows && (rows.length ? (
        <table className="w-full max-w-lg text-left tabular-nums"><caption className="pb-2 text-left text-xl font-bold">Leaderboard</caption>
          <thead className="text-ash"><tr><th className="font-normal">Player</th><th className="text-right font-normal">XP</th><th className="text-right font-normal">Kills</th><th className="text-right font-normal">Wins</th></tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i} className="border-t border-frost/10"><td className="py-1.5">{i + 1}. {r.name}</td><td className="text-right">{r.xp}</td><td className="text-right">{r.kills}</td><td className="text-right">{r.wins}</td></tr>)}</tbody></table>
      ) : <p className="text-ash">No matches recorded yet. Play one online to take first place.</p>))}
    </div>
  );
}
