'use client';
import { rt } from '@/game/client/runtime';
import { persist, useGame } from '@/game/client/store';
import { levelFor } from '@/game/sim/progression';
import { ATTACHMENTS, WEAPONS, gun, stats, type AttachmentId, type AttachmentSlot, type GunLoadout, type WeaponId } from '@/game/sim/weapons';
import { cloud } from '@/lib/cloud';

const SLOTS: [AttachmentSlot, string][] = [['optic', 'Sight'], ['barrel', 'Barrel'], ['magazine', 'Magazine']];

export function Armoury() {
  const { loadout, career, account, set } = useGame(), level = levelFor(career.xp);
  const save = (which: 'primary' | 'secondary', g: GunLoadout) => {
    const other = which === 'primary' ? 'secondary' : 'primary';
    // Picking the weapon already in the other hand swaps the two.
    const next = loadout[other].id === g.id ? { [which]: loadout[other], [other]: loadout[which] } : { ...loadout, [which]: g };
    set({ loadout: next as typeof loadout }); persist(); rt.session?.setLoadout(next as typeof loadout); if (account) void cloud.save();
  };
  return (
    <div className="flex flex-col gap-9">
      {(['primary', 'secondary'] as const).map((which) => {
        const g = loadout[which], w = stats(g);
        const bars: [string, number][] = w.type === 'melee' ? [['Damage', w.damage / 120], ['Speed', 0.52 / w.interval], ['Mobility', w.mobility / 1.1]]
          : [['Damage', Math.min(1, (w.damage * (w.pellets ?? 1)) / 120)], ['Fire rate', Math.min(1, 0.1 / (w.interval + (w.magazine === 1 ? w.reload : 0)) * 1 + (w.type === 'auto' ? 0 : 0.06))], ['Range', Math.min(1, w.falloff[1] / 80)], ['Control', 1 - w.kick[0] / 0.085], ['Mobility', w.mobility / 1.1]];
        return (
          <fieldset key={which} className="flex flex-col gap-4">
            <legend className="pb-3 text-xl font-bold">{which === 'primary' ? 'First weapon' : 'Second weapon'}</legend>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(WEAPONS) as WeaponId[]).map((id) => {
                const locked = WEAPONS[id].level > level;
                return <button key={id} disabled={locked} aria-pressed={g.id === id} onClick={() => save(which, gun(id))} className={`px-4 py-2 text-left transition-colors ${g.id === id ? 'bg-frost text-night' : 'bg-frost/10 hover:bg-frost/20'} disabled:opacity-45`}>{WEAPONS[id].name}{locked && <span className="block text-sm">Unlocks at level {WEAPONS[id].level}</span>}</button>;
              })}
            </div>
            <p className="text-ash">{w.blurb}</p>
            <dl className="grid max-w-md grid-cols-[6rem_1fr] items-center gap-x-4 gap-y-1.5">{bars.map(([k, v]) => <div key={k} className="contents"><dt className="text-ash">{k}</dt><dd className="h-1.5 bg-frost/15"><div className="h-full bg-frost" style={{ width: `${Math.max(0.04, v) * 100}%` }} /></dd></div>)}</dl>
            {SLOTS.map(([slot, label]) => {
              const fits = (Object.entries(ATTACHMENTS) as [AttachmentId, (typeof ATTACHMENTS)[keyof typeof ATTACHMENTS]][]).filter(([, a]) => a.slot === slot && a.fits.includes(g.id));
              return fits.length > 0 && (
                <label key={slot} className="grid max-w-md grid-cols-[6rem_1fr] items-center gap-4"><span className="text-ash">{label}</span>
                  <select value={g[slot]} onChange={(e) => save(which, { ...g, [slot]: e.target.value as AttachmentId })} className="border border-frost/30 bg-slate px-3 py-2">
                    <option value="none">Standard</option>
                    {fits.map(([id, a]) => <option key={id} value={id} disabled={a.level > level}>{a.name}: {a.level > level ? `level ${a.level}` : a.note}</option>)}
                  </select>
                </label>
              );
            })}
          </fieldset>
        );
      })}
    </div>
  );
}
