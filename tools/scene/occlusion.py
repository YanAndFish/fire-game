"""用半球采样给室内固定表面烘入环境遮蔽，炉火亮度由运行时控制。"""

import math
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import bpy


def bake():
    """只计算临近物体对环境光的遮挡。活动物件不在桌面留下永久阴影。"""
    groups = {"Cabin","Entrance","WoodRack","CoffeeCounter","SupplyBench","Chair","Stove","HearthCarrier","ChimneyCollar",
              "WallDial","SideStump","Block","Towel","DeskLamp","Carpet","HandMill","BeanJar","Trivet"}
    objects = [obj for obj in bpy.data.objects if obj.type=="MESH" and obj.parent and
               obj.parent.name in groups and obj.active_material.name not in
               ("Cloud","Contact","Glass","JarGlass","Ember","Paper")]
    vertices, faces = [], []
    for obj in objects:
        start = len(vertices)
        vertices.extend(obj.matrix_world @ v.co for v in obj.data.vertices)
        faces.extend(tuple(start+i for i in f.vertices) for f in obj.data.polygons)
    tree = BVHTree.FromPolygons(vertices,faces)
    count = 16
    rays = [Vector((math.cos(i*2.39996)*math.sqrt(i/count),
                    math.sin(i*2.39996)*math.sqrt(i/count),math.sqrt(1-i/count))) for i in range(count)]
    for obj in objects:
        if obj.name in ("Carpet_Wool","BeanJar_Enamel","Trivet_Wool"):
            continue
        tint = obj.data.color_attributes["Tint"].data
        for v in obj.data.vertices:
            normal = obj.matrix_world.to_3x3() @ v.normal
            origin = obj.matrix_world @ v.co + normal*.003
            q = normal.to_track_quat("Z","Y")
            limit = .49 if obj.parent.name=="Cabin" else .195
            blocked = 0
            for ray in rays:
                distance = tree.ray_cast(origin,q @ ray,limit)[3]
                if distance is not None:
                    blocked += (1-distance/limit)**2
            value = 1-.81*blocked/count
            rgb = tint[v.index].color
            tint[v.index].color = (*[c*value for c in rgb[:3]],1)
