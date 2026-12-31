"""Run inside Blender: blender -b -P m4.py -- <M4.fbx> <scope.fbx> <work dir>
Fits the bought M4 and 10x scope to the game: metres, muzzle towards -Z, the M4's origin at the grip and the scope's under its mounts.
The pack's hands are left out (fighters have their own), but the M4's recorded reload is where character/moves.ts has its keys from."""
import bpy, json, math, sys
from mathutils import Matrix, Vector
M4, SCOPE, WORK = sys.argv[sys.argv.index('--') + 1:]
out = []
TURN = Matrix(((-1, 0, 0), (0, 0, 1), (0, 1, 0))).to_4x4()  # Blender's -Y forward, Z up -> the game's -Z forward, Y up

def write(name, surface, me):
    me.calc_loop_triangles(); uv = me.uv_layers.active.data; pos, nor, uvs = [], [], []; cn = me.corner_normals
    for t in me.loop_triangles:
        for l in t.loops: pos += me.vertices[me.loops[l].vertex_index].co[:]; nor += cn[l].vector[:]; u = uv[l].uv; uvs += [u[0], 1 - u[1]]
    out.append(dict(group=name, surface=surface, pos=[round(v, 5) for v in pos], nor=[round(v, 4) for v in nor], uv=[round(v, 5) for v in uvs]))
    v = [me.vertices[i].co for i in range(len(me.vertices))]; print('PART', name, len(me.loop_triangles), [round(min(c[i] for c in v), 3) for i in range(3)], [round(max(c[i] for c in v), 3) for i in range(3)])
def baked(o, m): # the object's mesh with `m` applied, split normals kept
    c = o.copy(); c.data = o.data.copy(); c.parent = None; c.animation_data_clear(); bpy.context.scene.collection.objects.link(c); c.data.transform(m); c.matrix_world = Matrix(); return c
def join(objs):
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in objs]; bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.join(); return objs[0]
def islands(me):
    p = list(range(len(me.vertices)))
    def f(i):
        while p[i] != i: p[i] = p[p[i]]; i = p[i]
        return i
    at = {} # seams split vertices, so the same place counts as joined
    for v in me.vertices: k = tuple(round(c, 5) for c in v.co); p[f(v.index)] = f(at.setdefault(k, v.index))
    for e in me.edges: p[f(e.vertices[0])] = f(e.vertices[1])
    return [f(i) for i in range(len(p))]
def split(o, inside):
    own = islands(o.data); box = {}
    for v in o.data.vertices: box.setdefault(own[v.index], []).append(v.co)
    take = {k for k, v in box.items() if inside([min(c[i] for c in v) for i in range(3)], [max(c[i] for c in v) for i in range(3)])}
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    for q in o.data.polygons: q.select = own[q.vertices[0]] in take
    for v in o.data.vertices: v.select = own[v.index] in take
    for e in o.data.edges: e.select = own[e.vertices[0]] in take
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.separate(type='SELECTED'); bpy.ops.object.mode_set(mode='OBJECT')
    return next(x for x in bpy.context.selected_objects if x is not o)

bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=M4)
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); idle = bpy.data.actions['Armature|Idle|BaseLayer']; arm.animation_data.action = idle; arm.animation_data.action_slot = idle.slots[0]
bpy.context.scene.frame_set(226); bpy.context.view_layer.update()
fit = TURN @ Matrix.Translation(-Vector((-0.0575, -0.045, 1.385))); P = {n: bpy.data.objects[n] for n in ('Main', 'Bolt', 'BoltCatch', 'Trigger', 'Safety', 'Mag1')}
c = arm.matrix_world @ arm.pose.bones['Mag1_j'].matrix.translation
mag = baked(P['Mag1'], fit @ Matrix.Translation(c) @ Matrix.Scale(4, 4) @ Matrix.Translation(-c) @ P['Mag1'].matrix_world) # the file has it at a quarter of its size
gun = join([baked(o, fit @ o.matrix_world) for n, o in P.items() if n != 'Mag1'])
sight = split(gun, lambda lo, hi: lo[1] > 0.1 and lo[2] > -0.05 and hi[2] < 0.045) # the rear sight comes off for a scope
write('m4', 'm4', gun.data); write('m4sight', 'm4', sight.data); write('m4mag', 'm4', mag.data)
far = join([gun, sight, mag]); d = far.modifiers.new('d', 'DECIMATE'); d.ratio = 0.24; bpy.context.view_layer.objects.active = far; bpy.ops.object.modifier_apply(modifier='d'); write('m4_lod', 'm4', far.data)

bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=SCOPE); o = next(x for x in bpy.data.objects if x.type == 'MESH')
s = baked(o, TURN @ Matrix.Scale(0.75, 4) @ Matrix.Translation(Vector((0, 0.048, 0.006))) @ o.matrix_world); bpy.context.view_layer.objects.active = s; s.select_set(True); bpy.ops.object.shade_smooth_by_angle(angle=math.radians(35)); bpy.ops.object.convert(target='MESH'); write('scope10', 'optic', s.data)
json.dump(out, open(f'{WORK}/m4.json', 'w'))
