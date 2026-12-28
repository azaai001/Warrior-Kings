'use client';
import { useEffect, useState } from 'react';
import { MATCH_SERVER, play } from '@/game/client/runtime';
import { useGame } from '@/game/client/store';
import { MODES, MODE_IDS, type ModeId } from '@/game/sim/modes';
import { levelProgress } from '@/game/sim/progression';
import { cloud, type LeaderRow } from '@/lib/cloud';
import { Armoury } from './Armoury';
import { SettingsPanel } from './Settings';

const TABS = ['Play', 'Armoury', 'Record', 'Settings'] as const;

export function Menu() {
  const [tab, setTab] = useState<(typeof TABS)[number]>('Play');
  const { loaded, ready, error, career, set } = useGame();
  const p = levelProgress(career.xp);
  return (
    <main className="fixed inset-0 overflow-y-auto bg-linear-to-r from-night/90 via-night/80 to-night/75 sm:via-night/60 sm:to-transparent">
      <div className="flex min-h-full w-full max-w-2xl flex-col gap-4 px-[max(1.5rem,env(safe-area-inset-left))] py-5 sm:gap-7 short:gap-3 short:py-4 sm:px-12 sm:py-12">
        <header>
          <h1 className="font-display text-6xl leading-none sm:text-8xl short:text-5xl">Warrior Kings</h1>
          <div className="mt-4 flex max-w-sm items-center gap-3">
            <span className="shrink-0 font-bold">Level {p.level}</span>
            <div className="h-1.5 flex-1 bg-frost/20"><div className="h-full bg-ember" style={{ width: `${p.fraction * 100}%` }} /></div>
            <span className="shrink-0 text-sm text-ash tabular-nums">{p.fraction < 1 ? `${p.into} / ${p.need}` : 'Max'}</span>
          </div>
        </header>
        <nav className="flex flex-wrap gap-x-7 gap-y-2" aria-label="Main">
          {TABS.map((t) => <button key={t} onClick={() => setTab(t)} aria-current={t === tab ? 'page' : undefined} className={`min-h-11 border-b-2 pb-1 text-xl transition-colors ${t === tab ? 'border-ember text-frost' : 'border-transparent text-ash hover:text-frost'}`}>{t}</button>)}
        </nav>
        {error && <p role="alert" className="flex items-start justify-between gap-4 bg-theirs/20 px-4 py-3">{error}<button onClick={() => set({ error: null })} className="font-bold">Dismiss</button></p>}
        <section className="flex-1">
          {tab === 'Play' && <Play />}
          {tab === 'Armoury' && <Armoury />}
          {tab === 'Record' && <Record />}
          {tab === 'Settings' && <SettingsPanel />}
        </section>
        {!ready && <div className="max-w-sm" role="status"><div className="mb-1 text-sm text-ash">{loaded < 1 ? `Loading the castle, ${Math.round(loaded * 100)}%` : 'Lighting the torches'}</div><div className="h-1 bg-frost/20"><div className="h-full bg-frost transition-[width]" style={{ width: `${loaded * 100}%` }} /></div></div>}
      </div>
    </main>
  );
}

function Play() {
  const { mode, set, ready, screen } = useGame(), busy = !ready || screen === 'joining';
  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <div role="radiogroup" aria-label="Game mode" className="flex flex-col">
        {MODE_IDS.map((id: ModeId) => (
          <button key={id} role="radio" aria-checked={id === mode} onClick={() => set({ mode: id })} className={`border-l-4 px-4 py-1.5 sm:py-3 text-left transition-colors ${id === mode ? 'border-ember bg-frost/10' : 'border-frost/15 hover:bg-frost/5'}`}>
            <span className="block text-xl font-bold">{MODES[id].name}</span><span className="text-ash">{MODES[id].blurb}</span>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-3">
        <button disabled={busy} onClick={() => void play(mode, false)} className="bg-ember px-7 py-3 text-xl font-bold text-night transition-colors hover:bg-[#f5a066] disabled:opacity-45">Play against bots</button>
        {MATCH_SERVER && <button disabled={busy} onClick={() => void play(mode, true)} className="border-2 border-frost/40 px-7 py-3 text-xl font-bold transition-colors hover:border-frost disabled:opacity-45">{screen === 'joining' ? 'Finding a match' : 'Find online match'}</button>}
      </div>
      <p className="hidden max-w-lg text-ash sm:block pointer-coarse:hidden">WASD to move, Shift to sprint, C to crouch or slide, Space to jump. Left mouse fires, right mouse aims, R reloads, 1 and 2 or the wheel switch weapons, F plants and defuses, Tab shows scores.</p>
    </div>
  );
}

function Record() {
  const { career: c, account } = useGame();
  const [rows, setRows] = useState<LeaderRow[] | null>(null), [failed, setFailed] = useState(false), [email, setEmail] = useState(''), [note, setNote] = useState('');
  useEffect(() => { if (cloud.enabled) cloud.leaderboard().then(setRows).catch(() => setFailed(true)); }, []);
  const stats: [string, string | number][] = [['Matches', c.matches], ['Wins', c.wins], ['Kills', c.kills], ['Deaths', c.deaths], ['Kills per death', (c.kills / Math.max(1, c.deaths)).toFixed(2)], ['Headshots', c.headshots]];
  return (
    <div className="flex flex-col gap-8">
      <dl className="grid grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-3">{stats.map(([k, v]) => <div key={k}><dt className="text-ash">{k}</dt><dd className="text-3xl font-bold tabular-nums">{v}</dd></div>)}</dl>
      {!cloud.enabled && <p className="text-ash">Progress is saved in this browser. Accounts and the leaderboard appear once a Supabase project is connected.</p>}
      {cloud.enabled && (account
        ? <p className="flex flex-wrap items-center gap-4 text-ash">Signed in as {account}<button className="border-b border-ash text-frost" onClick={() => void cloud.signOut()}>Sign out</button></p>
        : <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); cloud.signIn(email).then(() => setNote('Check your inbox for a sign-in link.')).catch((x: Error) => setNote(x.message)); }}>
            <label className="flex flex-col gap-1">Sign in to keep online progress<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className="w-72 border border-frost/30 bg-night/60 px-3 py-2" /></label>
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
