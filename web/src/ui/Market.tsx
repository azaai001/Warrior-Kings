'use client';
import { useMemo, useState } from 'react';
import { ITEMS, SLOT_LABEL, SLOT_SEEN, SLOTS, lookOf, type Item, type Look, type Slot } from '@/economy/catalog';
import { buyItem, equipItem } from '@/economy/actions';
import { useEconomy } from '@/economy/store';
import { CowrieIcon, ManillaIcon, Purse } from './Purse';

function Price({ item }: { item: Item }) {
  if (item.price === 0) return <span className="text-ash">Yours from the start</span>;
  return <span className="inline-flex items-center gap-1 font-bold">{item.currency === 'cowries' ? <CowrieIcon /> : <ManillaIcon />}{item.price}</span>;
}

/** What the pieces nobody buys look like, for the picture only: in the game they are left as drawn. */
const PLAIN = { armor: '#6f7376', ada: '#5a5c60', eben: '#c4a46a', allies: '#8a8580' };
const swatch = (i: Item) => { const l = i.look; return l.armor ?? l.ada ?? l.eben ?? l.allies ?? l.paint?.color ?? l.banner?.[0] ?? (i.slot in PLAIN ? PLAIN[i.slot as keyof typeof PLAIN] : 'transparent'); };

function Preview({ look }: { look: Look }) {
  const plate = look.armor ?? PLAIN.armor, ally = look.allies ?? PLAIN.allies, skin = '#6a3c28', edge = { stroke: '#1c0f0c', strokeWidth: 1.5, strokeLinejoin: 'round' as const };
  const body = (fill: string) => <><circle cx="0" cy="-46" r="11" fill={skin} {...edge} /><path d="M-22-32Q-11-36 0-30 11-36 22-32L25-12 17-9 15 12H-15L-17-9-25-12Z" fill={fill} {...edge} /><path d="M-15 12H15L18 34H-18Z" fill="#5a2e1c" {...edge} /><path d="M-13 34H-3V62H-13ZM3 34H13V62H3Z" fill={fill} {...edge} /></>;
  return (
    <svg viewBox="-70 -76 140 146" className="mx-auto h-44 w-full" aria-hidden>
      <g transform="translate(-48 14) scale(.62)">{body(ally)}</g><g transform="translate(48 14) scale(.62)">{body(ally)}</g>
      {look.banner && <g><path d="M-20-30H20L24 34H-24Z" fill={look.banner[0]} {...edge} /><path d="M-23 24H23" stroke={look.banner[1]} strokeWidth="3" /></g>}
      {body(plate)}
      {look.paint?.mark === 'brow' && <path d="M-8-51H8" stroke={look.paint.color} strokeWidth="3" />}
      {look.paint?.mark === 'stripe' && <path d="M-4-55V-38M4-55V-38" stroke={look.paint.color} strokeWidth="2.4" />}
      {look.paint?.mark === 'eyes' && <path d="M-7-44H-2M2-44H7" stroke={look.paint.color} strokeWidth="3" />}
      <path d="M-29-14-33-60-27-66-22-60-25-14Z" fill={look.ada ?? PLAIN.ada} {...edge} /><path d="M27-14 24-48Q28-66 36-60 40-48 31-14Z" fill={look.eben ?? PLAIN.eben} {...edge} />
    </svg>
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

  const [busy, setBusy] = useState(false), purse = wallet[item.currency], short = owned ? 0 : Math.max(0, item.price - purse);
  const act = async () => {
    if (busy) return; setNote(''); setBusy(true);
    try { await trade(); } catch { setNote('The market could not be reached. Try again in a moment.'); } finally { setBusy(false); }
  };
  const trade = async () => {
    if (!owned) { const r = await buyItem(item.id); if (!r.ok) { setNote(r.error); return; } }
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
            <Preview look={look} />
            <p className="mt-3 text-center font-display text-2xl">{item.name}</p>
            <p className="mt-1 text-center text-ash">{item.blurb}</p>
            <p className="mt-1 text-center text-sm text-ash">{SLOT_SEEN[item.slot]}</p>
            {!owned && <p className="mt-3 text-center"><Price item={item} /></p>}
            <button onClick={() => void act()} disabled={worn || busy || short > 0} className="mt-4 min-h-12 w-full bg-[#d23a22] px-4 text-lg font-bold text-white hover:bg-[#a82a16] disabled:bg-[#5a3020] disabled:text-ash">{worn ? 'Equipped' : owned ? 'Equip' : short ? `${short} more ${short === 1 ? item.currency.slice(0, -1) : item.currency} needed` : 'Buy and equip'}</button>
            {note && <p role="status" className="mt-2 text-center text-ash">{note}</p>}
          </div>
          <ul className="grid content-start gap-2 sm:grid-cols-2">{items.map((i) => {
            const have = wallet.owned.includes(i.id), on = wallet.equipped[i.slot] === i.id;
            return <li key={i.id}><button onClick={() => { setPick(i.id); setNote(''); }} aria-pressed={pick === i.id} className={`flex min-h-16 w-full items-center justify-between gap-3 border-2 px-4 py-3 text-left ${pick === i.id ? 'border-ember bg-slate' : 'border-[#5a3020] bg-night/40 hover:border-ash'}`}><span className="flex items-center gap-3"><i aria-hidden className="size-6 shrink-0 border border-ash/60" style={{ background: swatch(i) }} /><span><b>{i.name}</b><span className="mt-0.5 block text-sm text-ash">{on ? 'Equipped' : have ? 'Owned' : i.blurb}</span></span></span>{!have && <Price item={i} />}</button></li>;
          })}</ul>
        </div>
      </div>
    </section>
  );
}
