"""Run inside Blender: blender -b -P guns.py -- <rifle.gltf> <work dir> [preview.png]
Turns Poly Haven's bolt-action rifle (CC0) into the Longrifle, its scope, and the short automatic Repeater."""
import bpy, bmesh, json, math, sys

SRC, WORK, *PREVIEW = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
PRE = 'bolt_action_rifle_7_62'
SURF = {PRE: 'rifle', PRE + '_accesories': 'kit', PRE + '_accesories_glass': 'glass'}
GRIP = -0.335  # where the right hand closes behind the trigger; the source barrel runs along +X

def part(names, name):
    obs = []
    for n in names:
        o = bpy.data.objects[PRE + n].copy(); o.data = o.data.copy(); bpy.context.scene.collection.objects.link(o); o.data.transform(o.matrix_world); o.parent = None; o.matrix_world.identity(); obs.append(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    if len(obs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.name = name; return o

def repeater():
    o = part(['', '_bolt_a', '_bolt_b', '_trigger', '_wrap'], 'repeater')
    bm = bmesh.new(); bm.from_mesh(o.data); seen = set(); mag = set()
    # The magazine is its own set of loose shells under the receiver.
    for v in bm.verts:
        if v in seen: continue
        stack, shell = [v], []; seen.add(v)
        while stack:
            a = stack.pop(); shell.append(a)
            for e in a.link_edges:
                b = e.other_vert(a)
                if b not in seen: seen.add(b); stack.append(b)
        xs, zs = [a.co.x for a in shell], [a.co.z for a in shell]
        if min(xs) > -0.262 and max(xs) < -0.14 and min(zs) < -0.02 and max(zs) < 0.03: mag.update(shell)
    assert len(mag) > 40, f'magazine not found ({len(mag)} verts)'
    faces = [f for f in bm.faces if all(v in mag for v in f.verts)]
    for z in (-0.012, -0.024, -0.034):  # extra rings so the long magazine can curve
        geom = faces + list({e for f in faces for e in f.edges}) + list({v for f in faces for v in f.verts})
        cut = bmesh.ops.bisect_plane(bm, geom=geom, dist=1e-6, plane_co=(0, 0, z), plane_no=(0, 0, 1))
        faces = [g for g in cut['geom'] if isinstance(g, bmesh.types.BMFace)]
    curved = {v for f in faces for v in f.verts}
    for v in bm.verts:
        x, z = v.co.x, v.co.z
        if v in curved:
            if z < 0: z *= 3.1; v.co.z = z; v.co.x = x + 1.9 * z * z
        elif x > 0.09: v.co.x = 0.09 + (min(x, 0.485) - 0.09) * 0.42 + max(0, x - 0.485)
    bm.verts.index_update(); index = {v.index for v in curved}; only = bm.copy()
    whole = o.copy(); whole.data = o.data.copy(); whole.name = 'repeater_whole'; bpy.context.scene.collection.objects.link(whole); bm.to_mesh(whole.data)
    m = o.copy(); m.data = o.data.copy(); m.name = 'magazine'; bpy.context.scene.collection.objects.link(m)
    only.verts.ensure_lookup_table(); bmesh.ops.delete(only, geom=[v for v in only.verts if v.index not in index], context='VERTS'); only.to_mesh(m.data); only.free()
    bmesh.ops.delete(bm, geom=list(curved), context='VERTS'); bm.to_mesh(o.data); bm.free(); return o, m, whole

def lod(o, ratio):
    c = o.copy(); c.data = o.data.copy(); c.name = o.name + '_lod'; bpy.context.scene.collection.objects.link(c)
    m = c.modifiers.new('d', 'DECIMATE'); m.ratio = ratio; m.use_collapse_triangulate = True
    bpy.ops.object.select_all(action='DESELECT'); c.select_set(True); bpy.context.view_layer.objects.active = c; bpy.ops.object.modifier_apply(modifier='d'); return c

long = part(['', '_bolt_a', '_bolt_b', '_trigger'], 'longrifle'); (rep, mag, whole) = repeater()
far = lod(whole, 0.22); far.name = 'repeater_lod'
obs = [long, rep, mag, part(['_scope'], 'scope'), lod(long, 0.22), far]
out = []
for o in obs:
    m = o.modifiers.new('t', 'TRIANGULATE'); bpy.context.view_layer.objects.active = o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.object.modifier_apply(modifier='t')
    me = o.data; uv = me.uv_layers[0].data; by = {}
    for p in me.polygons:
        s = SURF[me.materials[p.material_index].name.split('.')[0]]
        r = by.setdefault(s, {'group': o.name, 'surface': s, 'pos': [], 'nor': [], 'uv': []})
        for li in p.loop_indices:
            c, n = me.vertices[me.loops[li].vertex_index].co, me.corner_normals[li].vector
            r['pos'] += [round(c.y, 5), round(c.z, 5), round(GRIP - c.x, 5)]; r['nor'] += [round(n.y, 4), round(n.z, 4), round(-n.x, 4)]
            r['uv'] += [round(uv[li].uv[0], 5), round(1 - uv[li].uv[1], 5)]
    out += by.values()
    for s, r in by.items(): z = r['pos'][2::3]; y = r['pos'][1::3]; print('PART', o.name, s, len(r['pos']) // 9, 'z', min(z), max(z), 'y', min(y), max(y))
json.dump(out, open(f'{WORK}/guns.json', 'w'))
if PREVIEW:
    sc = bpy.context.scene
    for o in sc.objects: o.hide_render = o.name not in ('longrifle', 'repeater', 'magazine', 'scope')
    mag.location.z = rep.location.z = -0.32
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = 1.3; co = bpy.data.objects.new('c', c); co.location = (-0.02, -2, -0.15); co.rotation_euler = (math.pi / 2, 0, 0); sc.collection.objects.link(co); sc.camera = co
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.6, .6, .65, 1)
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 8; sc.cycles.use_denoising = True; sc.render.resolution_x, sc.render.resolution_y = 1300, 640; sc.render.filepath = PREVIEW[0]; bpy.ops.render.render(write_still=True)
