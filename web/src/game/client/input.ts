import { Btn } from '../sim/player';
import { turned } from '../sim/view';
import { Recoil } from './recoil';
import { persist, useGame } from './store';
import { resume } from './runtime';

const KEYS: Record<string, number> = {
  Space: Btn.jump, ControlLeft: Btn.crouch, ShiftLeft: Btn.sprint, ShiftRight: Btn.sprint, KeyR: Btn.reload, KeyF: Btn.use, KeyE: Btn.use, KeyG: Btn.bomb, Digit1: Btn.slot1, Digit2: Btn.slot2,
};
const MOVE_KEYS: Record<string, [number, number]> = { KeyW: [0, 1], KeyS: [0, -1], KeyA: [-1, 0], KeyD: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

/** Keyboard, mouse, gamepad and touch folded into one intent. */
export class Input {
  yaw = 0; pitch = 0;
  /** Reduced while aiming so the same hand movement covers the same screen distance. */
  zoom = 1;
  /** From where the camera looks to where the fighter must face to hit the same spot: yaw, pitch. Set by the renderer. */
  lead: [number, number] = [0, 0];
  get aimYaw() { return this.yaw + this.lead[0]; }
  get aimPitch() { return Math.max(-1.5, Math.min(1.5, this.pitch + this.lead[1])); }
  touch = { mx: 0, mz: 0, b: 0 };
  /** Crouch stays on until it is pressed again, or the player jumps or runs. Ctrl crouches only while held. */
  duck = false;
  private keys = new Set<string>();
  private mouse = 0;
  private latched = 0;
  private recoil = new Recoil();
  private slot = 1;
  private pad = { mx: 0, mz: 0, b: 0 };
  private off: (() => void)[] = [];

  constructor(private canvas: HTMLElement) {
    const on = <K extends keyof WindowEventMap>(t: EventTarget, k: K, f: (e: WindowEventMap[K]) => void) => { t.addEventListener(k, f as EventListener); this.off.push(() => t.removeEventListener(k, f as EventListener)); };
    on(window, 'keydown', (e) => {
      const s = useGame.getState();
      if (s.screen !== 'playing' || (e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.code === 'Tab') { e.preventDefault(); s.set({ scoreboard: true }); }
      if (e.code === 'KeyM' && !e.repeat) { if (s.menuOpen) resume(); else this.menu(); return; }
      if (s.menuOpen) return;
      if (e.code === 'Space' || e.code.startsWith('Arrow') || e.code === 'Tab' || e.ctrlKey) e.preventDefault();
      if (!e.repeat) { this.latch(KEYS[e.code] ?? 0); if (e.code === 'KeyC') this.toggleDuck(); if (e.code === 'KeyV') this.toggleView(); }
      this.keys.add(e.code);
    });
    on(window, 'keyup', (e) => { this.keys.delete(e.code); if (e.code === 'Tab') useGame.getState().set({ scoreboard: false }); });
    on(window, 'blur', () => this.clear());
    on(window, 'mousemove', (e) => { if (this.locked) this.look(e.movementX, e.movementY); });
    on(canvas, 'mousedown', (e) => {
      const s = useGame.getState();
      if (s.screen !== 'playing' || s.menuOpen) return;
      if (!this.locked) { this.lock(); return; }
      const b = e.button === 0 ? Btn.fire : e.button === 2 ? Btn.aim : 0;
      this.mouse |= b; this.latch(b);
    });
    on(window, 'mouseup', (e) => { this.mouse &= ~(e.button === 0 ? Btn.fire : e.button === 2 ? Btn.aim : 0); });
    on(canvas, 'wheel', (e) => { e.preventDefault(); /* Ctrl is crouch, and Ctrl with the wheel would zoom the page */ if (Math.abs(e.deltaY) > 4) this.swap(); });
    on(canvas, 'contextmenu', (e) => e.preventDefault());
    const change = () => { if (!this.locked && useGame.getState().screen === 'playing') { this.clear(); useGame.getState().set({ menuOpen: true }); } };
    document.addEventListener('pointerlockchange', change);
    this.off.push(() => document.removeEventListener('pointerlockchange', change));
  }

  get locked() { return document.pointerLockElement === this.canvas; }
  lock() {
    if (matchMedia('(pointer: coarse)').matches) return;
    // Browsers refuse re-locking for about a second after Escape; the next click tries again.
    try { void Promise.resolve(this.canvas.requestPointerLock()).catch(() => {}); } catch { /* unsupported */ }
  }
  /** Opens the match menu and gives the pointer back. */
  menu() { this.clear(); useGame.getState().set({ menuOpen: true }); if (document.pointerLockElement) document.exitPointerLock(); }
  /** Over the shoulder, or through the fighter's own eyes. Remembered. */
  toggleView() { const s = useGame.getState(); s.set({ settings: { ...s.settings, view: s.settings.view === 'first' ? 'third' : 'first' } }); persist(); }
  toggleDuck() { this.duck = !this.duck; if (this.duck) this.latched |= Btn.crouch; }
  clear() { this.recoil.clear(); this.duck = false; this.keys.clear(); this.mouse = 0; this.latched = 0; this.touch.b = 0; this.touch.mx = this.touch.mz = 0; }
  /** Remember short taps so a press between two ticks is never lost. */
  latch(b: number) { this.latched |= b; if (b & (Btn.jump | Btn.sprint)) this.duck = false; if (b & Btn.slot1) this.slot = 1; if (b & Btn.slot2) this.slot = 2; }
  swap() { this.latch(this.slot === 1 ? Btn.slot2 : Btn.slot1); }

  /** `speed` is the mouse's unless a finger does the turning. */
  look(dx: number, dy: number, speed = useGame.getState().settings.sensitivity) {
    const { invertY } = useGame.getState().settings, k = (0.0021 * speed) / this.zoom;
    this.yaw -= dx * k;
    this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch - dy * k * (invertY ? -1 : 1)));
    const down = dy * k * (invertY ? -1 : 1); if (down > 0) this.recoil.pull(down);
  }

  /** Forget any kick still to be undone, after the view has been turned for a new life. */
  steady() { this.recoil.clear(); this.lead = [0, 0]; }
  kick(v: number, h: number) { const p = this.pitch; this.pitch = Math.min(1.5, p + v); this.yaw += h; this.recoil.kick(this.pitch - p, h); }

  frame(dt: number) {
    const [rise, drift] = this.recoil.settle(dt); this.pitch -= rise; this.yaw -= drift;
    const p = navigator.getGamepads?.()[0];
    this.pad.mx = this.pad.mz = this.pad.b = 0;
    if (!p) return;
    const dz = (v: number) => (Math.abs(v) < 0.14 ? 0 : v), held = (i: number) => p.buttons[i]?.pressed;
    this.pad.mx = dz(p.axes[0]); this.pad.mz = -dz(p.axes[1]);
    this.look(dz(p.axes[2]) ** 3 * 1400 * dt, dz(p.axes[3]) ** 3 * 1000 * dt);
    for (const [i, b] of [[0, Btn.jump], [2, Btn.reload | Btn.use], [5, Btn.bomb], [6, Btn.aim], [7, Btn.fire], [10, Btn.sprint]]) if (held(i)) this.pad.b |= b;
    if (held(3) && !this.padSwap) this.swap();
    this.padSwap = !!held(3);
    if (held(1) && !this.padDuck) this.toggleDuck();
    this.padDuck = !!held(1);
    if (held(11) && !this.padView) this.toggleView();
    this.padView = !!held(11);
    const up = this.pad.b & (Btn.jump | Btn.sprint);
    if (up & ~this.padUp) this.duck = false; // on the press only: a slide starts with sprint still held
    this.padUp = up;
  }
  private padSwap = false; private padDuck = false; private padView = false; private padUp = 0;

  private buttons() { let b = this.mouse | this.touch.b | this.pad.b; if (this.duck) b |= Btn.crouch; for (const k of this.keys) b |= KEYS[k] ?? 0; return b; }

  /** Consume the current intent for one simulation tick. */
  sample() {
    let mx = this.touch.mx + this.pad.mx, mz = this.touch.mz + this.pad.mz;
    for (const k of this.keys) { const m = MOVE_KEYS[k]; if (m) { mx += m[0]; mz += m[1]; } }
    const b = this.buttons() | this.latched;
    this.latched = 0;
    // Walking follows the camera, whichever way the gun has to point.
    [mx, mz] = turned(Math.max(-1, Math.min(1, mx)), Math.max(-1, Math.min(1, mz)), this.lead[0]);
    return { mx, mz, yaw: this.aimYaw, pitch: this.aimPitch, b };
  }
  dispose() { this.off.forEach((f) => f()); }
}
