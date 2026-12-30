'use client';
import { useState } from 'react';
import { quit, resume } from '@/game/client/runtime';
import { STORY } from '@/lib/mobile';
import { Armoury } from './Armoury';
import { SettingsPanel } from './Settings';
import { Market } from './Market';
import { Purse } from './Purse';
import { Invite } from './Hud';

export function PauseMenu() {
  const [tab, setTab] = useState<'Armoury' | 'Market' | 'Settings'>('Armoury');
  if (tab === 'Market') return <div className="fixed inset-0 z-20"><Market onBack={() => setTab('Armoury')} /></div>;
  return (
    <div className="fixed inset-0 z-20 overflow-y-auto bg-night/80" role="dialog" aria-label="Game menu">
      <div className="mx-auto flex max-w-2xl flex-col gap-7 px-6 py-10">
        <div className="flex flex-wrap gap-3"><button autoFocus onClick={resume} className="bg-ember px-7 py-3 text-xl font-bold text-night hover:bg-[#f0b75f]">Return to battle</button><button onClick={quit} className="border-2 border-frost/40 px-7 py-3 text-xl font-bold hover:border-frost">Leave match, main menu</button><a href={STORY} className="border-2 border-frost/40 px-7 py-3 text-xl font-bold hover:border-frost">Leave match, story</a></div>
        <Purse />
        <div className="flex empty:hidden"><Invite /></div>
        <p className="text-ash">The match keeps going while this is open. Weapon changes apply the next time you spawn.</p>
        <nav className="flex gap-7">{(['Armoury', 'Market', 'Settings'] as const).map((t) => <button key={t} onClick={() => setTab(t)} className={`border-b-2 pb-1 text-xl ${t === tab ? 'border-ember' : 'border-transparent text-ash hover:text-frost'}`}>{t}</button>)}</nav>
        {tab === 'Armoury' ? <Armoury /> : <SettingsPanel />}
      </div>
    </div>
  );
}
