/** True when the main pointer is a finger. */
export const isTouch = () => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;

/**
 * Phones play in fullscreen and landscape. Call from a tap. iPhones allow neither from a web page, so there the
 * game simply keeps the current shape; adding it to the home screen gives fullscreen.
 */
export function enterMobilePlay() {
  if (!isTouch()) return;
  const turn = () => (screen.orientation as ScreenOrientation & { lock?: (to: string) => Promise<void> })?.lock?.('landscape').catch(() => {});
  if (document.fullscreenElement) { void turn(); return; }
  void document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).then(turn).catch(() => {});
}
