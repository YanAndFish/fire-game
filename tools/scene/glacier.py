"""根据海面轮廓与峰脊生成海湾的冰山。"""

from math import ceil, exp, sin, pi
from random import Random

from mathutils import Vector, noise
from mesh import Part, linear

# 从左到右记录水线的 x、z 和峰脊的 x、y、z，单位为米。末列是断面透光程度。
# 主峰朝左下方开裂。背向月光的厚冰留出深色窄缝，分隔相邻的亮面。
PROFILE = [
    (-23, -1, -20, 1.6, -3, .08),
    (-21, 2, -18, 3.6, 1, .13),
    (-18, 5, -15, 5.2, 3, .18),
    (-15, 6, -11.6, 6.55, 3.9, .07),
    (-13.2, 5.5, -10, 6.9, 5.1, .02),
    (-12.4, 7.7, -9.6, 7.9, 5.8, .26),
    (-11.2, 8.5, -8.9, 8.55, 6.85, .12),
    (-10.4, 9.7, -8.2, 9.3, 7.4, .55),
    (-10.28, 9.34, -8.09, 9.45, 7.17, .13),
    (-9.8, 9.3, -7.98, 9.4, 7.28, .19),
    (-8.25, 7.3, -6.4, 9.2, 6.87, .04),
    (-7.3, 6.9, -5.1, 9.01, 6.3, .02),
    (-6.98, 8.9, -4.9, 9.25, 7.45, .16),
    (-6, 10.4, -4.1, 9.96, 8.72, .59),
    (-5.89, 10.13, -4, 9.78, 8.41, .18),
    (-5.3, 10, -3.74, 10.03, 8.3, .12),
    (-4.69, 9.3, -3.18, 10.32, 8.06, .12),
    (-3.6, 10.9, -.3, 10.73, 8.37, .34),
    (-2.83, 11.78, .57, 11.16, 8.68, .63),
    (-2.68, 11.47, .67, 11.23, 8.57, .46),
    (-1.92, 12.26, 1.09, 11.47, 9.1, .98),
    (-1.74, 11.7, 1.2, 11.54, 9, .16),
    (-1.1, 11.91, 1.37, 11.52, 9.25, .34),
    (1.1, 10.96, 1.86, 11.34, 8.73, .19),
    (1.72, 8.92, 2.07, 9.98, 7.6, .04),
    (3, 8.44, 3.14, 9.89, 6.25, .08),
    (4.8, 8.1, 4.28, 9.6, 6.21, .02),
    (5.39, 9.21, 4.81, 9.2, 6.92, .32),
    (6.72, 8.66, 6.33, 9.03, 6.53, .14),
    (7.44, 7.46, 6.67, 8.68, 5.63, .03),
    (8.16, 8.25, 6.92, 8.36, 6.25, .24),
    (9.32, 6.2, 8.56, 8.1, 4.7, .08),
    (11.31, 4.8, 10.5, 7.27, 3.92, .03),
    (12.12, 5.31, 11.3, 7.37, 4.13, .24),
    (14.51, 4.5, 13.6, 6.14, 2.9, .16),
    (16.31, 1.7, 15.1, 5.9, 1.02, .05),
    (17.81, 1.5, 16, 4.8, .8, .28),
    (20.56, -.1, 18, 2.38, -1, .1),
    (22.13, -2, 19, 1.73, -3, .08),
]


def grain(x, y, seed):
    """返回断面的连续起伏。纵向变化比横向缓，冰纹沿裂面延伸。"""
    return noise.noise(Vector((x, y, seed)), noise_basis='PERLIN_ORIGINAL')


def iceberg(center):
    """在水线和峰脊之间铺设斜向冰壁，封住背面与底部。"""
    ice = Part("Glacier", center)
    body = ice.batch("Ice")
    rng = Random(9212)
    palette = ("08284a", "1b507c", "80ccff", "cdeaff", "67e9ff")
    deep, middle, thin, snow, foam = (Vector(linear(c)) for c in palette)
    verts, faces, colors = [], [], []
    levels = 74
    # 每列从水线走到峰顶，再用四个点封住山顶与背面。
    stride = levels + 5
    samples = []
    for left, right in zip(PROFILE, PROFILE[1:]):
        width = max(right[0] - left[0], right[2] - left[2])
        count = max(2, ceil(width * 7.8))
        for i in range(count):
            offset = rng.uniform(-.24, .24)
            u = (i + offset) / count if i else 0
            samples.append(tuple(a + (b-a)*u for a,b in zip(left, right)))
    samples.append(PROFILE[-1])

    for i, (x0, z0, x1, height, z1, clarity) in enumerate(samples):
        crest = height + .24*grain(x1*1.3, 2, 9) + .063*grain(x1*5, 4, 6)
        for j in range(levels + 1):
            # 水线附近加密网格。错开中间各排顶点，防止整排冰纹同时反光。
            offset = rng.uniform(-.38, .38)
            u = (j + offset) / levels if 0 < j < levels else j / levels
            t = .44*u + .56*u*u
            y = t*crest
            fault = grain(x0*.7, y*.52, 8)
            facet = grain(x0*1.76, y*.83, 6)
            splinter = grain(x0*4.6, y*1.73, 7)
            x = x0 + (x1-x0)*t + .35*grain(x0*.35, y*.5, 5) + .08*facet
            z = z0 + (z1-z0)*t + .57*fault + .21*facet + .072*splinter
            verts.append(Vector((x, y, z)))

            light = clarity + .094*fault + .077*facet + .044*splinter
            light += .062*grain(x0*.91, y*.25, 3) + .042*grain(x0*8.67, y*2.1, 1)
            blue = deep.lerp(middle, min(1, max(.04, light+.05)*2.36))
            blue = blue.lerp(thin, max(0, light-.22)**1.4)
            frost = max(0, 1-(crest-y)*(1.2+2.7*abs(fault)))
            blue = blue.lerp(snow, .47*frost**5)
            glow = (.11 + .86*max(0,light)) * exp(-y*(1.46+.85*fault))
            glow += (.31 + .28*rng.random()) * exp(-y*11)
            colors.append(blue.lerp(foam, min(.95, glow)))
        # 冰山和倒影共用网格，封底伸入水下会让倒影挡住冰壁。
        x, y, z = verts[-1]
        verts.extend([(x, y+.08, z-.39), (x, y+.07, z-1.4), (x*.97, y*.88, -5),
                      (x*.97, 0, -7)])
        colors.extend([snow*.85, snow*.57, snow*.38, deep])
        base = i*stride
        if i:
            for j in range(stride):
                a = base + j
                b = base + (j+1) % stride
                faces.extend([(a-stride, a, b), (a-stride, b, b-stride)])
    faces.extend([tuple(range(stride)), tuple(reversed(range(base, base+stride)))])
    # 薄刃的迎光面与背光面共用一条峰脊。以相邻断面的夹角突出局部棱线。
    moon = Vector((-.76, .52, .38)).normalized()
    for i in range(1, len(samples)-1):
        for j in range(1, levels):
            k = i*stride+j
            left = verts[k]-verts[k-stride]
            right = verts[k+stride]-verts[k]
            rise = verts[k+1]-verts[k-1]
            normal = (left+right).cross(rise).normalized()
            sharp = max(0, 1-left.normalized().dot(right.normalized()))
            colors[k] *= .76 + .43*max(0, normal.dot(moon)) + .16*rng.random()
            colors[k] = colors[k].lerp(thin, min(.11, sharp**3 * .07))
    cracks(verts, colors, stride, levels, rng)
    body.add(verts, faces, colors)
    ice.finish()


def cracks(verts, colors, stride, levels, rng):
    """在冰壁上开出长短不同的裂隙。裂口两侧一明一暗，末端渐浅。"""
    blue = Vector(linear("9ddfff"))
    ink = Vector(linear("041c3d"))
    count = len(verts)//stride

    def fissure(col, row, length, drift, up, depth):
        """把裂缝中线压入冰壁，边缘留一线透光的薄冰。"""
        for step in range(length):
            if not 1 < col < count-2 or not 0 < row < levels:
                break
            k = round(col)*stride + row
            strength = depth * sin(pi*step/length)**.58
            verts[k].z -= .16*strength
            colors[k] = colors[k].lerp(ink, .78*strength)
            shine = strength * (.03 + rng.random()**3 * .24)
            colors[k-stride] = colors[k-stride].lerp(blue, shine)
            col += drift + rng.uniform(-.26, .26)
            row += up

    for col in range(5, count-5):
        if rng.random() < .41:
            row = rng.randrange(1, levels)
            up = 1 if row < levels/2 else -1
            length = 4 + round(33*rng.random()**3)
            fissure(col, row, length, rng.uniform(-.18, .21), up, rng.uniform(.5, 1))
            if length > 15:
                fissure(col, row, length//2, rng.choice((-.62,.65)), up, .56)
