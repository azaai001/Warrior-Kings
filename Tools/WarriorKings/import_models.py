# Unreal Editor Python import for the Warrior-Kings FBX files.
# The packaging script runs this when the editor is available.
# If it fails, the game still loads the staged OBJ files at runtime.

import os
import unreal

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SOURCE = os.path.join(ROOT, "Content", "WarriorKings", "Runtime")
DEST = "/Game/WarriorKings"

FILES = [
    "AsoroBody.fbx",
    "AsoroHead.fbx",
    "AsoroHair.fbx",
    "AsoroArmor.fbx",
    "IdiaMask.fbx",
]

tasks = []
for name in FILES:
    path = os.path.join(SOURCE, name)
    if not os.path.isfile(path):
        unreal.log_warning("Warrior-Kings import skipped missing file: " + path)
        continue
    task = unreal.AssetImportTask()
    task.filename = path
    task.destination_path = DEST
    task.automated = True
    task.save = True
    task.replace_existing = True
    tasks.append(task)

if tasks:
    unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks(tasks)
    unreal.log("Warrior-Kings imported " + str(len(tasks)) + " model files.")
else:
    unreal.log_warning("Warrior-Kings found no FBX files to import.")
