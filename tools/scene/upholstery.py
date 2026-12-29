"""叠毯、软垫与扶手。织物沿布面展开，折弯处的经纬线也跟着转向。"""

from math import cos, sin, exp, pi, dist
import random

import numpy as np
from mathutils import Euler
from mesh import Vector, TAU, linear


def wool_maps(save, normals):
    """用交替的斜纹织出人字呢，在蓝色毯边加三道浅色纱线。"""
    rng = np.random.default_rng(714)
    y, x = np.mgrid[:512, :512]
    yarn = rng.normal(0, .071, x.shape)
    warp = rng.normal(0, .038, (1, 512))
    weft = rng.normal(0, .029, (512, 1))
    diagonal = abs(x % 32 - 16) + y + yarn*3.4
    stitch = .094*np.cos(diagonal*pi/4) + .057*np.cos(x*pi/2)*np.cos(y*pi/2)
    relief = yarn + stitch + warp + weft
    normals("herringbone", relief[::2, ::2], 1.78)
    wool = (.77 + relief)[..., None]
    save("oatmeal", wool * [1, .968, .927])
    border = np.minimum(x, 511-x)
    stripe = ((border > 35) & (border < 47)) | (abs(border-28) < 2) | (abs(border-54) < 2)
    cloth = np.where(stripe[..., None], linear("d3c6a6"), linear("718897"))
    cloth *= np.where((x % 64 < 2) | (y % 64 < 2), .66, 1)[..., None]
    save("selvedge", cloth * (wool+.12))


def sewn_cover(part, material, tint, rim, columns, rows, sample):
    """按横纵网格缝合布面和里衬，沿两层布之间的接缝滚边。

    sample 返回同一点的两面坐标和展开后的 UV。
    """
    front, back, uv, faces = [], [], [], []
    stride = columns + 1
    for j in range(rows+1):
        for i in range(columns+1):
            a, b, tex = sample(i, j)
            front.append(a)
            back.append(b)
            uv.append(tex)
            if i and j:
                k = len(front)-1
                faces.append((k-stride-1, k-stride, k, k-1))
    cloth = part.batch(material)
    cloth.add(front, faces, tint, uv)
    cloth.add(back, [face[::-1] for face in faces], tint, uv)

    end = rows*stride
    outline = [*range(columns), *range(columns, end, stride),
               *range(end+columns, end, -1), *range(end, -1, -stride)]
    border, seam, side_uv = [], [], []
    length = 0
    for k in outline:
        a, b = front[k], back[k]
        if seam:
            length += dist(a, border[-2])
        border.extend((a, b))
        side_uv.extend(((length*2, 0), (length*2, dist(a, b)*2)))
        seam.append((a+b)/2)
    part.batch("Twill").add(border, [(k, k+1, k+3, k+2) for k in range(0, len(border)-2, 2)],
                            rim, side_uv)
    part.tube(seam, .0028, "Wool", rim, n=6)


def blankets(bench):
    """三条毯子各折两次。上层的短穗垂过毯边。"""
    stack = [
        (.304, .192, -.056, -.011, "Twill", "b64e38", "cd7253"),
        (.292, .184, .036, .009, "Twill", "ebc38d", "c89962"),
        (.279, .182, .097, -.004, "Selvedge", 1, "7e98a4"),
    ]
    for level, (width, depth, yaw, offset, mat, tint, rim) in enumerate(stack):
        profile = []
        radius = .011
        for layer in range(3):
            direction = (-1)**layer
            for k in range(13):
                z = direction*depth*(1-k/6)
                if layer == 2:
                    z += .014*(k/12)**2
                profile.append((.01+layer*2*radius, z, direction, 0))
            if layer < 2:
                for k in range(1, 6):
                    angle = pi*k/6
                    profile.append((.01 + radius*(layer*2+1-cos(angle)),
                                    -direction*(depth + radius*sin(angle)),
                                    direction*cos(angle), sin(angle)))

        rotation = Euler((0, yaw, 0)).to_quaternion()
        origin = Vector((-2.783 + offset, .486 + level*.063, 2.549))
        columns = 36

        def fold(i, j):
            """让布面围绕半圆形的折弯转向，松开的布角沿桌面下垂。"""
            u = 2*i/columns - 1
            y, z, ny, nz = profile[j]
            hem = max(abs(u)**22, (2*j/(len(profile)-1)-1)**48)
            thick = .0106 - .0056*hem
            wave = sin(7*u + 8*z + level) + .48*sin(19*u - 11*z + level)
            wrinkle = exp(-80*(u - .6*z + .42)**2) - .6*exp(-132*(u - .6*z + .32)**2)
            x = width*u + .012*sin(58*y+level) + .006*u*sin(29*z + level)
            x -= .009*u**9 * (z/depth)**8
            z += .008*sin(5*u + 63*y) + .004*sin(13*u + level) + .01*u**6
            y += (.0006 + y*.082)*wave + .002*sin(4*u + level) + .072*y*wrinkle
            y -= .072*y*u**6 + .004*hem
            if level == 2:
                y += .012*u**8*(j/(len(profile)-1))**8
            p = origin + rotation @ Vector((x, y, z))
            n = rotation @ Vector((0, ny*thick, nz*thick))
            return p+n, p-n, ((u+1)/2, j/19)

        sewn_cover(bench, mat, tint, rim, columns, len(profile)-1, fold)
        if level == 2:
            rng = random.Random(974)
            for i in range(1, 45):
                a, b, _ = fold(i * columns / 45, len(profile)-1)
                start = (a+b)/2
                length = rng.uniform(.034, .051)
                drift = rng.uniform(-.009, .009)
                for side in (-1, 1):
                    path = [start + rotation @ Vector((drift*t + side*.00175*cos(6*t),
                                                       -.97*length*t*t + side*.0013*sin(6*t),
                                                       -length*t))
                            for t in (0, .24, .51, .76, 1)]
                    bench.tube(path, [.0016, .0019, .0018, .0017, .00135],
                               "Wool", "dbc69f" if side > 0 else "c8ac83", n=5)


def cushion(chair, center, size, tilt, material, tint, rim, buttons=False):
    """按缝线以内的充绒量塑造弧面，靠背上两处拉扣压进填充物。"""
    width, height, depth = size
    rotation = Euler(tilt).to_quaternion()
    center = Vector(center)
    steps = 32

    def cover(i, j):
        """在包边和拉扣附近收紧布面，边缘的褶皱向中央逐渐消失。"""
        u, v = -cos(pi*i/steps), -cos(pi*j/steps)
        x = width*u*(1 - .075*v**8*u**6) + .003*u*sin(12*v + 3*u)
        y = height*v*(1 - .104*u**8*v**6) + .004*v*sin(9*u + 3*v)
        fill = ((1-u**6)*(1-v**6))**.37
        ripple = u**6*sin(27*v + 7*u + 1.7*sin(6*v)) + v**6*cos(23*u - 6*v + sin(9*u))
        bulge = depth*(.175 + .825*fill + .089*ripple*fill)
        compression = .016*exp(-3*u*u - 4*v*v)
        compression += .012*exp(-88*(u+.51-.17*v)**2 - 12*(v-.81)**2)
        compression += .009*exp(-75*(v+.53+.27*u)**2 - 9*(u-.91)**2)
        if buttons:
            compression += .049*exp(-44*((abs(u)-.3827)**2 + (v-.195)**2))
        p = Vector((x, y, bulge))
        q = Vector((x, y, -bulge + compression))
        # 斜边上的布料也占长度，按展开的弧长给纹理留出宽度。
        tex_u = .42*(u+1) + .16*i/steps
        tex_v = .42*(v+1) + .16*j/steps
        return center+rotation@p, center+rotation@q, (tex_u, tex_v)

    sewn_cover(chair, material, tint, rim, steps, steps, cover)
    if buttons:
        for i in (12, 20):
            _, at, _ = cover(i, 18)
            chair.pad(at, (.018, .018, .01), "Wool", rim, tilt, n=14, steps=7)


def armrest(chair, side):
    """沿椅架刨出圆头扶手，在掌心和肘部常接触的木面露出浅色木纹。"""
    points, faces, uv, colors = [], [], [], []
    oak = linear("be8a5d")
    worn = linear("ffdcaa")
    n = 24
    for j in range(35):
        t = -cos(pi*j/34)
        z = -.046 + .431*t
        end = max(.005, (1-t**18)**.5)
        for i in range(n):
            angle = TAU*i/n
            x = .064*end*sin(angle)
            h = .034*end*cos(angle)
            wear = max(0, cos(angle))**3 * (exp(-32*(t+.71)**2) + .76*exp(-13*(t-.28)**2))
            wear *= .9 + .09*sin(43*t+86*x)
            colors.append(tuple(a + (b-a)*wear for a, b in zip(oak, worn)))
            points.append((side*.409+x, .668 + .074*z + h, z))
            uv.append((.53 + z*.71, .58 + (x+.4*h)*1.26 + side*.12))
            if j:
                k, m = (j-1)*n+i, (j-1)*n+(i+1)%n
                faces.append((k, k+n, m+n, m))
    chair.batch("Pine").add(points, faces, colors, uv)
