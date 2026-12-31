import type { Input } from './input';
import { LocalSession, NetSession, type Session } from './session';
import { sound } from './audio';
import { persist, useGame } from './store';
import { openMap } from '../sim/level';
import type { ModeId } from '../sim/modes';
import { cloud } from '@/lib/cloud';
import { enterFullscreen } from '@/lib/mobile';

/** Objects that change every frame live here, outside React. */
export const rt = { session: null as Session | null, input: null as Input | null, markers: null as HTMLDivElement | null };
const address = process.env.NEXT_PUBLIC_MATCH_SERVER ?? '';
/** Browsers refuse ws:// from an https page, so there a development address counts as no server: bots only. */
export const MATCH_SERVER = typeof location !== 'undefined' && location.protocol === 'https:' && !/^(wss|https):/.test(address) ? '' : address;

/** `friends` plays online among friends: `make` opens a new match with that code, otherwise the code finds one. */
export async function play(mode: ModeId, online: boolean, friends?: { code: string; make: boolean }) {
  const g = useGame.getState();
  if (g.screen !== 'menu' || !g.ready) return;
  if (online) { g.set({ map: 'outpost' }); openMap('outpost'); } // the match server knows no other
  sound.start(g.settings.volume);
  const full = enterFullscreen();
  g.set({ screen: 'joining', mode, online, code: friends?.code ?? null, error: null, feed: [], banner: null, hud: null, roster: [], menuOpen: false });
  try {
    const me = async () => ({ name: g.settings.name, loadout: g.loadout, token: await cloud.token() });
    const s: Session = friends ? await NetSession.meet(MATCH_SERVER, friends.code, friends.make ? mode : null, await me()) : online
      ? await NetSession.connect(MATCH_SERVER, mode, await me())
      : new LocalSession(mode, g.settings.name, g.loadout);
    s.onClose = (error) => { quit(); useGame.getState().set({ error }); };
    rt.session = s;
    useGame.getState().set({ screen: 'playing', mode: s.mode });
    rt.input?.clear();
    void full.then(relock);
  } catch (e) {
    const missing = friends && !friends.make && (e as Error).name === 'MatchMakeError';
    if (!missing) console.error(e); // a mistyped code is not a fault
    useGame.getState().set({ screen: 'menu', code: null, error: missing ? 'No open match has that code. Check it with your friend. The match may be full or already over.' : 'Could not reach the match server. You can still play against bots.' });
  }
}

export function quit() {
  rt.session?.leave();
  rt.session = null;
  if (document.pointerLockElement) document.exitPointerLock();
  useGame.getState().set({ screen: 'menu', menuOpen: false, scoreboard: false, hud: null, code: null });
  if (useGame.getState().account) void cloud.refresh();
}

const relock = () => { const s = useGame.getState(); if (s.screen === 'playing' && !s.menuOpen) rt.input?.lock(); };
export function resume() { useGame.getState().set({ menuOpen: false }); void enterFullscreen().then(relock); persist(); }
