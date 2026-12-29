"""Composes and renders the story's theme: python scripts/music/theme.py (needs numpy, scipy, soundfile).

An original piece in 12/8 over the bell pattern heard across southern Nigeria, in D minor. Two layers of the same length, played
together and faded against each other: `calm` (thumb piano, flute, humming voices, light percussion) and `battle` (drums, horns, chant).
Everything wraps round the end, so the loop has no seam wherever a player cuts it.
"""
from pathlib import Path
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve

SR, E, BARS = 44100, 0.215, 24                    # one quaver, in seconds
N = int(round(E * 12 * BARS * SR)); PAD = SR // 4  # the file repeats a little of the loop after its end, for the encoder
OUT = Path(__file__).resolve().parents[2] / 'public/assets/story/music'
rnd = np.random.default_rng(1440)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
T = lambda s: np.arange(int(s * SR)) / SR
filt = lambda x, f, kind='low', o=2: sosfilt(butter(o, f, kind, fs=SR, output='sos'), x)


class Layer:
    def __init__(self): self.a = np.zeros((N, 2)); self.wet = np.zeros((N, 2))
    def put(self, x, pulse, gain=1.0, pan=0.0, wet=0.25, human=0.006):
        at = int((pulse * E + rnd.normal(0, human)) * SR); i = (at + np.arange(len(x))) % N; g = gain * rnd.uniform(0.9, 1.08)
        s = np.stack([x * np.cos((pan + 1) * np.pi / 4), x * np.sin((pan + 1) * np.pi / 4)], 1) * g
        np.add.at(self.a, i, s); np.add.at(self.wet, i, s * wet)
    def finish(self, level):
        t = T(2.6); ir = np.stack([rnd.normal(size=len(t)) for _ in 'lr'], 1) * np.exp(-t * 2.6)[:, None]; ir[:int(0.018 * SR)] = 0
        ir = np.stack([filt(filt(ir[:, c], 4200), 180, 'high') for c in (0, 1)], 1); ir /= np.sqrt((ir ** 2).sum(0))
        w = np.stack([fftconvolve(self.wet[:, c], ir[:, c]) for c in (0, 1)], 1); tail = w[N:]; w = w[:N].copy(); w[:len(tail)] += tail
        x = self.a + w; x = x - x.mean(0); x *= level / np.sqrt((x ** 2).mean()); return np.tanh(x * 1.15) / 1.15


def env(n, a, r):
    e = np.ones(n); a, r = min(int(a * SR), n // 2), min(int(r * SR), n // 2); e[:a] = np.sin(np.linspace(0, np.pi / 2, a)) ** 2; e[n - r:] *= np.cos(np.linspace(0, np.pi / 2, r)) ** 2; return e
def thumb(m, d=1.5):  # a metal tongue on a gourd: near-pure note, two clangy partials, a buzz
    t = T(d); f = hz(m); x = np.sin(2 * np.pi * f * t) * np.exp(-t * 3.6) + 0.22 * np.sin(2 * np.pi * f * 5.43 * t) * np.exp(-t * 15) + 0.16 * np.sin(2 * np.pi * f * 2.01 * t) * np.exp(-t * 6)
    return (x + 0.05 * np.sign(np.sin(2 * np.pi * f * t)) * np.exp(-t * 9)) * np.minimum(1, t / 0.002) * env(len(t), 0.001, 0.2)
def flute(m, d, slide=0):
    t = T(d); vib = 1 + 0.006 * np.sin(2 * np.pi * 5.1 * t) * np.clip((t - 0.25) * 3, 0, 1); f = hz(m) * vib * 2 ** (slide * np.exp(-t * 22) / 12); p = 2 * np.pi * np.cumsum(f) / SR
    breath = filt(rnd.normal(size=len(t)), [hz(m) * 0.9, hz(m) * 2.4], 'band') * 0.35
    return (np.sin(p) + 0.28 * np.sin(2 * p) + 0.1 * np.sin(3 * p) + breath * (0.35 + np.exp(-t * 18))) * env(len(t), 0.05, 0.14)
def voices(m, d, vowel=((430, 1), (820, 0.5), (2500, 0.08)), attack=0.5, n=5):
    t = T(d); x = np.zeros(len(t))
    for _ in range(n):
        f = hz(m) * 2 ** (rnd.normal(0, 0.09) / 12) * (1 + 0.005 * np.sin(2 * np.pi * rnd.uniform(4.4, 5.6) * t + rnd.uniform(0, 6))); p = np.cumsum(f) / SR + rnd.random(); x += 2 * (p % 1) - 1
    y = sum(g * filt(x, [c * 0.82, c * 1.2], 'band') for c, g in vowel) + 0.25 * filt(x, 300); return y / n * 2 * env(len(t), attack, min(0.7, d / 3))
def horn(m, d):
    t = T(d); f = hz(m) * (1 - 0.03 * np.exp(-t * 16)) * (1 + 0.003 * np.sin(2 * np.pi * 5 * t)); p = 2 * np.pi * np.cumsum(f) / SR; bright = np.minimum(1, t / 0.12) * (0.7 + 0.3 * np.exp(-t * 2))
    return np.tanh(1.3 * sum(np.sin(k * p) / k ** (1.2 + 1.2 * (1 - bright)) for k in range(1, 9))) * env(len(t), 0.045, 0.16)
def bass(m, d):
    t = T(d); f = hz(m); return (np.sin(2 * np.pi * f * t) + 0.3 * np.sin(4 * np.pi * f * t) * np.exp(-t * 5)) * np.exp(-t * 1.6) * env(len(t), 0.008, 0.15)
def drum(f, d, bend=0.6, slap=0.3):
    t = T(d); p = 2 * np.pi * np.cumsum(f * (1 + bend * np.exp(-t * 34))) / SR; skin = np.sin(p) * np.exp(-t * 5 / d) + 0.35 * np.sin(1.59 * p) * np.exp(-t * 11 / d)
    return skin + slap * filt(rnd.normal(size=len(t)), min(9000, f * 14)) * np.exp(-t * 70)
def talking(f0, f1, d=0.34): t = T(d); f = f0 + (f1 - f0) * np.clip(t / (d * 0.6), 0, 1); p = 2 * np.pi * np.cumsum(f) / SR; return (np.sin(p) + 0.3 * np.sin(2 * p)) * np.exp(-t * 9) + 0.2 * filt(rnd.normal(size=len(t)), 3000) * np.exp(-t * 90)
def bell(f): t = T(0.4); return sum(g * np.sin(2 * np.pi * f * r * t) * np.exp(-t * k) for r, g, k in ((1, 1, 13), (1.51, 0.6, 17), (2.67, 0.4, 24), (4.1, 0.2, 40)))
def shaker(d=0.09): t = T(d); return filt(rnd.normal(size=len(t)), 5200, 'high') * np.sin(np.pi * np.minimum(1, t / d)) ** 2


D4 = 62
# Two bars to a chord: root, then the notes the thumb piano plays with.
CHORDS = [(38, (62, 65, 69, 74)), (36, (60, 64, 67, 72)), (34, (58, 65, 70, 74)), (36, (60, 67, 72, 76)), (38, (62, 69, 74, 77)), (41, (60, 65, 69, 72)),
          (34, (58, 62, 65, 70)), (33, (57, 64, 69, 72)), (38, (62, 65, 69, 74)), (41, (65, 69, 72, 77)), (36, (60, 64, 67, 72)), (38, (62, 65, 69, 74))]
# The theme: (pulse inside its eight bars, length, note). A call that climbs, an answer that comes home.
CALL = [(0, 5, 69), (5, 1, 72), (6, 6, 74), (12, 3, 72), (15, 3, 69), (18, 6, 67), (24, 5, 69), (29, 1, 67), (30, 4, 65), (34, 2, 67), (36, 11, 62),
        (48, 5, 65), (53, 1, 67), (54, 6, 69), (60, 3, 72), (63, 3, 74), (66, 6, 72), (72, 4, 69), (76, 2, 67), (78, 3, 65), (81, 3, 64), (84, 11, 62)]
HIGH = [(0, 6, 77), (6, 3, 76), (9, 3, 74), (12, 9, 72), (21, 3, 69), (24, 6, 74), (30, 3, 72), (33, 3, 69), (36, 10, 67),
        (48, 5, 65), (53, 1, 67), (54, 6, 69), (60, 4, 72), (64, 2, 69), (66, 6, 67), (72, 4, 65), (76, 2, 64), (78, 14, 62)]
BELL = [1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 0, 1]
AH = ((700, 1), (1150, 0.7), (2700, 0.15))


def calm():
    L = Layer()
    for b in range(BARS):
        root, notes = CHORDS[b // 2]; o = b * 12; part = b // 8
        for k, i in ((0, 0), (2, 2), (3, 1), (5, 3), (6, 0), (8, 2), (9, 3), (11, 1)):  # right hand
            if rnd.random() < (0.94 if part else 0.86): L.put(thumb(notes[i] + (12 if i == 0 and b % 2 else 0)), o + k, 0.21 * (1.2 if k in (0, 6) else 0.85), 0.28, 0.35)
        for k, i in ((1, 0), (4, 1), (7, 0), (10, 2)):  # left hand answers between
            if rnd.random() < 0.8: L.put(thumb(notes[i] - 12), o + k, 0.16, -0.32, 0.3)
        L.put(bass(root, 2.0), o, 0.36, 0, 0.05); L.put(bass(root + 7 if b % 2 else root, 1.2), o + 7, 0.22, 0, 0.05)
        for k in range(12): L.put(shaker(0.06 + 0.05 * (k % 3 == 0)), o + k, 0.05 if k % 3 == 0 else 0.022, 0.5, 0.2)
        if part: [L.put(bell(740), o + k, 0.022, -0.5, 0.5) for k in range(12) if BELL[k]]
        for k, g in ((0, 0.34), (7, 0.17), (9, 0.2)): L.put(drum(68, 0.55, slap=0.12), o + k, g, 0, 0.3)
        for k in (4, 5, 10): L.put(drum(190, 0.2, 0.3, 0.2), o + k, 0.07, -0.2, 0.35)
        if b % 2 == 0:
            for m, p in ((notes[0], -0.4), (notes[1], 0.4), (notes[0] - 12, 0)): L.put(voices(m, E * 25), o - 0.5, 0.17 if part != 0 else 0.11, p, 0.7)
    for start, tune in ((8, CALL), (16, HIGH)):
        for p, d, m in tune:
            L.put(flute(m + 12 if start == 8 else m, d * E * 0.97 + 0.08, -1.2 if d > 4 else 0), start * 12 + p, 0.17, 0.12, 0.6)
            if start == 16: L.put(voices(m - 12, d * E + 0.12, attack=0.09, n=4), start * 12 + p, 0.2, -0.15, 0.6)
    return L.finish(0.105)


def battle():
    L = Layer(); low = [1, 0, 0, 0.35, 0, 0.5, 0.9, 0, 0.3, 0.75, 0, 0.45]; mid = [0, 0.5, 0.6, 0, 0.7, 0.3, 0, 0.6, 0.5, 0, 0.8, 0.5]
    for b in range(BARS):
        root, notes = CHORDS[b // 2]; o = b * 12; fill = b % 8 == 7
        for k in range(12):
            if low[k]: L.put(drum(58, 0.75, 0.9, 0.45), o + k, 0.62 * low[k], 0, 0.22); L.put(drum(88, 0.4, 0.5, 0.5), o + k, 0.24 * low[k], 0.25, 0.25)
            if mid[k] and rnd.random() < 0.93: L.put(drum(172 if k % 2 else 214, 0.22, 0.35, 0.7), o + k, 0.24 * mid[k], -0.35, 0.25)
            if fill and k >= 6: L.put(drum(140 + 16 * k, 0.24, 0.3, 0.8), o + k, 0.14 + 0.035 * (k - 6), 0.3, 0.3); L.put(drum(250, 0.15, 0.2, 0.8), o + k + 0.5, 0.12, -0.2, 0.3)
            if BELL[k]: L.put(bell(820 if k % 6 else 620), o + k, 0.075, 0.45, 0.35)
            L.put(shaker(0.07), o + k, 0.085 if k % 3 == 0 else 0.045, -0.55, 0.15)
        for k, a, z in (((3, 150, 230), (5, 230, 170), (8, 170, 260)) if b % 2 else ((9, 260, 160), (11, 160, 240))): L.put(talking(a, z), o + k, 0.2, 0.55, 0.3)
        L.put(bass(root, 1.1), o, 0.42, 0, 0.04); L.put(bass(root, 0.6), o + 5, 0.24, 0, 0.04); L.put(bass(root + 7, 0.9), o + 9, 0.28, 0, 0.04)
        if b % 4 == 3:  # "heh! heh!"
            for k in (6, 9): [L.put(voices(m, 0.36, AH, 0.02, 6), o + k, 0.42, p, 0.5) for m, p in ((notes[0] - 12, -0.3), (notes[2] - 12, 0.3))]
        if b % 2 == 0: L.put(horn(root + 12, E * 5), o, 0.12, -0.45, 0.5); L.put(horn(root + 19, E * 2.6), o + 6, 0.09, 0.45, 0.5)
    for start, tune in ((8, CALL), (16, HIGH)):
        for p, d, m in tune:
            L.put(horn(m - 12, d * E * 0.95 + 0.06), start * 12 + p, 0.17, 0.1, 0.5)
            if start == 16: L.put(voices(m - 12, d * E + 0.1, AH, 0.05, 6), start * 12 + p, 0.34, -0.2, 0.55)
    return L.finish(0.15)


OUT.mkdir(parents=True, exist_ok=True)
for name, make in (('calm', calm), ('battle', battle)):
    x = make(); assert len(x) == N; x = np.concatenate([x, x[:2 * PAD]])
    sf.write(OUT / f'{name}.mp3', np.clip(x, -0.98, 0.98), SR, format='MP3', bitrate_mode='VARIABLE', compression_level=0.45)
    print(name, f'loop {N / SR:.4f} s', f'peak {np.abs(x).max():.2f}', (OUT / f'{name}.mp3').stat().st_size // 1024, 'KB')
