"""Run inside Blender: blender -b -P armoury.py -- <pack.fbx> <out.json>
Fits the bought low-poly guns (Fab, "LOW POLY GUNS" by SNDK STUDIOS BR) to the game: the AK-47 and the pump shotgun, with
rounded edges, real sizes, the grip at the origin and the muzzle towards -Z. The magazine and the pump come out as parts."""
import bpy, bmesh, json, math, sys
from mathutils import Matrix

SRC, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=SRC)
METAL, WOOD = 'metal', 'wood'
# name in the pack: scale to metres, grip (x, y, z), lean about the upright axis, loose parts by their reach along the gun, surfaces and colours
GUNS = {
    'AssaultRIfle_01_Cube.002': dict(name='ak', scale=0.062, grip=(-3.9, 19.85, -1.0), lean=0.043, part=('akmag', lambda lo, hi, wood: wood and lo > -2.3),
        looks={'Black': (METAL, (0.15, 0.156, 0.17)), 'Gray': (METAL, (0.42, 0.42, 0.4)), 'Brown': (WOOD, (0.17, 0.066, 0.026))}),
    'Shotgun_2': dict(name='shotgun', scale=0.072, grip=(-0.1, 0.0, 0.05), lean=0.0, part=('pump', lambda lo, hi, wood: 3.2 < lo < 5.6 and hi < 6.2 and wood),
        looks={'Metal': (METAL, (0.27, 0.275, 0.29)), 'Black': (METAL, (0.11, 0.113, 0.12)), 'DarkMetal': (METAL, (0.16, 0.165, 0.18)), 'Wood': (WOOD, (0.2, 0.095, 0.045)), 'DarkWood': (WOOD, (0.13, 0.058, 0.028))}),
}
out = []

def pieces(bm):
    left = set(bm.faces)
    while left:
        stack, got = [left.pop()], []
        while stack:
            f = stack.pop(); got.append(f)
            for e in f.edges:
                for g in e.link_faces:
                    if g in left: left.remove(g); stack.append(g)
        yield got

def export(ob, name, looks):
    me = ob.data; by = {}
    for p in me.polygons:
        surface, colour = looks[me.materials[p.material_index].name.split('.')[0].split('_')[0]]
        r = by.setdefault(surface, dict(group=name, surface=surface, pos=[], nor=[], uv=[], color=[]))
        n = p.normal; flat = abs(n.y) > max(abs(n.z), abs(n.x))
        for li in p.loop_indices:
            c, k = me.vertices[me.loops[li].vertex_index].co, me.corner_normals[li].vector
            r['pos'] += [round(-c.y, 5), round(c.z, 5), round(-c.x, 5)]; r['nor'] += [round(-k.y, 4), round(k.z, 4), round(-k.x, 4)]
            r['uv'] += [round((c.z if flat else c.y) * 5, 4), round(c.x * 5, 4)]; r['color'] += colour  # the grain runs along the gun
    out.extend(by.values())
    for s, r in by.items(): print('PART', name, s, 'tris', len(r['pos']) // 9, *[f'{a} {min(r["pos"][i::3]):.3f} {max(r["pos"][i::3]):.3f}' for i, a in enumerate('xyz')])

for source, g in GUNS.items():
    ob = bpy.data.objects[source]; me = ob.data; me.transform(ob.matrix_world); ob.matrix_world.identity(); ob.parent = None
    x, y, z = g['grip']; me.transform(Matrix.Scale(g['scale'], 4) @ Matrix.Rotation(-g['lean'], 4, 'Z') @ Matrix.Translation((-x, -y, -z)))
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.faces.ensure_lookup_table()
    names = [m.name.split('.')[0].split('_')[0] for m in me.materials]; loose = set()
    label, wanted = g['part']
    for fs in pieces(bm):
        xs = [v.co.x / g['scale'] + x for f in fs for v in f.verts]
        if wanted(min(xs), max(xs), all(g['looks'][names[f.material_index]][0] == WOOD for f in fs)): loose |= {f.index for f in fs}
    assert loose, f'{label} not found'
    for name, keep in ((g['name'], lambda i: i not in loose), (label, lambda i: i in loose), (g['name'] + '_lod', lambda i: True)):
        b2 = bm.copy(); b2.faces.ensure_lookup_table(); bmesh.ops.delete(b2, geom=[f for f in b2.faces if not keep(f.index)], context='FACES')
        m2 = bpy.data.meshes.new(name); b2.to_mesh(m2); b2.free()
        for m in me.materials: m2.materials.append(m)
        o2 = bpy.data.objects.new(name, m2); bpy.context.scene.collection.objects.link(o2); bpy.context.view_layer.objects.active = o2; bpy.ops.object.select_all(action='DESELECT'); o2.select_set(True)
        for p in m2.polygons: p.use_smooth = True
        def add(kind, **k):
            m = o2.modifiers.new(kind, kind)
            for a, v in k.items(): setattr(m, a, v)
        if not name.endswith('_lod'): add('BEVEL', width=0.0016, segments=2, limit_method='ANGLE', angle_limit=math.radians(28), use_clamp_overlap=True, harden_normals=False)
        add('WEIGHTED_NORMAL', keep_sharp=True) if not name.endswith('_lod') else bpy.ops.object.shade_smooth_by_angle(angle=math.radians(35))
        add('TRIANGULATE', keep_custom_normals=True)
        for m in list(o2.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
        export(o2, name, g['looks'])
    bm.free()
json.dump(out, open(OUT, 'w'))
