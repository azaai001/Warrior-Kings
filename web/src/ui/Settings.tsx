'use client';
import { persist, useGame, type Quality, type Settings } from '@/game/client/store';
import { sound } from '@/game/client/audio';
import { tune } from './theme';
import { cloud } from '@/lib/cloud';
import { isTouch } from '@/lib/mobile';

export function SettingsPanel() {
  const { settings: s, set, account } = useGame();
  const change = (p: Partial<Settings>) => { set({ settings: { ...s, ...p } }); if (p.volume !== undefined) sound.volume(p.volume); if (p.music !== undefined) tune(); if (p.voice !== undefined) sound.speaking(p.voice); persist(); };
  const range = (label: string, k: 'volume' | 'music' | 'voice' | 'sensitivity' | 'touchLook' | 'fov' | 'brightness', min: number, max: number, step: number, show: (v: number) => string) => (
    <label className="grid grid-cols-[9rem_1fr_3.5rem] items-center gap-4"><span>{label}</span><input type="range" min={min} max={max} step={step} value={s[k]} onChange={(e) => change({ [k]: Number(e.target.value) })} /><span className="text-right text-ash tabular-nums">{show(s[k])}</span></label>
  );
  return (
    <div className="flex max-w-lg flex-col gap-5">
      <label className="grid grid-cols-[9rem_1fr] items-center gap-4"><span>Name</span><input value={s.name} maxLength={16} placeholder="Nameless" onChange={(e) => change({ name: e.target.value })} onBlur={() => { if (account) void cloud.save(); }} className="border border-frost/30 bg-night/60 px-3 py-2" /></label>
      <label className="grid grid-cols-[9rem_1fr] items-center gap-4"><span>Graphics</span><select value={s.quality} onChange={(e) => change({ quality: e.target.value as Quality })} className="border border-frost/30 bg-slate px-3 py-2"><option value="low">Low: older laptops and phones</option><option value="medium">Medium</option><option value="high">High: dedicated graphics card</option></select></label>
      <label className="grid grid-cols-[9rem_1fr] items-center gap-4"><span>View in the arena</span><select value={s.view} onChange={(e) => change({ view: e.target.value as Settings['view'] })} className="border border-frost/30 bg-slate px-3 py-2"><option value="third">Over the shoulder</option><option value="first">Through your own eyes</option></select></label>
      {range('Brightness', 'brightness', 0.6, 2, 0.05, (v) => `${Math.round(v * 100)}%`)}
      {isTouch() ? range('Touch look speed', 'touchLook', 0.2, 3, 0.05, (v) => v.toFixed(2)) : range('Mouse sensitivity', 'sensitivity', 0.2, 3, 0.05, (v) => v.toFixed(2))}
      {range('Field of view', 'fov', 60, 100, 1, (v) => `${Math.round(62 + (v - 78) / 2)}°`)}
      {range('Volume', 'volume', 0, 1, 0.05, (v) => `${Math.round(v * 100)}%`)}
      {range('Music', 'music', 0, 1, 0.05, (v) => `${Math.round(v * 100)}%`)}
      {range('Voices', 'voice', 0, 1, 0.05, (v) => `${Math.round(v * 100)}%`)}
      <label className="flex items-center gap-3"><input type="checkbox" checked={s.guide} onChange={(e) => change({ guide: e.target.checked })} className="size-5 accent-ember" />Show the way to the next goal</label>
      <label className="flex items-center gap-3"><input type="checkbox" checked={s.invertY} onChange={(e) => change({ invertY: e.target.checked })} className="size-5 accent-ember" />Invert vertical look</label>
    </div>
  );
}
