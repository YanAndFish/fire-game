"""计算室内固定家具的环境遮蔽和固定灯的一次漫反射。"""

import math
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import bpy
import numpy as np
from mesh import PLAN, linear, xyz


def bake(output):
    """用同一组固定网格计算局部遮蔽和室内漫反射。"""
    groups = {"Cabin","Entrance","WoodRack","CoffeeCounter","SupplyBench","Chair","Stove","HearthCarrier","ChimneyCollar",
              "WallDial","SideStump","Block","Towel","DeskLamp","Carpet","HandMill","BeanJar","Trivet"}
    objects = [obj for obj in bpy.data.objects if obj.type=="MESH" and obj.parent and
               obj.parent.name in groups and obj.active_material.name not in
               ("Filament","Bulb","WindowGlass","Contact","Glass","JarGlass","Ember","Paper")]
    vertices, faces, albedos = [], [], []
    for obj in objects:
        # 按材质的平均漫反射率估算每个面的反弹光。金属的镜面高光另由环境贴图计算。
        material = obj.active_material.name
        albedo = REFLECTANCE.get(material, (.20,.115,.057))
        albedos.extend([albedo] * len(obj.data.polygons))
        start = len(vertices)
        vertices.extend(obj.matrix_world @ v.co for v in obj.data.vertices)
        faces.extend(tuple(start+i for i in f.vertices) for f in obj.data.polygons)
    tree = BVHTree.FromPolygons(vertices,faces)
    indirect(tree, albedos, output)
    count = 16
    rays = [Vector((math.cos(i*2.39996)*math.sqrt(i/count),
                    math.sin(i*2.39996)*math.sqrt(i/count),math.sqrt(1-i/count))) for i in range(count)]
    print("反弹光已生成",flush=True)
    for obj in objects:
        if obj.name in ("Carpet_Wool","BeanJar_Enamel","Trivet_Wool"):
            continue
        tint = obj.data.color_attributes["Tint"].data
        # 批量读取法线，写完所有颜色后再让 Blender 更新一次网格。
        colors = np.empty((len(tint),4),dtype=np.float32)
        tint.foreach_get("color",colors.ravel())
        normals = np.empty((len(obj.data.vertices),3),dtype=np.float32)
        obj.data.vertices.foreach_get("normal",normals.ravel())
        transform = obj.matrix_world.to_3x3()
        for v in obj.data.vertices:
            normal = transform @ Vector(normals[v.index])
            origin = obj.matrix_world @ v.co + normal*.003
            q = normal.to_track_quat("Z","Y")
            limit = .49 if obj.parent.name=="Cabin" else .195
            blocked = 0
            for ray in rays:
                distance = tree.ray_cast(origin,q @ ray,limit)[3]
                if distance is not None:
                    blocked += (1-distance/limit)**2
            value = 1-.58*blocked/count
            colors[v.index,:3] *= value
        tint.foreach_set("color",colors.ravel())


REFLECTANCE = {
    "Cladding": (.26,.133,.073), "Worktop": (.47,.285,.149), "Floorboards": (.24,.128,.075),
    "Footpath": (.21,.117,.068), "Rug": (.16,.045,.026), "Wool": (.42,.34,.22),
    "Twill": (.54,.42,.27), "Iron": (.034,.031,.033), "Slate": (.064,.064,.081),
    "Brass": (.027,.018,.009), "Pewter": (.031,.032,.033), "Steel": (.024,.025,.026),
}


def indirect(tree, albedos, output):
    """从每个采样点向球面发射射线，将固定灯的一次漫反射存成二阶球谐系数。"""
    from math import pi, sqrt, sin, cos
    size = PLAN["indirect"]["size"]
    nx,ny,nz = PLAN["indirect"]["cells"]
    lamps = []
    for name in ("entry","wall","desk"):
        lamp = PLAN["lights"][name]
        power = Vector(linear(lamp["color"][1:])) * (lamp["intensity"]/pi)
        lamps.append((Vector(xyz(lamp["position"])),power,lamp["reach"]))

    count = 128
    rays, basis = [], []
    for i in range(count):
        y = 1-(2*i+1)/count
        r = sqrt(1-y*y)
        x,z = r*cos(i*2.39996323),r*sin(i*2.39996323)
        rays.append(Vector(xyz((x,y,z))))
        # 光照在游戏坐标中展开。与 Three.js 的 SphericalHarmonics3 使用相同的分量顺序。
        basis.append([.282095,.488603*y,.488603*z,.488603*x,1.092548*x*y,
                      1.092548*y*z,.315392*(3*z*z-1),1.092548*x*z,.546274*(x*x-y*y)])
    transform = np.transpose(basis)*(4*pi/count)
    data = np.zeros((nz,ny,nx,28),dtype=np.float32)
    radiance = np.empty((count,3))
    for k,j,i in np.ndindex(nz,ny,nx):
        x,y,z = ((i+.5)/nx-.5)*size[0],(j+.5)/ny*size[1],((k+.5)/nz-.5)*size[2]
        if y > 4.54-.68*abs(x):
            continue
        origin = Vector(xyz((x,y,z)))
        radiance.fill(0)
        for row,ray in enumerate(rays):
            hit,normal,index,distance = tree.ray_cast(origin,ray,10)
            if hit is None or normal.dot(ray) >= 0:
                continue
            start = hit + normal*.002
            for light,power,reach in lamps:
                direction = light-start
                d = direction.length
                cosine = normal.dot(direction.normalized())
                if cosine <= 0 or d >= reach or tree.ray_cast(start,direction,d-.005)[0] is not None:
                    continue
                # 与运行时点光源采用相同的平方反比衰减和照射半径。
                factor = cosine * (1-(d/reach)**4)**2 / max(.04,d*d)
                for channel in range(3):
                    radiance[row,channel] += factor * power[channel] * albedos[index][channel]
        data[k,j,i,:27] = (transform @ radiance).ravel()
    # 每四个分量组成一层 RGBA。层间复制边缘体素，防止三线性过滤混入相邻系数。
    atlas = data.reshape(nz,ny,nx,7,4).transpose(3,0,1,2,4)
    np.pad(atlas,((0,0),(1,1),(0,0),(0,0),(0,0)),mode="edge").astype("<f2").tofile(output)
