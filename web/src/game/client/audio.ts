import type { WeaponId } from '../sim/weapons';

/** Every sound is synthesised, so audio adds nothing to the download. */
class Sound {
  private ctx?: AudioContext;
  private out!: GainNode;
  private noise!: AudioBuffer;
  private ear = { x: 0, z: 0, yaw: 0 };

  /** Browsers only allow audio after a user gesture, so this is called from a click. */
  start(volume: number) {
    if (this.ctx) { void this.ctx.resume(); this.volume(volume); return; }
    try { this.ctx = new AudioContext(); } catch { return; }
    const c = this.ctx, comp = c.createDynamicsCompressor();
    this.out = c.createGain(); this.out.gain.value = volume;
    this.out.connect(comp).connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // Wind: slow-breathing filtered noise
    const wind = c.createBufferSource(); wind.buffer = this.noise; wind.loop = true;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 320; f.Q.value = 0.8;
    const g = c.createGain(); g.gain.value = 0.05;
    const lfo = c.createOscillator(); lfo.frequency.value = 0.09; const depth = c.createGain(); depth.gain.value = 190;
    lfo.connect(depth).connect(f.frequency); lfo.start();
    wind.connect(f).connect(g).connect(this.out); wind.start();
  }
  /** Phones keep playing sound from a hidden page unless told not to. */
  hush(on: boolean) { if (this.ctx) void (on ? this.ctx.suspend() : this.ctx.resume()); }
  volume(v: number) { if (this.ctx) this.out.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05); }
  listen(x: number, z: number, yaw: number) { this.ear = { x, z, yaw }; }

  private place(at?: [number, number, number]): { node: AudioNode; far: number } | null {
    if (!this.ctx || this.ctx.state !== 'running') return null;
    if (!at) return { node: this.out, far: 0 };
    const dx = at[0] - this.ear.x, dz = at[2] - this.ear.z, d = Math.hypot(dx, dz), g = this.ctx.createGain(), p = this.ctx.createStereoPanner();
    g.gain.value = 1 / (1 + d * 0.14);
    p.pan.value = d < 0.5 ? 0 : Math.max(-0.85, Math.min(0.85, (dx * Math.cos(this.ear.yaw) - dz * Math.sin(this.ear.yaw)) / d));
    g.connect(p).connect(this.out);
    return { node: g, far: Math.min(1, d / 40) };
  }
  private burst(to: AudioNode, o: { f: number; f1?: number; q?: number; type?: BiquadFilterType; gain: number; time: number; delay?: number }) {
    const c = this.ctx!, t = c.currentTime + (o.delay ?? 0), s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; f.type = o.type ?? 'lowpass'; f.Q.value = o.q ?? 0.7;
    f.frequency.setValueAtTime(o.f, t); f.frequency.exponentialRampToValueAtTime(o.f1 ?? o.f * 0.3, t + o.time);
    g.gain.setValueAtTime(o.gain, t); g.gain.exponentialRampToValueAtTime(0.0008, t + o.time);
    s.connect(f).connect(g).connect(to); s.start(t, Math.random()); s.stop(t + o.time);
  }
  private tone(to: AudioNode, f0: number, f1: number, gain: number, time: number, type: OscillatorType = 'sine', delay = 0) {
    const c = this.ctx!, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + time);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0008, t + time);
    o.connect(g).connect(to); o.start(t); o.stop(t + time);
  }

  shot(w: WeaponId, quiet: boolean, at?: [number, number, number]) {
    const p = this.place(at); if (!p) return;
    const big = w === 'musket' ? 1.5 : w === 'longrifle' ? 1.2 : 0.75, k = quiet ? 0.25 : 1, dull = 1 - p.far * 0.8;
    this.burst(p.node, { f: 7000 * dull * (quiet ? 0.3 : 1), f1: 260, gain: 0.7 * k * big, time: 0.09 + 0.09 * big });
    this.tone(p.node, 170, 42, 0.75 * k * big, 0.14 * big);
    if (!quiet) this.burst(p.node, { f: 900, f1: 110, gain: 0.2 * big, time: 0.6 * big, delay: 0.04 }); // echo off the walls
  }
  /** Short, hard crack of the story's old assault rifle. */
  carbine(at?: [number, number, number]) {
    const p = this.place(at); if (!p) return;
    const dull = 1 - p.far * 0.75;
    this.burst(p.node, { f: 6200 * dull, f1: 380, gain: 0.52, time: 0.07 });
    this.tone(p.node, 240, 70, 0.42, 0.08);
    this.burst(p.node, { f: 1400, f1: 180, gain: 0.12, time: 0.22, delay: 0.03 });
  }
  clang(at?: [number, number, number], v = 0.2) { const p = this.place(at); if (!p) return; for (const [f, t] of [[2350, 0.18], [3820, 0.11], [5410, 0.07]]) this.tone(p.node, f * (0.95 + Math.random() * 0.1), f * 0.98, v / 2, t, 'triangle'); this.burst(p.node, { f: 5000, type: 'highpass', f1: 6000, gain: v * 0.6, time: 0.03 }); }
  thud(at?: [number, number, number], v = 0.4) { const p = this.place(at); if (!p) return; this.tone(p.node, 130, 50, v, 0.12); this.burst(p.node, { f: 700, gain: v * 0.6, time: 0.08 }); }
  dirt(at: [number, number, number]) { const p = this.place(at); if (p) this.burst(p.node, { f: 1800, f1: 400, gain: 0.12, time: 0.07, type: 'bandpass' }); }
  whoosh(heavy: boolean, at?: [number, number, number]) { const p = this.place(at); if (p) this.burst(p.node, { f: heavy ? 500 : 900, f1: heavy ? 1500 : 2600, q: 1.6, type: 'bandpass', gain: 0.3, time: heavy ? 0.36 : 0.2, delay: heavy ? 0.22 : 0.03 }); }
  /** Ada cuts: a light slash, a reverse cross, or a heavier cleave. */
  slash(kind: 'slash' | 'cross' | 'cleave' | 'heavy' | 'counter' = 'slash', at?: [number, number, number]) {
    const p = this.place(at); if (!p) return;
    const heavy = kind === 'cleave' || kind === 'heavy', mid = kind === 'cross' || kind === 'counter';
    this.burst(p.node, { f: heavy ? 420 : mid ? 780 : 980, f1: heavy ? 1400 : 2800, q: 1.8, type: 'bandpass', gain: heavy ? 0.38 : 0.28, time: heavy ? 0.32 : 0.16, delay: 0.02 });
    this.tone(p.node, heavy ? 180 : 260, heavy ? 70 : 140, heavy ? 0.16 : 0.08, heavy ? 0.18 : 0.09, 'triangle');
  }
  spark(at?: [number, number, number], big = false) { const p = this.place(at); if (!p) return; this.clang(at, big ? 0.22 : 0.12); this.burst(p.node, { f: 4800, type: 'highpass', f1: 7000, gain: big ? 0.18 : 0.1, time: 0.04 }); }
  dust(at?: [number, number, number]) { const p = this.place(at); if (p) this.burst(p.node, { f: 900, f1: 220, gain: 0.14, time: 0.12, type: 'bandpass' }); }
  twang(at?: [number, number, number]) { const p = this.place(at); if (!p) return; this.tone(p.node, 190, 95, 0.35, 0.2, 'triangle'); this.burst(p.node, { f: 2400, f1: 900, gain: 0.15, time: 0.12, type: 'bandpass' }); }
  step(at?: [number, number, number], run = false) { const p = this.place(at); if (!p) return; this.burst(p.node, { f: 420 + Math.random() * 200, f1: 140, gain: at ? 0.16 : run ? 0.09 : 0.055, time: 0.09 }); if (run) this.burst(p.node, { f: 5200, type: 'bandpass', q: 4, gain: 0.018, time: 0.05 }); }
  reload(time: number) { const p = this.place(); if (!p) return; for (const [d, f] of [[0.12, 1700], [time * 0.55, 1200], [time * 0.9, 2300]]) { this.burst(p.node, { f, q: 3, type: 'bandpass', gain: 0.26, time: 0.045, delay: d }); this.tone(p.node, f * 1.3, f, 0.04, 0.05, 'square', d); } }
  dry() { const p = this.place(); if (p) this.burst(p.node, { f: 2600, q: 5, type: 'bandpass', gain: 0.2, time: 0.03 }); }
  marker(head: boolean) { const p = this.place(); if (p) this.tone(p.node, head ? 1900 : 1250, head ? 1500 : 1000, 0.12, 0.06, 'triangle'); }
  killed() { const p = this.place(); if (!p) return; this.tone(p.node, 520, 500, 0.12, 0.22, 'triangle'); this.tone(p.node, 780, 770, 0.1, 0.3, 'triangle', 0.07); }
  hurt() { const p = this.place(); if (p) { this.tone(p.node, 95, 45, 0.5, 0.18); this.burst(p.node, { f: 500, gain: 0.25, time: 0.1 }); } }
  horn() { const p = this.place(); if (!p) return; const f = this.ctx!.createBiquadFilter(); f.frequency.value = 620; f.connect(p.node); for (const h of [1, 1.503, 2.01]) this.tone(f, 98 * h, 104 * h, 0.2 / h, 1.9, 'sawtooth'); }
  /** One stroke of the story's drums: low skin, high skin, or bell. */
  drum(kind: 'low' | 'high' | 'bell', gain: number) { const p = this.place(); if (!p) return; if (kind === 'bell') { this.tone(p.node, 880, 860, gain * 0.35, 0.16, 'square'); this.tone(p.node, 1320, 1300, gain * 0.2, 0.1, 'triangle'); } else { const f = kind === 'low' ? 92 : 210; this.tone(p.node, f * 1.5, f, gain, kind === 'low' ? 0.34 : 0.15); this.burst(p.node, { f: kind === 'low' ? 500 : 1600, gain: gain * 0.3, time: 0.04 }); } }
  boom() { const p = this.place(); if (!p) return; this.tone(p.node, 90, 22, 1, 1.3); this.burst(p.node, { f: 2600, f1: 60, gain: 1, time: 1.9 }); }
}
export const sound = new Sound();
