import type { WeaponId } from '../sim/weapons';
import { KINDS, TAKES, take, type Kind } from './flesh';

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
    // The recordings are made a few at a time while nothing is happening, so no fight waits for one.
    const all = KINDS.flatMap((k) => Array.from({ length: TAKES }, (_, n) => [k, n] as const)), next = () => { const q = all.shift(); if (!q) return; this.make(...q); setTimeout(next, 90); }; setTimeout(next, 600);
  }
  /** Phones keep playing sound from a hidden page unless told not to. */
  hush(on: boolean) { if (this.ctx) void (on ? this.ctx.suspend() : this.ctx.resume()); }
  volume(v: number) { if (this.ctx) this.out.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05); }
  listen(x: number, z: number, yaw: number) { this.ear = { x, z, yaw }; }

  private speech?: { gain: GainNode; src: AudioBufferSourceNode }; private turn = 0;
  /** Say one recorded line. A new line cuts off the one before. */
  async say(url: string, level: number) {
    this.quiet(); const turn = this.turn, c = this.ctx; if (!c || level <= 0) return;
    try {
      const r = await fetch(url); if (!r.ok || turn !== this.turn) return; const buffer = await c.decodeAudioData(await r.arrayBuffer()); if (turn !== this.turn) return;
      const src = c.createBufferSource(), gain = c.createGain(); src.buffer = buffer; gain.gain.value = level * 1.6; src.connect(gain).connect(this.out); src.start();
      const mine = (this.speech = { gain, src }); src.onended = () => { if (this.speech === mine) this.speech = undefined; };
    } catch { /* offline or blocked: the words are still on screen */ }
  }
  private shouts = new Map<string, Promise<AudioBuffer | null>>();
  /** A shout from somewhere in the castle, under whatever the herald is saying. */
  async shout(url: string, at: [number, number, number], level: number) {
    const c = this.ctx; if (!c || level <= 0) return;
    let b = this.shouts.get(url); if (!b) this.shouts.set(url, (b = fetch(url).then(async (r) => (r.ok ? c.decodeAudioData(await r.arrayBuffer()) : null)).catch(() => null)));
    const buffer = await b, p = buffer && this.place(at); if (!p) return; const s = c.createBufferSource(), g = c.createGain(); s.buffer = buffer; g.gain.value = level * 1.8; s.connect(g).connect(p.node); s.start();
  }
  quiet() { this.turn++; const s = this.speech; if (!s || !this.ctx) return; this.speech = undefined; const t = this.ctx.currentTime; s.gain.gain.setTargetAtTime(0, t, 0.02); s.src.stop(t + 0.12); }
  speaking(level: number) { if (this.ctx && this.speech) this.speech.gain.gain.setTargetAtTime(level * 1.6, this.ctx.currentTime, 0.05); }
  private band: { calm: GainNode; battle: GainNode } | null = null; private asked = false; private loud = 0; private mix = ''; private last: [number, number] = [0, 0];
  /** The theme: two layers of one 61.92 s loop, started together so they stay in time. See scripts/music/theme.py. */
  async theme(base: string) {
    const c = this.ctx; if (!c || this.asked || this.loud <= 0) return; this.asked = true;
    try {
      const [calm, battle] = await Promise.all(['calm', 'battle'].map(async (n) => { const r = await fetch(`${base}${n}.mp3`); if (!r.ok) throw new Error(`${r.status}`); return c.decodeAudioData(await r.arrayBuffer()); })), at = c.currentTime + 0.1;
      const play = (buffer: AudioBuffer) => { const s = c.createBufferSource(), g = c.createGain(); s.buffer = buffer; s.loop = true; s.loopStart = 0.2; s.loopEnd = 0.2 + 61.92; /* the file runs past its loop, so any cut of this length is seamless */ g.gain.value = 0; s.connect(g).connect(this.out); s.start(at, 0.2); return g; };
      this.band = { calm: play(calm), battle: play(battle) }; this.mix = '';
    } catch { this.asked = false; /* offline: the live drums play instead */ }
  }
  /** Fade the theme: `calm` and `battle` from 0 to 1. It steps back while somebody speaks. */
  mood(calm: number, battle: number) {
    this.last = [calm, battle];
    const b = this.band; if (!b || !this.ctx) return; const k = this.loud * (this.speech ? 0.45 : 1), mix = `${calm} ${battle} ${k}`; if (mix === this.mix) return; this.mix = mix; const t = this.ctx.currentTime;
    b.calm.gain.setTargetAtTime(calm * k, t, 0.9); b.battle.gain.setTargetAtTime(battle * k, t, battle ? 0.4 : 1.6);
  }
  music(level: number) { this.loud = level; this.mood(...this.last); }
  /** The theme is playing, so the live drums rest. */
  get themed() { return !!this.band && this.loud > 0; }
  get awake() { return this.ctx?.state === 'running'; }
  /** For tests in a browser. */
  get talking() { return !!this.speech; }

  private near: 'street' | 'open' | 'room' | null = null; private wet = 0;
  /** Where the story is being heard: earth walls answer a shot at once, open forest only rolls. Null for the arena. */
  around(s: 'street' | 'open' | 'room' | null) { this.near = s; }

  private place(at?: [number, number, number]): { node: AudioNode; far: number } | null {
    if (!this.ctx || this.ctx.state !== 'running') return null;
    if (!at) return { node: this.out, far: 0 };
    const dx = at[0] - this.ear.x, dz = at[2] - this.ear.z, d = Math.hypot(dx, dz), g = this.ctx.createGain(), p = this.ctx.createStereoPanner();
    g.gain.value = 1 / (1 + d * 0.14);
    p.pan.value = d < 0.5 ? 0 : Math.max(-0.85, Math.min(0.85, (dx * Math.cos(this.ear.yaw) - dz * Math.sin(this.ear.yaw)) / d));
    if (this.near) { const air = this.ctx.createBiquadFilter(); air.type = 'lowpass'; air.frequency.value = 900 + 17000 * Math.exp(-d / 24); g.connect(air).connect(p).connect(this.out); } // distance takes the edge off
    else g.connect(p).connect(this.out);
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
    if (!quiet && (w === 'repeater' || w === 'carbine' || w === 'marksman' || w === 'longrifle')) return this.gun(w !== 'longrifle', at);
    const p = this.place(at); if (!p) return;
    const big = w === 'musket' || w === 'sawnoff' ? 1.5 : w === 'revolver' ? 0.95 : w === 'longrifle' ? 1.2 : 0.75, k = quiet ? 0.25 : 1, dull = 1 - p.far * 0.8;
    this.burst(p.node, { f: 7000 * dull * (quiet ? 0.3 : 1), f1: 260, gain: 0.7 * k * big, time: 0.09 + 0.09 * big });
    this.tone(p.node, 170, 42, 0.75 * k * big, 0.14 * big);
    if (!quiet) this.burst(p.node, { f: 900, f1: 110, gain: 0.2 * big, time: 0.6 * big, delay: 0.04 }); // echo off the walls
  }
  /** Rifles. No two shots are the same, far ones arrive late and dull, and the place answers. `left`: rounds in the magazine. */
  gun(auto: boolean, at?: [number, number, number], left?: number) {
    const p = this.place(at); if (!p) return; const R = Math.random, v = 0.92 + R() * 0.16, k = 0.88 + R() * 0.24, late = p.far * 0.115, size = auto ? 0.62 : 1.25;
    this.burst(p.node, { f: 7600 * v, f1: 1500, type: 'highpass', gain: 0.24 * k * (1 - p.far * 0.7), time: 0.028, delay: late }); // crack
    this.burst(p.node, { f: 5200 * v, f1: 240, gain: 0.72 * k * size, time: 0.06 + 0.1 * size, delay: late }); // blast
    this.tone(p.node, 195 * v * (auto ? 1.2 : 0.9), 40, 0.7 * k * size, 0.07 + 0.11 * size, 'sine', late); // punch
    this.tone(p.node, 74 * v, 27, 0.5 * k * size, 0.16 + 0.12 * size, 'sine', late + 0.004); // the thump felt in the chest
    if (auto && !p.far) this.burst(p.node, { f: 2900 * v, q: 5, type: 'bandpass', gain: 0.1, time: 0.03, delay: 0.034 }); // bolt
    if (left !== undefined && left < 6) this.tone(p.node, 2300 + (6 - left) * 190, 2200 + (6 - left) * 190, 0.045, 0.07, 'triangle', 0.02); // the magazine rings as it empties
    const walls = this.near === 'street' ? [[0.085, 0.17], [0.16, 0.1], [0.27, 0.05]] : this.near === 'open' ? [[0.34, 0.05]] : this.near === 'room' ? [[0.03, 0.2]] : [[0.07, 0.15], [0.15, 0.09]];
    for (const [d, g] of walls) this.burst(p.node, { f: 1500 * v, f1: 260, gain: g * size, time: 0.13, delay: late + d * (0.9 + R() * 0.2) });
    this.burst(p.node, { f: 800, f1: 90, gain: 0.13 * size, time: (this.near === 'open' ? 1.5 : 0.65) * (auto ? 0.6 : 1), delay: late + 0.05 });
  }
  private takes = new Map<string, AudioBuffer>(); private lastTake = -1;
  /** One recording of a bullet landing, never the same one twice running.  */
  private recording(kind: Kind) {
    let n = Math.floor(Math.random() * TAKES); if (n === this.lastTake) n = (n + 1) % TAKES; this.lastTake = n; return this.make(kind, n);
  }
  private make(kind: Kind, n: number) {
    const c = this.ctx!, key = kind + n; let b = this.takes.get(key);
    if (!b) { const s = take(kind, n, c.sampleRate); b = c.createBuffer(1, s.length, c.sampleRate); b.copyToChannel(s, 0); this.takes.set(key, b); } return b;
  }
  /** Steel or lead into a body: heavier for harder blows, wetter for a blade, final for a kill. `part` is where a bullet landed; 'self' is you, heard from inside. */
  flesh(at: [number, number, number], o: { blade: boolean; part: Kind; power: number; killed: boolean }) {
    const me = o.part === 'self', p = this.place(me ? undefined : at); if (!p || (!me && p.node.context.currentTime - this.wet < 0.02)) return; const now = p.node.context.currentTime; if (!me) this.wet = now;
    const R = Math.random, v = 0.85 + R() * 0.3, h = Math.min(1, o.power / 80), g = 0.75 + R() * 0.35, late = o.blade ? 0 : p.far * 0.06 + 0.02;
    if (o.blade) {
      this.burst(p.node, { f: 3400 * v, f1: 900, q: 1.4, type: 'bandpass', gain: 0.42 * g, time: 0.1 + h * 0.05 }); this.burst(p.node, { f: 5200 * v, type: 'highpass', f1: 3000, gain: 0.1 * g, time: 0.07 }); // the cut
      this.tone(p.node, (135 - h * 35) * v, 42, (0.4 + h * 0.35) * g, 0.1 + h * 0.06);
      for (let i = 0, n = 3 + Math.floor(R() * 2); i < n; i++) this.burst(p.node, { f: (500 + R() * 700) * v, f1: 190, q: 5, type: 'bandpass', gain: 0.36 * g * (1 - i * 0.2), time: 0.045 + R() * 0.04, delay: 0.025 + i * (0.024 + R() * 0.02) }); // wet
    } else { const c = this.ctx!, s = c.createBufferSource(), k = c.createGain(); s.buffer = this.recording(o.part); s.playbackRate.value = (1.1 - h * 0.2) * (0.92 + R() * 0.16); k.gain.value = (me ? 0.8 : 0.5 + h * 0.3) * g; s.connect(k).connect(p.node); s.start(now + (me ? 0 : late)); }
    if (o.killed) this.final(at);
  }
  /** The weight going out of somebody, under the last blow. */
  final(at: [number, number, number]) { const p = this.place(at); if (!p) return; const late = p.far * 0.06 + 0.05; this.tone(p.node, 70 + Math.random() * 16, 32, 0.5, 0.26, 'sine', late); this.burst(p.node, { f: 420, f1: 120, gain: 0.28, time: 0.2, delay: late + 0.02 }); }
  /** A bullet into earth, or off metal. */
  strike(at: [number, number, number], metal: boolean) {
    const p = this.place(at); if (!p) return; const v = 0.85 + Math.random() * 0.3; this.burst(p.node, { f: (metal ? 4200 : 1500) * v, f1: 350, gain: 0.3, time: 0.07, type: 'bandpass', delay: 0.03 });
    if (metal || Math.random() < 0.22) this.tone(p.node, 2600 * v, 900 * v, metal ? 0.12 : 0.05, 0.3, 'triangle', 0.04); // whining away
  }
  /** One that just missed you. */
  whiz() { const p = this.place(); if (p) this.burst(p.node, { f: 3800 + Math.random() * 1400, f1: 900, q: 6, type: 'bandpass', gain: 0.34, time: 0.16 }); }
  clang(at?: [number, number, number], v = 0.2) { const p = this.place(at); if (!p) return; for (const [f, t] of [[2350, 0.18], [3820, 0.11], [5410, 0.07]]) this.tone(p.node, f * (0.95 + Math.random() * 0.1), f * 0.98, v / 2, t, 'triangle'); this.burst(p.node, { f: 5000, type: 'highpass', f1: 6000, gain: v * 0.6, time: 0.03 }); }
  thud(at?: [number, number, number], v = 0.4) { const p = this.place(at); if (!p) return; this.tone(p.node, 130, 50, v, 0.12); this.burst(p.node, { f: 700, gain: v * 0.6, time: 0.08 }); }
  dirt(at: [number, number, number]) { const p = this.place(at); if (p) this.burst(p.node, { f: 1800, f1: 400, gain: 0.12, time: 0.07, type: 'bandpass' }); }
  /** A blade through the air: quicker and higher for a light one. */
  swing(at?: [number, number, number], heavy = false) { const p = this.place(at); if (!p) return; const v = (heavy ? 0.7 : 1) * (0.85 + Math.random() * 0.3); this.burst(p.node, { f: 800 * v, f1: 2700 * v, q: 1.7, type: 'bandpass', gain: 0.26 + Math.random() * 0.1, time: 0.2 / v, delay: 0.02 }); this.burst(p.node, { f: 5200 * v, q: 8, type: 'bandpass', gain: 0.05, time: 0.16 / v, delay: 0.05 }); }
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
  /** A grenade going off: near, it is felt more than heard; far, it rolls. */
  blast(at: [number, number, number]) { const p = this.place(at); if (!p) return; const late = p.far * 0.115, v = 0.9 + Math.random() * 0.2; this.burst(p.node, { f: 6000 * v, f1: 200, gain: 1, time: 0.16, delay: late }); this.tone(p.node, 120 * v, 24, 1, 0.5, 'sine', late); this.burst(p.node, { f: 1500, f1: 70, gain: 0.6, time: 1.1, delay: late + 0.05 }); for (let i = 0; i < 6; i++) this.burst(p.node, { f: 2600 * v, f1: 700, q: 2, type: 'bandpass', gain: 0.07, time: 0.05, delay: late + 0.35 + Math.random() * 0.6 }); /* dirt coming down */ }
  /** A crate emptied: the lid, then rounds and grenades scooped up, or a buckle drawn tight. */
  take(kind: 'arms' | 'armour', at?: [number, number, number]) { const p = this.place(at); if (!p) return; const n = p.node; this.burst(n, { f: 700, f1: 240, q: 1.2, type: 'bandpass', gain: 0.4, time: 0.09 }); if (kind === 'arms') for (let i = 0; i < 6; i++) { const f = 2600 + Math.random() * 1800; this.tone(n, f, f * 0.94, 0.05, 0.05, 'triangle', 0.08 + i * 0.045 + Math.random() * 0.02); this.burst(n, { f: f * 0.6, q: 3, type: 'bandpass', gain: 0.12, time: 0.03, delay: 0.08 + i * 0.045 }); } else { this.tone(n, 640, 600, 0.16, 0.22, 'triangle', 0.1); this.tone(n, 1710, 1650, 0.07, 0.16, 'triangle', 0.1); this.burst(n, { f: 3000, f1: 1500, q: 2, type: 'bandpass', gain: 0.16, time: 0.12, delay: 0.3 }); } }
  /** A blow on a steel plate. */
  plate(at?: [number, number, number]) { const p = this.place(at); if (!p) return; const v = 0.9 + Math.random() * 0.2; this.tone(p.node, 920 * v, 860 * v, 0.2, 0.16, 'triangle'); this.tone(p.node, 2370 * v, 2290 * v, 0.1, 0.1, 'triangle'); this.burst(p.node, { f: 3600 * v, q: 1.5, type: 'bandpass', gain: 0.24, time: 0.03 }); }
  /** Iron on hard ground. */
  knock(at: [number, number, number]) { const p = this.place(at); if (!p) return; const v = 0.9 + Math.random() * 0.2; this.tone(p.node, 1450 * v, 1300 * v, 0.14, 0.05, 'triangle'); this.burst(p.node, { f: 1100 * v, q: 2, type: 'bandpass', gain: 0.22, time: 0.045 }); }
  boom() { const p = this.place(); if (!p) return; this.tone(p.node, 90, 22, 1, 1.3); this.burst(p.node, { f: 2600, f1: 60, gain: 1, time: 1.9 }); }
}
export const sound = new Sound();
