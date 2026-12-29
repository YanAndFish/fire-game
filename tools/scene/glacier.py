"""根据海面轮廓与峰脊生成海湾的冰山。"""

from math import ceil, exp, sin, pi
from random import Random

from mathutils import Vector, noise
from mesh import Part, linear

# 从左到右记录水线的 x、z 和峰脊的 x、y、z，单位为米。末列是断面透光程度。
# 主峰朝左下方开裂。背向月光的厚冰留出深色窄缝，分隔相邻的亮面。
PROFILE = [
    (-22.8, -1, -21, 2.3, -2, .13),
    (-21.7, 1, -20.7, 4.2, .3, .34),
    (-21.1, 2.3, -20.2, 4.9, 1, .67),
    (-20.9, 1.85, -19.9, 4.8, .74, .08),
    (-19, 1.98, -18.2, 4.69, .87, .19),
    (-18.3, 3.5, -17.3, 4.39, 2.25, .41),
    (-18, 3.31, -17.1, 4.3, 2.03, .12),
    (-15, 3.6, -14.98, 3.94, 2.1, .02),
    (-14.4, 4.2, -13.2, 4.72, 2.7, .25),
    (-13.2, 5.5, -11.6, 7.3, 4.9, .04),
    (-12.4, 7.7, -10.9, 8.8, 5.8, .26),
    (-11.2, 8.5, -10.2, 8.69, 6.85, .12),
    (-10.4, 9.7, -9.6, 9.5, 7.4, .47),
    (-10.28, 9.34, -9.42, 9.45, 7.17, .08),
    (-9.8, 9.3, -8.5, 9.38, 7.28, .12),
    (-8.25, 7.3, -7, 8.88, 6.87, .04),
    (-7.3, 6.9, -6.5, 8.65, 6.3, .02),
    (-6.98, 8.9, -6.4, 8.87, 7.45, .16),
    (-6, 10.4, -5.8, 9.3, 8.72, .51),
    (-5.89, 10.13, -5.72, 9.2, 8.41, .15),
    (-5.3, 10, -4.14, 9.08, 8.3, .09),
    (-4.69, 9.3, -3.72, 9.46, 8.06, .06),
    (-3.6, 10.9, -1.18, 10.24, 8.37, .32),
    (-2.83, 11.78, -.37, 11.01, 8.68, .57),
    (-2.68, 11.47, -.21, 10.97, 8.57, .21),
    (-1.92, 12.26, .43, 11.41, 9.1, .68),
    (-1.74, 11.7, .51, 11.55, 9, .12),
    (-1.1, 11.91, .69, 11.45, 9.25, .24),
    (.87, 12.2, .97, 11.32, 9.12, .67),
    (1.06, 11.8, 1.11, 11.42, 8.93, .21),
    (1.62, 12.1, 1.87, 10.86, 9.22, .91),
    (2.37, 11.81, 2.42, 10.21, 8.67, .59),
    (2.5, 11.32, 2.53, 10.07, 8.46, .15),
    (3.1, 10.13, 3.45, 9.18, 7.93, .11),
    (4.2, 9.98, 3.97, 8.06, 7.81, .43),
    (4.41, 9.34, 4.16, 8.16, 7.63, .05),
    (5.39, 9.21, 4.81, 7.51, 6.92, .23),
    (6.72, 8.66, 6.33, 7.06, 6.53, .03),
    (7.44, 7.46, 6.67, 7.62, 5.63, .06),
    (8.16, 8.25, 6.92, 7.89, 6.25, .43),
    (9.32, 6.2, 8.56, 7.71, 4.7, .06),
    (11.31, 4.8, 10.5, 6.64, 3.92, .03),
    (12.12, 5.31, 11.3, 6.92, 4.13, .24),
    (14.51, 4.5, 13.6, 5.31, 2.9, .16),
    (16.31, 1.7, 15.1, 4.55, 1.02, .05),
    (17.81, 1.5, 16, 4.23, .8, .28),
    (20.56, -.1, 18, 3.81, -1, .1),
    (21.4, -2, 19, 2.93, -3, .08),
]


def grain(x, y, seed):
    """返回断面的连续起伏。纵向变化比横向缓，冰纹沿裂面延伸。"""
    return noise.noise(Vector((x, y, seed)), noise_basis='PERLIN_ORIGINAL')


def iceberg(center):
    """在水线和峰脊之间铺设斜向冰壁，封住背面与底部。"""
    ice = Part("Glacier", center)
    body = ice.batch("Ice")
    rng = Random(9212)
    palette = ("06244b", "12518c", "80ceff", "9bcfff", "50e5ff")
    deep, middle, thin, snow, foam = (Vector(linear(c)) for c in palette)
    verts, faces, colors = [], [], []
    levels = 78
    cap = 8
    stride = levels + cap + 3
    samples = []
    for left, right in zip(PROFILE, PROFILE[1:]):
        width = max(right[0] - left[0], right[2] - left[2])
        count = max(2, ceil(width * 8.6))
        for i in range(count):
            offset = rng.uniform(-.24, .24)
            u = (i + offset) / count if i else 0
            samples.append(tuple(a + (b-a)*u for a,b in zip(left, right)))
    samples.append(PROFILE[-1])

    for i, (x0, z0, x1, height, z1, clarity) in enumerate(samples):
        crest = height + .53*grain(x1*1.34, 2, 9) + .16*grain(x1*5, 4, 6)
        # 右侧断面较低，从木屋能看到冰原向后隆起的雪冠。
        shoulder = min(2.88, .35+.44*max(0, x1-1))
        if x1 < -3:
            shoulder = .53+.87*abs(grain(x1*.2, 2, 2))
        crown = height + shoulder + .29*grain(x1*.34, 3, 7)
        for j in range(levels + 1):
            # 水线附近加密网格。错开中间各排顶点，防止整排冰纹同时反光。
            offset = rng.uniform(-.38, .38)
            u = (j + offset) / levels if 0 < j < levels else j / levels
            t = .44*u + .56*u*u
            y = t*crest
            fault = grain(x0*.67, y*.42, 8)
            facet = grain(x0*1.71, y*.76, 6)
            splinter = grain(x0*4.6, y*1.73, 7)
            # 冰壁在水面向外翻出，顺着裂缝向上收拢。
            bow = 1-(1-t)**1.84
            x = x0 + (x1-x0)*bow + .48*grain(x0*.38, y*.37, 5) + .09*facet
            z = z0 + (z1-z0)*bow + .47*fault + .27*facet + .12*splinter
            verts.append(Vector((x, y, z)))

            light = clarity + .21*fault + .17*facet + .075*splinter
            light += .102*grain(x0*.91, y*.25, 3) + .067*grain(x0*8.67, y*2.1, 1)
            blue = deep.lerp(middle, min(1, max(.05, light+.09)*2.38))
            blue = blue.lerp(thin, min(1,max(0, light-.18)**1.43))
            frost = max(0, 1-(crest-y)*(1.2+2.7*abs(fault)))
            blue = blue.lerp(snow, .43*frost**5)
            glow = (.032 + .21*max(0,light)) * exp(-y*(.72+.57*fault))
            glow += (.63 + .31*rng.random()) * exp(-y*(13+11*facet))
            colors.append(blue.lerp(foam, min(.99, glow)))
        x, y, z = verts[-1]
        for k in range(1,cap+1):
            v = k/cap
            dx = v*(.41+1.35*grain(x1*.31,v*.74,8))
            dz = -(2.6+.58*grain(x1*.74,v,2))*v
            snowline = y + (crown-y)*v**.63 + .22*grain(x1*1.24,3*v,2)*v
            verts.append((x+dx, snowline, z+dz))
            powder = .54+.23*v + .15*grain(x1*2,4*v,3) + .14*grain(x1*.43, 2*v, 9)
            colors.append(snow*powder)
        verts.extend([(x*.97, y*.83, -9), (x*.97, 0, -10)])
        colors.extend([snow*.38, deep])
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
            colors[k] *= .59 + .72*max(0, normal.dot(moon)) + .08*rng.random()
            colors[k] = colors[k].lerp(thin, min(.056, sharp**3 * .041))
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
            shine = strength * (.009 + rng.random()**3 * .092)
            colors[k-stride] = colors[k-stride].lerp(blue, shine)
            col += drift + rng.uniform(-.26, .26)
            row += up

    for col in range(5, count-5):
        if rng.random() < .52:
            row = rng.randrange(1, levels)
            up = 1 if row < levels/2 else -1
            length = 6 + round(35*rng.random()**2)
            fissure(col, row, length, rng.uniform(-.18, .21), up, rng.uniform(.5, 1))
            if length > 15:
                fissure(col, row, length//2, rng.choice((-.62,.65)), up, .56)
