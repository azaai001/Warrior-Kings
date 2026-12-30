'use client';
import { useMemo, useState } from 'react';
import { ITEMS, SLOT_LABEL, SLOTS, lookOf, type Item, type Slot } from '@/economy/catalog';
import { buyItem, equipItem } from '@/economy/actions';
import { useEconomy } from '@/economy/store';
import { CowrieIcon, ManillaIcon, Purse } from './Purse';

function Price({ item }: { item: Item }) {
  if (item.price === 0) return <span className="text-ash">Yours from the start</span>;
  return <span className="inline-flex items-center gap-1 font-bold">{item.currency === 'cowries' ? <CowrieIcon /> : <ManillaIcon />}{item.price}</span>;
}

function Preview({ item, look }: { item: Item; look: ReturnType<typeof lookOf> }) {
  const armor = item.slot === 'armor' ? (item.look.armor ?? look.armor) : look.armor;
  const ada = item.slot === 'ada' ? (item.look.ada ?? look.ada) : look.ada;
  const eben = item.slot === 'eben' ? (item.look.eben ?? look.eben) : look.eben;
  const paint = item.slot === 'paint' ? (item.look.paint ?? null) : look.paint;
  const banner = item.slot === 'banner' ? (item.look.banner ?? null) : look.banner;
  const allies = item.slot === 'allies' ? (item.look.allies ?? look.allies) : look.allies;
  return (
    <div className="relative mx-auto h-40 w-36 overflow-hidden" aria-hidden>
      {banner && <div className="absolute top-1 right-1 h-12 w-8 origin-top" style={{ background: `linear-gradient(${banner[0]}, ${banner[1]})`, clipPath: 'polygon(0 0, 100% 0, 100% 82%, 50% 100%, 0 82%)' }} />}
      <div className="absolute top-2 left-1/2 size-10 -translate-x-1/2 rounded-full" style={{ background: '#6a3c28' }} />
      {paint && <div className="absolute top-6 left-1/2 h-1.5 w-8 -translate-x-1/2" style={{ background: paint }} />}
      <div className="absolute top-14 left-1/2 h-16 w-16 -translate-x-1/2 rounded-sm" style={{ background: armor, boxShadow: 'inset 0 0 0 3px #3a2418' }} />
      <div className="absolute top-[6.6rem] left-4 h-12 w-2.5 rotate-12" style={{ background: ada }} />
      <div className="absolute top-[6.6rem] right-4 h-12 w-2.5 -rotate-12" style={{ background: eben }} />
      <div className="absolute right-1 bottom-1 size-6 rounded-full" style={{ background: allies }} title="Allied look" />
    </div>
  );
}

export function Market({ onBack }: { onBack: () => void }) {
  const wallet = useEconomy((s) => s.wallet);
  const [slot, setSlot] = useState<Slot>('armor');
  const [pick, setPick] = useState(wallet.equipped.armor);
  const [note, setNote] = useState('');
  const items = useMemo(() => ITEMS.filter((i) => i.slot === slot), [slot]);
  const item = ITEMS.find((i) => i.id === pick) ?? items[0];
  const owned = wallet.owned.includes(item.id), worn = wallet.equipped[item.slot] === item.id;
  const look = lookOf({ ...wallet.equipped, [item.slot]: item.id });

  const act = async () => {
    setNote('');
    if (!owned) { const r = await buyItem(item.id); if (!r.ok) { setNote(r.error); return; } setNote('Bought.'); }
    const e = await equipItem(item.slot, item.id); if (!e.ok) setNote(e.error); else setNote(owned ? 'Equipped.' : 'Bought and equipped.');
  };

  return (
    <section className="absolute inset-0 overflow-y-auto bg-[#2a140e] px-4 py-5 sm:px-10 sm:py-7" aria-label="Market">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-8 bg-[repeating-linear-gradient(90deg,#8e2416_0_28px,#c4a05a_28px_36px,#3a2418_36px_64px)]" aria-hidden />
      <div className="relative mx-auto max-w-5xl pt-4">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-4 border-b-4 border-[#8e5628] pb-3">
          <div>
            <p className="text-ash">Benin City market</p>
            <h2 className="font-display text-4xl sm:text-5xl">The stall</h2>
            <p className="mt-1 max-w-xl text-ash">Cloth, bronze and paint. Nothing here changes a mask, a blade’s bite, or how much you can carry.</p>
          </div>
          <div className="flex flex-col items-end gap-2"><Purse /><button onClick={onBack} className="min-h-11 text-lg underline-offset-4 hover:underline">Back</button></div>
        </div>
        <div className="mb-5 flex flex-wrap gap-2">{SLOTS.map((s) => <button key={s} onClick={() => { setSlot(s); setPick(wallet.equipped[s]); setNote(''); }} aria-pressed={s === slot} className={`min-h-11 px-4 ${s === slot ? 'bg-ember font-bold text-night' : 'bg-clay hover:bg-[#623a2c]'}`}>{SLOT_LABEL[s]}</button>)}</div>
        <div className="grid gap-6 md:grid-cols-[14rem_1fr]">
          <div className="border-2 border-[#8e5628] bg-[#3a2418] p-4">
            <Preview item={item} look={look} />
            <p className="mt-3 text-center font-display text-2xl">{item.name}</p>
            <p className="mt-1 text-center text-ash">{item.blurb}</p>
            <p className="mt-3 text-center"><Price item={item} /></p>
            <button onClick={() => void act()} className="mt-4 min-h-12 w-full bg-[#d23a22] px-4 text-lg font-bold text-white hover:bg-[#a82a16]">{worn ? 'Worn' : owned ? 'Equip' : 'Buy and wear'}</button>
            {note && <p role="status" className="mt-2 text-center text-ash">{note}</p>}
          </div>
          <ul className="grid content-start gap-2 sm:grid-cols-2">{items.map((i) => {
            const have = wallet.owned.includes(i.id), on = wallet.equipped[i.slot] === i.id;
            return <li key={i.id}><button onClick={() => { setPick(i.id); setNote(''); }} aria-pressed={pick === i.id} className={`flex min-h-16 w-full items-center justify-between gap-3 border-2 px-4 py-3 text-left ${pick === i.id ? 'border-ember bg-slate' : 'border-[#5a3020] bg-night/40 hover:border-ash'}`}><span><b>{i.name}</b><span className="mt-0.5 block text-sm text-ash">{on ? 'Equipped' : have ? 'Owned' : i.blurb}</span></span><Price item={i} /></button></li>;
          })}</ul>
        </div>
      </div>
    </section>
  );
}
