"""Step 2 of `npm run assets:models`, run inside Blender 4.5:  blender -b -P bake.py -- <work dir> <what> <size>
what = fighters | weapons. Adds sculpt-level detail to the exported shapes and bakes it into one texture atlas."""
import bpy, bmesh, json, math, random, sys, time
from mathutils import Vector

WORK, WHAT, SIZE = sys.argv[sys.argv.index('--') + 1:][:3]
SIZE = int(SIZE)
DATA = json.load(open(f'{WORK}/parts.json'))
T0 = time.time()
log = lambda *a: print(f'[{time.time() - T0:5.0f}s]', *a, flush=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
SC = bpy.context.scene
SC.render.engine = 'CYCLES'
SC.cycles.device = 'CPU'
SC.render.bake.margin = 6

# ------------------------------------------------------------------ shader helpers
class Nodes:
    """Small expression layer over shader nodes: floats, sockets and + - * compose."""
    def __init__(self, tree): self.t = tree
    def new(self, kind, **props):
        n = self.t.nodes.new(kind)
        for k, v in props.items(): setattr(n, k, v)
        return n
    def set(self, sock, v):
        if isinstance(v, bpy.types.NodeSocket): self.t.links.new(v, sock)
        else: sock.default_value = v
    def m(self, op, a, b=0.0, c=0.0, clamp=False):
        n = self.new('ShaderNodeMath', operation=op, use_clamp=clamp)
        for s, v in zip(n.inputs, (a, b, c)): self.set(s, v)
        return n.outputs[0]
    def add(self, *v):
        r = v[0]
        for x in v[1:]: r = self.m('ADD', r, x)
        return r
    def mul(self, *v):
        r = v[0]
        for x in v[1:]: r = self.m('MULTIPLY', r, x)
        return r
    def ramp(self, v, lo, hi):
        n = self.new('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP')
        self.set(n.inputs['Value'], v)
        n.inputs['From Min'].default_value, n.inputs['From Max'].default_value = (lo, hi) if lo < hi else (hi, lo)
        n.inputs['To Min'].default_value, n.inputs['To Max'].default_value = (0, 1) if lo < hi else (1, 0)
        return n.outputs[0]
    def attr(self, name): return self.new('ShaderNodeAttribute', attribute_name=name).outputs['Fac']
    def pos(self, scale=(1, 1, 1)):
        n = self.new('ShaderNodeMapping'); self.t.links.new(self.new('ShaderNodeTexCoord').outputs['Object'], n.inputs['Vector']); n.inputs['Scale'].default_value = scale
        return n.outputs[0]
    def noise(self, scale, detail=3.0, stretch=(1, 1, 1), rough=0.55, warp=0.0):
        n = self.new('ShaderNodeTexNoise'); self.set(n.inputs['Vector'], self.pos(stretch))
        n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail; n.inputs['Roughness'].default_value = rough; n.inputs['Distortion'].default_value = warp
        return n.outputs['Fac']
    def cells(self, scale, stretch=(1, 1, 1), feature='F1'):
        n = self.new('ShaderNodeTexVoronoi', feature=feature); self.set(n.inputs['Vector'], self.pos(stretch)); n.inputs['Scale'].default_value = scale
        return n.outputs['Distance']
    def rgb(self, name, c):
        n = self.new('ShaderNodeRGB', name=name); n.outputs[0].default_value = (*c, 1); return n.outputs[0]
    def mix(self, k, a, b):
        n = self.new('ShaderNodeMix', data_type='RGBA'); self.set(n.inputs[0], k)
        for s, v in ((n.inputs[6], a), (n.inputs[7], b)): self.set(s, (*v, 1) if isinstance(v, tuple) else v)
        return n.outputs[2]
    def gain(self, c, k):
        n = self.new('ShaderNodeVectorMath', operation='SCALE'); self.set(n.inputs[0], c); self.set(n.inputs['Scale'], k); return n.outputs[0]
    def wear(self, radius):
        """0 on flats, rising on convex edges: the rounded normal leaves the true one there."""
        b = self.new('ShaderNodeBevel', samples=6); b.inputs['Radius'].default_value = radius
        d = self.new('ShaderNodeVectorMath', operation='DOT_PRODUCT'); self.t.links.new(b.outputs[0], d.inputs[0]); self.t.links.new(self.new('ShaderNodeNewGeometry').outputs['Normal'], d.inputs[1])
        return self.m('SUBTRACT', 1.0, d.outputs['Value'], clamp=True), b.outputs[0]
    def ao(self, dist):
        n = self.new('ShaderNodeAmbientOcclusion', samples=10, only_local=False); n.inputs['Distance'].default_value = dist; return n.outputs['AO']

def rivets(n, la, edge, row, gap, r, h):
    """Domes in a row, `row` metres in from a plate's rim."""
    u = n.m('SUBTRACT', n.m('FLOORED_MODULO', la, gap), gap / 2)
    v = n.m('SUBTRACT', edge, row)
    q = n.m('DIVIDE', n.add(n.mul(u, u), n.mul(v, v)), r * r)
    return n.mul(n.m('SQRT', n.m('MAXIMUM', n.m('SUBTRACT', 1.0, q), 0.0)), h)

def surface(role):
    """Returns the node graph for a role: colour, ambient occlusion, roughness, metalness, height, base normal."""
    mat = bpy.data.materials.new(role); mat.use_nodes = True
    t = mat.node_tree; t.nodes.clear(); n = Nodes(t)
    la, edge, riv = n.attr('la'), n.attr('edge'), n.attr('rivet')
    ao = n.ao(0.09); cavity = n.ramp(n.ao(0.03), 0.85, 0.35); broad = n.noise(9, 4); fine = n.noise(70, 4)
    wear, rounded = n.wear(0.003); height = 0.0; metal = 0.0
    if role in ('steel', 'brass', 'dark', 'blade'):
        dentmask = n.ramp(n.noise(6, 2), 0.5, 0.62)
        dents = n.mul(n.ramp(n.cells(17), 0.32, 0.0), dentmask, -0.0016 if role != 'blade' else -0.0002)
        hammer = n.mul(n.noise(38, 2), 0.0011 if role in ('steel', 'brass') else 0.0002)
        s1 = n.ramp(n.noise(26, 2, (1, 14, 1.4), warp=0.3), 0.655, 0.69); s2 = n.ramp(n.noise(24, 2, (11, 1, 5), warp=0.4), 0.665, 0.7)
        cut = n.m('MAXIMUM', s1, s2)
        roll = n.mul(n.m('EXPONENT', n.mul(-1.0, n.m('POWER', n.m('DIVIDE', n.m('SUBTRACT', edge, 0.005), 0.0028), 2.0))), 0.0022, riv)
        dome = n.mul(rivets(n, la, edge, 0.0145, 0.042, 0.0042, 0.0026), riv)
        height = n.add(dents, hammer, roll, dome, n.mul(cut, -0.00035), n.mul(fine, 0.00012))
        pit = n.mul(n.ramp(n.noise(150, 2), 0.6, 0.74), n.ramp(broad, 0.48, 0.66)); height = n.add(height, n.mul(pit, -0.0004))
        around = n.mul(n.ramp(n.m('ABSOLUTE', n.m('SUBTRACT', edge, 0.0145)), 0.009, 0.002), riv, 0.45)
        rust = n.m('MULTIPLY', n.add(n.mul(cavity, 0.8), n.mul(pit, 0.7), around), n.ramp(n.noise(21, 4), 0.36, 0.62), clamp=True)
        if role == 'blade': rust = n.mul(rust, 0.5)
        bright = n.m('ADD', n.mul(n.ramp(wear, 0.03, 0.22), n.ramp(n.noise(32, 3), 0.3, 0.6)), n.mul(cut, 0.55), clamp=True)
        base = {'steel': (0.2, 0.21, 0.225), 'brass': (0.34, 0.2, 0.065), 'dark': (0.055, 0.057, 0.062), 'blade': (0.36, 0.365, 0.37)}[role]
        c = n.rgb('tint_' + role, base)
        col = n.mix(bright, n.gain(c, n.add(0.55, n.mul(broad, 0.55), n.mul(fine, 0.3))), n.gain(c, 2.2 if role != 'blade' else 1.5))
        col = n.mix(n.mul(rust, 0.9), col, n.mix(fine, (0.05, 0.02, 0.009), (0.2, 0.075, 0.025)))
        rough = n.add({'steel': 0.27, 'brass': 0.3, 'dark': 0.34, 'blade': 0.2}[role], n.mul(broad, 0.16), n.mul(fine, 0.12), n.mul(rust, 0.45), n.mul(bright, -0.08))
        metal = n.m('SUBTRACT', 1.0, n.mul(rust, 0.85))
        if role == 'blade':  # hammered temper line and an incised triangle band along the spine
            p = n.new('ShaderNodeSeparateXYZ'); n.t.links.new(n.pos(), p.inputs[0])
            along, across = p.outputs['Y'], p.outputs['Z']
            tri = n.m('ABSOLUTE', n.m('SUBTRACT', n.m('FLOORED_MODULO', along, 0.026), 0.013))
            line = n.m('ABSOLUTE', n.m('SUBTRACT', across, n.add(-0.004, n.mul(tri, 0.9))))
            mask = n.mul(n.ramp(along, 0.125, 0.135), n.ramp(along, 0.53, 0.52), n.ramp(line, 0.0016, 0.0007))
            for off in (-0.007, 0.0105): mask = n.m('MAXIMUM', mask, n.mul(n.ramp(along, 0.12, 0.13), n.ramp(along, 0.545, 0.535), n.ramp(n.m('ABSOLUTE', n.m('SUBTRACT', across, off)), 0.0012, 0.0005)))
            height = n.add(height, n.mul(mask, -0.0011)); col = n.mix(n.mul(mask, 0.85), col, (0.035, 0.028, 0.022)); rough = n.add(rough, n.mul(mask, 0.35))
    elif role in ('cloth', 'trim'):
        c = n.rgb('tint_' + role, (0.03, 0.06, 0.12) if role == 'cloth' else (0.3, 0.3, 0.3))
        height = n.add(n.mul(n.noise(16, 4, (1.6, 1.6, 0.5), warp=0.6), 0.0065), n.mul(n.noise(46, 3, (1, 1, 0.7)), 0.0018), n.mul(n.noise(620, 1), 0.00035))
        hem = n.ramp(n.m('ABSOLUTE', n.m('SUBTRACT', edge, 0.013)), 0.0022, 0.0008); stitch = n.mul(hem, n.ramp(n.m('FLOORED_MODULO', la, 0.009), 0.0062, 0.0052), riv)
        height = n.add(height, n.mul(n.ramp(edge, 0.017, 0.012), 0.0012, riv), n.mul(stitch, 0.0011))
        z = n.new('ShaderNodeSeparateXYZ'); n.t.links.new(n.pos(), z.inputs[0])
        mud = n.m('MULTIPLY', n.ramp(n.add(z.outputs['Z'], n.mul(n.noise(12, 5), 0.42)), 0.99, 0.68), n.ramp(n.noise(34, 4), 0.25, 0.6), clamp=True)
        col = n.gain(c, n.add(0.5, n.mul(broad, 0.75), n.mul(fine, 0.28), n.mul(wear, 0.8)))
        col = n.mix(n.mul(n.ramp(n.noise(7, 5), 0.55, 0.75), 0.4), col, (0.045, 0.034, 0.024)); col = n.mix(n.mul(mud, 0.88), col, (0.062, 0.042, 0.027)); col = n.mix(n.mul(stitch, 0.7), col, (0.26, 0.22, 0.16))
        rough = n.add(0.82, n.mul(fine, 0.14))
    elif role == 'leather':
        cell = n.cells(330, feature='SMOOTH_F1')
        height = n.add(n.mul(cell, 0.00045), n.mul(n.noise(30, 4, warp=1.2), 0.0021), n.mul(rivets(n, la, edge, 0.009, 0.03, 0.0032, 0.0016), riv))
        scuff = n.m('ADD', n.mul(n.ramp(wear, 0.02, 0.2), 0.8), n.mul(n.ramp(n.noise(24, 4, (1, 5, 1)), 0.62, 0.72), 0.5), clamp=True)
        col = n.gain(n.mix(broad, (0.034, 0.018, 0.01), (0.12, 0.062, 0.03)), n.add(0.7, n.mul(fine, 0.6))); col = n.mix(n.mul(scuff, 0.65), col, (0.25, 0.155, 0.085)); col = n.mix(n.mul(cavity, 0.7), col, (0.012, 0.008, 0.006))
        rough = n.add(0.5, n.mul(broad, 0.22), n.mul(scuff, 0.15))
    elif role in ('wood', 'yew'):
        s = (5, 0.42, 5) if role == 'wood' else (6, 6, 0.4)
        ring = n.m('SINE', n.mul(n.noise(5.2, 3, s, warp=0.7), 74)); pore = n.noise(110, 3, (s[0] / 3, 0.05 if role == 'wood' else 1.8, s[2] / 3 if role == 'wood' else 0.05))
        grain = n.m('ADD', n.mul(ring, 0.28), n.mul(pore, 0.85), clamp=True)
        scar = n.ramp(n.noise(20, 3, (6, 1.2, 3), warp=0.5), 0.66, 0.69)
        height = n.add(n.mul(grain, 0.0003), n.mul(scar, -0.0006), n.mul(broad, 0.0008))
        col = n.mix(grain, (0.045, 0.016, 0.007), (0.24, 0.095, 0.036)) if role == 'wood' else n.mix(grain, (0.1, 0.045, 0.018), (0.33, 0.18, 0.08))
        col = n.mix(n.m('ADD', n.mul(n.ramp(wear, 0.02, 0.2), n.ramp(n.noise(22, 3), 0.35, 0.6)), n.mul(scar, 0.7), clamp=True), col, (0.34, 0.2, 0.11)); col = n.mix(n.mul(cavity, 0.75), col, (0.012, 0.007, 0.004))
        rough = n.add(0.36, n.mul(pore, 0.16), n.mul(scar, 0.25), n.mul(broad, 0.12))
    elif role == 'string': col, rough = n.mix(fine, (0.2, 0.17, 0.11), (0.42, 0.37, 0.27)), 0.9
    else: col, rough, ao = n.mix(0.0, (0.0015, 0.0015, 0.0015), (0, 0, 0)), 0.9, 0.2
    bump = n.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 1; bump.inputs['Distance'].default_value = 1
    n.set(bump.inputs['Height'], height); n.t.links.new(rounded, bump.inputs['Normal'])
    bsdf = n.new('ShaderNodeBsdfDiffuse', name='B'); n.t.links.new(bump.outputs[0], bsdf.inputs['Normal'])
    ec = n.new('ShaderNodeEmission', name='C'); n.set(ec.inputs[0], col)
    comb = n.new('ShaderNodeCombineColor'); [n.set(s, v) for s, v in zip(comb.inputs, (ao, rough, metal))]
    ea = n.new('ShaderNodeEmission', name='A'); n.t.links.new(comb.outputs[0], ea.inputs[0])
    n.new('ShaderNodeOutputMaterial', name='O'); n.new('ShaderNodeTexImage', name='I')
    return mat

MATS = {}
def material(role):
    if role not in MATS: MATS[role] = surface(role)
    return MATS[role]
def route(which):
    for m in MATS.values(): t = m.node_tree; t.links.new(t.nodes[which].outputs[0], t.nodes['O'].inputs['Surface'])

# ------------------------------------------------------------------ meshes
to_b = lambda p: (p[0], -p[2], p[1])
def make(name, pos, idx, role, floats=None, joints=None, weights=None, weld=2e-5, sharp=55, seams=True):
    me = bpy.data.meshes.new(name)
    v = [to_b(pos[i:i + 3]) for i in range(0, len(pos), 3)]
    me.from_pydata(v, [], [tuple(idx[i:i + 3]) for i in range(0, len(idx), 3)])
    for k, vals in (floats or {}).items(): me.attributes.new(k, 'FLOAT', 'POINT').data.foreach_set('value', vals)
    ob = bpy.data.objects.new(name, me); SC.collection.objects.link(ob)
    if joints:
        gs = {}
        for i in range(len(v)):
            for k in range(4):
                w = weights[i * 4 + k]
                if w > 0: j = joints[i * 4 + k]; gs.setdefault(j, ob.vertex_groups.new(name=str(j)) if j not in gs else gs[j]).add([i], w, 'ADD')
    bm = bmesh.new(); bm.from_mesh(me)
    if seams:
        for e in bm.edges: e.seam = e.is_boundary
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=weld); bmesh.ops.dissolve_degenerate(bm, dist=1e-6, edges=bm.edges)
    for f in bm.faces: f.smooth = True
    for e in bm.edges: e.smooth = not (len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(sharp))
    bm.to_mesh(me); bm.free()
    if role: me.materials.append(material(role))
    return ob
def select(obs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
def apply(ob, kind, **k):
    m = ob.modifiers.new('m', kind)
    for a, b in k.items(): setattr(m, a, b)
    select([ob]); bpy.ops.object.modifier_apply(modifier='m')
def join(obs, name):
    select(obs)
    if len(obs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.name = name; return o

def skirt():
    """Four surcoat panels draped by a cloth simulation over the legs."""
    legs = []
    for p in DATA['pieces']:
        if p['group'] == 'leg':
            legs.append(make('col', p['pos'], p['idx'], None)); q = [(-v if i % 3 == 0 else v) for i, v in enumerate(p['pos'])]; legs.append(make('col', q, p['idx'][::-1], None))
    body = join(legs, 'collider'); apply(body, 'DISPLACE', strength=0.006, mid_level=0)
    body.modifiers.new('c', 'COLLISION'); body.collision.thickness_outer = 0.006
    out = []; H, TL, TR = (str(DATA['bones'].index(b)) for b in ('hips', 'thighL', 'thighR'))
    for k, (a0, a1, off) in enumerate([(-0.86, 0.86, 0.012), (math.pi - 0.86, math.pi + 0.86, 0.012), (0.72, 2.42, 0.002), (-2.42, -0.72, 0.002)]):
        nu, nv, pos, idx, la, edge = 30, 24, [], [], [], []
        for j in range(nv + 1):
            t = j / nv
            for i in range(nu + 1):
                s = i / nu; a = a0 + (a1 - a0) * s; r = 1 + t * (0.07 * math.sin(a * 8 + k) + 0.045 * math.sin(a * 17 + k * 2)); rx, rz = (0.172 + 0.108 * t ** 0.7) * r + off * t, (0.134 + 0.113 * t ** 0.7) * r + off * t
                x, y, z = math.sin(a) * rx, 1.055 - 0.6 * t, math.cos(a) * rz
                pos += [x, y, z]; w = (a1 - a0) * 0.2; la.append(s * w); edge.append(min(s * w, (1 - s) * w, (1 - t) * 0.6))
        for j in range(nv):
            for i in range(nu): q = j * (nu + 1) + i; idx += [q, q + nu + 1, q + nu + 2, q, q + nu + 2, q + 1]
        o = make(f'skirt{k}', pos, idx, 'cloth', {'la': la, 'edge': edge, 'rivet': [1.0] * len(la)})
        pin = o.vertex_groups.new(name='pin'); pin.add([i for i, v in enumerate(o.data.vertices) if v.co.z > 1.0], 1, 'ADD')
        m = o.modifiers.new('cloth', 'CLOTH'); s = m.settings; s.quality = 7; s.mass = 0.35; s.tension_stiffness = 12; s.bending_stiffness = 0.35; s.vertex_group_mass = 'pin'; s.air_damping = 2.5; m.collision_settings.distance_min = 0.005; m.point_cache.frame_end = 45
        out.append(o)
    SC.frame_end = 45
    for f in range(1, 46): SC.frame_set(f)
    for o in out:
        select([o]); bpy.ops.object.modifier_apply(modifier='cloth'); o.vertex_groups.remove(o.vertex_groups['pin'])
        far = max(v.co.length for v in o.data.vertices); assert far < 1.4, f'cloth blew up: {far}'
        g = {n: o.vertex_groups.new(name=n) for n in (H, TL, TR)}
        for v in o.data.vertices:
            t = min(1, max(0, (1.055 - v.co.z) / 0.58)); side = max(-1, min(1, v.co.x / 0.17)); k = min(0.85, t * 1.2)
            for n, w in ((H, 1 - k), (TL, k * (0.5 + side / 2)), (TR, k * (0.5 - side / 2))): g[n].add([v.index], w, 'REPLACE')
    bpy.data.objects.remove(body); log('cloth draped'); return out

baked, loose = {}, {}
if WHAT == 'fighters':
    for i, p in enumerate(DATA['pieces']):
        if p['group'] == 'skirt': continue
        n = len(p['pos']) // 3; length = max(p['ly']); plate = p['role'] in ('steel', 'brass') and length > 0.045
        fl = {'la': p['la'], 'edge': [min(y, length - y) if length > 0.03 else 1.0 for y in p['ly']], 'rivet': [1.0 if plate or (p['role'] in ('cloth', 'leather') and length > 0.03) else 0.0] * n}
        tiled = p['role'] in ('mail', 'fur')
        o = make(f'p{i}', p['pos'], p['idx'], None if tiled else p['role'], None if tiled else fl, p['joints'], p['weights'], seams=not tiled)
        if tiled:
            uv = o.data.uv_layers.new(name='uv'); at = [to_b(p['pos'][k:k + 3]) for k in range(0, len(p['pos']), 3)]
            # Welding removed the tube seam, so rebuild a wrap-free tiling UV from the angle.
            for poly in o.data.polygons:
                an = [math.atan2(o.data.vertices[v].co.x - (0.205 if p['group'] == 'arm' else 0), -o.data.vertices[v].co.y) for v in poly.vertices]
                if max(an) - min(an) > math.pi: an = [a + 2 * math.pi if a < 0 else a for a in an]
                for li, a, v in zip(poly.loop_indices, an, poly.vertices): uv.data[li].uv = (a * (0.05 if p['group'] == 'arm' else 0.14), o.data.vertices[v].co.z)
            loose.setdefault((p['group'], p['role']), []).append(o); continue
        if p['role'] in ('steel', 'brass') and length > 0.02 and not p['group'].startswith('helm2x'):
            apply(o, 'SOLIDIFY', thickness=0.0028, offset=-1, use_rim=True, use_rim_only=True)
            o.data.attributes['edge'].data  # rim vertices inherit the plate's attributes
        baked.setdefault(p['group'], []).append(o)
    baked['skirt'] = skirt()
else:
    ROLE = {('ada', 'steel'): 'blade', ('bow', 'wood'): 'yew'}
    for w in DATA['weapons']:
        n = len(w['pos']) // 3
        o = make(w['weapon'] + w['role'], w['pos'], list(range(n)), ROLE.get((w['weapon'], w['role']), w['role']), {'la': [0.0] * n, 'edge': [1.0] * n, 'rivet': [0.0] * n}, weld=1e-4, sharp=38, seams=False)
        baked.setdefault(w['weapon'], []).append(o)

groups = {g: join(obs, g) for g, obs in baked.items()}
free = {k: join(obs, f'{k[0]}_{k[1]}') for k, obs in loose.items()}
obs = list(groups.values()); log('meshes', {g: len(o.data.polygons) for g, o in groups.items()}, {k: len(o.data.polygons) for k, o in free.items()})

# ------------------------------------------------------------------ one UV layout for everything
for o in obs:
    while o.data.uv_layers: o.data.uv_layers.remove(o.data.uv_layers[0])
    o.data.uv_layers.new(name='atlas')
select(obs); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
if WHAT == 'fighters': bpy.ops.uv.unwrap(method='ANGLE_BASED', margin=0.001)
else: bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.001)
bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(margin=0.0025, rotate=True)
bpy.ops.object.mode_set(mode='OBJECT'); log('uv packed')

def bake(name, which, kind, samples, colour):
    img = bpy.data.images.new(name, SIZE, SIZE, alpha=False, float_buffer=False); img.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'
    img.generated_color = (0.5, 0.5, 1, 1) if kind == 'NORMAL' else (0.05, 0.05, 0.05, 1)
    route(which)
    for m in MATS.values(): m.node_tree.nodes['I'].image = img; m.node_tree.nodes.active = m.node_tree.nodes['I']
    SC.cycles.samples = samples
    for o in obs:  # each group alone, so parts that never meet do not shade each other
        for q in list(groups.values()) + list(free.values()): q.hide_render = q is not o
        select([o]); bpy.ops.object.bake(type=kind, use_clear=False, margin=6)
    img.filepath_raw = f'{WORK}/{name}.png'; img.file_format = 'PNG'; img.save(); log('baked', name)

bake(f'{WHAT}_nor', 'B', 'NORMAL', 5, False)
bake(f'{WHAT}_arm', 'A', 'EMIT', 10, False)
if WHAT == 'fighters':
    HOUSES = {'varrow': {'cloth': (0.013, 0.032, 0.078), 'trim': (0.3, 0.31, 0.32), 'steel': (0.25, 0.262, 0.28), 'brass': (0.36, 0.215, 0.075)}, 'ashmark': {'cloth': (0.13, 0.011, 0.007), 'trim': (0.018, 0.015, 0.013), 'steel': (0.085, 0.08, 0.078), 'brass': (0.2, 0.09, 0.035)}}
    for house, tints in HOUSES.items():
        for role, c in tints.items():
            if role in MATS: MATS[role].node_tree.nodes['tint_' + role].outputs[0].default_value = (*c, 1)
        bake(f'fighters_{house}', 'C', 'EMIT', 6, True)
else: bake('weapons_diff', 'C', 'EMIT', 8, True)

# Mail and fur keep crisp tiling textures; only their occlusion is baked, per vertex.
for k, o in free.items():
    a = o.data.color_attributes.new('ao', 'FLOAT_COLOR', 'POINT'); o.data.color_attributes.active_color = a
    if k[1] == 'fur': continue
    for q in list(groups.values()) + list(free.values()): q.hide_render = q is not o
    SC.cycles.samples = 24; select([o]); bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')

# ------------------------------------------------------------------ hand back to Node, in three.js axes
out = []
for g, o, surf in [(g, o, 'baked') for g, o in groups.items()] + [(k[0], o, k[1]) for k, o in free.items()]:
    apply(o, 'TRIANGULATE'); me = o.data; uv = me.uv_layers[0].data; names = [int(v.name) for v in o.vertex_groups]; ao = me.color_attributes.get('ao')
    r = {'group': g, 'surface': surf, 'pos': [], 'nor': [], 'uv': [], 'ao': [], 'joints': [], 'weights': []}
    for li, l in enumerate(me.loops):
        v = me.vertices[l.vertex_index]; c, nn = v.co, me.corner_normals[li].vector
        r['pos'] += [round(c.x, 5), round(c.z, 5), round(-c.y, 5)]; r['nor'] += [round(nn.x, 4), round(nn.z, 4), round(-nn.y, 4)]
        r['uv'] += [round(uv[li].uv[0], 5), round(1 - uv[li].uv[1], 5) if surf == 'baked' else round(uv[li].uv[1], 5)]
        r['ao'].append(round(ao.data[l.vertex_index].color[0], 3) if ao and surf == 'mail' else 1)
        if WHAT == 'fighters':
            w = sorted(((x.weight, names[x.group]) for x in v.groups if x.weight > 0.001), reverse=True)[:4]; s = sum(x[0] for x in w) or 1; w += [(0, 0)] * (4 - len(w))
            r['joints'] += [x[1] for x in w]; r['weights'] += [round(x[0] / s, 4) for x in w]
    out.append(r)
json.dump(out, open(f'{WORK}/{WHAT}.json', 'w')); log('done')
