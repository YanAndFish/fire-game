"""用米制坐标生成几何。一个可动部件内按材质合并网格。"""

import json
import math
import random
from itertools import product
from pathlib import Path

import bpy
from mathutils import Euler, Quaternion, Vector

ROOT = Path(__file__).resolve().parents[2]
PLAN = json.loads((ROOT / "src/view/cabin.json").read_text())
ANCHOR = PLAN["anchors"]
rng = random.Random(27223)
TAU = math.tau
UP = Vector((0, 1, 0))


def xyz(point):
    """把游戏坐标转换为 Blender 坐标，米数不变。"""
    x, y, z = point
    return (x, -z, y)


def linear(color):
    """把美术色板的 sRGB 十六进制色值转换成线性 RGB。"""
    if isinstance(color, str):
        rgb = (int(color[i:i+2], 16) / 255 for i in (0, 2, 4))
        return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055)**2.4 for v in rgb)
    return color if hasattr(color, "__iter__") else (color, color, color)


def empty(name, at, parent=None, yaw=0):
    """创建可独立移动的原点。子节点坐标相对父节点。"""
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    obj.location = xyz(at)
    obj.rotation_euler.z = yaw
    return obj


class Batch:
    """收集某种材质的顶点。法线和 UV 断开的接缝使用独立顶点。"""

    def __init__(self):
        self.points = []
        self.faces = []
        self.uv = []
        self.colors = []
        self.normals = []

    def add(self, verts, faces, tint=1, uv=None, normals=None, corner_uv=None):
        """将分片面索引转换到当前网格，允许逐顶点指定颜色。"""
        start = len(self.points)
        self.points.extend(xyz(point) for point in verts)
        self.faces.extend(tuple(start + i for i in face) for face in faces)
        # 圆管两侧共用顶点和法线，接缝上的面角各自取贴图的左边或右边。
        if corner_uv is not None:
            self.uv.extend(corner_uv)
        elif uv is not None:
            self.uv.extend(uv[i] for face in faces for i in face)
        else:
            self.uv.extend([(0, 0)] * sum(map(len, faces)))
        self.colors.extend(tint if isinstance(tint, list) else [linear(tint)] * len(verts))
        self.normals.extend(map(xyz, normals) if normals is not None else [(0, 0, 0)] * len(verts))

    def build(self, obj, material):
        """生成可导出的网格，颜色用于木板色差和接触处的环境遮蔽。"""
        data = obj.data
        data.from_pydata(self.points, [], self.faces, shade_flat=False)
        data.update()
        data.materials.append(bpy.data.materials[material])
        if any(node.type == "TEX_IMAGE" for node in data.materials[0].node_tree.nodes):
            uv = data.uv_layers.new()
            uv.data.foreach_set("uv", [v for point in self.uv for v in point])
        if material not in ("Sky", "Flames", "Contact"):
            tint = data.color_attributes.new("Tint", type="BYTE_COLOR", domain="POINT")
            tint.data.foreach_set("color", [v for rgb in self.colors for v in (*rgb, 1)])
            data.color_attributes.active_color = tint
        data.normals_split_custom_set_from_vertices(self.normals)


class Part:
    """一个活动部件或静态场景区域。面向 +Z，转角以弧度表示。"""

    def __init__(self, name, at=(0, 0, 0), yaw=0, parent=None):
        self.obj = empty(name, at, parent.obj if parent else None, yaw)
        self.batches = {}

    def batch(self, mat):
        """同材质的几何共用一个绘制批次。"""
        if mat not in self.batches:
            self.batches[mat] = Batch()
        return self.batches[mat]

    def finish(self):
        """把几何挂到部件原点下，保留独立的操作轴。"""
        for mat, batch in self.batches.items():
            name = self.obj.name + "_" + mat
            obj = bpy.data.objects.new(name, bpy.data.meshes.new(name))
            bpy.context.collection.objects.link(obj)
            obj.parent = self.obj
            batch.build(obj, mat)
        self.batches.clear()

    def box(self, center, size, mat="Pine", tint=1, edge=0.005, rot=(0, 0, 0), grain=None):
        """生成倒角长方体，木纹默认沿最长边。"""
        c = Vector(center)
        q = rot if isinstance(rot, Quaternion) else Euler(rot).to_quaternion()
        half = [v * 0.5 for v in size]
        inset = min(edge, min(half) * 0.8)
        axis = grain if grain is not None else size.index(max(size))
        offset = (rng.random(), rng.random())
        if mat == "Cladding":
            # 松木贴图沿高度有三排木节。多数墙板取两排之间的直纹，少数取带小节的窄条。
            band = offset[1]
            row = (.24 + (band-.1)*.33 if band < .20
                   else (.114,.371,.642,.895)[int((band-.2)*5)])
            run = 2.05 + .74*band
        verts, normals, faces, uv = [], [], [], []
        corners = {}
        for a in range(3):
            b, d = (a+1) % 3, (a+2) % 3
            for sign in (-1, 1):
                f = []
                for j, k in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                    s = [0, 0, 0]
                    s[a], s[b], s[d] = sign, j, k * sign
                    pt = [s[n] * (half[n] if a == n else half[n] - inset) for n in range(3)]
                    u = b if a == axis else axis
                    v = d if u == b else b
                    f.append(len(verts))
                    corners[tuple(s), a] = len(verts)
                    verts.append(c + q @ Vector(pt))
                    normals.append(q @ Vector([sign if n == a else 0 for n in range(3)]))
                    if mat == "Brass":
                        uv.append((pt[u]/.21+.5, pt[v]/size[v]+.5))
                    elif mat in ("Iron","Pewter","Steel","Leather","Slate","Enamel"):
                        uv.append((pt[u]/.29+offset[0],pt[v]/.29+offset[1]))
                    elif mat == "Cladding":
                        uv.append((pt[u]/run+offset[0], pt[v]/1.34+row))
                    elif mat == "Worktop":
                        uv.append((pt[u]/size[u]+.5, pt[v]/size[v]+.5 if a == 1 else .17+pt[v]))
                    elif mat == "Rug":
                        uv.append((pt[2]/size[2]+0.5, pt[0]/size[0]+0.5))
                    else:
                        uv.append((pt[u] / 2.23 + offset[0], pt[v] / 0.83 + offset[1]))
                faces.append(f)
        if inset:
            for s in product((-1, 1), repeat=3):
                winding = s[0] * s[1] * s[2]
                faces.append([corners[s, i] for i in (0, 1, 2)][::winding])
                for a in range(3):
                    if s[a] > 0:
                        continue
                    t = tuple(1 if i == a else s[i] for i in range(3))
                    b, d = (a+1) % 3, (a+2) % 3
                    faces.append([corners[s,b], corners[t,b], corners[t,d], corners[s,d]][::winding])
        self.batch(mat).add(verts, faces, tint, uv, normals)

    def beam(self, start, end, width, depth, mat="Pine", tint=1, edge=0.006):
        """使木梁端点落在指定位置，深度方向尽量贴近本地 Z 轴。"""
        a, b = Vector(start), Vector(end)
        self.box((a+b)/2, ((b-a).length, width, depth), mat, tint, edge, (b-a).to_track_quat("X", "Z"))

    def lathe(self, center, profile, mat, tint=1, n=24, axis=UP, flutes=0, wave=0):
        """沿纵轴旋转半径和高度剖面，生成器皿的外壁、杯口和内壁。"""
        axis = Vector(axis).normalized()
        q = UP.rotation_difference(axis)
        c = Vector(center)
        verts, uv, faces = [], [], []
        lengths = [0]
        for p, t in zip(profile, profile[1:]):
            lengths.append(lengths[-1]+math.dist(p,t))
        repeats = max(1, round(max(r for r,_ in profile)*TAU/.26))
        local = []
        for j, (r, h) in enumerate(profile):
            for i in range(n):
                angle = TAU*i/n
                radius = max(0.0001, r * (1 + wave * math.cos(angle * flutes)))
                offset = Vector((math.cos(angle)*radius, h, math.sin(angle)*radius))
                local.append(offset)
                verts.append(c + q @ offset)
            if not j:
                continue
            for i in range(n):
                k, t = (j-1)*n+i, (j-1)*n+(i+1)%n
                face = (k, k+n, t+n, t)
                faces.append(face)
                # 木盖和金属端面按平面展开，避免木纹或划痕挤到轴心。
                flat = abs(h-profile[j-1][1]) < .45*abs(r-profile[j-1][0])
                if flat or mat == "EndGrain":
                    scale = 1.23 if mat == "EndGrain" else 3.84
                    uv.extend((.5+local[f].x*scale,.5+local[f].z*scale) for f in face)
                else:
                    for col,row in ((i,j-1),(i,j),(i+1,j),(i+1,j-1)):
                        if mat == "Pine":
                            uv.append((.23+lengths[row]*1.4,col/n))
                        elif mat == "Brass":
                            uv.append((col/n*repeats,lengths[row]/lengths[-1]))
                        else:
                            uv.append((col/n, lengths[row]*2.4))
        self.batch(mat).add(verts, faces, tint, corner_uv=uv)

    def rod(self, a, b, r, mat="Iron", tint=1, n=12, tip=None):
        """生成两端封闭的直杆，tip 指定另一端的半径。"""
        a, b = Vector(a), Vector(b)
        h = (b-a).length
        t = tip if tip is not None else r
        rim = min(r*0.12, h*0.15)
        self.lathe(a, [(0,0),(.9*r,0),(r,rim),(t,h-rim),(.9*t,h),(0,h)], mat, tint, n, b-a)

    def tube(self, path, r, mat="Iron", tint=1, n=9):
        """沿连续折线放样圆管。相邻截面共用朝向，弯曲处不会扭转。"""
        pts = [Vector(p) for p in path]
        verts, faces, uv = [], [], []
        lengths = [0]
        for a,b in zip(pts,pts[1:]):
            lengths.append(lengths[-1]+(b-a).length)
        for j, center in enumerate(pts):
            axis = (pts[min(j+1,len(pts)-1)] - pts[max(j-1,0)]).normalized()
            u = axis.orthogonal().normalized() if j == 0 else (u - axis*u.dot(axis)).normalized()
            v = u.cross(axis)
            for i in range(n):
                size = r[j] if isinstance(r, list) else r
                verts.append(center + size * (u*math.cos(TAU*i/n) + v*math.sin(TAU*i/n)))
                if j:
                    k, t = (j-1)*n+i, (j-1)*n+(i+1)%n
                    faces.append((k,k+n,t+n,t))
                    for col,row in ((i,j-1),(i,j),(i+1,j),(i+1,j-1)):
                        fraction = lengths[row]/lengths[-1]
                        uv.append((col/n,fraction) if mat == "Brass" else (fraction,col/n))
        self.batch(mat).add(verts, faces, tint, corner_uv=uv)

    def pad(self, center, radii, mat, tint=1, rot=(0,0,0), exponent=1, n=14, steps=8, tuft=0):
        """用超椭球生成圆角软垫，tuft 控制表面的绒面起伏。"""
        verts, faces, uv = [], [], []
        q = Euler(rot).to_quaternion()
        def soft(v):
            return math.copysign(abs(v)**exponent, v)
        for j in range(steps+1):
            b = math.pi*(j/steps - 0.5)
            for i in range(n):
                a = TAU*i/n
                p = [soft(math.cos(a)*math.cos(b)), soft(math.sin(b)), soft(math.sin(a)*math.cos(b))]
                scale = 1 + tuft*(math.sin(p[0]*15+2*math.sin(p[2]*12))*math.cos(p[1]*14)+rng.uniform(-1,1))
                co = Vector([p[k]*radii[k]*scale for k in range(3)])
                verts.append(Vector(center) + q @ co)
                uv.append(((co.x+co.z)*2, (co.y+co.z)*2))
                if j:
                    k, t = (j-1)*n+i, (j-1)*n+(i+1)%n
                    faces.append((k,k+n,t+n,t))
        self.batch(mat).add(verts, faces, tint, uv)

    def shadow(self, center, rx, rz):
        """在物体落脚处铺一层渐透明遮蔽。"""
        x, y, z = center
        self.batch("Contact").add([(x+dx*rx,y,z+dz*rz) for dx,dz in ((-1,1),(1,1),(1,-1),(-1,-1))],
                                  [(0,1,2,3)], uv=[(0,0),(1,0),(1,1),(0,1)])
