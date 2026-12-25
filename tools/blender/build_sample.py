"""生成炉边样片、GLB 和同机位的两张 Cycles 参考图。"""

import argparse
import json
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from textures import flame_map, sky_map, wood_maps


ROOT = Path(__file__).resolve().parents[2]
SAMPLE = json.loads((ROOT / "src/view/sample.json").read_text())
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--cache", required=True, type=Path, help="贴图、工程和 Blender 临时文件目录")
parser.add_argument("--output", type=Path, default=ROOT, help="GLB 和参考图的输出根目录")
parser.add_argument("--samples", type=int, default=32, help="Cycles 采样次数")
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :])
cache = args.cache.resolve()
cache.mkdir(parents=True, exist_ok=True)
assets = args.output / "public/cabin"
references = args.output / "docs/lighting"
assets.mkdir(parents=True, exist_ok=True)
references.mkdir(parents=True, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.temporary_directory = str(cache)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"


def xyz(point):
    """将 Three.js 的米制坐标换成 Blender 的 Z 向上坐标。"""
    x, y, z = point
    return Vector((x, -z, y))


def linear_color(hex_color):
    """把 sRGB 十六进制颜色换成线性 RGB。"""
    rgb = [int(hex_color[start:start + 2], 16) / 255 for start in (1, 3, 5)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055)**2.4 for v in rgb)


def surface(name, color, roughness=0.65, metal=0):
    """创建可导出到 GLB 的 PBR 材质。"""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*linear_color(color), 1)
    shader.inputs["Metallic"].default_value = metal
    shader.inputs["Roughness"].default_value = roughness
    return mat, shader


def image_node(material, filename, color_space="sRGB"):
    """载入并打包贴图，打开工程时可直接渲染。"""
    image = bpy.data.images.load(str(cache / filename), check_existing=True)
    image.colorspace_settings.name = color_space
    image.pack()
    node = material.node_tree.nodes.new("ShaderNodeTexImage")
    node.image = image
    return node


def wood_surface():
    """绑定木纹贴图，使两种渲染器共用表面的颜色和起伏。"""
    mat, shader = surface("Pine", "#995c36")
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    color = image_node(mat, "wood-color.png")
    roughness = image_node(mat, "wood-roughness.png", "Non-Color")
    normal_tex = image_node(mat, "wood-normal.png", "Non-Color")
    normal = nodes.new("ShaderNodeNormalMap")
    normal.inputs["Strength"].default_value = 0.46
    links.new(color.outputs["Color"], shader.inputs["Base Color"])
    links.new(roughness.outputs["Color"], shader.inputs["Roughness"])
    links.new(normal_tex.outputs["Color"], normal.inputs["Color"])
    links.new(normal.outputs["Normal"], shader.inputs["Normal"])
    return mat


def emissive_surface(name, filename, strength, alpha=False):
    """创建带贴图的自发光材质。火焰同时使用贴图的透明通道。"""
    mat, shader = surface(name, "#090404")
    links = mat.node_tree.links
    tex = image_node(mat, filename)
    shader.inputs["Emission Strength"].default_value = strength
    links.new(tex.outputs["Color"], shader.inputs["Emission Color"])
    if alpha:
        links.new(tex.outputs["Alpha"], shader.inputs["Alpha"])
    return mat


def mesh(name, vertices, faces, mat):
    """用 Three.js 坐标创建一个带材质的 Blender 网格。"""
    data = bpy.data.meshes.new(name)
    data.from_pydata([xyz(v) for v in vertices], [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    return obj


def bevel(obj, size, segments=2):
    """给硬边做窄倒角，使掠射光下能看出边缘形状。"""
    modifier = obj.modifiers.new("Edge bevel", "BEVEL")
    modifier.width = size
    modifier.segments = segments
    modifier.harden_normals = True


def box(name, center, size, mat, edge=0.015, grain="x"):
    """创建带倒角的实体，并在 6 个面上沿指定方向铺木纹。"""
    bpy.ops.mesh.primitive_cube_add(size=1, location=xyz(center))
    obj = bpy.context.object
    obj.name = name
    sx, sy, sz = size
    for vertex in obj.data.vertices:
        vertex.co.x *= sx
        vertex.co.y *= sz
        vertex.co.z *= sy
    obj.data.materials.append(mat)
    if mat == wood:
        axes = {"x": (0, 1, 2), "y": (2, 0, 1), "z": (1, 0, 2)}
        u, v, w = axes[grain]
        du, dv = rng.random(), rng.random()
        for face in obj.data.polygons:
            across = w if abs(face.normal[v]) > 0.5 else v
            if abs(face.normal[u]) > 0.5:
                u_axis = w if across == v else v
            else:
                u_axis = u
            for index in face.loop_indices:
                co = obj.data.vertices[obj.data.loops[index].vertex_index].co
                obj.data.uv_layers.active.data[index].uv = (
                    co[u_axis] / 1.85 + du, co[across] / 0.43 + dv,
                )
    if edge:
        bevel(obj, edge)
    return obj


def cylinder(name, center, radii, height, mat, sides=24, axis=(0, 1, 0), smooth=True):
    """创建圆柱或截锥，沿指定轴放置。"""
    bpy.ops.mesh.primitive_cone_add(
        vertices=sides, radius1=radii[0], radius2=radii[1], depth=height, location=xyz(center),
    )
    obj = bpy.context.object
    obj.name = name
    obj.rotation_euler = xyz(axis).to_track_quat("Z", "Y").to_euler()
    obj.data.materials.append(mat)
    if smooth:
        for face in obj.data.polygons:
            face.use_smooth = len(face.vertices) == 4
    return obj


def empty(name, at):
    """添加可从 GLB 按名称查找的位置。"""
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.location = xyz(at)
    return obj


def vertical_card(name, x0, x1, y0, y1, z, material):
    """向屋内放置一张带 UV 的图形面。"""
    obj = mesh(name, [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], [(0, 1, 2, 3)], material)
    uv = obj.data.uv_layers.new()
    for entry, point in zip(uv.uv, [(0, 0), (1, 0), (1, 1), (0, 1)]):
        entry.vector = point
    return obj


wood_maps(cache)
flame_map(cache)
sky_map(cache)
rng = random.Random(12854)
wood = wood_surface()
iron, _ = surface("CastIron", "#22282d", 0.47, 0.65)
iron_edge, _ = surface("IronEdges", "#43494c", 0.38, 0.63)
back, _ = surface("Firebrick", "#292124", 0.94)
stone, _ = surface("HearthStone", "#495263", 0.86)
sand, _ = surface("SplitWood", "#a57348", 0.79)
bark, _ = surface("CharredBark", "#292027", 0.89)
brass, _ = surface("AgedBrass", "#ad6e37", 0.37, 0.74)
cream, _ = surface("WarmCeramic", "#ad9a77", 0.5)
dark_green, _ = surface("GreenCeramic", "#345355", 0.47)
snow, _ = surface("Snow", "#a7c6e1", 0.92)
alpine, _ = surface("FirNeedles", "#233944", 0.88)
ice, _ = surface("BlueIce", "#587eb0", 0.88)
ice_dark, _ = surface("IceShadow", "#2e4169", 0.84)
lake, _ = surface("NightWater", "#263d64", 0.53, 0.32)
ember, ember_shader = surface("LiveEmber", "#381b17", 0.9)
ember_shader.inputs["Emission Color"].default_value = (*linear_color("#ff5728"), 1)
lamp_glass, lamp_shader = surface("LampGlass", "#ffc078", 0.48)
lamp_shader.inputs["Emission Color"].default_value = (*linear_color("#ffeea9"), 1)
lamp_shader.inputs["Emission Strength"].default_value = 1.2
sky = emissive_surface("PolarSky", "sky.png", 0.85)
vertical_card("Sky", -90, 90, -48, 54, -76, sky)

# 把木板错开，板缝顺着视线通往窗边。
for index in range(25):
    x = -3.36 + 0.28 * index
    split = rng.uniform(-2.35, -0.16)
    for row, (a, b) in enumerate(((-3.16, split), (split + 0.008, 3.02))):
        box(f"Floorboard_{index:02}_{row}", (x, -0.06, (a + b) / 2),
            (0.274, 0.12, b - a), wood, 0.012, "z")

for index in range(19):
    base = 0.175 * index
    # 开口宽 3.62 米。高度由窗台和顶梁限定。
    sections = [(-3.5, 3.5)] if base < 0.83 or base >= 2.62 else [(-3.5, -2.82), (0.8, 3.5)]
    for start, end in sections:
        box(f"WallLog_{index:02}_{start}", ((start + end) / 2, base + 0.085, -3.04),
            (end - start, 0.167, 0.29), wood, 0.044)
    for side in [-1, 1]:
        box(f"SideLog_{side}_{index:02}", (side * 3.49, base + 0.085, -2.16),
            (0.24, 0.167, 1.68), wood, 0.042, "z")

for y, label in ((0.84, "Sill"), (2.62, "Lintel")):
    box(f"Window{label}", (-1.02, y, -2.89), (3.82, 0.14, 0.39), wood, 0.022)
for x, label in ((-2.81, "Left"), (-1.83, "Mullion"), (0.78, "Right")):
    box(f"Window{label}", (x, 1.73, -2.89), (0.13, 1.85, 0.27), wood, 0.018, "y")
for side in [-1, 1]:
    beam = box(f"RoofBrace_{side}", (side * 2.68, 2.91, -2.88), (1.62, 0.19, 0.3), wood, 0.025)
    beam.rotation_euler.y = side * 0.63

hinge = empty("WindowSash", SAMPLE["window"]["hinge"])
for dx, dy, sx, sy in ((0.42, 0.13, 0.83, 0.09), (0.42, 1.67, 0.83, 0.09),
                       (0.42, 0.9, 0.78, 0.052), (0.047, 0.9, 0.086, 1.65),
                       (0.796, 0.9, 0.086, 1.65), (0.42, 0.9, 0.046, 1.6)):
    rail = box("SashRail", (-2.78 + dx, 0.85 + dy, -2.88), (sx, sy, 0.072),
               wood, 0.012, "y" if sy > sx else "x")
    rail.parent = hinge
    rail.location -= hinge.location
handle = box("SashHandle", (-1.99, 1.68, -2.79), (0.12, 0.026, 0.06), brass, 0.009)
handle.parent = hinge
handle.location -= hinge.location
hinge.rotation_euler.z = -0.31

# 炉膛由独立的侧板、内壁和门框组成，火焰位于门框后方。
base_x = 2.05
for x in (1.61, 2.49):
    for z in (-2.27, -1.63):
        box("StoveFoot", (x, 0.232, z), (0.102, 0.16, 0.115), iron, 0.022)
box("Hearth", (base_x, 0.072, -1.96), (1.69, 0.144, 1.41), stone, 0.05)
for x in (1.51, 2.59):
    box("StoveSide", (x, 0.73, -1.99), (0.14, 0.92, 0.87), iron, 0.039)
    for z in (-2.23, -2.06, -1.89, -1.72):
        box("CastRib", (x + 0.067, 0.76, z), (0.019, 0.56, 0.041), iron_edge, 0.007)
box("FireboxRear", (base_x, 0.72, -2.39), (0.99, 0.81, 0.094), back, 0.023)
box("StoveAshPan", (base_x, 0.36, -1.99), (1.04, 0.18, 0.87), iron, 0.035)
box("StoveTop", (base_x, 1.18, -1.99), (1.36, 0.13, 0.97), iron_edge, 0.032)
for y in (0.46, 1.075):
    box("DoorFrame", (base_x, y, -1.522), (1.17, 0.13, 0.1), iron, 0.019)
for x in (1.526, 2.574):
    box("DoorStile", (x, 0.771, -1.52), (0.14, 0.64, 0.1), iron, 0.018)
box("DraftLever", (base_x, 0.4, -1.45), (0.185, 0.037, 0.03), iron_edge, 0.007)
for y in (0.57, 0.99):
    cylinder("DoorHinge", (1.493, y, -1.43), (0.041, 0.041), 0.12, iron_edge)
cylinder("StoveLatch", (2.604, 0.79, -1.426), (0.025, 0.025), 0.21, brass, 18)
cylinder("StovePipe", (2.21, 2.37, -2.18), (0.155, 0.155), 2.31, iron, 32)
for y in (1.28, 1.72, 2.44):
    cylinder("PipeCollar", (2.21, y, -2.18), (0.169, 0.169), 0.056, iron_edge, 32)
empty("StoveInteraction", (2.05, 0.77, -1.42))
empty("WindowInteraction", (-1.99, 1.68, -2.72))

for index, (x, y, z, axis) in enumerate(((2.02, 0.51, -1.75, (1, 0.18, -0.2)),
                                             (2.07, 0.59, -1.87, (-1, 0.35, -0.51)),
                                             (2.0, 0.48, -2.01, (1, 0.1, 0.12)))):
    cylinder(f"BurntLog_{index}", (x, y, z), (0.09, 0.078), 0.54, bark, 9, axis, False)
    tip = Vector((x, y, z)) + Vector(axis).normalized() * -0.27
    cylinder(f"BurntLogEnd_{index}", tip, (0.068, 0.074), 0.011, sand, 9, axis, False)
for i in range(47):
    x, z = rng.uniform(1.64, 2.47), rng.uniform(-2.05, -1.61)
    size = rng.uniform(0.014, 0.043)
    box(f"FireEmber_{i:02}", (x, 0.456, z), (size * 1.3, size, size), ember, 0.003)

# 炉顶放一把薄壁水壶。窗左侧的小台和灯为灭火画面提供参照。
cylinder("KettleBody", (1.86, 1.43, -1.95), (0.23, 0.169), 0.34, brass, 32)
cylinder("KettleLid", (1.86, 1.616, -1.95), (0.17, 0.145), 0.042, brass, 32)
cylinder("KettleKnob", (1.86, 1.671, -1.95), (0.043, 0.048), 0.07, iron, 20)
cylinder("KettleSpout", (1.603, 1.5, -1.94), (0.069, 0.039), 0.32, brass, 20, (-0.7, 0.72, 0.04))
bpy.ops.mesh.primitive_torus_add(
    location=xyz((1.86, 1.62, -1.95)), rotation=(math.pi / 2, 0, 0),
    major_radius=0.245, minor_radius=0.025, major_segments=32, minor_segments=10,
)
bpy.context.object.name = "KettleHandle"
bpy.context.object.data.materials.append(iron)
box("CounterTop", (-2.58, 0.854, -1.79), (1.48, 0.112, 0.84), wood, 0.026)
box("CounterApron", (-2.58, 0.755, -1.42), (1.34, 0.12, 0.055), wood, 0.012)
for x in (-3.21, -1.965):
    for z in (-2.12, -1.46):
        box("CounterLeg", (x, 0.406, z), (0.095, 0.812, 0.095), wood, 0.014, "y")
cylinder("LampFoot", (-2.72, 0.928, -1.89), (0.15, 0.128), 0.049, iron, 28)
cylinder("LampStand", (-2.72, 1.105, -1.89), (0.022, 0.022), 0.344, brass)
cylinder("LampBulb", (-2.72, 1.29, -1.89), (0.069, 0.052), 0.08, lamp_glass)
cylinder("LampShade", (-2.72, 1.421, -1.89), (0.18, 0.085), 0.17, cream, 32)
cylinder("CoffeeJar", (-3.105, 1.034, -1.94), (0.095, 0.086), 0.235, dark_green)
cylinder("CoffeeJarLid", (-3.105, 1.166, -1.94), (0.087, 0.082), 0.036, brass)
cylinder("Cup", (-2.245, 0.963, -1.62), (0.066, 0.074), 0.105, cream)
cylinder("CoffeeInCup", (-2.245, 1.015, -1.62), (0.061, 0.065), 0.005, bark)

# 窗外布置前景雪岸和松树，冰脊与水面放在更远处。
box("SnowBank", (-0.5, -0.82, -6.6), (26, 0.7, 7.25), snow, 0.3)
box("Water", (0, -1.01, -32), (105, 0.18, 51), lake, 0)
for i in range(34):
    x = rng.uniform(-27, 27)
    z = rng.uniform(-20, -9)
    length = rng.uniform(1.6, 7.7)
    box(f"IceFloat_{i}", (x, -0.907, z), (length, 0.025, rng.uniform(0.07, 0.5)), ice, 0.009)
for i, (x, z, height) in enumerate(((-3.64, -6.8, 3.9), (-1.77, -5.6, 3.7),
                                    (1.28, -7.7, 2.6), (3.0, -6.4, 3.2),
                                    (-4.3, -8.9, 2.7), (-0.53, -9, 1.5),
                                    (0.43, -11.0, 1.2), (-6.0, -10, 4.2))):
    cylinder(f"FirTrunk_{i}", (x, -0.5 + height * 0.46, z), (0.08, 0.035), height, bark, 8, smooth=False)
    for branch in range(6):
        y = -0.5 + height * (0.4 + branch * 0.103)
        radius = height * (0.243 - branch * 0.033)
        dx = rng.uniform(-0.09, 0.09)
        cylinder(f"FirBranch_{i}_{branch}", (x + dx, y, z), (radius, 0.035),
                 height * 0.32, alpine, 11, smooth=False)
        cylinder(f"FirSnow_{i}_{branch}", (x + dx, y + height * 0.066, z),
                 (radius * 0.78, 0.012), height * 0.282, snow, 11, smooth=False)
for ridge_index, (x, z, width, height) in enumerate(((-17, -41, 22, 7.6), (20, -42, 21, 8),
                                                    (2.7, -27.0, 12.3, 5.8), (-8, -33, 12.0, 5.0))):
    profile = [0.13, 0.42, 0.65, 0.86, 0.72, 1, 0.84, 0.53, 0.39, 0.1]
    vertices = [
        (x + (i / 9 - 0.5) * width, level * height - 0.81, z + rng.uniform(-1, 1))
        for i, level in enumerate(profile)
    ]
    vertices.extend([
        (x + (i / 9 - 0.5) * width + rng.uniform(-0.17, 0.17), -0.9, z + rng.uniform(0.9, 1.9))
        for i in range(10)
    ])
    vertices.append((x - 0.2, -0.45, z - 4.9))
    ice_faces = []
    for i in range(9):
        ice_faces.extend([(i + 10, i + 11, i), (i + 11, i + 1, i), (i + 1, i, 20)])
    ridge = mesh(f"IceRidge_{ridge_index}", vertices, ice_faces, ice)
    ridge.data.materials.append(ice_dark)
    ridge.data.materials.append(snow)
    for face in ridge.data.polygons:
        face.material_index = (ridge_index + face.index) % 3 if face.center.z > -0.4 else face.index % 2

# 少量星光下可见的近处雪粒只服务于同机位画面对照。
for i in range(75):
    x, y, z = rng.uniform(-4.0, 2.7), rng.uniform(0.45, 4.2), rng.uniform(-11, -3.48)
    size = rng.uniform(0.003, 0.019)
    mesh(f"Snowflake_{i:02}", [(x - size, y, z), (x, y - size, z), (x + size, y, z),
                              (x, y + size, z)], [(0, 1, 2, 3)], snow)

# 先导出有材质的几何。浏览器从共享坐标创建光源，以米为单位定位。
bpy.ops.export_scene.gltf(filepath=str(assets / "lighting.glb"), export_format="GLB",
                          export_apply=True, export_cameras=False, export_lights=False)
(assets / "flame.png").write_bytes((cache / "flame.png").read_bytes())


def light(name, kind, at, color, power, target=None, radius=0.1):
    """把可调光源加入参考场景。区域光和太阳光可指向目标。"""
    data = bpy.data.lights.new(name, kind)
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    obj.location = xyz(at)
    data.color = linear_color(color)
    data.energy = power
    if kind == "POINT":
        data.shadow_soft_size = radius
    if kind == "AREA":
        data.shape = "DISK"
        data.size = radius
    if target:
        obj.rotation_euler = (xyz(target) - obj.location).to_track_quat("-Z", "Y").to_euler()
    return obj


scene.world = bpy.data.worlds.new("PolarNight")
scene.world.use_nodes = True
background = scene.world.node_tree.nodes.get("Background")
background.inputs["Color"].default_value = (*linear_color("#83a6e4"), 1)
background.inputs["Strength"].default_value = 0.29
moon = SAMPLE["moon"]
light("WindowBlue", "AREA", moon["position"], moon["color"], moon["power"], (0.87, 0, -0.87), 1.6)
lamp = SAMPLE["lamp"]
light("TableLamp", "POINT", lamp["position"], lamp["color"], lamp["power"], radius=0.08)
light("OutsideMoon", "SUN", (-6, 11, -9), "#9ebeff", 0.85, (0, 0, -16))
light("InteriorBounce", "AREA", (-0.61, 2.8, 1.05), "#becbdf", 13, (0, 1.1, -2.45), 3.2)
fire = SAMPLE["fire"]
fire_light = light("FireLight", "POINT", fire["light"], fire["color"], fire["power"], radius=0.16)
fire_bounce = light("FireBounce", "POINT", fire["bounce"], fire["color"], fire["power"] * 0.22, radius=0.32)
flame_mat = emissive_surface("Flames", "flame.png", 4.3, alpha=True)
fx, fy, fz = fire["position"]
flame_cards = [
    vertical_card("FlameFront", fx - 0.42, fx + 0.42, fy - 0.044, fy + 0.465, fz, flame_mat),
    vertical_card("FlameBack", fx - 0.35, fx + 0.4, fy - 0.018, fy + 0.47, fz - 0.145, flame_mat),
]

camera_data = bpy.data.cameras.new("SampleCamera")
camera_data.sensor_fit = "VERTICAL"
camera_data.angle = math.radians(SAMPLE["camera"]["fov"])
camera = bpy.data.objects.new("SampleCamera", camera_data)
scene.collection.objects.link(camera)
camera.location = xyz(SAMPLE["camera"]["position"])
camera.rotation_euler = (xyz(SAMPLE["camera"]["target"]) - camera.location).to_track_quat("-Z", "Y").to_euler()
scene.camera = camera

scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = args.samples
scene.cycles.use_denoising = True
scene.render.resolution_x = 1200
scene.render.resolution_y = 675
scene.render.resolution_percentage = 100
scene.render.use_stamp_filename = False
scene.render.image_settings.file_format = "JPEG"
scene.render.image_settings.quality = 91
scene.view_settings.view_transform = "AgX"
scene.view_settings.exposure = 0.35
scene.render.filepath = str(references / "fire-on.jpg")
ember_shader.inputs["Emission Strength"].default_value = 2.0
bpy.ops.wm.save_as_mainfile(filepath=str(cache / "lighting.blend"))
print(f"Blender temporary directory: {bpy.app.tempdir}", flush=True)
print(f"Texture and blend directory: {cache}", flush=True)
print(f"GLB directory: {assets}", flush=True)
print(f"Reference directory: {references}", flush=True)
bpy.ops.render.render(write_still=True)
for card in flame_cards:
    card.hide_render = True
fire_light.data.energy = 0
fire_bounce.data.energy = 0
ember_shader.inputs["Emission Strength"].default_value = 0
scene.render.filepath = str(references / "fire-off.jpg")
bpy.ops.render.render(write_still=True)
