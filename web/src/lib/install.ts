import { useSyncExternalStore } from 'react';
import { isInstalled, isTouch } from './mobile';

/** Chrome, Edge and Samsung Internet hand over their own install dialog. */
interface InstallEvent extends Event { prompt(): Promise<{ outcome: string }> }
let offer: InstallEvent | null = null, done = false;
const watchers = new Set<() => void>(), tell = () => watchers.forEach((f) => f());

/** The browser offers once, early, so this runs before the page itself (see instrumentation-client.ts). */
export function watchInstall() {
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e as InstallEvent; tell(); });
  addEventListener('appinstalled', () => { offer = null; done = true; tell(); });
}
export async function install() { const o = offer; if (!o) return; offer = null; await o.prompt().catch(() => {}); tell(); }

/** button: the browser can install it now. ios or menu: the player has to do it by hand. null: installed, or not possible. */
export type InstallWay = 'button' | 'ios' | 'menu' | null;
const way = (): InstallWay => {
  if (done || isInstalled()) return null;
  if (offer) return 'button';
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)) return 'ios';
  return isTouch() ? 'menu' : null;
};
export const useInstall = () => useSyncExternalStore((f) => { watchers.add(f); return () => { watchers.delete(f); }; }, way, () => null);
