const base = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/assets/story/`;
export const MUSIC = `${base}music/`;

/** File name of a recorded line: FNV-1a over voice and words, so an edited line can never play an old recording. */
export function clip(who: string, text: string) {
  let h = 0xcbf29ce484222325n; for (const b of new TextEncoder().encode(`${who}|${text}`)) h = ((h ^ BigInt(b)) * 0x100000001b3n) & 0xffffffffffffffffn;
  return h.toString(16).padStart(16, '0');
}
export const voiceUrl = (who: string, text: string) => `${base}voice/${clip(who, text)}.mp3`;
/** Fetch recordings ahead, one at a time and quietly, so each line starts on its first word. Returns a way to stop. */
export function warm(lines: readonly (readonly [string, string])[]) {
  const stop = new AbortController();
  void (async () => { for (const [w, t] of lines) { if (stop.signal.aborted) return; try { await (await fetch(voiceUrl(w, t), { signal: stop.signal, priority: 'low' })).arrayBuffer(); } catch { return; } } })();
  return () => stop.abort();
}
