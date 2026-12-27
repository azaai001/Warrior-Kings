# Builds original Warrior-Kings models in Blender.
# These are sculpted from meshes and procedural materials. They are not AI-generated.
# blender --background --python Tools/WarriorKings/build_models.py

import math
import os

import bpy
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "Content", "WarriorKings", "Runtime")
PREVIEW = os.environ.get("WK_PREVIEW_DIR", "/opt/cursor/artifacts")
os.makedirs(OUT, exist_ok=True)
os.makedirs(PREVIEW, exist_ok=True)


def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for block in (bpy.data.meshes, bpy.data.materials, bpy.data.images):
        for item in list(block):
            block.remove(item)


def material(name, color, metallic, roughness):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    return mat


def add_noise_bump(mat, scale, strength):
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    bsdf = nodes.get("Principled BSDF")
    noise = nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = scale
    noise.inputs["Detail"].default_value = 8.0
    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = strength
    links.new(noise.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])


def shade_smooth(obj):
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.shade_smooth()
    obj.select_set(False)


def uv_unwrap(obj):
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=66.0, island_margin=0.02)
    bpy.ops.object.mode_set(mode="OBJECT")
    obj.select_set(False)


def apply_subsurf(obj, levels):
    mod = obj.modifiers.new("Subsurf", "SUBSURF")
    mod.levels = levels
    mod.render_levels = levels
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)


def join_selected(name):
    bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.name = name
    return obj


def make_head(skin, hair):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=32, radius=0.11, location=(0.0, 0.0, 1.62))
    head = bpy.context.active_object
    head.name = "Head"
    mesh = head.data
    for vert in mesh.vertices:
        x, y, z = vert.co
        # Face points toward -Y.
        if y < -0.02:
            vert.co.y -= 0.012
        if y < -0.04 and abs(x) < 0.035 and 0.01 < z < 0.05:
            vert.co.y -= 0.018  # brow
        if y < -0.05 and abs(x) < 0.018 and -0.01 < z < 0.03:
            vert.co.y -= 0.028  # nose bridge
            vert.co.z -= 0.004
        if y < -0.04 and abs(x) < 0.03 and -0.045 < z < -0.02:
            vert.co.y -= 0.012  # lips
        if abs(x) > 0.07 and abs(z) < 0.03:
            vert.co.x *= 1.08  # cheeks / jaw
    head.data.materials.append(skin)
    shade_smooth(head)
    apply_subsurf(head, 1)

    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=0.118, location=(0.0, 0.01, 1.66))
    cap = bpy.context.active_object
    cap.scale = (1.02, 1.05, 0.72)
    cap.name = "Hair"
    cap.data.materials.append(hair)
    shade_smooth(cap)
    return head, cap


def make_body(skin):
    parts = []
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=0.16, location=(0.0, 0.0, 1.28))
    torso = bpy.context.active_object
    torso.scale = (1.15, 0.72, 1.35)
    parts.append(torso)

    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.13, depth=0.22, location=(0.0, 0.0, 1.02))
    parts.append(bpy.context.active_object)

    for side in (-1.0, 1.0):
        bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.045, depth=0.28, location=(side * 0.22, 0.0, 1.34))
        arm = bpy.context.active_object
        arm.rotation_euler = (0.0, math.radians(side * 18.0), 0.0)
        parts.append(arm)
        bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.038, depth=0.26, location=(side * 0.30, -0.02, 1.10))
        parts.append(bpy.context.active_object)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=0.04, location=(side * 0.32, -0.04, 0.94))
        parts.append(bpy.context.active_object)
        bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.06, depth=0.42, location=(side * 0.09, 0.0, 0.68))
        parts.append(bpy.context.active_object)
        bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.05, depth=0.40, location=(side * 0.09, 0.0, 0.28))
        parts.append(bpy.context.active_object)
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(side * 0.09, -0.06, 0.05))
        foot = bpy.context.active_object
        foot.scale = (0.05, 0.12, 0.03)
        parts.append(foot)

    for part in parts:
        part.data.materials.append(skin)
        shade_smooth(part)
        part.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    body = join_selected("AsoroBody")
    apply_subsurf(body, 1)
    return body


def scroll(location, scale, mat):
    bpy.ops.mesh.primitive_torus_add(major_radius=0.018 * scale, minor_radius=0.004 * scale, location=location)
    ring = bpy.context.active_object
    ring.rotation_euler = (math.radians(90.0), 0.0, 0.0)
    ring.data.materials.append(mat)
    shade_smooth(ring)
    return ring


def make_armor(metal, trim):
    parts = []

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, -0.02, 1.28))
    chest = bpy.context.active_object
    chest.scale = (0.20, 0.12, 0.22)
    bevel = chest.modifiers.new("Bevel", "BEVEL")
    bevel.width = 0.02
    bevel.segments = 3
    bpy.context.view_layer.objects.active = chest
    bpy.ops.object.modifier_apply(modifier=bevel.name)
    chest.data.materials.append(metal)
    shade_smooth(chest)
    parts.append(chest)

    for row in range(4):
        for col in range(3):
            parts.append(scroll((-0.08 + col * 0.08, -0.145, 1.18 + row * 0.07), 1.0, trim))

    for side in (-1.0, 1.0):
        for layer, zoff in enumerate((0.08, 0.02, -0.04)):
            bpy.ops.mesh.primitive_cube_add(size=1.0, location=(side * (0.24 + layer * 0.02), -0.01, 1.42 + zoff))
            pad = bpy.context.active_object
            pad.scale = (0.11 - layer * 0.015, 0.09, 0.035)
            pad.rotation_euler = (0.0, math.radians(side * (12 + layer * 8)), math.radians(side * 8))
            pad.data.materials.append(metal if layer % 2 == 0 else trim)
            shade_smooth(pad)
            parts.append(pad)
        bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.055, depth=0.22, location=(side * 0.30, -0.02, 1.10))
        bracer = bpy.context.active_object
        bracer.data.materials.append(metal)
        shade_smooth(bracer)
        parts.append(bracer)
        parts.append(scroll((side * 0.30, -0.07, 1.10), 0.8, trim))

    for index, x in enumerate((-0.10, 0.0, 0.10)):
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(x, -0.08 if index == 1 else -0.02, 0.98))
        panel = bpy.context.active_object
        panel.scale = (0.07, 0.03, 0.16)
        panel.data.materials.append(metal)
        shade_smooth(panel)
        parts.append(panel)
        parts.append(scroll((x, -0.12, 0.98), 0.7, trim))

    for side in (-1.0, 1.0):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=0.055, location=(side * 0.09, -0.04, 0.48))
        knee = bpy.context.active_object
        knee.data.materials.append(trim)
        shade_smooth(knee)
        parts.append(knee)
        bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.058, depth=0.28, location=(side * 0.09, -0.01, 0.28))
        shin = bpy.context.active_object
        shin.data.materials.append(metal)
        shade_smooth(shin)
        parts.append(shin)

    for part in parts:
        part.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    armor = join_selected("AsoroArmor")
    return armor


def make_mask(gold, dark):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=40, radius=0.12, location=(0.0, 0.0, 0.0))
    mask = bpy.context.active_object
    mask.scale = (0.85, 0.62, 1.15)
    bpy.ops.object.transform_apply(scale=True)
    for vert in mask.data.vertices:
        x, y, z = vert.co
        if y < 0.0:
            vert.co.y -= 0.01
        if y < -0.02 and abs(x) < 0.02 and -0.01 < z < 0.04:
            vert.co.y -= 0.02
        if y < -0.03 and abs(x) < 0.035 and -0.05 < z < -0.025:
            vert.co.y -= 0.01
    mask.data.materials.append(gold)
    shade_smooth(mask)
    apply_subsurf(mask, 1)
    parts = [mask]

    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=0.105, location=(0.0, 0.01, 0.07))
    cap = bpy.context.active_object
    cap.scale = (0.9, 0.7, 0.45)
    cap.data.materials.append(gold)
    shade_smooth(cap)
    parts.append(cap)

    for index in range(11):
        angle = -1.3 + index * 0.26
        bpy.ops.mesh.primitive_uv_sphere_add(
            segments=12,
            ring_count=8,
            radius=0.016,
            location=(math.sin(angle) * 0.09, 0.01, 0.12 + math.cos(angle) * 0.015),
        )
        head = bpy.context.active_object
        head.data.materials.append(gold)
        shade_smooth(head)
        parts.append(head)

    for side in (-1.0, 1.0):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=0.018, location=(side * 0.09, 0.0, 0.0))
        ear = bpy.context.active_object
        ear.scale = (0.5, 0.4, 1.1)
        ear.data.materials.append(gold)
        parts.append(ear)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=0.02, location=(side * 0.035, -0.07, 0.015))
        eye = bpy.context.active_object
        eye.scale = (1.3, 0.4, 0.55)
        eye.data.materials.append(dark)
        parts.append(eye)
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(side * 0.012, -0.075, 0.055))
        mark = bpy.context.active_object
        mark.scale = (0.006, 0.006, 0.028)
        mark.data.materials.append(gold)
        parts.append(mark)

    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=0.022, location=(0.0, -0.08, -0.015))
    nose = bpy.context.active_object
    nose.scale = (0.9, 0.7, 1.1)
    nose.data.materials.append(gold)
    parts.append(nose)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=0.02, location=(0.0, -0.075, -0.05))
    lips = bpy.context.active_object
    lips.scale = (1.4, 0.45, 0.45)
    lips.data.materials.append(gold)
    parts.append(lips)

    for index in range(12):
        angle = 3.4 + index * 0.22
        bpy.ops.mesh.primitive_cube_add(
            size=1.0,
            location=(math.cos(angle) * 0.08, -0.02, -0.09 + math.sin(angle) * 0.02),
        )
        bit = bpy.context.active_object
        bit.scale = (0.012, 0.01, 0.012)
        bit.data.materials.append(gold)
        parts.append(bit)

    for part in parts:
        part.select_set(True)
    bpy.context.view_layer.objects.active = mask
    return join_selected("IdiaMask")


def export_obj(obj, filename):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    path = os.path.join(OUT, filename)
    bpy.ops.wm.obj_export(
        filepath=path,
        export_selected_objects=True,
        export_materials=True,
        export_uv=True,
        export_normals=True,
        forward_axis="Y",
        up_axis="Z",
    )
    fbx = os.path.splitext(path)[0] + ".fbx"
    bpy.ops.export_scene.fbx(filepath=fbx, use_selection=True, apply_scale_options="FBX_SCALE_ALL")


def setup_preview():
    bpy.ops.object.camera_add(location=(1.6, -2.6, 1.15), rotation=(math.radians(82.0), 0.0, math.radians(32.0)))
    cam = bpy.context.active_object
    bpy.context.scene.camera = cam
    bpy.ops.object.light_add(type="AREA", location=(0.8, -0.8, 2.2))
    key = bpy.context.active_object
    key.data.energy = 400.0
    key.data.size = 1.5
    bpy.ops.object.light_add(type="AREA", location=(-0.8, -0.4, 1.6))
    fill = bpy.context.active_object
    fill.data.energy = 120.0
    world = bpy.context.scene.world
    if world is None:
        world = bpy.data.worlds.new("World")
        bpy.context.scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.04, 0.035, 0.03, 1.0)
        bg.inputs["Strength"].default_value = 0.4
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 32
    scene.render.resolution_x = 900
    scene.render.resolution_y = 1200
    scene.render.film_transparent = False
    scene.render.image_settings.file_format = "PNG"


def render(path):
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


def main():
    clear_scene()
    skin = material("Skin", (0.28, 0.16, 0.10), 0.0, 0.48)
    add_noise_bump(skin, 28.0, 0.08)
    hair = material("Hair", (0.02, 0.015, 0.012), 0.0, 0.55)
    metal = material("ArmorMetal", (0.08, 0.07, 0.065), 0.92, 0.32)
    add_noise_bump(metal, 40.0, 0.18)
    trim = material("ArmorTrim", (0.42, 0.32, 0.18), 0.85, 0.28)
    gold = material("MaskGold", (0.72, 0.50, 0.14), 1.0, 0.22)
    add_noise_bump(gold, 55.0, 0.12)
    dark = material("MaskDark", (0.05, 0.03, 0.02), 0.2, 0.4)

    head, hair_obj = make_head(skin, hair)
    body = make_body(skin)
    armor = make_armor(metal, trim)
    for obj in (head, hair_obj, body, armor):
        uv_unwrap(obj)

    setup_preview()
    render(os.path.join(PREVIEW, "warrior-kings-asoro-preview.png"))

    export_obj(body, "AsoroBody.obj")
    export_obj(head, "AsoroHead.obj")
    export_obj(hair_obj, "AsoroHair.obj")
    export_obj(armor, "AsoroArmor.obj")

    # Mask preview on its own.
    for obj in (head, hair_obj, body, armor):
        obj.hide_render = True
        obj.hide_viewport = True
    mask = make_mask(gold, dark)
    uv_unwrap(mask)
    cam = bpy.context.scene.camera
    cam.location = (0.0, -0.55, 0.02)
    cam.rotation_euler = (math.radians(90.0), 0.0, 0.0)
    render(os.path.join(PREVIEW, "warrior-kings-idia-mask-preview.png"))
    export_obj(mask, "IdiaMask.obj")
    print("Wrote models to", OUT)


if __name__ == "__main__":
    main()
