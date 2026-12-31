"""Run inside Blender: blender -b -P rifle.py -- <sm_rifle.fbx> <work dir>
Fits the marksman rifle to the game: metres, muzzle towards -Z, the origin at the grip. The magazine and the pane of the sight come out on their own.
The file came without its picture, so black steel and sand-coloured polymer are baked here, worn at the edges. SHAPES=1 leaves the pictures alone."""
import bpy, json, math, os, sys
from mathutils import Matrix, Vector
SRC, WORK = sys.argv[sys.argv.index('--') + 1:]
TURN = Matrix(((-1, 0, 0), (0, 0, 1), (0, 1, 0))).to_4x4()  # Blender's -Y forward, Z up -> the game's -Z forward, Y up
GRIP = Vector((0.0015, 0.003, 0.055)); SC = bpy.context.scene
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=SRC); SC = bpy.context.scene
gun = next(o for o in bpy.data.objects if o.type == 'MESH'); me = gun.data; me.transform(Matrix.Translation(-GRIP) @ gun.matrix_world); gun.parent = None; gun.matrix_world = Matrix()

def only(o): bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
def islands(me):
    p = list(range(len(me.vertices)))
    def f(i):
        while p[i] != i: p[i] = p[p[i]]; i = p[i]
        return i
    at = {}
    for v in me.vertices: k = tuple(round(c, 5) for c in v.co); p[f(v.index)] = f(at.setdefault(k, v.index))
    for e in me.edges: p[f(e.vertices[0])] = f(e.vertices[1])
    return [f(i) for i in range(len(p))]
own = islands(me); box = {}
for v in me.vertices: box.setdefault(own[v.index], []).append(v.co)
def kind(vs):
    lo, hi = [min(c[i] for c in vs) for i in range(3)], [max(c[i] for c in vs) for i in range(3)]
    if len(vs) > 300 and hi[2] < 0.05: return 'mag'
    if hi[1] - lo[1] < 0.001 and lo[2] > 0.13: return 'pane'
    if len(vs) > 300 and lo[1] < -0.45 and hi[2] > 0.12: return 'guard'
    return 'body' if hi[1] > 0.2 else 'steel'
kinds = {k: kind(v) for k, v in box.items()}; assert {'mag', 'pane', 'guard', 'body'} <= set(kinds.values()), kinds
# The file shares one patch of its picture between both sides; wear needs a place of its own for each.
while me.uv_layers: me.uv_layers.remove(me.uv_layers[0])
me.uv_layers.new(name='atlas'); only(gun); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.0015); bpy.ops.object.mode_set(mode='OBJECT')
sand = me.attributes.new('sand', 'FLOAT', 'POINT'); part = me.attributes.new('part', 'FLOAT', 'POINT')
for v in me.vertices: k = kinds[own[v.index]]; sand.data[v.index].value = 1 if k in ('mag', 'guard') else 0; part.data[v.index].value = 1 if k == 'body' else 0

mat = bpy.data.materials.new('rifle'); mat.use_nodes = True; T = mat.node_tree; T.nodes.clear(); L = T.links.new
def new(kind, **p):
    n = T.nodes.new(kind)
    for k, v in p.items(): setattr(n, k, v)
    return n
def put(s, v):
    if isinstance(v, bpy.types.NodeSocket): L(v, s)
    else: s.default_value = (*v, 1) if isinstance(v, tuple) else v
def m(op, a, b=0.0, clamp=False): n = new('ShaderNodeMath', operation=op, use_clamp=clamp); put(n.inputs[0], a); put(n.inputs[1], b); return n.outputs[0]
def mul(a, *r):
    for x in r: a = m('MULTIPLY', a, x)
    return a
def add(a, *r):
    for x in r: a = m('ADD', a, x)
    return a
def ramp(v, lo, hi):
    n = new('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP'); put(n.inputs['Value'], v); up = lo < hi
    n.inputs['From Min'].default_value, n.inputs['From Max'].default_value = sorted((lo, hi)); n.inputs['To Min'].default_value, n.inputs['To Max'].default_value = (0, 1) if up else (1, 0); return n.outputs[0]
def mix(k, a, b): n = new('ShaderNodeMix', data_type='RGBA'); put(n.inputs[0], k); put(n.inputs[6], a); put(n.inputs[7], b); return n.outputs[2]
co = new('ShaderNodeTexCoord').outputs['Object']; xyz = new('ShaderNodeSeparateXYZ'); L(co, xyz.inputs[0]); _, y, z = xyz.outputs
def noise(scale, detail=3, stretch=(1, 1, 1)): p = new('ShaderNodeMapping'); L(co, p.inputs['Vector']); p.inputs['Scale'].default_value = stretch; n = new('ShaderNodeTexNoise'); L(p.outputs[0], n.inputs['Vector']); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail; return n.outputs['Fac']
def ao(d): n = new('ShaderNodeAmbientOcclusion', samples=10); n.inputs['Distance'].default_value = d; return n.outputs['AO']
attr = lambda n: new('ShaderNodeAttribute', attribute_name=n).outputs['Fac']
stock = ramp(y, 0.0475, 0.0485); hand = mul(ramp(z, 0.0105, 0.0095), m('MAXIMUM', ramp(y, -0.034, -0.033), ramp(z, -0.026, -0.027))); soft = m('ADD', attr('sand'), mul(attr('part'), m('MAXIMUM', stock, hand)), True)
bevel = new('ShaderNodeBevel', samples=5); bevel.inputs['Radius'].default_value = 0.0012; dot = new('ShaderNodeVectorMath', operation='DOT_PRODUCT'); L(bevel.outputs[0], dot.inputs[0]); L(new('ShaderNodeNewGeometry').outputs['Normal'], dot.inputs[1])
wear = mul(ramp(m('SUBTRACT', 1.0, dot.outputs['Value']), 0.02, 0.16), ramp(noise(75, 4), 0.38, 0.6)); broad, fine, long = noise(13, 4), noise(300, 2), noise(420, 1, (1, 0.06, 1)); near = ramp(ao(0.012), 0.75, 0.3); dust = mul(near, ramp(noise(32, 3), 0.3, 0.6)); scratch = ramp(noise(58, 2, (5, 1, 8)), 0.69, 0.71)
steel = mix(mul(add(wear, mul(scratch, 0.25)), 0.85), mix(add(mul(broad, 0.7), mul(long, 0.3)), (0.03, 0.031, 0.034), (0.066, 0.067, 0.071)), (0.36, 0.355, 0.345))
tan = mix(mul(wear, 0.6), mix(add(mul(broad, 0.75), mul(fine, 0.25)), (0.2, 0.135, 0.078), (0.33, 0.235, 0.145)), (0.46, 0.36, 0.25))
col = mix(mul(dust, 0.7), mix(soft, steel, tan), mix(soft, (0.09, 0.052, 0.03), (0.06, 0.036, 0.02)))
rough = add(mix(soft, (0.4, 0.4, 0.4), (0.64, 0.64, 0.64)), mul(broad, 0.12), mul(fine, 0.08), mul(dust, 0.25), mul(wear, -0.12)); metal = mul(m('SUBTRACT', 1.0, soft), m('SUBTRACT', 1.0, mul(dust, 0.8)))
bump = new('ShaderNodeBump'); bump.inputs['Distance'].default_value = 1; put(bump.inputs['Height'], add(mul(fine, soft, 0.00018), mul(scratch, -0.0001))); L(bevel.outputs[0], bump.inputs['Normal'])
diffuse = new('ShaderNodeBsdfDiffuse'); L(bump.outputs[0], diffuse.inputs['Normal']); colour = new('ShaderNodeEmission'); put(colour.inputs[0], col); three = new('ShaderNodeCombineColor'); [put(s, v) for s, v in zip(three.inputs, (ao(0.05), rough, metal))]; data = new('ShaderNodeEmission'); L(three.outputs[0], data.inputs[0])
sink = new('ShaderNodeOutputMaterial'); pic = new('ShaderNodeTexImage'); T.nodes.active = pic; me.materials.clear(); me.materials.append(mat)

def take(name, want):
    o = gun.copy(); o.data = me.copy(); o.name = name; SC.collection.objects.link(o); only(o)
    for q in o.data.polygons: q.select = kinds[own[q.vertices[0]]] not in want
    for v in o.data.vertices: v.select = kinds[own[v.index]] not in want
    for e in o.data.edges: e.select = kinds[own[e.vertices[0]]] not in want
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_mode(type='VERT'); bpy.ops.mesh.delete(type='VERT'); bpy.ops.object.mode_set(mode='OBJECT'); return o
out = []
def write(name, surface, o):
    d = o.data.copy(); d.transform(TURN); d.calc_loop_triangles(); uv, cn = d.uv_layers[0].data, d.corner_normals; r = dict(group=name, surface=surface, pos=[], nor=[], uv=[])
    for t in d.loop_triangles:
        for l in t.loops: r['pos'] += [round(v, 5) for v in d.vertices[d.loops[l].vertex_index].co]; r['nor'] += [round(v, 4) for v in cn[l].vector]; r['uv'] += [round(uv[l].uv[0], 5), round(1 - uv[l].uv[1], 5)]
    out.append(r); print('PART', name, 'tris', len(r['pos']) // 9, *[f'{a} {min(r["pos"][i::3]):.3f} {max(r["pos"][i::3]):.3f}' for i, a in enumerate('xyz')])
main, mag, pane = take('dmr', ('body', 'steel', 'guard')), take('dmrmag', ('mag',)), take('pane', ('pane',)); gun.hide_render = True
write('dmr', 'dmr', main); write('dmrmag', 'dmr', mag); write('dmr', 'glass', pane)
far = take('far', ('body', 'steel', 'guard', 'mag')); d = far.modifiers.new('d', 'DECIMATE'); d.ratio = 0.32; bpy.ops.object.modifier_apply(modifier='d'); bpy.ops.mesh.customdata_custom_splitnormals_clear(); bpy.ops.object.shade_smooth_by_angle(angle=math.radians(32)); write('dmr_lod', 'dmr', far); far.hide_render = pane.hide_render = True
json.dump(out, open(f'{WORK}/rifle.json', 'w'))
if not os.environ.get('SHAPES'):
    SC.render.engine = 'CYCLES'; SC.cycles.device = 'CPU'
    for name, node, kind, size, samples in (('diff', colour, 'EMIT', 2048, 3), ('nor', diffuse, 'NORMAL', 1024, 6), ('arm', data, 'EMIT', 1024, 6)):
        img = bpy.data.images.new(name, size, size); img.colorspace_settings.name = 'sRGB' if name == 'diff' else 'Non-Color'; img.generated_color = (0.5, 0.5, 1, 1) if name == 'nor' else (0.1, 0.1, 0.1, 1); pic.image = img; L(node.outputs[0], sink.inputs[0]); SC.cycles.samples = samples
        for o in (main, mag): # each alone, so the well of the magazine is not black
            main.hide_render, mag.hide_render = o is not main, o is not mag; only(o); bpy.ops.object.bake(type=kind, use_clear=False, margin=6)
        img.filepath_raw = f'{WORK}/{name}.png'; img.file_format = 'PNG'; img.save(); print('BAKED', name, flush=True)
