"""Run by places.mjs: blender -b -P places.py -- <unpacked packs> <work folder>
Colours, sizes and joins the parts of the Fab packs into the models of the two bot maps: place_town.glb and place_castle.glb.
None of the packs came with its pictures, so every material has one of our own colours; the renderer adds stone, grain and rust."""
import bpy, glob, json, math, sys
from mathutils import Matrix, Vector

SRC, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
rgb = lambda h: tuple(((int(h[i:i + 2], 16) / 255 + 0.055) / 1.055) ** 2.4 if int(h[i:i + 2], 16) > 10 else int(h[i:i + 2], 16) / 3294.6 for i in (1, 3, 5)) + (1.0,)

# "Military Free" names a palette picture that is not in the pack. These are our own colours for its squares, 16 to a side.
OLIVE, DARK, KHAKI, SAND, STEEL, BLACK, PINE = '#5d6140', '#444831', '#857a55', '#a58a5c', '#6b6c68', '#282827', '#8a6a42'
SQUARES = {(11, 5): DARK, (11, 6): OLIVE, (12, 4): DARK, (12, 5): DARK, (12, 6): KHAKI, (12, 7): '#d8cfae', (13, 0): BLACK, (13, 1): '#33342f', (13, 2): '#45463d', (13, 3): STEEL, (13, 4): PINE, (13, 5): '#b5452e', (13, 6): '#ddd5bd',
           (13, 9): '#6a6547', (13, 10): STEEL, (13, 11): '#c9b27a', (13, 15): '#6f5233', (14, 0): BLACK, (14, 1): '#2f302d', (14, 2): '#4d5140', (14, 3): '#565a45', (14, 4): '#9a8a5a', (14, 9): '#7b7752', (14, 11): '#5c452c', (14, 15): '#57513a',
           (7, 0): '#5a4127', (7, 4): '#8d8468', (7, 5): '#a08d64', (8, 0): OLIVE, (9, 0): SAND, (9, 1): '#93794f', (9, 5): '#87a0a8'}
MILITARY = ['Barrel_005', 'Barrier_004', 'Barrier_006', 'Barrier_007', 'Barrier_015', 'Box_003', 'Box_005', 'Box_022', 'Generator_004', 'Hedgehog_001', 'Helicopter_001', 'Hummer_003', 'Machine_gun_004', 'Mortar_001', 'Radiostation_001', 'Table_002', 'Tank_006', 'Tent_002', 'Tent_010', 'Tires_001', 'Tower_003', 'Target_001']

def fresh(): bpy.ops.wm.read_factory_settings(use_empty=True)
def load(f):
    was = set(bpy.data.objects); bpy.ops.import_scene.fbx(filepath=f); bpy.context.view_layer.update()
    return [o for o in bpy.data.objects if o not in was]
def join(objs, name, centre=True):
    """One mesh in world space, centred, with its foot at zero."""
    parts = [o for o in objs if o.type == 'MESH']
    for o in parts: m = o.matrix_world.copy(); o.data = o.data.copy(); o.data.transform(m); o.parent = None; o.matrix_world = Matrix()
    for o in objs:
        if o.type != 'MESH': bpy.data.objects.remove(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts: o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.name = o.data.name = name; settle(o, centre); return o
def settle(o, centre):
    P = [v.co for v in o.data.vertices]; lo = [min(p[k] for p in P) for k in range(3)]; hi = [max(p[k] for p in P) for k in range(3)]
    if centre: o.data.transform(Matrix.Translation((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2])))
    print('SIZE', o.name, [round(hi[k] - lo[k], 2) for k in (0, 2, 1)], sum(len(p.vertices) - 2 for p in o.data.polygons), 'tris')
def tint(o, colour, surface=lambda name: 0):
    """A colour for every corner instead of a picture, and in its fourth part what it is made of. `colour(polygon, material name, u, v)`"""
    d, uv = o.data, o.data.uv_layers.active.data; names = [m.name if m else '' for m in d.materials] or ['']
    # Work every colour out first: adding a layer moves the picture coordinates in memory.
    want = []
    for p in d.polygons:
        n = len(p.loop_indices); m = names[p.material_index]; want.append(rgb(colour(p, m, sum(uv[l].uv[0] for l in p.loop_indices) / n, sum(uv[l].uv[1] for l in p.loop_indices) / n))[:3] + ((surface(m) * 32 + 16) / 255,))
    col = d.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
    for p, c in zip(d.polygons, want):
        for l in p.loop_indices: col.data[l].color = c
    while d.uv_layers: d.uv_layers.remove(d.uv_layers[0])
    d.materials.clear(); d.color_attributes.active_color = d.color_attributes['Color']; d.color_attributes.render_color_index = 0
def write(name, **k):
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/{name}.glb', export_format='GLB', export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_yup=True, **k)

NAMED = {'Concrete': '#9a9184', 'Aluminium': '#a3a4a0', 'Galvanised': '#8d9090', 'Rust_Bar': '#6e3d24', 'Steel_Dark': '#3b3c3d', 'Plastic_Black': '#26282a', 'Rubber': '#232322', 'Render_Grey': '#9d968a', 'Tin_Paint_Green': '#4f7a5c', 'Tin_Zinc': '#94948c', 'Tin_Rust': '#80492b', 'Tin_Paint_Blue': '#3f7396', 'Tin_Paint': '#a8503a',
         'Weathered_Grey': '#81766a', 'Wood_Paint_Blue': '#3c6d8a', 'Wood_Paint_Green': '#4d7358', 'Rough_Sawn': '#a07c50', 'Wood': '#86643f', 'Bark': '#5a4230', 'Plastic_Red': '#b23a2c', 'Trash_Bag': '#24262a', 'Paper': '#c3b292', 'Cardboard': '#a98558', 'Cloth_White': '#ddd8cb', 'Cloth_Stripe': '#b9694c', 'Cloth_Teal': '#2f7f80',
         'Blanket': '#8d4a3c', 'Ticking': '#c9c3b2', 'Denim': '#40597a', 'Mustard': '#c5952f', 'Cloth_Pink': '#c9798a', 'Floral_Blue': '#5d7fa6', 'Floral': '#c46f5e', 'Cloth_Red': '#a93226', 'Check': '#7d5b7d', 'Brick': '#a9573a', 'Brass': '#b08d45', 'Gas_Blue': '#3b6f9d', 'Hose': '#c86a2c', 'Window_Dark': '#1d2428', 'Glass_Window': '#4d5a5c', 'Meter': '#8f9490',
         'Porcelain': '#6f4a35', 'PVC': '#c9c2b0', 'Leaf_Dry': '#a88f55', 'Turquoise': '#3aa39a', 'White_Aged': '#cfc9ba', 'Plastic_Blue': '#2f6eac', 'Bulb': '#f3e3b4', 'Tape': '#1f2021', 'Print': '#d8d0bc', 'Bottle_Green': '#38593c', 'Bottle_Amber': '#6f4319', 'Door_Blue': '#34627f', 'Door_Green': '#3f6b4d', 'Grass': '#8d9350', 'Rail_Yellow': '#d1a02c', 'Soot': '#221f1c',
         'Plastic_Yellow': '#d3a429', 'Enamel_Blue': '#33608f', 'Enamel_White': '#d9d6cc', 'Rope': '#a89066', 'Mat_Woven': '#b89a5e', 'Mortar': '#a59d90', 'Banana': '#6f9a45', 'Tropical': '#4f7f3e', 'Snake': '#5d8249', 'Stem': '#7a9248', 'Plastic_Green': '#3f8a52', 'Soil': '#4d3626', 'Paint_Green': '#7fa58a', 'Paint_Blue': '#7ba6b8', 'Paint_Pink': '#cf9287', 'Paint_Yellow': '#d9b568',
         'Paint_White': '#d9d0bd', 'Fibre_Cement': '#9c988f', 'Stone': '#85807a', 'Sand': '#c9a873', 'Tarp_Blue': '#2f6fa8', 'Mud': '#6b4028', 'Earth': '#8a5436', 'Plaster_Inner': '#b9ad98', 'Window_Grey': '#6d7273', 'Tank_Black': '#2b2d2f', 'Tank_Blue': '#2f62a0', 'Tarp_Orange': '#c8682a', 'Tarp_Silver': '#9aa0a3', 'Water': '#4c5a58', 'Timber': '#8a6a45', 'Flower': '#c84f5e', 'Petal': '#c84f5e'}
CASTLE_COLOURS = {'Bark': '#6b5a44', 'End_Grain': '#b08a58', 'Iron_Bright': '#8b8d8e', 'Iron': '#3a3a3a', 'Oak_Pale': '#a1804f', 'Oak_Dark': '#5a4028', 'Oak_Grey': '#81715b', 'Oak': '#6f5132', 'Void': '#14110f', 'Mud': '#6b5138', 'Arms': '#8c2020', 'Brass': '#b08d45', 'Leather': '#6a4527', 'Water': '#26302e', 'Apple': '#a83a26', 'Hessian': '#a68d62', 'Wicker': '#9c7743',
          'Crust': '#b0763a', 'Linen': '#d6ccb4', 'Fur': '#6d5540', 'Wool': '#4e6a48', 'Rope': '#a89066', 'Hay': '#c2a04e', 'Straw': '#c7a95c', 'Mortar': '#8f8878', 'Stone_Coursed': '#a39a88', 'Stone_Dark': '#7d776b', 'Stone_Dressed': '#b8ae99', 'Stone_Floor': '#8f887a', 'Stone_Grey': '#97928a', 'Stone_Moss': '#828468', 'Stone_Warm': '#b19f80', 'Stone': '#9b9484',
          'Ash': '#5a5653', 'Coal': '#1c1b1b', 'Embers': '#d8541a', 'Canvas': '#b04a34', 'Flame': '#ffae42', 'Limewash': '#d2c8b2', 'Cobble': '#7c776d', 'Earthenware': '#9a5632', 'Cheese': '#d0a546', 'Road': '#7a5f42', 'Pewter': '#8e8f8c', 'Slate_Blue': '#4d5862', 'Slate': '#5b5f62', 'Grain': '#c9a860', 'Wax': '#e2d6b0', 'Turf': '#6a6f3c'}
def pick(table, m):
    hit = [k for k in table if k.lower() in m.lower()]
    if not hit: print('NOCOLOUR', m); return '#9a8f80'
    return table[max(hit, key=len)]
# What a surface is, for the wear that render/place.ts adds: 0 plain, 1 stone, 2 wood, 3 plaster and concrete, 4 sheet metal, 5 iron, 6 slate, 7 brick.
STUFF = [(1, ('Stone', 'Mortar', 'Limewash', 'Cobble')), (2, ('Wood', 'Oak', 'Rough_Sawn', 'Bark', 'Timber')), (3, ('Paint_Pink', 'Paint_Green', 'Paint_Yellow', 'Paint_White', 'Wall_Paint', 'Plaster', 'Concrete', 'Render_', 'Fibre_Cement')), (4, ('Tin_', 'Galvanised')), (5, ('Metal', 'Iron', 'Pewter', 'Brass')), (6, ('Slate',)), (7, ('Brick',))]
def stuff(m):
    if 'Wood_Paint' in m: return 2
    return next((n for n, keys in STUFF if any(k in m for k in keys)), 0)

KIT = {'f05': NAMED, 'f16': CASTLE_COLOURS}
def piece(kit, f, x=0, y=0, z=0, turn=0, lod=2, cut=None):
    """One model of a kit, moved into place. Blender's axes: z is up and the front looks towards -y. `cut` drops the faces it says yes to."""
    objs = load(glob.glob(f'{SRC}/{kit}*/fbx/SM_{kit.upper()}_{f}.fbx')[0]); keep = [o for o in objs if o.type == 'MESH' and not o.name.startswith('UCX') and f'LOD{lod}' in o.name]
    at = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(turn), 4, 'Z')
    for o in keep:
        o.data = o.data.copy(); o.data.transform(o.matrix_world); o.parent = None; o.matrix_world = Matrix()
        if cut:
            import bmesh
            b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.delete(b, geom=[p for p in b.faces if cut(p.calc_center_median(), p.normal)], context='FACES'); b.to_mesh(o.data); b.free()
        o.data.transform(at)
    for o in objs:
        if o not in keep: bpy.data.objects.remove(o)
    return keep
def model(kit, name, *parts, centre=False):
    o = join([o for p in parts for o in p], name, centre); tint(o, lambda p, m, u, v: pick(KIT[kit], m), stuff); return o

def military():
    for n in MILITARY:
        o = join(load(glob.glob(f'{SRC}/military/**/Separate_Assets_fbx/{n}.fbx', recursive=True)[0]), n.lower() if n in ('Tent_010', 'Barrier_004', 'Barrier_015', 'Barrier_007', 'Box_005', 'Box_022') else n.rsplit('_', 1)[0].lower())
        # The aid tent's cross is a protected sign, and this one is a store: its roof is plain canvas.
        plain = {(13, 9), (13, 10), (13, 12), (13, 15), (14, 9)} if n == 'Tent_002' else ()
        tint(o, lambda p, m, u, v: KHAKI if m.startswith('Picture') or (int(u * 16), int(v * 16)) in plain else SQUARES.get((int(u * 16), int(v * 16)), '#5a5b4e'))

def rocks():
    """Real stones: the pack's pictures are far too large for a phone, so each corner keeps the colour it had in them."""
    f = glob.glob(f'{SRC}/rocks/**/SM_Rock_01.fbx', recursive=True)[0]; load(f)
    for n, size in ((1, 0.62), (4, 0.6), (6, 0.62)):
        o = next(q for q in bpy.data.objects if q.name.startswith(f'SM_LittleRock_0{n}')); o = join([o], f'rock_{n}'); o.data.transform(Matrix.Scale(size, 4))
        img = bpy.data.images.load(glob.glob(f'{SRC}/rocks/**/T_LittleRock_0{n}_GreenMoss_BaseColor.png', recursive=True)[0]); img.scale(256, 256); px = list(img.pixels); hexed = lambda c: '#%02x%02x%02x' % tuple(int(min(1, max(0, v) * 1.7 + 0.06) * 255) for v in c)
        def seen(p, m, u, v): i = (int(v % 1 * 255) * 256 + int(u % 1 * 255)) * 4; return hexed(px[i:i + 3])
        tint(o, seen); bpy.data.images.remove(img)
    for q in [q for q in bpy.data.objects if q.name.startswith('SM_LittleRock')]: bpy.data.objects.remove(q)

# ---- The town, from "F05". The kit has four levels of detail; the third is right for a phone and still has corrugated tin and hollow bricks.
W = lambda f, *a, **k: piece('f05', f'Wall_{f}_3m', *a, **k)
F05 = lambda f, *a, **k: piece('f05', f, *a, **k)
def house(name, front, back='Brick_Hollow_Concrete_Frame', left='Brick_Hollow_Concrete_Frame', right='Brick_Hollow_Concrete_Frame', leaf='Door_Leaf_Steel_Blue', floors=1, extra=(), lod=2):
    """A shut house, 6 m by 6 m, two sections to a side: something to fight round, not to hide in."""
    P = []
    for n in range(floors):
        z = 3 * n
        for i, x in enumerate((-1.5, 1.5)):
            f = front[i] if n == 0 else ('Brick_Hollow_Window_High' if i else 'Brick_Hollow_Concrete_Frame')
            P += [W(f, x, -3, z, 0, lod=lod), W(back, -x, 3, z, 180, lod=lod), W(right, 3, x, z, 90, lod=lod), W(left, -3, -x, z, -90, lod=lod)]
            if 'Door' in f: P.append(F05(leaf, x - 0.4, -2.93, z + 0.02, 0))
            P += [F05('Slab_Laje_Concrete_3m', x, y, z + 2.88 - 0.01 * (y == 0)) for y in (-3, 0)]
    top = 3 * floors
    for x in (-1.5, 1.5) if lod == 2 else (): P += [F05('Parapet_Brick_Laje_3m', x, -3, top), F05('Parapet_Brick_Laje_B_3m', -x, 3, top, 180)]
    model('f05', name, *P, *[F05(f, x, y, top + z, turn) for f, x, y, z, turn in extra])
def town():
    tank = lambda c, x, y: (('Stand_Tank_Brick_Piers', x, y, 0, 0), (f'Tank_Water_{c}_500L', x, y, 0.69, 0))
    house('house_pink', ('Rendered_Painted_Pink_Door', 'Rendered_Painted_Pink_Window'), left='Rendered_Painted_Pink', right='Rendered_Painted_Pink', extra=tank('Blue', 1.4, 1.2))
    house('house_yellow', ('Rendered_Painted_Yellow_Window', 'Rendered_Painted_Yellow_Door'), leaf='Door_Leaf_Steel_Green', extra=(('Satellite_Dish_60cm', -1.8, 0.5, 0, 20), ('Column_Stub_Rebar_Starter_Bars', 2.6, 2.4, 0, 0)))
    house('house_blue', ('Rendered_Two_Tone_Window', 'Rendered_Two_Tone_Door'), leaf='Door_Leaf_Steel_Blue', extra=(*tank('Black', -1.5, 1), ('Antenna_TV_Mast', 2, 1.6, 0, 0)))
    house('house_green', ('Rendered_Painted_Green_Door', 'Rendered_Painted_Green'), left='Rendered_Painted_Green', right='Rendered_Painted_Green', leaf='Door_Leaf_Steel_Green', extra=(('Laundry_Line_Clothes_3m', 0, 0.6, 1.9, 0), ('Post_Laundry_Tin_Foot', -1.5, 0.6, 0, 0), ('Post_Laundry_Tin_Foot', 1.5, 0.6, 0, 0)))
    house('house_tall', ('Brick_Hollow_Door_Steel', 'Brick_Hollow_Window_Basculante'), floors=2, extra=(*tank('Blue', 1.4, 1.4), ('Column_Stub_Rebar_Starter_Bars', -2.6, 2.5, 0, 0), ('Column_Stub_Rebar_Starter_Bars', 2.6, -2.4, 0, 0)))
    # The same houses, simpler, for the streets beyond the wall.
    house('far_pink', ('Rendered_Painted_Pink_Door', 'Rendered_Painted_Pink_Window'), 'Rendered_Painted_Pink', 'Rendered_Painted_Pink', 'Rendered_Painted_Pink', extra=tank('Blue', 1.4, 1.2), lod=3)
    house('far_yellow', ('Rendered_Painted_Yellow_Window', 'Rendered_Painted_Yellow_Door'), 'Rendered_Painted_Green', extra=(('Antenna_TV_Mast', 2, 1.6, 0, 0),), lod=3)
    house('far_tall', ('Brick_Hollow_Door_Steel', 'Brick_Hollow_Window_High'), floors=2, extra=tank('Black', -1.5, 1), lod=3)
    # The shack's side walls are high at the front: one is turned inside out to stand on the other side, as tin allows.
    model('f05', 'shack', F05('Shack_Tin_Wall_Door_3m6', 0, -1.5), F05('Shack_Tin_Wall_Back_3m6', 0, 1.45, 0, 180, lod=3), F05('Shack_Tin_Wall_Side_3m', 1.75, 0, 0, SIDE, lod=3), F05('Shack_Tin_Wall_Side_Window_3m', -1.75, 0, 0, SIDE, lod=3), F05('Shack_Tin_Roof_3m6', 0, -1.5), F05('Door_Leaf_Shack_Planks', -0.4, -1.45, 0.02))
    for name, f in {'wall_brick': 'Wall_Brick_Hollow_Concrete_Frame_3m', 'wall_pink': 'Wall_Rendered_Painted_Pink_3m', 'wall_green': 'Wall_Rendered_Painted_Green_3m', 'awning': 'Awning_Tin_Shop_3m', 'cables': 'Cable_Bundle_Span_7m', 'laundry': 'Laundry_Line_Clothes_3m', 'sheets': 'Laundry_Line_Bedsheet_3m'}.items(): model('f05', name, F05(f))
    for name, f in {'kitchen': 'Shelter_Kitchen_Corrugated_3m6', 'tarp': 'Shelter_Tarp_Timber_Frame_3m', 'pole': 'Pole_Utility_Cable_Tangle', 'bricks': 'Bricks_Hollow_Stack', 'cement': 'Bags_Cement_Stack', 'sandpile': 'Sand_Pile_Shovel', 'post': 'Post_Laundry_Tin_Foot', 'banana': 'Plant_Banana_Clump', 'bucket_plant': 'Plant_Bucket_Tropical', 'tyre_flowers': 'Planter_Tyre_Flowers', 'tap': 'Water_Standpipe_Two_Taps', 'chair': 'Chair_Monobloc_Blue', 'white_chair': 'Chair_Monobloc_White',
                    'plastic_table': 'Table_Monobloc', 'cloth_table': 'Table_Timber_Oilcloth', 'bench': 'Bench_Plank_On_Bricks', 'milk_crate': 'Crate_Milk_Blue', 'bottles': 'Crate_Bottles_Red', 'can_yellow': 'Jerrycan_Yellow_20L', 'can_blue': 'Jerrycan_Blue_20L', 'gas': 'Bottle_Gas_13kg', 'firewood': 'Firewood_Stack', 'stonewall': 'Wall_Retaining_Stone_3m', 'tank_blue': 'Tank_Water_Blue_500L', 'tank_black': 'Tank_Water_Black_500L'}.items(): model('f05', name, F05(f), centre=True)

# ---- The castle, from "F16". Its leaves, ivy and grass are cut out of pictures the pack lacks, so none of them are used.
C = lambda f, *a, **k: piece('f16', f, *a, **k)
def castle():
    outer = lambda c, n: (c.y < 0.35 and n.y < -0.5) or c.z < -0.05  # nobody sees the far face
    model('f16', 'curtain', C('Curtain_Wall_10m', -5, -2.5, 0, 0, cut=outer))
    model('f16', 'round_tower', C('Tower_Round_r400', cut=lambda c, n: c.z < -0.2), C('Roof_Cone_Slate_r470', 0, 0, CONE))
    model('f16', 'gatehouse', C('Gatehouse_Block', 0, -9.9, 0, 0, 3, cut=lambda c, n: c.z < -0.3), C('Portcullis_Oak_Iron', 0, PORT, 0, 0), *[C('Gate_Drum_r290', x, -9.9 + DRUM, 0, 0, 3, cut=lambda c, n: c.z < -0.3) for x in (-DX, DX)], *[C('Roof_Cone_Slate_r350_Flagstaff', x, -9.9 + DRUM, DTOP) for x in (-DX, DX)])
    model('f16', 'inner', C('Curtain_Wall_5m', -2.5, -1.25, 0, 0, cut=lambda c, n: c.z < -0.05))
    model('f16', 'smithy', C('Smithy_Lean_To_Frame'), C('Forge_Stone_Hearth', -1.2, -0.1), C('Bellows_Great_Leather', 0.75, -0.6), C('Rack_Tools_Smithy_Wall', 1.4, 0, 1.7))
    model('f16', 'leanto', C('Smithy_Lean_To_Frame')); model('f16', 'fire', C('Fire_Logs_Firedogs', lod=1)); model('f16', 'drape', C('Banner_Gate_Arms', lod=1)); model('f16', 'arms', C('Shield_Gate_Arms_Large', lod=1)); model('f16', 'sconce', C('Torch_Sconce_Wall')); model('f16', 'buttress', C('Wall_Buttress_Flat')); model('f16', 'spears', C('Rack_Spears_Wall'))
    model('f16', 'chest', C('Chest_Iron_Bound_Body'), C('Chest_Iron_Bound_Lid', 0, 0.27, 0.42))
    for name, f in {'well': 'Well_Stone_Windlass', 'stall': 'Market_Stall_Bread_Cheese', 'cart': 'Cart_Two_Wheel', 'haycart': 'Cart_Two_Wheel_Hay_Loaded', 'cask': 'Barrel_Oak_Hooped', 'rain': 'Barrel_Rainwater_Open', 'crate': 'Crate_Timber', 'sacks': 'Sacks_Grain_Tied_Pair', 'sack': 'Sack_Grain_Open', 'apples': 'Basket_Wicker_Apples', 'anvil': 'Anvil_On_Oak_Stump', 'grindstone': 'Grindstone_Cradle_Crank', 'trough': 'Trough_Quench_Oak', 'trestle': 'Table_Trestle_Oak',
                    'settle': 'Bench_Oak', 'stool': 'Stool_Round_Three_Leg', 'hay': 'Hay_Pile_Loose', 'sheaf': 'Sheaf_Straw_Tied', 'logs': 'Firewood_Stack', 'cresset': 'Torch_Post_Cresset', 'boulder': 'Rock_Field_Large', 'bucket': 'Bucket_Oak', 'ladder': 'Ladder_Oak_4m', 'block': 'Chopping_Block'}.items(): model('f16', name, C(f, lod=1 if f.startswith('Rock') else 2), centre=True)

SIDE, CONE, PORT, DRUM, DX, DTOP = 90, 13.6, -8.6, 0, 5.6, 11.6
for name, make in (('town', (military, town, rocks)), ('castle', (castle, rocks))):
    fresh()
    for f in make: f()
    write(f'place_{name}', export_animations=False)
