"""
blender -b -P moves.py -- COMBAT.zip BASIC.unitypackage OUT.json

Reads the acted motions of two packs and writes the parts the game uses, as turns of the arena's sixteen bones (see src/game/character/skeleton.ts).
Every turn is in the body's own space, from the pose where limbs hang straight down and the body faces +Z with its left at +X.

The combat pack is ordinary FBX. The basic pack is Unity clips, which hold no bones at all: only how far each muscle of a "humanoid" is bent, from -1 to 1.
They are put back on the pack's own figure here. Which way each muscle bends was found by fitting: the clips also say where hands and feet should
end up, and with the signs below they come within some 5 cm of it.
"""
import json, math, os, re, sys, tarfile, tempfile, zipfile
import bpy
from mathutils import Matrix, Quaternion, Vector

combat, basic, out = sys.argv[sys.argv.index('--') + 1:]
BONES = ['hips', 'spine', 'chest', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR']
# name: pack, clip, first and last frame at 30 a second, frames a second kept
CLIPS = {
    'fall': ('basic', 'Dying', 41, 92, 30), 'kneel': ('combat', '05_01_022_hurted', 110, 160, 30),
    'cheer': ('basic', 'Yelling', 8, 200, 15), 'pump': ('combat', '05_01_009_Hit_punch_L_01', 50, 102, 30),
    'grieve': ('basic', 'Sad', 0, 83, 15), 'stand': ('basic', 'Idle', 0, 297, 10), 'folded': ('basic', 'Angry', 0, 575, 10), 'chat': ('combat', '05_04_001_idle', 0, 398, 10), 'glad': ('basic', 'Happy', 0, 59, 15),
}
UPRIGHT = Matrix(((1, 0, 0), (0, 0, 1), (0, -1, 0)))  # Blender's axes to the game's
DOWN, X, Y, Z = Vector((0, -1, 0)), Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))
SIDES = (('L', 'Left', 1), ('R', 'Right', -1))
NAMES = {'hips': 'Hips', 'spine': 'Spine', 'mid': 'Spine1', 'chest': 'Spine2', 'neck': 'Neck', 'head': 'Head'}
PARENT = {'spine': 'hips', 'mid': 'spine', 'chest': 'mid', 'neck': 'chest', 'head': 'neck'}
for s, side, _ in SIDES:
    NAMES.update({b + s: side + n for b, n in (('shoulder', 'Shoulder'), ('arm', 'Arm'), ('fore', 'ForeArm'), ('hand', 'Hand'), ('thigh', 'UpLeg'), ('shin', 'Leg'), ('foot', 'Foot'), ('toe', 'ToeBase'))})
    PARENT.update({'shoulder' + s: 'chest', 'arm' + s: 'shoulder' + s, 'fore' + s: 'arm' + s, 'hand' + s: 'fore' + s, 'thigh' + s: 'hips', 'shin' + s: 'thigh' + s, 'foot' + s: 'shin' + s, 'toe' + s: 'foot' + s})

work = tempfile.mkdtemp()
files = {}
with zipfile.ZipFile(combat) as z:
    for n in z.namelist():
        if n.lower().endswith('.fbx'):
            files[os.path.basename(n)[:-4]] = p = os.path.join(work, f'c{len(files)}.fbx')
            open(p, 'wb').write(z.read(n))
with tarfile.open(basic) as t:  # a folder for each asset: its name in one file, itself in another
    held = {m.name.lstrip('./'): m for m in t.getmembers() if m.isfile()}
    for n, m in held.items():
        if n.endswith('/pathname'):
            name, body = os.path.basename(t.extractfile(m).read().decode().splitlines()[0]), held.get(n[:-8] + 'asset')
            if body and name.endswith(('.anim', '.fbx')):
                key = name[:-5] if name.endswith('.anim') else name[:-4]
                files[key] = p = os.path.join(work, f'b{len(files)}{os.path.splitext(name)[1]}')
                open(p, 'wb').write(t.extractfile(body).read())


def figure(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=path)
    return next(o for o in bpy.data.objects if o.type == 'ARMATURE')


def rest(path):
    a = figure(path)
    return {b: a.matrix_world @ a.data.bones[n].matrix_local for b, n in NAMES.items()}


def hang(place):
    """From each limb as the figure is modelled, arms out, to hanging straight down."""
    turn = {b: Quaternion() for b in BONES}
    for s, _, _ in SIDES:
        for b, a, c in (('arm', 'arm', 'fore'), ('fore', 'fore', 'hand'), ('hand', 'fore', 'hand'), ('thigh', 'thigh', 'shin'), ('shin', 'shin', 'foot')):
            turn[b + s] = (place[c + s] - place[a + s]).normalized().rotation_difference(DOWN)
    return turn


# ---- the combat pack
model = rest(files['Male_Lowpoly'])
loose = hang({b: UPRIGHT @ m.translation for b, m in model.items()})


def recorded(name, frames):
    a, res = figure(files[name]), []
    for f in frames:
        bpy.context.scene.frame_set(f + 1)
        turn = {}
        for b in BONES:
            d = (a.matrix_world @ a.pose.bones[NAMES[b]].matrix).to_quaternion() @ model[b].to_quaternion().inverted()
            turn[b] = (UPRIGHT @ d.to_matrix() @ UPRIGHT.transposed()).to_quaternion() @ loose[b].inverted()
        res.append((turn, UPRIGHT @ (a.matrix_world @ a.pose.bones['Hips'].head)))
    return res


# ---- the basic pack
P = {b: UPRIGHT @ m.translation for b, m in rest(files['SM_DemoCharacter']).items()}
straight = hang(P)
MASS = {'hips': 12, 'spine': 2.5, 'mid': 12, 'chest': 12, 'neck': 1, 'head': 4, **{b + s: m for s in 'LR' for b, m in (('thigh', 10), ('shin', 4), ('foot', .8), ('shoulder', .5), ('arm', 2), ('fore', 1.5), ('hand', .5))}}
NEXT = {'hips': 'spine', 'spine': 'mid', 'mid': 'chest', 'chest': 'neck', 'neck': 'head', **{a + s: b + s for s in 'LR' for a, b in (('thigh', 'shin'), ('shin', 'foot'), ('foot', 'toe'), ('shoulder', 'arm'), ('arm', 'fore'), ('fore', 'hand'))}}


def curves(path):
    text, res = open(path, encoding='utf8').read(), {}
    text = text[text.index('m_FloatCurves:'):]
    for block in text[:text.index('\n  m_PPtrCurves')].split('\n  - serializedVersion: 2\n    curve:')[1:]:
        keys = re.findall(r'time: (\S+)\s+value: (\S+)\s+inSlope: (\S+)\s+outSlope: (\S+)', block)
        res[re.search(r'\n    attribute: (.*)', block).group(1)] = [tuple(0 if 'Inf' in v else float(v) for v in k) for k in keys]
    return res


def at(keys, t):
    if t <= keys[0][0]:
        return keys[0][1]
    for a, b in zip(keys, keys[1:]):
        if t <= b[0]:
            d = b[0] - a[0]
            u = (t - a[0]) / d
            return (2 * u**3 - 3 * u * u + 1) * a[1] + (u**3 - 2 * u * u + u) * d * a[3] + (3 * u * u - 2 * u**3) * b[1] + (u**3 - u * u) * d * b[2]
    return keys[-1][1]


def about(axis, deg):
    return Quaternion(axis, math.radians(deg))


def swing(*turns):
    v = sum((a * math.radians(d) for a, d in turns), Vector())
    return Quaternion(v.normalized(), v.length) if v.length > 1e-6 else Quaternion()


def reach(v, low, high):
    return v * (high if v > 0 else low)


def bend(g):
    """Muscles to turns of each joint against its parent. The ranges are Unity's defaults; at nought a humanoid stands with arms and legs half bent."""
    q = {}
    for b, n, k in (('spine', 'Spine', 40), ('mid', 'Chest', 40), ('chest', 'UpperChest', 20)):
        q[b] = swing((X, -g(n + ' Front-Back') * k), (Z, g(n + ' Left-Right') * k)) @ about(Y, -g(n + ' Twist Left-Right') * k)
    for b, n in (('neck', 'Neck'), ('head', 'Head')):
        q[b] = swing((X, -g(n + ' Nod Down-Up') * 40), (Z, -g(n + ' Tilt Left-Right') * 40)) @ about(Y, -g(n + ' Turn Left-Right') * 40)
    for s, n, m in SIDES:
        q['shoulder' + s] = swing((Z, m * reach(g(n + ' Shoulder Down-Up'), 15, 30)), (Y, m * g(n + ' Shoulder Front-Back') * 15))
        q['arm' + s] = swing((Z, m * (reach(g(n + ' Arm Down-Up'), 60, 100) - 40)), (Y, m * (g(n + ' Arm Front-Back') * 100 - 30))) @ about(X, -g(n + ' Arm Twist In-Out') * 90)
        q['fore' + s] = about(Y, m * (g(n + ' Forearm Stretch') * 80 - 80)) @ about(X, g(n + ' Forearm Twist In-Out') * 90)
        q['hand' + s] = swing((Z, m * g(n + ' Hand Down-Up') * 80), (Y, m * g(n + ' Hand In-Out') * 40))
        q['thigh' + s] = swing((X, reach(g(n + ' Upper Leg Front-Back'), 90, 50) - 30), (Z, m * g(n + ' Upper Leg In-Out') * 60)) @ about(Y, m * g(n + ' Upper Leg Twist In-Out') * 60)
        q['shin' + s] = about(X, 80 - g(n + ' Lower Leg Stretch') * 80) @ about(Y, m * g(n + ' Lower Leg Twist In-Out') * 90)
        q['foot' + s] = about(X, -g(n + ' Foot Up-Down') * 50)
    return q


def pose(q):
    turn, place = {'hips': q['hips']}, {'hips': Vector()}
    for b, a in PARENT.items():
        place[b] = place[a] + turn[a] @ (P[b] - P[a])
        turn[b] = turn[a] @ q.get(b, Quaternion())
    return turn, place


def muscled(name, frames):
    c, res = curves(files[name]), []
    for f in frames:
        d = {a: at(k, f / 30) for a, k in c.items()}
        g = lambda n: d.get(n, 0)
        q = bend(g)
        q['hips'] = Quaternion()
        _, place = pose(q)
        # Unity steers the middle of the body, not the hips: the line from hips to shoulders, and the centre of its weight.
        up = (place['armL'] + place['armR'] - place['thighL'] - place['thighR']).normalized()
        left = place['armL'] - place['armR'] + place['thighL'] - place['thighR']
        left = (left - up * left.dot(up)).normalized()
        middle = Matrix((left, up, left.cross(up))).transposed().to_quaternion()
        q['hips'] = Quaternion((g('RootQ.w'), g('RootQ.x'), -g('RootQ.y'), -g('RootQ.z'))) @ middle.inverted()
        turn, place = pose(q)
        centre = sum((m * (place[b] + place[NEXT.get(b, b)]) / 2 for b, m in MASS.items()), Vector()) / sum(MASS.values())
        res.append(({b: turn[b] @ straight[b].inverted() for b in BONES}, Vector((-g('RootT.x'), g('RootT.y'), g('RootT.z'))) * P['hips'].y - centre))
    return res


res = {}
for name, (pack, clip, first, last, fps) in CLIPS.items():
    taken = (recorded if pack == 'combat' else muscled)(clip, range(first, last + 1, 30 // fps))
    # Every motion begins on the spot, facing ahead.
    ahead = taken[0][0]['hips'] @ Z
    face, start = Quaternion(Y, -math.atan2(ahead.x, ahead.z)), taken[0][1]
    rows, before = [], {}
    for turn, hips in taken:
        row = []
        for b in BONES:
            q = face @ turn[b]
            if b in before and q.dot(before[b]) < 0:
                q.negate()
            before[b] = q
            row += [q.x, q.y, q.z, q.w]
        way = face @ (hips - start)
        rows.append(row + [way.x, way.z])
    res[name] = {'fps': fps, 'frames': rows}
    print('MOVE', name, len(rows))
json.dump(res, open(out, 'w'))
