'use client';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { sound } from '@/game/client/audio';
import { persist, useGame } from '@/game/client/store';
import { enterFullscreen } from '@/lib/mobile';
import { ctl } from '../input';
import { CHAPTERS } from '../sim/chapters';
import { PEOPLE, TIMELINE, VOICES } from '../sim/people';
import { useStory, type Hud } from '../store';
import { Install } from './Install';
import { Market } from '@/ui/Market';
import { Purse, RewardFlash, RewardSummary } from '@/ui/Purse';
import { cloud } from '@/lib/cloud';
import { MapPage } from './Map';
import { FLAG } from '@/lib/flag';
import { Icon, type IconName } from '@/ui/Keys';
import { Touch, useCoarse } from './Touch';
import { tune, useTheme, wake } from '@/ui/theme';
import { useVoice } from './voice';

const StoryCanvas = dynamic(() => import('../render/Scene'), { ssr: false });
const WEAPON = { ada: 'Ada', rifle: 'Rifle', assault: 'AK-47', eben: 'Eben', none: '' } as const;
const KEYS: [string, string][] = [['W A S D', 'Move'], ['Shift', 'Run'], ['Space', 'Dodge'], ['Mouse', 'Look'], ['Left click', 'Ada combo. Hold to chain, keep holding for a heavy cleave. Hold to fire the assault rifle'], ['V', 'Heavy ada strike'], ['Tab or middle click', 'Lock onto a nearby foe'], ['Right click', 'Aim'], ['1, 2, 3 or wheel', 'Ada, rifle, assault rifle'], ['E', 'Pick up, use, or greet someone nearby'], ['Q', 'Vanish, with a mask'], ['F', 'Stop enemy fire, with the Idia mask'], ['H', 'Sound the war horn'], ['Enter or click', 'Next line'], ['R', 'Retry the fight'], ['Esc', 'Pause']];
const TOUCH_KEYS: [string, string, IconName?][] = [['Left thumb', 'Move. Push to the edge to run'], ['Right thumb', 'Look. You can also drag from any button'], ['Attack', 'Ada combo. Hold to chain, keep holding for a heavy cleave. Hold to fire the assault rifle', 'blade'], ['Dodge', 'Dash aside, then strike back', 'dodge'], ['Heavy', 'A slower, stronger ada strike', 'heavy'], ['Aim', 'Tap to start or stop aiming a rifle', 'aim'], ['Switch', 'Change weapon', 'swap'], ['Lock', 'Keep a nearby foe in view. Appears when one is close', 'lock'], ['Horn', 'Sound the war horn', 'horn'], ['Vanish', 'Go unseen, with a mask', 'vanish'], ['Stop fire', 'Stop enemy fire, with the Idia mask', 'ceasefire'], ['Talk', 'The button that appears when you stand near a person or an object']];

const Primary = ({ children, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement>) => <button {...p} className="min-h-12 bg-(--color-coral) px-7 py-3 text-left text-xl font-bold text-white transition-colors duration-150 hover:bg-[#a82a16] active:bg-[#8c2010] disabled:opacity-70">{children}</button>;
const Plain = ({ children, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement>) => <button {...p} className="min-h-11 py-1.5 text-left text-lg text-frost underline-offset-4 transition-colors duration-150 hover:text-ember hover:underline active:text-white">{children}</button>;

function begin(chapter: number) { void enterFullscreen().then(relock); wake(); (document.activeElement as HTMLElement | null)?.blur(); useStory.getState().start(chapter); }
const relock = () => { const s = useStory.getState(); if (s.screen === 'playing' && !s.paused && !document.pointerLockElement) ctl.input?.lock(); };
const open = (i: number, done: string[]) => i === 0 || done.includes(CHAPTERS[i - 1].id) || done.includes(CHAPTERS[i].id);

function Settings() {
  const coarse = useCoarse(), s = useGame((g) => g.settings), put = (p: Partial<typeof s>) => { useGame.getState().set({ settings: { ...s, ...p } }); persist(); if (p.volume !== undefined) sound.volume(p.volume); if (p.music !== undefined) tune(); if (p.voice !== undefined) sound.speaking(p.voice); };
  return <div className="grid max-w-md gap-5">
    <label className="grid gap-1">Brightness<input type="range" min={0.6} max={2} step={0.05} value={s.brightness} onChange={(e) => put({ brightness: +e.target.value })} /></label>
    <label className="grid gap-1">Volume<input type="range" min={0} max={1} step={0.05} value={s.volume} onChange={(e) => put({ volume: +e.target.value })} /></label>
    <label className="grid gap-1">Music<input type="range" min={0} max={1} step={0.05} value={s.music} onChange={(e) => put({ music: +e.target.value })} /></label>
    <label className="grid gap-1">Voices<input type="range" min={0} max={1} step={0.05} value={s.voice} onChange={(e) => put({ voice: +e.target.value })} /></label>
    <label className="grid gap-1">{coarse ? 'Touch look speed' : 'Mouse speed'}<input type="range" min={0.3} max={2.5} step={0.1} value={coarse ? s.touchLook : s.sensitivity} onChange={(e) => put(coarse ? { touchLook: +e.target.value } : { sensitivity: +e.target.value })} /></label>
    <label className="flex items-center gap-3"><input type="checkbox" className="size-5 accent-ember" checked={s.invertY} onChange={(e) => put({ invertY: e.target.checked })} />Invert up and down</label>
    <label className="flex items-center gap-3"><input type="checkbox" className="size-5 accent-ember" checked={s.guide} onChange={(e) => put({ guide: e.target.checked })} />Show the way to the next goal</label>
    <fieldset><legend className="mb-2">Picture quality</legend><div className="flex gap-2">{(['low', 'medium', 'high'] as const).map((q) => <button key={q} aria-pressed={s.quality === q} onClick={() => put({ quality: q })} className={`min-h-11 px-5 capitalize ${s.quality === q ? 'bg-ember font-bold text-night' : 'bg-slate hover:bg-[#4a271a]'}`}>{q}</button>)}</div></fieldset>
  </div>;
}
const Controls = () => { const touch = useCoarse(); return <dl className="grid max-w-xl grid-cols-[auto_1fr] gap-x-6 gap-y-1.5">{(touch ? TOUCH_KEYS : (KEYS as typeof TOUCH_KEYS)).map(([k, v, icon]) => <div key={k} className="contents"><dt className="flex items-start gap-2 font-bold text-ember">{icon && <Icon name={icon} className="mt-0.5 size-5 shrink-0" />}{k}</dt><dd>{v}</dd></div>)}</dl>; };

function Sheet({ title, back, children }: { title: string; back: () => void; children: ReactNode }) {
  return <section className="absolute inset-0 overflow-y-auto bg-night/92 px-6 py-8 sm:px-14 sm:py-12"><div className="mx-auto max-w-4xl"><div className="mb-7 flex items-baseline justify-between gap-6"><h2 className="font-display text-4xl sm:text-5xl">{title}</h2><Plain autoFocus onClick={back}>Back</Plain></div>{children}</div></section>;
}
const ChapterList = () => { const done = useStory((s) => s.done), ready = useStory((s) => s.ready); return <ol className="grid">{CHAPTERS.map((c, i) => { const ok = open(i, done); return <li key={c.id}><button disabled={!ok || !ready} onClick={() => begin(i)} className="grid w-full gap-x-6 border-b border-[#5a3020] py-4 text-left transition-colors duration-150 enabled:hover:bg-slate disabled:opacity-75 sm:grid-cols-[13rem_1fr] sm:px-3"><span className="text-ash">{c.years}</span><span><span className="font-display text-2xl">{c.title}</span>{done.includes(c.id) && <span className="ml-3 text-ember">Finished</span>}<span className="mt-0.5 block text-frost/85">{ok ? c.summary : 'Finish the chapter before this one to open it.'}</span></span></button></li>; })}</ol>; };
const Codex = () => <div className="grid gap-10 pb-10 text-lg">
  <section><h3 className="mb-4 font-display text-2xl text-ember">People</h3><dl className="grid gap-x-10 gap-y-5 sm:grid-cols-2">{Object.values(PEOPLE).map((p) => <div key={p.name}><dt className="font-bold">{p.name} <span className="font-normal text-ash">{p.when}</span></dt><dd className="text-frost/85">{p.about}</dd></div>)}</dl></section>
  <section><h3 className="mb-4 font-display text-2xl text-ember">Timeline</h3><ol className="grid gap-2">{TIMELINE.map(([y, t]) => <li key={y} className="grid sm:grid-cols-[10rem_1fr]"><span className="font-bold">{y}</span><span className="text-frost/85">{t}</span></li>)}</ol></section>
</div>;

function Title() {
  const { ready, loaded, done, error } = useStory(), [page, setPage] = useState<'chapters' | 'map' | 'codex' | 'settings' | 'controls' | 'market' | null>(null);
  const next = CHAPTERS.findIndex((c) => !done.includes(c.id)), at = next < 0 ? 0 : next, back = () => setPage(null);
  useEffect(() => { const f = (e: KeyboardEvent) => { if (e.code === 'Escape') setPage(null); }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);
  return <>
    <div className="absolute inset-y-0 left-0 flex w-full flex-col [justify-content:safe_end] overflow-y-auto pl-[max(1.5rem,var(--safe-left))] bg-linear-to-r from-night/95 via-night/60 to-transparent pr-6 py-8 sm:w-[46rem] sm:pl-14 sm:py-12 short:py-5" style={{ visibility: page ? 'hidden' : undefined }} inert={page !== null}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={FLAG} alt="Flag of the Benin Kingdom: two white figures, one with a sword, on red" width={226} height={152} className="mb-5 h-28 w-auto shrink-0 self-start shadow-[0_2px_14px_rgb(0_0_0/0.55)] short:mb-3 short:h-16" />
      <h1 className="font-display text-6xl leading-none sm:text-8xl short:text-5xl">Warrior Kings</h1>
      <p className="mt-4 mb-8 max-w-md text-xl text-frost/90 short:max-w-[20rem] short:mt-2 short:mb-4 short:text-lg">The Benin Kingdom, from the return of a prince to the fire of 1897.</p>
      {error ? <p role="alert" className="mb-4 max-w-md text-lg font-bold">{error}</p> : <div className="mb-3"><Primary disabled={!ready} onClick={() => begin(at)}>{!ready ? `Loading ${Math.round(loaded * 100)}%` : done.length === 0 ? 'Begin the story' : next < 0 ? 'Play again from the start' : `Continue: ${CHAPTERS[at].title}`}</Primary></div>}
      <div className="mb-4"><Purse /></div>
      <nav className="flex flex-wrap gap-x-7"><Plain onClick={() => setPage('chapters')}>Chapters</Plain><Plain onClick={() => setPage('market')}>Market</Plain><Plain onClick={() => setPage('map')}>Map</Plain><Plain onClick={() => setPage('codex')}>People and dates</Plain><Plain onClick={() => setPage('controls')}>Controls</Plain><Plain onClick={() => setPage('settings')}>Settings</Plain><Link href="/arena/" className="inline-flex min-h-11 items-center text-lg underline-offset-4 hover:text-ember hover:underline">Outpost arena</Link></nav>
    </div>
    {!page && <Install />}
    {page === 'chapters' && <Sheet title="Chapters" back={back}><ChapterList /></Sheet>}{page === 'market' && <Market onBack={back} />}{page === 'map' && <Sheet title="Benin City and the river" back={back}><MapPage open={(i) => ready && open(i, done)} begin={begin} /></Sheet>}{page === 'codex' && <Sheet title="People and dates" back={back}><Codex /></Sheet>}{page === 'controls' && <Sheet title="Controls" back={back}><Controls /></Sheet>}{page === 'settings' && <Sheet title="Settings" back={back}><Settings /></Sheet>}
  </>;
}

const Bar = ({ value, color, label }: { value: number; color: string; label: string }) => <div role="meter" aria-label={label} aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100} className="h-3 w-full bg-night/75"><div className="h-full" style={{ width: `${Math.max(0, value) * 100}%`, background: color }} /></div>;
const Power = ({ k, name, rest, on }: { k: string; name: string; rest: number; on?: number }) => <li className={rest && !on ? 'text-ash' : ''}><b className="mr-2 text-ember">{k}</b>{name}{on ? <b className="ml-2">{on}</b> : rest ? <span className="ml-2">{rest} s</span> : null}</li>;

function Talk({ h }: { h: Hud }) {
  if (h.tell) return <><Next /><div className="pointer-events-none absolute inset-x-0 bottom-0 bg-linear-to-t from-night/95 to-transparent px-6 pt-28 pb-14 text-center"><p key={h.lineKey} aria-live="polite" className="mx-auto max-w-3xl font-display text-2xl leading-snug text-balance sm:text-3xl">{h.tell}</p><Hint /></div></>;
  if (!h.line) return null; const [who, text] = h.line;
  return <>{!h.choice && <Next />}<div className={`pointer-events-none absolute inset-x-0 bottom-0 bg-linear-to-t to-transparent px-6 pt-28 [text-shadow:0_1px_4px_#000] pb-10 sm:pb-12 ${h.choice ? 'from-night/80' : 'from-night via-night/65 via-55%'}`}><div className="mx-auto max-w-3xl"><div className={h.choice ? 'w-fit bg-night/85 px-4 py-2' : ''}><p className="font-display text-xl text-ember">{VOICES[who] ?? who}</p><p aria-live="polite" className={`mt-1 text-2xl leading-snug ${h.choice ? '' : 'min-h-16'}`}>{text}</p></div>
    {h.choice ? <div className="pointer-events-auto mt-4 grid gap-2">{h.choice.map((c, i) => <button key={c.text} onClick={() => { if (ctl.input) { ctl.input.choice = i; ctl.input.lock(); } }} className="flex min-h-12 gap-4 transition-colors duration-150 bg-slate/95 px-4 py-2.5 text-left text-xl hover:bg-[#701a0d]"><b className="text-ember">{i + 1}</b>{c.text}</button>)}</div> : <Hint />}</div></div></>;
}
/** The whole screen: a tap or click anywhere goes on. A tap meant for the fight that a scene has just interrupted does not count. */
function Next() {
  const since = useRef(0); useEffect(() => { since.current = performance.now(); }, []);
  return <button aria-label="Next" onMouseDown={(e) => e.preventDefault() /* keeps Enter and Space with the game */} onClick={() => { if (performance.now() - since.current > 350) ctl.input?.tap('next'); }} className="absolute inset-0 touch-manipulation outline-none focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-ember" />;
}
const Hint = () => <p aria-hidden className="mt-3 text-lg text-frost/85"><span className="pointer-coarse:hidden">Click anywhere or press Enter</span><span className="hidden pointer-coarse:inline">Tap anywhere to continue</span></p>;

function Play() {
  const { hud: h, toast, paused, locked, chapter, run } = useStory(), c = CHAPTERS[chapter], [card, setCard] = useState(true), was = useRef(false), touch = useCoarse();
  useEffect(() => { setCard(true); const t = setTimeout(() => setCard(false), 3400); return () => clearTimeout(t); }, [run]);
  // Choices need a free pointer.
  useEffect(() => { if (h?.choice && !was.current && document.pointerLockElement) document.exitPointerLock(); was.current = !!h?.choice; }, [h?.choice]);
  const talk = !!(h?.line || h?.tell), guide = useGame((g) => g.settings.guide); useVoice(h, paused, run, c);
  return <>
    <div id="story-marks" className={`pointer-events-none absolute inset-0 overflow-hidden ${talk || paused ? 'hidden' : ''}`} />
    {h && !talk && !paused && <div className="hud pointer-events-none absolute inset-0 p-5 sm:p-7 pointer-coarse:pl-[max(1.25rem,var(--safe-left))]">
      {h.task && <div className="max-w-sm pointer-coarse:max-w-[55cqw]"><p className="font-display text-2xl leading-tight">{h.task}</p><div className="mt-1"><Purse compact /></div>{guide && <p id="story-way" className="invisible mt-1.5 flex items-center gap-2 text-lg font-bold text-ember"><svg viewBox="0 0 24 24" className="size-7 shrink-0" fill="currentColor" stroke="#1c0f0c" strokeWidth="1.5" strokeLinejoin="round" aria-hidden><path d="M12 2 21 20 12 15.500 3 20z" /></svg><span /></p>}{h.hold > 0 ? <p className="mt-1 text-xl font-bold text-ember">{Math.floor(h.hold / 60)}:{String(h.hold % 60).padStart(2, '0')}</p> : h.left > 1 ? <p className="mt-1 text-lg">{h.left} left</p> : null}</div>}
      {h.boss && <div className="absolute inset-x-0 top-6 mx-auto w-[min(26rem,60cqw)] text-center short:top-3 pointer-coarse:top-auto! pointer-coarse:bottom-[calc(1rem+var(--safe-bottom))] pointer-coarse:w-[min(26rem,38cqw)]"><p className="mb-1 font-display text-xl">{h.boss.name}</p><Bar value={h.boss.hp} color="#d23a22" label={h.boss.name} /></div>}
      {!h.ghost && <div className="absolute bottom-5 left-5 w-60 bg-night/75 px-4 py-3 pointer-coarse:top-[calc(1rem+var(--safe-top))] pointer-coarse:right-[calc(4.5rem+var(--safe-right))] pointer-coarse:bottom-auto pointer-coarse:left-auto pointer-coarse:w-32 pointer-coarse:py-2"><Bar value={h.hp / 100} color={h.hp > 35 ? '#e5a23c' : '#d23a22'} label="Health" /><p className="mt-1 text-lg font-bold">{h.hp}</p></div>}
      {!h.ghost && <div className="absolute right-5 bottom-5 bg-night/75 px-4 py-3 text-right text-lg pointer-coarse:hidden">
        <ul className="mb-2 grid gap-0.5 empty:hidden">{(h.weapon === 'ada' || h.weapon === 'eben') && <Power k="V" name="Heavy strike" rest={0} />}{(h.weapon === 'ada' || h.weapon === 'eben') && <Power k="Tab" name="Lock on" rest={0} />}{h.horn && <Power k="H" name="War horn" rest={h.hornRest} />}{h.mask !== 'none' && <Power k="Q" name="Vanish" rest={h.vanishRest} on={h.vanish} />}{h.mask === 'idia' && <Power k="F" name="Stop enemy fire" rest={h.pauseRest} on={h.pause} />}</ul>
        <ul className="flex justify-end gap-5">{h.arms.map((a, i) => <li key={a} className={h.weapon === a ? 'font-display text-2xl text-ember' : 'self-end'}>{h.arms.length > 1 && <b className="mr-1.5 text-base">{i + 1}</b>}{WEAPON[a]}</li>)}</ul>{h.weapon === 'assault' && <p className="mt-1">{h.mag} / {h.reserve}</p>}{h.reload > 0 && <p className="mt-1">Reloading</p>}</div>}
      {(h.weapon === 'rifle' || h.weapon === 'assault') && !h.ghost && <div id="story-cross" className="absolute top-1/2 left-1/2 [--gap:14px]" aria-hidden>
        {['h-0.5 w-2.5 -translate-y-1/2 left-(--gap)', 'h-0.5 w-2.5 -translate-y-1/2 right-(--gap)', 'h-2.5 w-0.5 -translate-x-1/2 top-(--gap)', 'h-2.5 w-0.5 -translate-x-1/2 bottom-(--gap)', 'size-0.5 -translate-1/2'].map((c) => <i key={c} className={`absolute bg-frost shadow-[0_0_2px_#000] ${c}`} />)}
        <svg id="story-hit" viewBox="0 0 28 28" stroke="currentColor" strokeWidth="2.4" className="absolute -top-3.5 -left-3.5 size-7 opacity-0"><path d="M3 3l7 7M25 3l-7 7M3 25l7-7M25 25l-7-7" /></svg></div>}
      {h.prompt && !touch && <p className="absolute inset-x-0 bottom-32 text-center text-xl"><b className="mr-3 inline-block bg-frost px-2.5 text-night [text-shadow:none]">E</b>{h.prompt}</p>}
      {toast && <p key={toast.key} role="status" className="story-toast absolute inset-x-6 top-1/4 text-center font-display text-2xl">{toast.text}</p>}
      <RewardFlash />
      {!locked && !card && !touch && <p className="absolute inset-x-0 bottom-20 text-center text-lg">Click to look around with the mouse</p>}
    </div>}
    {touch && h && !talk && !paused && !h.fallen && <Touch h={h} />}
    {h && talk && !paused && <Talk h={h} />}
    {card && !paused && <div className="hud pointer-events-none absolute inset-x-0 top-[18%] text-center"><p className="text-xl">{c.years}</p><p className="font-display text-5xl sm:text-7xl short:text-5xl">{c.title}</p></div>}
    {h?.fallen && !paused && <div className="pointer-events-none absolute inset-0 grid place-content-center gap-3 bg-night/65 text-center"><p className="font-display text-6xl">You have fallen</p>{touch ? <button className="pointer-events-auto min-h-12 bg-(--color-coral) px-7 py-3 text-xl font-bold text-white" onClick={() => ctl.input?.tap('retry')}>Try this fight again</button> : <p className="text-xl">Press R or Enter to try this fight again</p>}</div>}
    {paused && <Paused />}
  </>;
}
function Paused() {
  const chapter = useStory((s) => s.chapter);
  const [market, setMarket] = useState(false);
  if (market) return <Market onBack={() => setMarket(false)} />;
  return <div className="absolute inset-0 overflow-y-auto bg-night/90 px-6 py-10 sm:px-14"><div className="mx-auto max-w-5xl"><h2 className="mb-6 font-display text-5xl">Paused</h2><div className="mb-4"><Purse /></div><div className="mb-9 flex flex-wrap items-center gap-x-7 gap-y-2"><Primary autoFocus onClick={(e) => { e.currentTarget.blur(); void enterFullscreen().then(relock); ctl.input?.pause(false); }}>Resume</Primary><Plain onClick={() => begin(chapter)}>Restart chapter</Plain><Plain onClick={() => setMarket(true)}>Market</Plain><Plain onClick={() => useStory.getState().set({ screen: 'title', paused: false, hud: null, run: useStory.getState().run + 1 })}>Leave to title</Plain></div><div className="grid gap-10 md:grid-cols-2"><Controls /><Settings /></div></div></div>;
}
function End() {
  const i = useStory((s) => s.chapter), c = CHAPTERS[i], last = i === CHAPTERS.length - 1, title = () => useStory.getState().set({ screen: 'title', run: useStory.getState().run + 1 });
  return <div className="absolute inset-0 overflow-y-auto bg-night/85 px-6 py-10 sm:px-14"><div className="mx-auto flex min-h-full max-w-3xl flex-col justify-center"><p className="text-xl text-ash">{c.title}</p><h2 className="mb-8 font-display text-5xl sm:text-6xl">{last ? 'The end of the story' : 'Chapter complete'}</h2><div className="mb-8 empty:hidden"><RewardSummary /></div><h3 className="mb-3 font-display text-2xl text-ember">History and invention</h3><ul className="mb-10 grid gap-3 text-xl leading-snug">{c.notes.map((n) => <li key={n}>{n}</li>)}</ul><div className="flex flex-wrap items-center gap-x-7 gap-y-2">{last ? <Primary autoFocus onClick={title}>Return to title</Primary> : <><Primary autoFocus onClick={() => begin(i + 1)}>Next: {CHAPTERS[i + 1].title}</Primary><Plain onClick={title}>Return to title</Plain></>}</div></div></div>;
}

export default function Story() {
  const screen = useStory((s) => s.screen);
  // Switching apps on a phone: silence the game and pause it.
  useEffect(() => { const f = () => { sound.hush(document.hidden); if (document.hidden && useStory.getState().screen === 'playing') ctl.input?.pause(true); }; document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f); }, []);
  useEffect(() => { void cloud.init(); }, []);
  useTheme();
  return <main className="story fixed inset-0 overflow-hidden"><StoryCanvas /><div id="story-fade" className="pointer-events-none absolute inset-0 bg-night" />{screen === 'title' ? <Title /> : screen === 'playing' ? <Play /> : <End />}</main>;
}
