"""Run inside Blender: blender -b -P champion.py -- <Glad.fbx> <work dir>
Fits the gladiator to the arena: turned to face front, the story warrior's height, the fists closed, about 18,000 triangles, moved by the arena's sixteen bones."""
import bpy, json, math, sys
from mathutils import Matrix, Vector
SRC, WORK = sys.argv[sys.argv.index('--') + 1:]
# Where each part's picture sits in the shared 2048 one (x, y, size), and how many triangles it keeps. champion.mjs lays the pictures out from this.
PARTS = {'Body': ('Body', 0, 0, 1024, 2600), 'cArmor': ('cArmor', 1024, 0, 1024, 4200), 'Head': ('Head', 0, 1024, 512, 2400), 'Arm': ('Arm', 512, 1024, 512, 2800), 'Leg': ('Leg', 1024, 1024, 512, 1700), 'bArmor': ('bArmor', 1536, 1024, 512, 2600),
         'Sh': ('Sh', 0, 1536, 512, 2200), 'cFabric': ('cFabric', 512, 1536, 512, 440), 'Head.001': ('Mask', 1024, 1536, 512, 1000), 'Eyes': ('Eyes', 1536, 1536, 256, 300)}
BONES = ['hips', 'spine', 'chest', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR']
AT = dict(hips='Hip', spine='Waist', chest='Spine02', head='Head', **{b + s: f'{s}_{n}' for s in 'LR' for b, n in dict(arm='Upperarm', fore='Forearm', hand='Hand', thigh='Thigh', shin='Calf', foot='Foot').items()})
def follow(name, part):
    n = name.replace('CC_Base_', '')
    if n[:2] in ('L_', 'R_'):
        s, k = n[0], n[2:]
        for head, b in (('Clavicle', 'chest'), ('Upperarm', 'arm'), ('Forearm', 'fore'), ('Elbow', 'fore'), ('Thigh', 'thigh'), ('Calf', 'shin'), ('Knee', 'shin'), ('Foot', 'foot'), ('Toe', 'foot'), ('PinkyToe', 'foot'), ('RingToe', 'foot'), ('MidToe', 'foot'), ('IndexToe', 'foot'), ('BigToe', 'foot'), ('Rib', 'chest'), ('Breast', 'chest'), ('Eye', 'head')):
            if k.startswith(head): return b if b in ('chest', 'head') else b + s
        return 'hand' + s
    if n.startswith('Neck'): return 'chest' if part == 'cArmor' else 'head' # the collar stays on the shoulders
    return {'BoneRoot': 'hips', 'Hip': 'hips', 'Pelvis': 'hips', 'Waist': 'spine', 'Spine01': 'spine', 'Spine02': 'chest'}.get(n, 'head')

# The two cloths at his belt, front and back, are hinged so that they hang: where each hinge is in height, from the belt to the hem. They follow the sixteen bones, front first.
HINGES = [0.98, 0.79, 0.63, 0.47]
def hang(p):
    first, y, soft = len(BONES) + (0 if p.z > 0 else 3), p.y, 0.035
    if y > HINGES[0] + soft: return [BONES.index('hips'), 0, 0, 0], [1, 0, 0, 0]
    k = 2 if y <= HINGES[2] else 1 if y <= HINGES[1] else 0; at, up = HINGES[k], first + k - 1 if k else BONES.index('hips')
    if k < 2 and y < HINGES[k + 1] + soft: at, up, k = HINGES[k + 1], first + k, k + 1
    t = max(0, min(1, (at + soft - y) / (2 * soft))); return [first + k, up, 0, 0], [round(t, 4), round(1 - t, 4), 0, 0]

bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=SRC); bpy.context.scene.frame_set(1); bpy.context.view_layer.update()
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); bones = arm.pose.bones; finger = lambda n: any(k in n for k in ('Mid', 'Index', 'Ring', 'Pinky', 'Thumb')) and 'Toe' not in n
curl = {b.name: b.matrix_basis.copy() for b in bones if finger(b.name)}; arm.animation_data_clear()
for b in bones: b.matrix_basis = curl.get(b.name, Matrix())
bpy.context.view_layer.update(); W = arm.matrix_world; head = lambda n: W @ bones['CC_Base_' + n].head
across = head('L_Thigh') - head('R_Thigh'); K = 1.7 / head('R_Eye').z # its eyes level with the story warrior's: the rules judge a hit on the head by height
BROAD = 1.13 # as heavy as the men beside him
FIT = Matrix(((1, 0, 0), (0, 0, 1), (0, -1, 0))).to_4x4() @ Matrix.Diagonal((K * BROAD, K * BROAD, K, 1)) @ Matrix.Rotation(-math.atan2(across.y, across.x), 4, 'Z') # Blender's -Y front, Z up -> the game's +Z front, Y up
place = lambda n: [round(v, 4) for v in FIT @ head(n)]
fist = lambda s: [round(v, 4) for v in FIT @ (sum((W @ p for n in ('Mid', 'Ring') for p in (bones[f'CC_Base_{s}_{n}1'].head, bones[f'CC_Base_{s}_{n}2'].head, bones[f'CC_Base_{s}_{n}3'].head, bones[f'CC_Base_{s}_{n}3'].tail)), Vector()) / 8)]
frame = dict(joints={b: place(AT[b]) for b in BONES}, hold=dict(handL=fist('L'), handR=fist('R')), eye=place('R_Eye'), drape=[[[0, y, z] for y in HINGES] for z in (0.14, -0.14)]); print('FRAME', json.dumps(frame))
r = dict(pos=[], nor=[], uv=[], joints=[], weights=[])
for name, (pic, px, py, size, keep) in PARTS.items():
    o = bpy.data.objects[name]; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    if o.data.shape_keys: o.shape_key_clear()
    for mod in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=mod.name)
    o.data.calc_loop_triangles(); n = len(o.data.loop_triangles)
    if n > keep * 1.05:
        full = o.copy(); full.data = o.data.copy(); bpy.context.scene.collection.objects.link(full)
        d = o.modifiers.new('d', 'DECIMATE'); d.ratio = keep / n; bpy.ops.object.modifier_apply(modifier='d')
        t = o.modifiers.new('t', 'DATA_TRANSFER'); t.object = full; t.use_loop_data = True; t.data_types_loops = {'CUSTOM_NORMAL'}; t.loop_mapping = 'POLYINTERP_NEAREST'; bpy.ops.object.modifier_apply(modifier='t'); bpy.data.objects.remove(full)
    me = o.data; M = FIT @ o.matrix_world; N = M.to_3x3().inverted().transposed(); me.calc_loop_triangles(); uv, cn = me.uv_layers[0].data, me.corner_normals; to = {g.index: BONES.index(follow(g.name, name)) for g in o.vertex_groups}; skin = []
    for v in me.vertices:
        if name == 'cFabric': skin.append(hang(M @ v.co)); continue
        w = {}
        for g in v.groups: w[to[g.group]] = w.get(to[g.group], 0) + g.weight
        top = sorted(w.items(), key=lambda a: -a[1])[:4] or [(0, 1)]; top += [(0, 0)] * (4 - len(top)); s = sum(a[1] for a in top) or 1; skin.append(([a[0] for a in top], [round(a[1] / s, 4) for a in top]))
    for t in me.loop_triangles:
        for l in t.loops:
            i = me.loops[l].vertex_index; u = uv[l].uv; r['pos'] += [round(c, 5) for c in M @ me.vertices[i].co]; r['nor'] += [round(c, 4) for c in (N @ cn[l].vector).normalized()]
            r['uv'] += [round((px + u[0] * size) / 2048, 6), round((py + (1 - u[1]) * size) / 2048, 6)]; r['joints'] += skin[i][0]; r['weights'] += skin[i][1]
    print('PART', name, n, '->', len(me.loop_triangles))
print('SIZE', *[f'{a} {min(r["pos"][i::3]):.3f} {max(r["pos"][i::3]):.3f}' for i, a in enumerate('xyz')])
json.dump(dict(mesh=r, frame=frame, pictures=[[p, x, y, s] for p, x, y, s, _ in PARTS.values()]), open(f'{WORK}/champion.json', 'w'))
