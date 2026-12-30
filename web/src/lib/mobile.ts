/** True when the main pointer is a finger. */
export const isTouch = () => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;

// Matches the rule in globals.css that turns #stage sideways on an upright phone or tablet.
const upright = typeof matchMedia === 'undefined' ? null : matchMedia('(orientation: portrait) and (pointer: coarse)');
/** Where a finger is, measured along the stage rather than the screen. */
export const at = (e: { clientX: number; clientY: number }) => (upright?.matches ? { x: e.clientY, y: innerWidth - e.clientX } : { x: e.clientX, y: e.clientY });

type Lockable = ScreenOrientation & { lock?: (to: string) => Promise<void> };
/** Opened from the home screen or as an installed app. A browser tab in fullscreen does not count. */
export const isInstalled = () => typeof matchMedia !== 'undefined' && ((navigator as Navigator & { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone)').matches || (matchMedia('(display-mode: fullscreen)').matches && !document.fullscreenElement));

let entering: Promise<void> | null = null;
/**
 * Fills the screen and holds it sideways. Call from a tap, click or key press; where the browser refuses, the game carries on as it is.
 * Going fullscreen uses up the click, so capture the mouse only after this settles. Calls made while it is still opening share one request.
 */
export function enterFullscreen(): Promise<void> { return (entering ??= fill().finally(() => { entering = null; })); }
async function fill() {
  const turn = () => { if (isTouch()) void (screen.orientation as Lockable | undefined)?.lock?.('landscape').catch(() => {}); };
  if (document.fullscreenElement || isInstalled()) { turn(); return; }
  try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); turn(); } catch { /* not available */ }
}

/** The start page, where the story's chapters are. */
export const STORY = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/`;
