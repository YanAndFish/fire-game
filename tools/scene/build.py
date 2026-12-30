"""制作木屋 GLB、可编辑的 Blender 工程和四个镜头的 Cycles 参考图。"""

import argparse
import math
import shutil
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import coast
import coffee
import occlusion
import room
import stove
from mesh import ROOT, PLAN, ANCHOR, empty, linear, xyz, Part, rng
from materials import materials, cycles_tint


def arguments():
    """选择输出目录、镜头和分辨率。"""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, required=True)
    parser.add_argument("--output", type=Path, default=ROOT)
    parser.add_argument("--width", type=int, default=1440)
    parser.add_argument("--samples", type=int, default=10)
    parser.add_argument("--views", nargs="*", choices=PLAN["cameras"], default=list(PLAN["cameras"]))
    return parser.parse_args(sys.argv[sys.argv.index("--")+1:])


def setup(cache):
    """将 Blender 的临时文件与各类缓存都放进制作目录。"""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    paths = bpy.context.preferences.filepaths
    paths.temporary_directory = str(cache/"tmp")
    paths.texture_cache_directory = str(cache/"textures")
    paths.render_cache_directory = str(cache/"render")
    paths.save_version = 0
    for path in (bpy.app.tempdir,paths.temporary_directory,paths.texture_cache_directory,
                 paths.render_cache_directory):
        print("制作目录",path,flush=True)
        assert Path(path).resolve().is_relative_to(cache)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.render.engine = "CYCLES"
    scene.render.use_stamp_filename = False
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = 94
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.exposure = .45
    scene.cycles.device = "CPU"
    scene.cycles.max_bounces = 4
    scene.cycles.seed = 782
    scene.cycles.use_denoising = True
    return scene


def reference_lighting(scene):
    """为 Cycles 添加固定光源和可熄灭的炉火。"""
    scene.world = bpy.data.worlds.new("PolarNight")
    scene.world.use_nodes = True
    background = scene.world.node_tree.nodes.get("Background")
    background.inputs["Color"].default_value = (*linear("81a8ec"),1)
    background.inputs["Strength"].default_value = .41
    for name, spec in PLAN["lights"].items():
        data = bpy.data.lights.new("Light_"+name, "AREA" if name=="moon" else "POINT")
        obj = bpy.data.objects.new(data.name,data)
        scene.collection.objects.link(obj)
        obj.location = xyz(spec["position"])
        data.energy = spec["power"] * (.25 if name=="coals" else 1)
        data.color = linear(spec["color"][1:])
        if name=="moon":
            data.size = 4.6
            obj.rotation_euler = Vector((0,-1,-.51)).to_track_quat("-Z","Y").to_euler()
        else:
            data.shadow_soft_size = .17
    sun = bpy.data.lights.new("Winter","SUN")
    sun.energy = 1.39
    sun.color = linear("8fb9ff")
    obj = bpy.data.objects.new("Winter",sun)
    scene.collection.objects.link(obj)
    obj.rotation_euler = Vector((.59,1,-1)).to_track_quat("-Z","Y").to_euler()


def build():
    """按场景清单建立 GLB 和相机，再渲染指定镜头。"""
    args = arguments()
    cache = args.cache.resolve()
    public = args.output / "public/cabin"
    references = args.output / "art/cycles"
    for folder in (public,references):
        folder.mkdir(parents=True,exist_ok=True)
    scene = setup(cache)
    materials(cache/"textures")
    shutil.copy(cache/"textures/flame.png",public/"flame.png")
    room.room()
    room.seat()
    room.lanterns()
    # 各区域独立取样，换一件室内道具时窗外的星光和浮冰留在原处。
    rng.seed(5183)
    stove.stove()
    stove.chopping()
    stove.back_wall()
    rng.seed(8625)
    coffee.counter()
    coffee.grinder()
    coffee.brewing()
    coffee.kettle()
    rng.seed(19273)
    coast.sky_and_sea()
    coast.iceberg()
    coast.woods()
    for name, point in ANCHOR.items():
        empty(name,point)
    for collider in PLAN["colliders"]:
        center = (Vector(collider["min"])+Vector(collider["max"]))/2
        box = empty("Collider_"+collider["name"],center)
        box["min"],box["max"] = collider["min"],collider["max"]
    bpy.context.view_layer.update()
    occlusion.bake(public / "indirect.bin")
    print("开始导出", public, flush=True)
    bpy.ops.export_scene.gltf(filepath=str(public/"cabin.glb"),export_format="GLB",
                              export_vertex_color="ACTIVE",export_extras=True,
                              export_gpu_instances=True,export_animations=False)
    stove.flames()
    for obj in bpy.data.objects:
        if obj.type == "MESH" and obj.active_material.name in ("Filament","Bulb","JarGlass","Contact","Glass","StoveGlass","WindowGlass","Flames"):
            obj.visible_shadow = False
    cycles_tint()
    reference_lighting(scene)
    for name, spec in PLAN["cameras"].items():
        data = bpy.data.cameras.new(name)
        data.sensor_fit = "VERTICAL"
        data.lens = data.sensor_height / (2*math.tan(math.radians(spec["fov"])/2))
        data.clip_end = 240
        obj = bpy.data.objects.new(data.name,data)
        scene.collection.objects.link(obj)
        obj.location = xyz(spec["position"])
        obj.rotation_euler = (Vector(xyz(spec["target"]))-obj.location).to_track_quat("-Z","Y").to_euler()
        if name=="entry":
            scene.camera = obj
    for name in ("WetGrounds","CoffeeGrounds","CoffeeInCup"):
        for obj in bpy.data.objects[name].children:
            obj.hide_render = True
    scene.cycles.samples = args.samples
    scene.render.resolution_x = args.width
    scene.render.resolution_y = round(args.width*9/16)
    scene.render.resolution_percentage = 100
    scene.render.filepath = str(references/"entry.jpg")
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=str(cache/"cabin.blend"))
    for name in args.views:
        scene.camera = bpy.data.objects[name]
        scene.render.filepath = str(references/(name+".jpg"))
        print("渲染镜头",name,scene.render.filepath,flush=True)
        bpy.ops.render.render(write_still=True)


build()
