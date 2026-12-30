import type { Input } from './input';
import { LocalSession, NetSession, type Session } from './session';
import { sound } from './audio';
import { persist, useGame } from './store';
import type { ModeId } from '../sim/modes';
import { cloud } from '@/lib/cloud';
import { enterFullscreen } from '@/lib/mobile';

/** Objects that change every frame live here, outside React. */
export const rt = { session: null as Session | null, input: null as Input | null, markers: null as HTMLDivElement | null, started: 0 };
const address = process.env.NEXT_PUBLIC_MATCH_SERVER ?? '';
/** Browsers refuse ws:// from an https page, so there a development address counts as no server: bots only. */
export const MATCH_SERVER = typeof location !== 'undefined' && location.protocol === 'https:' && !/^(wss|https):/.test(address) ? '' : address;

export async function play(mode: ModeId, online: boolean) {
  const g = useGame.getState();
  if (g.screen !== 'menu' || !g.ready) return;
  sound.start(g.settings.volume);
  const full = enterFullscreen();
  g.set({ screen: 'joining', mode, online, error: null, feed: [], banner: null, hud: null, roster: [], menuOpen: false });
  try {
    const s: Session = online
      ? await NetSession.connect(MATCH_SERVER, mode, { name: g.settings.name, loadout: g.loadout, token: await cloud.token() })
      : new LocalSession(mode, g.settings.name, g.loadout);
    s.onClose = (error) => { quit(); useGame.getState().set({ error }); };
    rt.session = s; rt.started = performance.now();
    useGame.getState().set({ screen: 'playing' });
    rt.input?.clear();
    void full.then(relock);
  } catch (e) {
    console.error(e);
    useGame.getState().set({ screen: 'menu', error: 'Could not reach the match server. You can still play against bots.' });
  }
}

export function quit() {
  rt.session?.leave();
  rt.session = null;
  if (document.pointerLockElement) document.exitPointerLock();
  useGame.getState().set({ screen: 'menu', menuOpen: false, scoreboard: false, hud: null });
  if (useGame.getState().account) void cloud.refresh();
}

const relock = () => { const s = useGame.getState(); if (s.screen === 'playing' && !s.menuOpen) rt.input?.lock(); };
export function resume() { useGame.getState().set({ menuOpen: false }); void enterFullscreen().then(relock); persist(); }
