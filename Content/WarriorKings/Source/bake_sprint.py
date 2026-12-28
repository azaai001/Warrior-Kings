"""Adds the run and sprint clips to Runtime/Warrior.anim. Needs only Python 3 with numpy (Blender's own Python has it).

    python bake_sprint.py path/to/AnimationLibrary_Godot_Standard.gltf [Warrior.anim]

The library is Quaternius' Universal Animation Library, standard edition, CC0 1.0:
https://github.com/J-Ponzo/gltf-universal-animation-library (glTF/). Clips already in Warrior.anim stay byte for byte the
same, except that a clip made by this script (Run and Sprint, plain and for the rifle and bow) replaces its earlier version.

How it works: the first bake gave every body bone a fixed rotation offset from the library's rig. The offsets are read
back from the warrior's Run clip and its source, Jog_Fwd_Loop, and then applied to Sprint_Loop.
"""
import base64, json, os, struct, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
FPS = 48  # the legs move too fast for 24
UPRIGHT = {'Sprint': 13.0, 'Run': 0.0}  # degrees taken out of the library's forward lean
# The library covers about 2.5 m per step, so at our speeds the legs would turn over slowly and look like slow motion.
# Shorter strides need quicker legs for the same ground speed. Ground speeds in WarriorKingsAnimComponent.cpp depend on this.
STRIDE = {'Sprint': .84, 'Run': .78}
SPINE = ['DEF-spine.001', 'DEF-spine.002', 'DEF-spine.003']
LEGS = {s: [None, 'DEF-thigh.' + s, 'DEF-shin.' + s, 'DEF-foot.' + s] for s in 'LR'}
ARMS = {s: ['DEF-shoulder.' + s, 'DEF-upper_arm.' + s, 'DEF-forearm.' + s, 'DEF-hand.' + s] for s in 'LR'}


# --- rotations: 3x3 matrices, and x y z w quaternions for blending
def rot(q):
    x, y, z, w = np.asarray(q, float) / np.linalg.norm(q)
    return np.array([[1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)], [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)], [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)]])

def quat(m):
    k = np.array([[m[0,0]-m[1,1]-m[2,2], 0, 0, 0], [m[0,1]+m[1,0], m[1,1]-m[0,0]-m[2,2], 0, 0],
                  [m[0,2]+m[2,0], m[1,2]+m[2,1], m[2,2]-m[0,0]-m[1,1], 0], [m[2,1]-m[1,2], m[0,2]-m[2,0], m[1,0]-m[0,1], m[0,0]+m[1,1]+m[2,2]]]) / 3
    return np.linalg.eigh(k)[1][:, -1]

def slerp(a, b, t):
    d = a @ b
    if d < 0: b, d = -b, -d
    if d > .9995: q = a + (b - a) * t; return q / np.linalg.norm(q)
    th = np.arccos(d); return (np.sin((1-t)*th)*a + np.sin(t*th)*b) / np.sin(th)

def mix(a, b, t): return rot(slerp(quat(a), quat(b), t))

def mean(ms):
    q = np.array([quat(m) for m in ms]); return rot(np.linalg.eigh(q.T @ q)[1][:, -1])

def turn(axis, degrees):
    a = np.radians(degrees) / 2; return rot(np.r_[np.sin(a) * np.asarray(axis, float), np.cos(a)])

def swing(a, b):
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b); return rot(np.r_[np.cross(a, b), 1 + a @ b])

def pure(m): return m[:3, :3] / np.linalg.norm(m[:3, :3], axis=0)

def trs(t, r, s=(1, 1, 1)):
    m = np.eye(4); m[:3, :3] = r * np.asarray(s, float); m[:3, 3] = t; return m


class Gltf:
    TYPES = {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
    SIZE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}

    def __init__(self, path):
        data = open(path, 'rb').read()
        if data[:4] == b'glTF':
            n = struct.unpack_from('<I', data, 12)[0]; self.j = json.loads(data[20:20+n]); self.buffers = [data[28+n:]]
        else:
            self.j = json.loads(data); self.buffers = [self.load(path, b['uri']) for b in self.j['buffers']]
        nodes = self.j['nodes']; self.names = [n.get('name') for n in nodes]; self.index = {n: i for i, n in enumerate(self.names)}
        self.parent = {c: i for i, n in enumerate(nodes) for c in n.get('children', [])}
        self.rest = [[np.array(n.get(k, d), float) for k, d in (('translation', [0, 0, 0]), ('rotation', [0, 0, 0, 1]), ('scale', [1, 1, 1]))] for n in nodes]
        skin = self.j['skins'][0]; inv = self.read(skin['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1).astype(float)
        self.inverse_bind = {self.names[j]: inv[i] for i, j in enumerate(skin['joints'])}
        self.clips = {}
        for a in self.j['animations']:
            self.clips[a['name']] = []
            for c in a['channels']:
                s = a['samplers'][c['sampler']]; assert s.get('interpolation', 'LINEAR') != 'CUBICSPLINE'
                self.clips[a['name']].append((c['target']['node'], ('translation', 'rotation', 'scale').index(c['target']['path']), self.read(s['input'])[:, 0].astype(float), self.read(s['output']).astype(float), s.get('interpolation') == 'STEP'))

    @staticmethod
    def load(path, uri):
        return base64.b64decode(uri.split(',', 1)[1]) if uri.startswith('data:') else open(os.path.join(os.path.dirname(path), os.path.basename(uri)), 'rb').read()

    def read(self, i):
        a = self.j['accessors'][i]; v = self.j['bufferViews'][a['bufferView']]; t = np.dtype(self.TYPES[a['componentType']]); n = self.SIZE[a['type']]
        start = v.get('byteOffset', 0) + a.get('byteOffset', 0); step = v.get('byteStride', t.itemsize * n)
        return np.array([np.frombuffer(self.buffers[v['buffer']], t, n, start + k * step) for k in range(a['count'])])

    def length(self, clip): return max(c[2][-1] for c in self.clips[clip])

    def local(self, clip, time):
        pose = [list(r) for r in self.rest]
        for node, kind, times, values, step in self.clips.get(clip, []):
            a = min(max(np.searchsorted(times, time + 1e-7) - 1, 0), len(times) - 1); b = min(a + 1, len(times) - 1)
            t = 0 if a == b or step else np.clip((time - times[a]) / (times[b] - times[a]), 0, 1)
            pose[node][kind] = slerp(values[a], values[b], t) if kind == 1 else values[a] * (1 - t) + values[b] * t
        return {self.names[i]: p for i, p in enumerate(pose)}

    def world(self, local):
        done = {}
        def get(i):
            if i not in done:
                t, q, s = local[self.names[i]]; m = trs(t, rot(q), s); done[i] = get(self.parent[i]) @ m if i in self.parent else m
            return done[i]
        return {n: get(i) for i, n in enumerate(self.names)}

    def pose(self, clip, time): return self.world(self.local(clip, time))


class Runtime:
    """Warrior.anim, split so untouched clips are written back unchanged."""
    def __init__(self, path):
        d = open(path, 'rb').read(); at = 8; assert d[:7] == b'WKANIM1'
        def take(f):
            nonlocal at
            r = struct.unpack_from('<' + f, d, at); at += struct.calcsize('<' + f); return r if len(r) > 1 else r[0]
        def text():
            nonlocal at
            n = take('H'); at += n; return d[at-n:at].decode()
        self.bones = []
        for _ in range(take('I')): take('i'); self.bones.append(text())
        for _ in range(take('I')): v, n = take('II'); at += v * 52 + n * 4
        self.head = d[:at]; self.clips = {}
        for _ in range(take('I')):
            start = at; take('f'); frames = take('I'); take('B'); name = text(); at += frames * (len(self.bones) * 64 + 36); self.clips[name] = d[start:at]
        assert at == len(d)

    def put(self, name, fps, matrices, points):
        self.clips[name] = struct.pack('<fIBH', fps, len(matrices), 1, len(name)) + name.encode() + b''.join(m.astype('<f4').tobytes() + p.astype('<f4').tobytes() for m, p in zip(matrices, points))

    def save(self, path): open(path, 'wb').write(self.head + struct.pack('<I', len(self.clips)) + b''.join(self.clips.values()))


# glTF (Y up, metres) to Unreal (X forward, Z up, centimetres)
TO_UE = np.array([[0, 0, 100, 0], [-100, 0, 0, 0], [0, 100, 0, 0], [0, 0, 0, 1.0]]); FROM_UE = np.linalg.inv(TO_UE)


class Baker:
    def __init__(self, warrior, library, bones):
        self.w, self.u, self.bones = warrior, library, bones
        self.body = [n for n in bones if n in library.index and n != 'root']
        n = 24; run = library.length('Jog_Fwd_Loop')
        pairs = [(library.pose('Jog_Fwd_Loop', t), warrior.pose('Run', t)) for t in np.arange(n) / n * run]
        self.offset = {b: mean([pure(u[b]).T @ pure(w[b]) for u, w in pairs]) for b in self.body}
        a, b = (np.array([p[k]['DEF-hips'][:3, 3] for p in pairs]) for k in (0, 1))
        self.hips = [np.polyfit(a[:, i], b[:, i], 1) if np.ptp(a[:, i]) > .005 else np.array([1, (b - a)[:, i].mean()]) for i in range(3)]
        self.rest = warrior.local(None, 0); self.grip = warrior.local('Run', 0)
        self.order = []
        def add(i):
            if i in warrior.parent and warrior.names[warrior.parent[i]] not in self.order: add(warrior.parent[i])
            if warrior.names[i] not in self.order: self.order.append(warrior.names[i])
        for b in bones: add(warrior.index[b])

    def place(self, rotations, hips, extra):
        """Body bones take world rotations; anything else follows its parent with a local transform."""
        out = {}
        for n in self.order:
            i = self.w.index[n]; parent = out[self.w.names[self.w.parent[i]]] if i in self.w.parent else np.eye(4)
            if n in rotations: out[n] = trs(hips if n == 'DEF-hips' else (parent @ np.r_[self.rest[n][0], 1])[:3], rotations[n])
            else: t, q, s = extra.get(n, self.rest[n]); out[n] = parent @ trs(t, rot(q), s)
        return out

    def travel(self, gait, phase):
        """World rotations and hip position for the bare run or sprint."""
        clip = {'Run': 'Jog_Fwd_Loop', 'Sprint': 'Sprint_Loop'}[gait]; u = self.u.pose(clip, phase * self.u.length(clip))
        r = {b: pure(u[b]) @ self.offset[b] for b in self.body}; h = u['DEF-hips'][:3, 3]
        for b in self.body:  # straighten the back from the waist up; the head already looks ahead, so it turns less
            part = 0 if b == 'DEF-hips' or any(k in b for k in ('thigh', 'shin', 'foot', 'toe')) else {'DEF-spine.001': .35, 'DEF-spine.002': .7, 'DEF-neck': .8, 'DEF-head': .5}.get(b, 1)
            r[b] = turn([1, 0, 0], -UPRIGHT[gait] * part) @ r[b]
        h = np.array([np.polyval(self.hips[i], h[i]) for i in range(3)]); base = self.place(r, h, self.grip)
        for s in 'LR':
            foot = base[LEGS[s][3]].copy(); hip = base[LEGS[s][1]][2, 3]; foot[2, 3] = hip + (foot[2, 3] - hip) * STRIDE[gait]
            self.reach(base, r, LEGS[s], base, foot)
        return r, h

    def reach(self, out, r, limb, base, hand):
        """Two-bone solve for an arm or leg: puts its end at `hand`, bending the joint the way it does in `base`."""
        _, up, fo, ha = limb; s = out[up][:3, 3]; e0, h0 = base[fo][:3, 3] - base[up][:3, 3], base[ha][:3, 3] - base[up][:3, 3]
        a, b = np.linalg.norm(e0), np.linalg.norm(h0 - e0); d = hand[:3, 3] - s; l = min(np.linalg.norm(d), (a + b) * .999); n = d / np.linalg.norm(d)
        follow = swing(h0, d); side_dir = follow @ e0; side_dir -= n * (n @ side_dir); side_dir /= np.linalg.norm(side_dir)
        c = (a*a + l*l - b*b) / (2*a*l); elbow = n * a * c + side_dir * a * np.sqrt(max(0, 1 - c*c))
        r[up] = swing(follow @ e0, elbow) @ follow @ pure(base[up]); r[fo] = swing(follow @ (h0 - e0), n * l - elbow) @ follow @ pure(base[fo]); r[ha] = pure(hand)

    def clip(self, gait, weapon):
        length = self.u.length({'Run': 'Jog_Fwd_Loop', 'Sprint': 'Sprint_Loop'}[gait]); n = round(length * FPS); phases = np.arange(n) / n
        steps = [self.travel(gait, p) for p in phases]; poses = []
        if weapon:
            idle = self.w.local(weapon + '_Idle', 0); still = self.w.world(idle); chest0 = still['DEF-spine.003']
            middle = {b: mean([r[b] for r, _ in steps]) for b in SPINE}
        for p, (r, hips) in zip(phases, steps):
            extra = self.grip
            if weapon:
                extra = idle; free = {b: pure(out) for b, out in r.items()}
                for b in SPINE: r[b] = mix(middle[b], r[b], .55)  # a loaded chest twists less
                chest = trs((0, 0, 0), r['DEF-spine.003']); lift = chest @ np.linalg.inv(trs((0, 0, 0), pure(chest0)))
                for s in 'LR':
                    for b in ARMS[s]: r[b] = lift[:3, :3] @ pure(still[b])
                if weapon == 'Bow':  # the empty hand keeps pumping, on the calmer chest
                    back = r['DEF-spine.003'] @ free['DEF-spine.003'].T
                    for b in ARMS['R']: r[b] = back @ free[b]
                out = self.place(r, hips, extra)
                # The weapon rides on the chest and gives a little with each step. Hands stay fixed on it.
                key = 'rifle.R' if weapon == 'Rifle' else 'weapon.L'; to_chest = out['DEF-spine.003'] @ np.linalg.inv(chest0); base = {b: to_chest @ still[b] for b in still}
                big = 1.0 if gait == 'Sprint' else .65; w = 2 * np.pi * p; pivot = base[key][:3, 3]
                clear = [0, .04, -.03] if weapon == 'Rifle' else [0, 0, 0]  # keeps the butt off the rising thigh
                give = trs(pivot + clear + [0, big * .018 * np.sin(2 * w), 0], turn([1, 0, 0], big * 3.5 * np.sin(2 * w + .6)) @ turn([0, 0, 1], big * 4 * np.sin(w)) @ turn([0, 1, 0], big * 4 * np.sin(w))) @ trs(-pivot, np.eye(3))
                for s in ('LR' if weapon == 'Rifle' else 'L'): self.reach(out, r, ARMS[s], base, give @ base[ARMS[s][3]])
                out = self.place(r, hips, extra)
                if weapon == 'Rifle': out['rifle.R'] = give @ base['rifle.R']
            else:
                out = self.place(r, hips, extra)
            poses.append(out)
        poses.append(poses[0])  # like the other loops, the last frame repeats the first
        return poses

    def matrices(self, pose): return np.array([TO_UE @ pose[b] @ self.w.inverse_bind[b] @ FROM_UE for b in self.bones])


def main(library, target):
    runtime = Runtime(target); warrior = Gltf(os.path.join(HERE, 'warrior_rigged_weapons.glb')); baker = Baker(warrior, Gltf(library), runtime.bones)
    # The muzzle and arrow points are fixed on their bones; read where from an existing clip.
    def points_of(name):
        raw = runtime.clips[name]; at = 11 + len(name); m = np.frombuffer(raw, '<f4', len(runtime.bones) * 16, at).reshape(-1, 4, 4).astype(float); return m, np.frombuffer(raw, '<f4', 9, at + len(m) * 64).reshape(3, 3).astype(float)
    holders = ['DEF-head', 'rifle.R', 'bow_arrow']; ref = {k: points_of(k) for k in ('Rifle_Idle', 'Bow_Idle')}
    bind = []
    for i, b in enumerate(holders):
        fits = [(np.linalg.inv(m[runtime.bones.index(b)]) @ np.r_[p[i], 1])[:3] for m, p in ref.values()]; assert np.ptp(fits, axis=0).max() < .05, (b, fits); bind.append(np.r_[fits[0], 1])
    for name, gait, weapon in (('Run', 'Run', None), ('Sprint', 'Sprint', None), ('Rifle_Run', 'Run', 'Rifle'), ('Rifle_Sprint', 'Sprint', 'Rifle'), ('Bow_Run', 'Run', 'Bow'), ('Bow_Sprint', 'Sprint', 'Bow')):
        m = [baker.matrices(p) for p in baker.clip(gait, weapon)]
        runtime.put(name, FPS, m, [np.array([(f[runtime.bones.index(b)] @ v)[:3] for b, v in zip(holders, bind)]) for f in m]); print(name, len(m), 'frames')
    runtime.save(target)

if __name__ == '__main__': main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, '..', 'Runtime', 'Warrior.anim'))
