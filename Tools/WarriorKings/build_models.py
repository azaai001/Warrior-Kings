# Rebuilds Asoro and the Idia mask from the MakeHuman CC0 base mesh.
# blender --background --python Tools/WarriorKings/build_models.py

import math
import os

import bpy
import bmesh
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SRC = os.path.join(ROOT, "ThirdParty", "MakeHuman")
OUT = os.path.join(ROOT, "Content", "WarriorKings", "Runtime")
PREVIEW = os.environ.get("WK_PREVIEW_DIR", "/opt/cursor/artifacts")
os.makedirs(OUT, exist_ok=True)
os.makedirs(PREVIEW, exist_ok=True)

BODY_VERTS = 13380


def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)


def apply_targets(src_obj, dst_obj, target_paths):
    coords = []
    with open(src_obj, "r", encoding="utf-8") as handle:
        for line in handle:
            if line.startswith("v "):
                _, x, y, z = line.split()[:4]
                coords.append([float(x), float(y), float(z)])
    for path in target_paths:
        with open(path, "r", encoding="utf-8") as handle:
            for line in handle:
                if not line.strip() or line.startswith("#"):
                    continue
                parts = line.split()
                if len(parts) < 4:
                    continue
                index = int(parts[0])
                if 0 <= index < len(coords):
                    coords[index][0] += float(parts[1])
                    coords[index][1] += float(parts[2])
                    coords[index][2] += float(parts[3])
    with open(src_obj, "r", encoding="utf-8") as src, open(dst_obj, "w", encoding="utf-8") as dst:
        vi = 0
        for line in src:
            if line.startswith("v "):
                x, y, z = coords[vi]
                dst.write(f"v {x:.6f} {y:.6f} {z:.6f}\n")
                vi += 1
            else:
                dst.write(line)


def import_body(path):
    bpy.ops.wm.obj_import(filepath=path)
    obj = bpy.context.selected_objects[0]
    obj.name = "AsoroBody"
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode="EDIT")
    bm = bmesh.from_edit_mesh(obj.data)
    bm.verts.ensure_lookup_table()
    doomed = [v for v in bm.verts if v.index >= BODY_VERTS]
    bmesh.ops.delete(bm, geom=doomed, context="VERTS")
    bmesh.update_edit_mesh(obj.data)
    bpy.ops.object.mode_set(mode="OBJECT")
    # MakeHuman units are decimetres. Convert to metres and stand on the ground.
    obj.scale = (0.1, 0.1, 0.1)
    bpy.ops.object.transform_apply(scale=True)
    min_z = min((obj.matrix_world @ v.co).z for v in obj.data.vertices)
    obj.location.z -= min_z
    bpy.ops.object.transform_apply(location=True)
    # Broaden the build a little without changing the face much.
    for vert in obj.data.vertices:
        if vert.co.z < 1.45:
            vert.co.x *= 1.08
            vert.co.y *= 1.06
    return obj


def make_material(name, color, metallic, roughness):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    return mat


def add_engraving(mat, scale):
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    bsdf = nodes.get("Principled BSDF")
    voronoi = nodes.new("ShaderNodeTexVoronoi")
    voronoi.inputs["Scale"].default_value = scale
    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.35
    links.new(voronoi.outputs["Distance"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])


def assign(obj, mat):
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.shade_smooth()
    obj.select_set(False)


def duplicate(obj, name):
    copy = obj.copy()
    copy.data = obj.data.copy()
    copy.name = name
    bpy.context.collection.objects.link(copy)
    return copy


def keep_faces(obj, predicate):
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode="EDIT")
    bm = bmesh.from_edit_mesh(obj.data)
    doomed = []
    for face in bm.faces:
        center = face.calc_center_median()
        if not predicate(center):
            doomed.append(face)
    bmesh.ops.delete(bm, geom=doomed, context="FACES")
    bmesh.update_edit_mesh(obj.data)
    bpy.ops.object.mode_set(mode="OBJECT")


def solidify(obj, thickness):
    bpy.context.view_layer.objects.active = obj
    wrap = obj.modifiers.new("Wrap", "SHRINKWRAP")
    wrap.target = bpy.data.objects.get("AsoroBody")
    wrap.offset = 0.012
    bpy.ops.object.modifier_apply(modifier=wrap.name)
    mod = obj.modifiers.new("Solid", "SOLIDIFY")
    mod.thickness = thickness
    mod.offset = 1.0
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")


def join(objects, name):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    joined = bpy.context.view_layer.objects.active
    joined.name = name
    return joined


def build_armor(body, metal, trim):
    pieces = []

    chest = duplicate(body, "Chest")
    keep_faces(chest, lambda c: 1.02 < c.z < 1.50 and abs(c.x) < 0.24)
    solidify(chest, 0.028)
    assign(chest, metal)
    pieces.append(chest)

    for side, label in ((-1.0, "L"), (1.0, "R")):
        shoulder = duplicate(body, "Shoulder" + label)
        keep_faces(shoulder, lambda c, s=side: 1.30 < c.z < 1.54 and c.x * s > 0.10)
        solidify(shoulder, 0.036)
        assign(shoulder, metal)
        pieces.append(shoulder)

        upper = duplicate(body, "Pauldron" + label)
        keep_faces(upper, lambda c, s=side: 1.28 < c.z < 1.46 and c.x * s > 0.16)
        solidify(upper, 0.022)
        assign(upper, trim)
        pieces.append(upper)

        bracer = duplicate(body, "Bracer" + label)
        keep_faces(bracer, lambda c, s=side: 0.95 < c.z < 1.22 and c.x * s > 0.22)
        solidify(bracer, 0.016)
        assign(bracer, metal)
        pieces.append(bracer)

        shin = duplicate(body, "Shin" + label)
        keep_faces(shin, lambda c, s=side: 0.08 < c.z < 0.42 and c.x * s > 0.02)
        solidify(shin, 0.016)
        assign(shin, metal)
        pieces.append(shin)

        knee = duplicate(body, "Knee" + label)
        keep_faces(knee, lambda c, s=side: 0.40 < c.z < 0.54 and c.x * s > 0.02)
        solidify(knee, 0.02)
        assign(knee, trim)
        pieces.append(knee)

    skirt = duplicate(body, "Skirt")
    keep_faces(skirt, lambda c: 0.72 < c.z < 1.08 and abs(c.x) < 0.24)
    solidify(skirt, 0.026)
    assign(skirt, metal)
    pieces.append(skirt)

    return join(pieces, "AsoroArmor")


def build_hair(body, hair_mat):
    hair = duplicate(body, "AsoroHair")
    keep_faces(hair, lambda c: c.z > 1.58)
    solidify(hair, 0.012)
    assign(hair, hair_mat)
    return hair


def build_mask(body, gold):
    mask = duplicate(body, "IdiaMask")
    bpy.context.view_layer.objects.active = mask
    mask.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    mask.select_set(False)
    keep_faces(mask, lambda c: c.z > 1.50)
    # Push the face forward slightly so it reads as a mask shell.
    for vert in mask.data.vertices:
        vert.co.y -= 0.004
    solidify(mask, 0.008)
    assign(mask, gold)

    parts = [mask]
    # Crown of small heads, each a scaled copy of the same face mesh.
    for index in range(9):
        angle = -1.15 + index * 0.29
        head = duplicate(mask, f"Crown{index}")
        head.scale = (0.16, 0.16, 0.16)
        head.location = (math.sin(angle) * 0.09, 0.01, 0.10 + math.cos(angle) * 0.01)
        bpy.context.view_layer.objects.active = head
        head.select_set(True)
        bpy.ops.object.transform_apply(location=False, scale=True)
        head.select_set(False)
        parts.append(head)

    return join(parts, "IdiaMask")


def bake_color(obj, path, size=1024):
    image = bpy.data.images.new(os.path.basename(path), size, size)
    mat = obj.data.materials[0]
    nodes = mat.node_tree.nodes
    tex = nodes.new("ShaderNodeTexImage")
    tex.image = image
    nodes.active = tex
    bpy.context.scene.render.engine = "CYCLES"
    bpy.context.scene.cycles.samples = 8
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=66.0, island_margin=0.03)
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.ops.object.bake(type="DIFFUSE", pass_filter={"COLOR"}, use_clear=True)
    image.filepath_raw = path
    image.file_format = "PNG"
    image.save()
    bsdf = nodes.get("Principled BSDF")
    if bsdf is not None:
        mat.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])


def export_mesh(obj, stem):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.wm.obj_export(
        filepath=os.path.join(OUT, stem + ".obj"),
        export_selected_objects=True,
        export_materials=True,
        export_uv=True,
        export_normals=True,
        forward_axis="Y",
        up_axis="Z",
    )
    bpy.ops.export_scene.fbx(
        filepath=os.path.join(OUT, stem + ".fbx"),
        use_selection=True,
        apply_scale_options="FBX_SCALE_ALL",
        path_mode="COPY",
        embed_textures=True,
    )


def setup_camera():
    bpy.ops.object.camera_add(location=(1.7, -2.8, 1.15), rotation=(math.radians(80.0), 0.0, math.radians(31.0)))
    bpy.context.scene.camera = bpy.context.active_object
    bpy.ops.object.light_add(type="AREA", location=(1.2, -1.4, 2.4))
    bpy.context.active_object.data.energy = 500.0
    bpy.context.active_object.data.size = 2.0
    bpy.ops.object.light_add(type="AREA", location=(-1.4, -0.8, 1.8))
    bpy.context.active_object.data.energy = 160.0
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 24
    scene.render.resolution_x = 900
    scene.render.resolution_y = 1200
    world = bpy.data.worlds.new("World")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.03, 0.028, 0.025, 1.0)


def render(path):
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


def main():
    shaped = "/tmp/mh/asoro-base.obj"
    apply_targets(
        os.path.join(SRC, "base.obj"),
        shaped,
        [
            os.path.join(SRC, "african-male-young.target"),
            os.path.join(SRC, "universal-male-young-maxmuscle-averageweight.target"),
        ],
    )
    clear_scene()
    body = import_body(shaped)

    skin = make_material("Skin", (0.11, 0.055, 0.03), 0.0, 0.48)
    hair_mat = make_material("Hair", (0.015, 0.01, 0.008), 0.0, 0.6)
    metal = make_material("Armor", (0.07, 0.065, 0.06), 0.95, 0.34)
    add_engraving(metal, 18.0)
    trim = make_material("Trim", (0.45, 0.34, 0.18), 0.88, 0.3)
    gold = make_material("Gold", (0.74, 0.52, 0.16), 1.0, 0.24)
    add_engraving(gold, 28.0)

    assign(body, skin)
    hair = build_hair(body, hair_mat)
    armor = build_armor(body, metal, trim)

    setup_camera()
    render(os.path.join(PREVIEW, "warrior-kings-asoro-preview.png"))

    export_mesh(body, "AsoroBody")
    export_mesh(hair, "AsoroHair")
    export_mesh(armor, "AsoroArmor")

    for obj in (body, hair, armor):
        obj.hide_render = True
    mask = build_mask(body, gold)
    mask.hide_render = False
    mask.hide_viewport = False
    # Centre the mask for the preview.
    bpy.context.view_layer.objects.active = mask
    bpy.ops.object.origin_set(type="ORIGIN_GEOMETRY", center="BOUNDS")
    mask.location = (0.0, 0.0, 0.0)
    cam = bpy.context.scene.camera
    cam.location = (0.0, -0.55, 0.02)
    cam.rotation_euler = (math.radians(90.0), 0.0, 0.0)
    render(os.path.join(PREVIEW, "warrior-kings-idia-mask-preview.png"))
    export_mesh(mask, "IdiaMask")
    print("Rebuilt models from the MakeHuman base mesh")


if __name__ == "__main__":
    main()
