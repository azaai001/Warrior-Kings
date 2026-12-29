import { useEffect, useRef } from 'react';
import { sound } from '@/game/client/audio';
import { useGame } from '@/game/client/store';
import { aloud, clip, spoken } from '../sim/script';
import type { Chapter } from '../sim/world';
import type { Hud } from '../store';

const url = (who: string, text: string) => `${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/assets/story/voice/${clip(who, text)}.mp3`;
const level = () => useGame.getState().settings.voice;

/** Speaks what is on screen: narration, dialogue, and each new goal once. Pausing stops the line; resuming starts it again. */
export function useVoice(h: Hud | null, paused: boolean, run: number, c: Chapter) {
  const goal = useRef(''), who = h?.tell ? 'narrator' : (h?.voice ?? ''), text = h?.tell ?? h?.line?.[1] ?? '', key = h?.lineKey ?? '', task = text ? '' : (h?.task ?? '');
  useEffect(() => { goal.current = ''; }, [run]);
  useEffect(() => { if (text && !paused) { void sound.say(url(who, text), level()); return () => sound.quiet(); } }, [who, text, key, paused, run]);
  useEffect(() => { if (!task || paused || goal.current === task) return; goal.current = task; void sound.say(url('narrator', aloud(task)), level()); }, [task, paused, run]);
  useEffect(() => { if (paused) sound.quiet(); }, [paused]);
  useEffect(() => () => sound.quiet(), []);
  // Fetch the chapter's lines ahead, one at a time, so each starts with its words.
  useEffect(() => {
    if (!level()) return; const stop = new AbortController();
    void (async () => { for (const [w, t] of spoken(c)) { if (stop.signal.aborted) return; try { await (await fetch(url(w, t), { signal: stop.signal, priority: 'low' })).arrayBuffer(); } catch { return; } } })();
    return () => stop.abort();
  }, [run, c]);
}
