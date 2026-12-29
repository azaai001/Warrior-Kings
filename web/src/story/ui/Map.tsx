'use client';
import { useState } from 'react';
import { FLAG } from '@/lib/flag';
import { CHAPTERS } from '../sim/chapters';
import { GATES, HOUSES, LOTS, WALL } from '../sim/place';

/** The city is drawn from the same numbers the game is built from; the road and river below it are a sketch, not to scale. */
const X = (x: number) => 610 + x * 2.35, Y = (z: number) => 352 + z * 2.1, W = 1000, H = 760;
const wall = WALL.map(([x, z]) => `${X(x)},${Y(z)}`).join(' ');
const blocks = [...LOTS, ...HOUSES.map((h) => [h.x, h.z] as const)];
const courts = [-28, -14, 0, 14, 28].flatMap((x) => [-61, -76.5, -88.5, -100.5, -112.5].map((z) => [x, z] as const));

/** Where each chapter happens, in drawing units. */
const PLACE: Record<string, { at: [number, number]; name: string }> = {
  return: { at: [X(17), Y(8)], name: 'The market' }, conqueror: { at: [X(-6), Y(82)], name: 'The south road' }, mother: { at: [X(0), Y(42.5)], name: 'The great gate' },
  refusal: { at: [X(0), Y(-52)], name: 'The Oba’s palace' }, waterside: { at: [262, 634], name: 'Gelegele waterside' }, invasion: { at: [X(0), Y(24)], name: 'The great street' }, taken: { at: [X(-26), Y(-40)], name: 'The palace courts' },
};
const FACTS: [string, string][] = [
  ['Walls and moats', 'Known as Iya. Earth dug from the ditch was piled into the wall beside it. Oba Oguola is credited with the first and second moats, around 1280, and Ewuare with extending them.'],
  ['Nine gates', 'The city is said to have had nine gates. Keepers took a toll by day and closed the way at night.'],
  ['Straight streets', 'Visitors from Europe wrote of long, straight streets. The great street here runs from the south gate to the palace.'],
  ['The palace', 'Court behind court under ridge roofs, with tall towers carrying bronze birds and pythons. It was burned in 1897 and later rebuilt.'],
  ['Street lamps', 'Metal lamps burning palm oil are said to have lit the streets after dark.'],
  ['River and coast', 'Goods for the palace came up the Benin River to landing places such as Ughoton. Gelegele is a waterside community on the same water.'],
];

export function MapPage({ open, begin }: { open: (i: number) => boolean; begin?: (i: number) => void }) {
  const pins = CHAPTERS.map((c, i) => ({ c, i, p: PLACE[c.id] })).filter((q) => q.p), [on, setOn] = useState(pins[0].i), pick = CHAPTERS[on];
  return <div className="grid gap-8 pb-10">
    <div className="relative w-full overflow-hidden border border-[#5a3020]" style={{ aspectRatio: `${W} / ${H}` }}>
      <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 size-full" role="img" aria-label="Map of Benin City inside its walls and moat, with a road running south-west to Ughoton, Gelegele and the Benin River">
        <rect width={W} height={H} fill="#5f6b34" /><path d="M0 0H1000V90C860 60 720 40 560 52 380 66 190 40 0 120Z" fill="#3f5a2c" /><path d="M330 760C420 640 610 610 760 640 860 660 950 610 1000 560V760Z" fill="#4a622e" />
        {Array.from({ length: 150 }, (_, i) => { const x = (i * 379) % 1000, y = (i * 227) % 760; return Math.hypot((x - 612) / 285, (y - 262) / 225) < 1 || (x < 520 && y > 500 && y < 720) ? null : <circle key={i} cx={x} cy={y} r={7 + (i % 5) * 2} fill={i % 3 ? '#35522a' : '#476a2e'} />; })}
        {/* the Benin River, running to the sea */}
        <path d="M0 640C90 610 150 690 250 672 350 654 380 700 470 690 560 680 600 730 660 760" fill="none" stroke="#2c4f58" strokeWidth="58" strokeLinecap="round" /><path d="M0 640C90 610 150 690 250 672 350 654 380 700 470 690 560 680 600 730 660 760" fill="none" stroke="#4a7c84" strokeWidth="40" strokeLinecap="round" />
        <path d="M430 690C440 640 420 610 392 588" fill="none" stroke="#4a7c84" strokeWidth="15" strokeLinecap="round" /><path d="M1000 120C960 170 930 210 960 280 985 340 950 400 1000 470" fill="none" stroke="#4a7c84" strokeWidth="18" />
        {/* roads */}
        <g fill="none" stroke="#c98a50" strokeWidth="9" strokeLinecap="round"><path d={`M${X(0)} ${Y(42)}C${X(4)} ${Y(80)} 560 560 470 566 420 570 330 590 262 628`} /><path d={`M${X(0)} ${Y(80)}C640 590 720 640 800 760`} /><path d="M412 150C260 110 120 150 0 130" /><path d="M838 186C890 130 940 90 1000 60" /></g>
        {/* walls, moat and streets */}
        <polygon points={wall} fill="#c98650" stroke="#38666c" strokeWidth="30" strokeLinejoin="round" /><polygon points={wall} fill="#cf8d55" stroke="#7a2f18" strokeWidth="11" strokeLinejoin="round" />
        {blocks.map(([x, z]) => <g key={`${x} ${z}`}><rect x={X(x) - 9.5} y={Y(z) - 7} width="19" height="14" fill="#8a3a1c" /><rect x={X(x) - 4} y={Y(z) - 2.5} width="8" height="5" fill="#d79a62" /></g>)}
        <rect x={X(-37)} y={Y(-119)} width={X(37) - X(-37)} height={Y(-29) - Y(-119)} fill="#b8653a" stroke="#5c2412" strokeWidth="5" />{courts.map(([x, z]) => <g key={`c${x} ${z}`}><rect x={X(x) - 15.5} y={Y(z) - 11.5} width="31" height="23" fill="#6e2c16" /><rect x={X(x) - 6} y={Y(z) - 4} width="12" height="8" fill="#d79a62" /></g>)}
        {[[-15, -61], [0, -61], [15, -61], [-21, -82], [7, -82], [-7, -106], [21, -94]].map(([x, z]) => <path key={`t${x} ${z}`} d={`M${X(x) - 7} ${Y(z) + 7}L${X(x)} ${Y(z) - 17}L${X(x) + 7} ${Y(z) + 7}Z`} fill="#e5a23c" stroke="#5c2412" strokeWidth="2" />)}
        {GATES.map(([x, z], i) => <rect key={`g${i}`} x={X(x) - (i ? 7 : 12)} y={Y(z) - (i ? 7 : 10)} width={i ? 14 : 24} height={i ? 14 : 20} fill="#f6ead2" stroke="#5c2412" strokeWidth="4" />)}
        <g stroke="#4a2a18" strokeWidth="5" strokeLinecap="round"><path d="M262 640V668M222 652l22 6M286 660l24-3" /></g>
        <g fill="#f6ead2" stroke="#24140c" strokeWidth="5" paintOrder="stroke" fontFamily="var(--font-body)" fontWeight="700" fontSize="24"><image href={FLAG} x="488" y="18" width="50" height="33.6" /><text x="548" y="44">Benin City</text><text x="80" y="722">The Benin River</text><text x="150" y="604">Gelegele</text><text x="338" y="552">Ughoton</text><text x="24" y="590" fontSize="19">To the sea</text><text x="24" y="40" fontSize="19">North is up. Not to scale.</text></g><circle cx="392" cy="584" r="8" fill="#f6ead2" stroke="#24140c" strokeWidth="4" />
      </svg>
      {pins.map(({ c, i, p }) => <button key={c.id} aria-pressed={on === i} aria-label={`${p.name}: ${c.title}`} onClick={() => setOn(i)} className="absolute grid size-11 -translate-1/2 place-items-center" style={{ left: `${(p.at[0] / W) * 100}%`, top: `${(p.at[1] / H) * 100}%` }}><span className={`grid size-8 place-items-center rounded-full border-2 border-night text-base font-bold ${on === i ? 'bg-(--color-coral) text-white' : 'bg-frost text-night'}`}>{i + 1}</span></button>)}
    </div>
    <div aria-live="polite" className="grid gap-1"><p className="text-ash">{PLACE[pick.id].name}, {pick.years}</p><h3 className="font-display text-3xl">{pick.title}</h3><p className="max-w-2xl text-lg text-frost/85">{open(on) ? pick.summary : 'Finish the chapter before this one to open it.'}</p>{begin && open(on) && <button onClick={() => begin(on)} className="mt-3 min-h-11 justify-self-start bg-(--color-coral) px-6 py-2 text-lg font-bold text-white hover:bg-[#a82a16]">Play this chapter</button>}</div>
    <dl className="grid gap-x-10 gap-y-5 text-lg sm:grid-cols-2">{FACTS.map(([k, v]) => <div key={k}><dt className="font-bold text-ember">{k}</dt><dd className="text-frost/85">{v}</dd></div>)}</dl>
  </div>;
}
