import { useGame } from '@/game/client/store';
import type { Input as Frame } from './sim/world';
import { useStory } from './store';

const PRESS: Record<string, string> = { Space: 'dodge', KeyE: 'use', KeyQ: 'vanish', KeyF: 'pause', KeyH: 'horn', KeyV: 'heavy', Tab: 'lock', Digit1: 'slot1', Digit2: 'slot2', Digit3: 'slot3', Enter: 'next' };
/** Keyboard and mouse. Works without pointer lock too: drag to look. */
export class StoryInput {
  yaw = 0; pitch = -0.08; choice: number | undefined; private down = new Set<string>(); private press: string[] = []; private left = false; private right = false; private off: (() => void)[] = []; private wheelT = 0;
  touch = { strafe: 0, forward: 0, sprint: false, attack: false, aim: false };
  constructor(private el: HTMLElement) {
    const on = <K extends keyof WindowEventMap>(t: EventTarget, k: K, f: (e: WindowEventMap[K]) => void, o?: AddEventListenerOptions) => { t.addEventListener(k, f as EventListener, o); this.off.push(() => t.removeEventListener(k, f as EventListener)); };
    const live = () => { const s = useStory.getState(); return s.screen === 'playing' && !s.paused; };
    on(window, 'keydown', (e) => {
      if (e.target instanceof HTMLInputElement) return; const s = useStory.getState();
      if (s.screen !== 'playing') return;
      if (e.code === 'Escape' || e.code === 'KeyP') { if (!e.repeat) this.pause(!s.paused); return; }
      if (s.paused) return;
      // Leave Enter to a focused button.
      if (e.code === 'Enter' && e.target instanceof HTMLButtonElement) return;
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
      if (!e.repeat) { if (PRESS[e.code]) this.press.push(PRESS[e.code]); if (e.code === 'Space' && (s.hud?.line || s.hud?.tell)) this.press.push('next'); if (e.code === 'KeyR') this.press.push('retry'); if (s.hud?.choice && /^Digit[1-9]$/.test(e.code)) this.choice = +e.code.slice(5) - 1; }
      this.down.add(e.code);
    });
    on(window, 'keyup', (e) => { this.down.delete(e.code); }); on(window, 'blur', () => { this.clear(); });
    on(el, 'mousedown', (e) => { if (!live()) return; const h = useStory.getState().hud; if (h?.line || h?.tell) { if (!h.choice && e.button === 0) this.press.push('next'); return; } if (!document.pointerLockElement) this.lock(); if (e.button === 0) this.left = true; if (e.button === 2) this.right = true; if (e.button === 1) { e.preventDefault(); this.press.push('lock'); } });
    on(window, 'mouseup', (e) => { if (e.button === 0) this.left = false; if (e.button === 2) this.right = false; });
    on(window, 'mousemove', (e) => { if (!live() || (!document.pointerLockElement && !e.buttons)) return; this.look(e.movementX, e.movementY); });
    on(el, 'contextmenu', (e) => e.preventDefault());
    on(el, 'wheel', (e) => { e.preventDefault(); /* or Ctrl with the wheel zooms the page */ const t = performance.now(); if (!live() || t - this.wheelT < 160) return; this.wheelT = t; this.press.push(e.deltaY > 0 ? 'cycle' : 'cycleBack'); }, { passive: false });
    const lock = () => { const on2 = document.pointerLockElement === el, s = useStory.getState(); s.set({ locked: on2 }); if (!on2 && s.screen === 'playing' && !s.hud?.choice && !s.paused) this.pause(true); };
    document.addEventListener('pointerlockchange', lock); this.off.push(() => document.removeEventListener('pointerlockchange', lock));
  }
  /** How much nearer aiming brings things: looking about slows by as much. */
  zoom = 1;
  look(dx: number, dy: number, speed = useGame.getState().settings.sensitivity) { const { invertY } = useGame.getState().settings, k = (0.0022 * speed) / this.zoom; this.yaw -= dx * k; this.pitch = Math.max(-0.95, Math.min(0.7, this.pitch - dy * k * (invertY ? -1 : 1))); }
  tap(press: string) { this.press.push(press); }
  pause(on: boolean) { this.clear(); useStory.getState().set({ paused: on }); if (!on) this.lock(); else if (document.pointerLockElement) document.exitPointerLock(); }
  lock() { if (matchMedia('(pointer: coarse)').matches) return; try { const p = this.el.requestPointerLock() as unknown as Promise<void> | undefined; p?.catch(() => {}); } catch { /* not available: dragging still works */ } }
  clear() { this.down.clear(); this.press = []; this.left = this.right = false; Object.assign(this.touch, { strafe: 0, forward: 0, sprint: false, attack: false, aim: false }); }
  read(): Frame & { retry: boolean } {
    const t = this.touch, d = (a: string, b: string) => +(this.down.has(a) || this.down.has(b)), arrows = +(this.down.has('ArrowRight')) - +(this.down.has('ArrowLeft')); this.yaw -= arrows * 0.035;
    const f = { strafe: +this.down.has('KeyD') - +this.down.has('KeyA') + t.strafe, forward: d('KeyW', 'ArrowUp') - d('KeyS', 'ArrowDown') + t.forward, yaw: this.yaw, pitch: this.pitch, sprint: this.down.has('ShiftLeft') || this.down.has('ShiftRight') || t.sprint, attack: this.left || t.attack, aim: this.right || t.aim, press: this.press, choice: this.choice, retry: this.press.includes('retry') };
    this.press = []; this.choice = undefined; return f;
  }
  dispose() { this.off.forEach((f) => f()); }
}
export const ctl = { input: null as StoryInput | null };
