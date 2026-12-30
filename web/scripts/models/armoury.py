"""Run inside Blender: blender -b -P armoury.py -- <pack.fbx> <work dir> [size] [preview.png]
Fits the bought low-poly guns (Fab, "LOW POLY GUNS" by SNDK STUDIOS BR) to the game: the AK-47, the pump shotgun, the revolver and the sawn-off, with
rounded edges, real sizes, the grip at the origin and the muzzle towards -Z. The parts that move come out on their own.
ONLY=revolver,sawnoff bakes just those; the shapes of all are always written.
The pack has shapes and flat colours only, so steel, wood and small parts (rivets, ribs, the ejection port) are baked here."""
import bpy, bmesh, json, math, os, sys, time
from mathutils import Matrix

SRC, WORK, *REST = sys.argv[sys.argv.index('--') + 1:]
SIZE = int(REST[0]) if REST else 2048; T0 = time.time()
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=SRC)
SC = bpy.context.scene; SC.render.engine = 'CYCLES'; SC.cycles.device = 'CPU'

# ---- what each face is made of: `m` its name in the pack, x along the gun from the grip, z up, in metres
def ak(m, x, z):
    if m == 'Brown': return 'magazine' if x > 0.05 else 'steel' if x < -0.253 else 'wood'
    if (0.262 if z < 0.0895 else 0.294) < x < 0.402 and 0.04 < z < 0.1235: return 'wood'
    return 'grip' if x < 0.045 and z < 0.034 else 'steel'
def shotgun(m, x, z):
    if x < -0.2 and m not in ('Wood', 'DarkWood'): return 'rubber'
    return 'pump' if m in ('Wood', 'DarkWood') and x > 0.2 else 'wood' if m in ('Wood', 'DarkWood') else 'steel'
def revolver(m, x, z): return 'wood' if m == 'DarkWood' else 'steel'
def sawnoff(m, x, z): return 'wood' if m == 'Brown' else 'steel'
# name in the pack: scale to metres, grip (x, y, z), lean about the upright axis, the loose part by its reach along the gun
GUNS = {
    'AssaultRIfle_01_Cube.002': dict(name='ak', scale=0.062, grip=(-3.9, 19.85, -1.0), lean=0.043, role=ak, part=('akmag', lambda lo, hi, wood: wood and lo > -2.3)),
    'Shotgun_2': dict(name='shotgun', scale=0.072, grip=(-0.1, 0.0, 0.05), lean=0.0, role=shotgun, part=('pump', lambda lo, hi, wood: 3.2 < lo < 5.6 and hi < 6.2 and wood)),
    'Revolver_3': dict(name='revolver', scale=0.07, grip=(0.05, -6.015, 0.0), lean=0.0, role=revolver, size=0.5, part=('drum', lambda lo, hi, wood: 0.85 < lo < 0.95 and 1.6 < hi < 1.7)),
    'Shotgun_03_Cylinder': dict(name='sawnoff', scale=0.072, grip=(-5.4, 8.465, -2.6), lean=0.0, role=sawnoff, size=0.5, part=('barrels', lambda lo, hi, wood: hi > 0)),
}
WOODEN = ('Brown', 'Wood', 'DarkWood')

class Nodes:
    """Small expression layer over shader nodes."""
    def __init__(self, tree):
        self.t = tree; s = self.new('ShaderNodeSeparateXYZ'); self.t.links.new(self.new('ShaderNodeTexCoord').outputs['Object'], s.inputs[0]); self.x, self.y, self.z = s.outputs
        g = self.new('ShaderNodeSeparateXYZ'); self.t.links.new(self.new('ShaderNodeNewGeometry').outputs['Normal'], g.inputs[0]); self.side = g.outputs[1]
    def new(self, kind, **props):
        n = self.t.nodes.new(kind)
        for k, v in props.items(): setattr(n, k, v)
        return n
    def set(self, sock, v):
        if isinstance(v, bpy.types.NodeSocket): self.t.links.new(v, sock)
        else: sock.default_value = (*v, 1) if isinstance(v, tuple) and len(v) == 3 else v
    def m(self, op, a, b=0.0, clamp=False):
        n = self.new('ShaderNodeMath', operation=op, use_clamp=clamp); self.set(n.inputs[0], a); self.set(n.inputs[1], b); return n.outputs[0]
    def add(self, *v):
        r = v[0]
        for x in v[1:]: r = self.m('ADD', r, x)
        return r
    def mul(self, *v):
        r = v[0]
        for x in v[1:]: r = self.m('MULTIPLY', r, x)
        return r
    def sub(self, a, b): return self.m('SUBTRACT', a, b)
    def abs(self, a): return self.m('ABSOLUTE', a)
    def most(self, *v):
        r = v[0]
        for x in v[1:]: r = self.m('MAXIMUM', r, x)
        return r
    def ramp(self, v, lo, hi):
        n = self.new('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP'); self.set(n.inputs['Value'], v); up = lo < hi
        n.inputs['From Min'].default_value, n.inputs['From Max'].default_value = (lo, hi) if up else (hi, lo); n.inputs['To Min'].default_value, n.inputs['To Max'].default_value = (0, 1) if up else (1, 0); return n.outputs[0]
    def noise(self, scale, detail=3.0, stretch=(1, 1, 1), warp=0.0):
        p = self.new('ShaderNodeMapping'); self.t.links.new(self.new('ShaderNodeTexCoord').outputs['Object'], p.inputs['Vector']); p.inputs['Scale'].default_value = stretch
        n = self.new('ShaderNodeTexNoise'); self.set(n.inputs['Vector'], p.outputs[0]); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail; n.inputs['Distortion'].default_value = warp; return n.outputs['Fac']
    def mix(self, k, a, b):
        n = self.new('ShaderNodeMix', data_type='RGBA'); self.set(n.inputs[0], k); self.set(n.inputs[6], a); self.set(n.inputs[7], b); return n.outputs[2]
    def gain(self, c, k):
        n = self.new('ShaderNodeVectorMath', operation='SCALE'); self.set(n.inputs[0], c); self.set(n.inputs['Scale'], k); return n.outputs[0]
    def wear(self, radius):
        b = self.new('ShaderNodeBevel', samples=6); b.inputs['Radius'].default_value = radius; d = self.new('ShaderNodeVectorMath', operation='DOT_PRODUCT')
        self.t.links.new(b.outputs[0], d.inputs[0]); self.t.links.new(self.new('ShaderNodeNewGeometry').outputs['Normal'], d.inputs[1]); return self.m('SUBTRACT', 1.0, d.outputs['Value'], clamp=True), b.outputs[0]
    def ao(self, dist): n = self.new('ShaderNodeAmbientOcclusion', samples=12); n.inputs['Distance'].default_value = dist; return n.outputs['AO']
    # ---- shapes drawn on the sides of the gun
    def box(self, x0, x1, z0, z1, soft=0.0008):
        return self.mul(self.ramp(self.sub(self.abs(self.sub(self.x, (x0 + x1) / 2)), (x1 - x0) / 2), soft, -soft), self.ramp(self.sub(self.abs(self.sub(self.z, (z0 + z1) / 2)), (z1 - z0) / 2), soft, -soft))
    def spot(self, x, z, r, soft=0.0007):
        d = self.m('SQRT', self.add(self.m('POWER', self.sub(self.x, x), 2), self.m('POWER', self.sub(self.z, z), 2))); return self.ramp(d, r + soft, r - soft)
    def right(self): return self.ramp(self.side, -0.6, -0.8)  # the side that throws the empty cases
    def flat(self): return self.ramp(self.abs(self.side), 0.6, 0.8)
    def lines(self, v, gap, width): return self.ramp(self.abs(self.sub(self.m('FLOORED_MODULO', v, gap), gap / 2)), width, width * 0.45)

def surface(gun, role):
    mat = bpy.data.materials.new(f'{gun}_{role}'); mat.use_nodes = True; t = mat.node_tree; t.nodes.clear(); n = Nodes(t)
    ao = n.ao(0.05); cavity = n.ramp(n.ao(0.014), 0.8, 0.3); broad = n.noise(14, 4); fine = n.noise(260, 3); wear, rounded = n.wear(0.0022); metal = 0.0; up = down = 0.0; dark = 0.0; shine = 0.0
    if role in ('steel', 'magazine'):
        if role == 'magazine':  # pressed ribs that follow the curve
            s = n.sub(0.04, n.z); u = n.sub(n.x, n.add(0.150, n.mul(s, 0.17), n.mul(s, s, 1.6))); long = n.mul(n.ramp(n.z, 0.02, 0.012), n.ramp(n.z, -0.128, -0.116), n.flat())
            up = n.mul(n.most(*[n.ramp(n.abs(n.sub(u, k)), 0.0042, 0.0022) for k in (-0.017, 0.0, 0.017)]), long, 0.0016); down = n.mul(n.ramp(n.abs(n.add(n.z, -0.024)), 0.0012, 0.0005), 0.0008)
        elif gun == 'ak':
            side = n.flat(); pins = n.most(*[n.spot(x, z, 0.0034) for x, z in ((-0.032, 0.05), (-0.032, 0.078), (0.052, 0.0525), (0.074, 0.066), (0.098, 0.0525), (0.216, 0.052), (0.216, 0.079), (0.228, 0.066))])
            rings = n.most(*[n.sub(n.spot(x, z, 0.0046), n.spot(x, z, 0.0036)) for x, z in ((0.052, 0.0525), (0.074, 0.066), (0.098, 0.0525))])
            lever = n.mul(n.right(), n.most(n.mul(n.box(-0.004, 0.128, 0.0775, 0.0855), n.ramp(n.sub(n.z, n.mul(n.x, 0.045)), 0.0755, 0.0775)), n.spot(0.0, 0.0795, 0.0085), n.box(0.118, 0.126, 0.072, 0.0855)))
            port = n.mul(n.right(), n.box(0.112, 0.196, 0.0925, 0.107)); bolt = n.mul(port, n.ramp(n.z, 0.094, 0.0955)); dimple = n.mul(side, n.box(0.128, 0.182, 0.056, 0.0715, 0.002))
            ribs = n.mul(n.ramp(n.z, 0.093, 0.096), n.ramp(n.x, 0.1, 0.095), n.ramp(n.x, -0.012, -0.007), n.lines(n.x, 0.021, 0.0045)); seam = n.mul(n.ramp(n.abs(n.sub(n.z, 0.0905)), 0.0011, 0.0004), n.ramp(n.x, 0.2, 0.197)); stamp = n.mul(side, n.box(0.142, 0.17, 0.0605, 0.0672), n.lines(n.x, 0.0036, 0.0013), n.ramp(n.noise(330, 0), 0.4, 0.46))
            vent = n.mul(n.ramp(n.x, 0.402, 0.404), n.ramp(n.z, 0.088, 0.09), n.spot(0.43, 0.1, 0.0035)); up = n.add(n.mul(side, pins, 0.0011), n.mul(lever, 0.0018), n.mul(ribs, 0.0013)); down = n.add(n.mul(side, rings, 0.0006), n.mul(port, 0.003), n.mul(dimple, 0.0014), n.mul(seam, 0.0014), n.mul(stamp, 0.0004)); dark = n.most(n.mul(n.sub(port, bolt), 0.95), n.mul(seam, 0.8), n.mul(stamp, 0.6), vent); shine = bolt
        elif gun == 'revolver':
            side = n.flat(); pins = n.most(*[n.spot(x, z, 0.0026) for x, z in ((0.03, 0.03), (0.052, 0.019), (0.122, 0.022))]); slot = n.mul(pins, n.ramp(n.abs(n.sub(n.z, 0.0235)), 0.0009, 0.0005)); stamp = n.mul(side, n.box(0.165, 0.235, 0.063, 0.071), n.lines(n.x, 0.0042, 0.0014), n.ramp(n.noise(330, 0), 0.4, 0.46))
            up = n.mul(side, pins, 0.0007); down = n.add(n.mul(slot, side, 0.0008), n.mul(stamp, 0.0004)); dark = n.mul(stamp, 0.6)
        elif gun == 'sawnoff':
            side = n.flat(); frame = n.mul(side, n.sub(n.box(0.118, 0.232, 0.008, 0.034), n.box(0.1198, 0.2302, 0.0098, 0.0322))); scroll = n.mul(side, n.box(0.122, 0.228, 0.011, 0.031), n.ramp(n.abs(n.sub(n.m('FRACT', n.mul(n.noise(34, 1, warp=1.6), 7)), 0.5)), 0.09, 0.05))
            down = n.add(n.mul(frame, 0.0007), n.mul(scroll, 0.0005)); dark = n.most(n.mul(frame, 0.6), n.mul(scroll, 0.6))
        else:
            side = n.flat(); port = n.mul(n.right(), n.box(0.128, 0.214, 0.012, 0.036)); bolt = n.mul(port, n.ramp(n.z, 0.0145, 0.0165)); pins = n.most(*[n.spot(x, z, 0.0036) for x, z in ((0.084, -0.008), (0.112, -0.012), (0.232, -0.012))]); slot = n.mul(pins, n.ramp(n.abs(n.sub(n.z, -0.0105)), 0.0011, 0.0006))
            frame = n.mul(side, n.sub(n.box(0.07, 0.245, -0.019, 0.034), n.box(0.0718, 0.2432, -0.0172, 0.0322))); scroll = n.mul(side, n.box(0.07, 0.122, -0.002, 0.034), n.ramp(n.abs(n.sub(n.m('FRACT', n.mul(n.noise(34, 1, warp=1.6), 7)), 0.5)), 0.09, 0.05)); lift = n.mul(n.ramp(n.z, -0.024, -0.0255), n.box(0.12, 0.215, -0.05, 0.0), n.ramp(n.abs(n.y), 0.0085, 0.0078))
            up = n.mul(side, pins, 0.0009); down = n.add(n.mul(port, 0.003), n.mul(frame, 0.0007), n.mul(scroll, 0.0005), n.mul(slot, side, 0.0009), n.mul(lift, 0.002)); dark = n.most(n.mul(n.sub(port, bolt), 0.95), n.mul(frame, 0.6), n.mul(scroll, 0.6), n.mul(lift, 0.8)); shine = bolt
        cut = n.most(n.ramp(n.noise(60, 2, (1, 9, 7), 0.4), 0.665, 0.69), n.ramp(n.noise(54, 2, (7, 5, 1), 0.5), 0.68, 0.7)); pit = n.mul(n.ramp(n.noise(420, 2), 0.6, 0.72), n.ramp(broad, 0.5, 0.64)); turned = n.noise(500, 1, (0.06, 1, 1))
        edge = n.mul(n.ramp(wear, 0.015, 0.13), n.ramp(n.noise(70, 4), 0.34, 0.58)); worn = n.m('ADD', n.add(n.mul(edge, 0.95), n.mul(shine, 0.8)), n.add(n.mul(cut, 0.16), n.mul(n.ramp(up, 0.0007, 0.0012), n.ramp(fine, 0.45, 0.6), 0.5) if role == 'magazine' or gun == 'ak' else 0.0), clamp=True)
        grime = n.m('MULTIPLY', n.add(n.mul(cavity, 0.9), n.mul(pit, 0.55)), n.ramp(n.noise(40, 4), 0.32, 0.6), clamp=True)
        col = n.gain(n.mix(broad, (0.056, 0.06, 0.069), (0.1, 0.102, 0.11)), n.add(0.72, n.mul(fine, 0.35), n.mul(turned, 0.25))); col = n.mix(worn, col, (0.47, 0.465, 0.45)); col = n.mix(n.mul(grime, 0.8), col, n.mix(fine, (0.05, 0.027, 0.014), (0.13, 0.062, 0.028)))
        rough = n.add(0.36, n.mul(broad, 0.17), n.mul(fine, 0.12), n.mul(grime, 0.35), n.mul(worn, -0.14)); metal = n.sub(1.0, n.mul(grime, 0.8)); height = n.add(n.mul(cut, -0.00012), n.mul(pit, -0.0002), n.mul(fine, 0.00005))
    elif role in ('wood', 'pump'):
        ring = n.m('SINE', n.mul(n.noise(9, 3, (0.32, 4, 3.2), 0.8), 62)); pore = n.noise(210, 3, (0.045, 1.6, 1.6)); grain = n.m('ADD', n.add(0.12, n.mul(ring, 0.2)), n.mul(pore, 0.75), clamp=True); scar = n.ramp(n.noise(34, 3, (1.4, 5, 4), 0.5), 0.67, 0.695)
        if role == 'pump': down = n.mul(n.lines(n.x, 0.0135, 0.0036), n.ramp(n.x, 0.272, 0.276), n.ramp(n.x, 0.43, 0.426), 0.0022); dark = n.mul(n.ramp(down, 0.0008, 0.002), 0.55)
        elif gun == 'ak': seam = n.mul(n.ramp(n.abs(n.sub(n.z, 0.0895)), 0.0016, 0.0006), n.ramp(n.x, 0.25, 0.26)); swell = n.mul(n.flat(), n.box(0.285, 0.385, 0.066, 0.0705, 0.0015)); down = n.add(n.mul(seam, 0.0018), n.mul(swell, 0.0016)); dark = n.most(n.mul(seam, 0.85), n.mul(swell, 0.35))
        else:
            check = n.mul(n.flat(), n.box(-0.024, 0.02, -0.04, 0.026, 0.0006) if gun == 'revolver' else n.box(-0.022, 0.05, -0.022, 0.024, 0.0006)); down = n.mul(check, n.most(n.lines(n.add(n.x, n.z), 0.0036, 0.0011), n.lines(n.sub(n.x, n.z), 0.0036, 0.0011)), 0.0007); dark = n.mul(n.ramp(down, 0.0002, 0.0006), 0.55)
        deep, light = ((0.052, 0.017, 0.007), (0.27, 0.098, 0.034)) if gun == 'ak' else ((0.036, 0.014, 0.007), (0.2, 0.086, 0.036))
        rub = n.m('ADD', n.mul(n.ramp(wear, 0.015, 0.14), n.ramp(n.noise(48, 3), 0.36, 0.6)), n.mul(scar, 0.6), clamp=True)
        col = n.gain(n.mix(grain, deep, light), n.add(0.65, n.mul(broad, 0.7))); col = n.mix(n.mul(rub, 0.7), col, (0.36, 0.2, 0.1)); col = n.mix(n.mul(cavity, 0.7), col, (0.014, 0.008, 0.005))
        rough = n.add(0.34, n.mul(pore, 0.18), n.mul(scar, 0.25), n.mul(broad, 0.14), n.mul(rub, 0.12)); height = n.add(n.mul(grain, 0.00016), n.mul(scar, -0.0004), n.mul(broad, 0.0004))
    else:
        if role == 'grip': check = n.mul(n.flat(), n.ramp(n.z, 0.006, 0.004), n.ramp(n.z, -0.063, -0.061)); up = n.mul(check, n.sub(1.0, n.most(n.lines(n.add(n.mul(n.x, 0.9), n.z), 0.0046, 0.0015), n.lines(n.sub(n.mul(n.x, 0.9), n.z), 0.0046, 0.0015))), 0.0008)
        else: down = n.mul(n.lines(n.z, 0.0085, 0.0022), 0.0016); dark = n.mul(n.ramp(down, 0.0005, 0.0014), 0.6)
        col = n.gain(n.mix(broad, (0.02, 0.0185, 0.0175), (0.042, 0.038, 0.035)), n.add(0.75, n.mul(fine, 0.5))); col = n.mix(n.mul(n.ramp(wear, 0.02, 0.15), 0.45), col, (0.13, 0.12, 0.11)); rough = n.add(0.55, n.mul(broad, 0.15), n.mul(fine, 0.12)); height = n.mul(fine, 0.00012)
    col = n.mix(n.m('MULTIPLY', dark, 1.0, clamp=True), col, (0.008, 0.007, 0.006)); rough = n.m('ADD', rough, n.mul(dark, 0.25), clamp=True)
    bump = n.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 1; bump.inputs['Distance'].default_value = 1; n.set(bump.inputs['Height'], n.sub(n.add(height, up), down)); t.links.new(rounded, bump.inputs['Normal'])
    b = n.new('ShaderNodeBsdfDiffuse', name='B'); t.links.new(bump.outputs[0], b.inputs['Normal']); c = n.new('ShaderNodeEmission', name='C'); n.set(c.inputs[0], col)
    mixed = n.new('ShaderNodeCombineColor'); [n.set(s, v) for s, v in zip(mixed.inputs, (ao, rough, metal))]; a = n.new('ShaderNodeEmission', name='A'); t.links.new(mixed.outputs[0], a.inputs[0])
    p = n.new('ShaderNodeBsdfPrincipled', name='P'); n.set(p.inputs['Base Color'], col); n.set(p.inputs['Roughness'], rough); n.set(p.inputs['Metallic'], metal); t.links.new(bump.outputs[0], p.inputs['Normal'])
    n.new('ShaderNodeOutputMaterial', name='O'); n.new('ShaderNodeTexImage', name='I'); return mat

def only(ob):
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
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

out, made = [], {}
for source, g in GUNS.items():
    ob = bpy.data.objects[source]; me = ob.data; me.transform(ob.matrix_world); ob.matrix_world.identity(); ob.parent = None
    x, y, z = g['grip']; me.transform(Matrix.Scale(g['scale'], 4) @ Matrix.Rotation(-g['lean'], 4, 'Z') @ Matrix.Translation((-x, -y, -z)))
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me)
    while me.uv_layers: me.uv_layers.remove(me.uv_layers[0])
    me.uv_layers.new(name='atlas'); only(ob); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(50), island_margin=0.001); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(margin=0.005, rotate=True); bpy.ops.object.mode_set(mode='OBJECT')
    bm.free(); bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); names = [m.name.split('.')[0].split('_')[0] for m in me.materials]; loose = set(); label, wanted = g['part']
    for fs in pieces(bm):
        xs = [v.co.x / g['scale'] + x for f in fs for v in f.verts]
        if wanted(min(xs), max(xs), all(names[f.material_index] in WOODEN for f in fs)): loose |= {f.index for f in fs}
    assert loose, f'{label} not found'
    roles = []; tag = []
    for f in bm.faces:
        c = f.calc_center_median(); r = g['role'](names[f.material_index], c.x, c.z)
        if r not in roles: roles.append(r)
        tag.append(roles.index(r))
    for f, k in zip(bm.faces, tag): f.material_index = k
    mats = [surface(g['name'], r) for r in roles]; made[g['name']] = []
    for name, keep in ((g['name'], lambda i: i not in loose), (label, lambda i: i in loose), (g['name'] + '_lod', lambda i: True)):
        b2 = bm.copy(); b2.faces.ensure_lookup_table(); bmesh.ops.delete(b2, geom=[f for f in b2.faces if not keep(f.index)], context='FACES'); m2 = bpy.data.meshes.new(name); b2.to_mesh(m2); b2.free()
        for m in mats: m2.materials.append(m)
        o = bpy.data.objects.new(name, m2); SC.collection.objects.link(o); only(o)
        for p in m2.polygons: p.use_smooth = True
        if name.endswith('_lod'): bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40))
        else:
            b = o.modifiers.new('b', 'BEVEL'); b.width = 0.0016; b.segments = 2; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(28); b.use_clamp_overlap = True; o.modifiers.new('w', 'WEIGHTED_NORMAL').keep_sharp = True; made[g['name']].append(o)
        o.modifiers.new('t', 'TRIANGULATE').keep_custom_normals = True
        for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
        m2 = o.data; uv = m2.uv_layers[0].data; r = dict(group=name, surface=g['name'], pos=[], nor=[], uv=[])
        for li, l in enumerate(m2.loops):
            c, k = m2.vertices[l.vertex_index].co, m2.corner_normals[li].vector; r['pos'] += [round(-c.y, 5), round(c.z, 5), round(-c.x, 5)]; r['nor'] += [round(-k.y, 4), round(k.z, 4), round(-k.x, 4)]; r['uv'] += [round(uv[li].uv[0], 5), round(1 - uv[li].uv[1], 5)]
        out.append(r); print('PART', name, 'tris', len(r['pos']) // 9, *[f'{a} {min(r["pos"][i::3]):.3f} {max(r["pos"][i::3]):.3f}' for i, a in enumerate('xyz')])
    bm.free()
json.dump(out, open(f'{WORK}/armoury.json', 'w'))
for o in list(SC.objects): o.hide_render = True

def route(which):
    for m in bpy.data.materials:
        if m.node_tree and 'O' in m.node_tree.nodes: m.node_tree.links.new(m.node_tree.nodes[which].outputs[0], m.node_tree.nodes['O'].inputs['Surface'])
if len(REST) > 1:  # a quick look instead of the bake
    route('P'); w = bpy.data.worlds.new('w'); SC.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.5, .53, .58, 1); s = bpy.data.lights.new('s', 'AREA'); s.energy = 22; s.size = 0.7; so = bpy.data.objects.new('s', s); so.location = (0.5, -1.1, 1.0); so.rotation_euler = (math.radians(50), 0, math.radians(15)); SC.collection.objects.link(so)
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = 1.12; co = bpy.data.objects.new('c', c); co.location = (0.24, -2, -0.12); co.rotation_euler = (math.pi / 2, 0, 0); SC.collection.objects.link(co); SC.camera = co
    for k, obs in enumerate(made.values()):
        for o in obs: o.hide_render = False
        co.location.z = 0.0; SC.cycles.samples = 8; SC.cycles.use_denoising = True; SC.render.resolution_x, SC.render.resolution_y = 1500, 420; SC.render.filepath = f'{REST[1]}{k}.png'; bpy.ops.render.render(write_still=True)
        for o in obs: o.hide_render = True
else:
    only_these = os.environ.get('ONLY'); small = {g['name']: g.get('size', 1) for g in GUNS.values()}
    for gun, obs in made.items():
        if only_these and gun not in only_these.split(','): continue
        for name, which, kind, samples, colour in (('nor', 'B', 'NORMAL', 5, False), ('arm', 'A', 'EMIT', 8, False), ('diff', 'C', 'EMIT', 6, True)):
            img = bpy.data.images.new(name, int(SIZE * small[gun]), int(SIZE * small[gun]), alpha=False); img.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'; img.generated_color = (0.5, 0.5, 1, 1) if kind == 'NORMAL' else (0.1, 0.1, 0.1, 1); route(which); SC.cycles.samples = samples
            for m in bpy.data.materials:
                if m.node_tree and 'I' in m.node_tree.nodes: m.node_tree.nodes['I'].image = img; m.node_tree.nodes.active = m.node_tree.nodes['I']
            for o in obs: o.hide_render = False; only(o); bpy.ops.object.bake(type=kind, use_clear=False, margin=8); o.hide_render = True  # each part alone, so the magazine well is not black
            img.filepath_raw = f'{WORK}/armoury_{gun}_{name}.png'; img.file_format = 'PNG'; img.save(); print('BAKED', gun, name, f'{time.time() - T0:.0f}s', flush=True)
