"""工作台上的纸盒火柴和成卷的桦树皮。"""

from math import cos, sin
import random

import numpy as np
from mesh import Part, TAU, linear


def paper_maps(save, normals):
    """在同一张印刷纸上排入松林商标和擦火砂条。"""
    rng = np.random.default_rng(238)
    y, x = np.mgrid[:512, :512]
    flecks = rng.normal(0, .095, x.shape)
    fibers = (np.roll(flecks, 1, 1) + flecks + np.roll(flecks, -1, 1)) / 3
    stock = (1 + fibers + flecks)[..., None] * linear("f5dbb2")
    save("card", stock[::2, ::2])
    normals("paper-fibers", fibers[::4, ::4], 1.8)

    # 先印出雪山和湖面的留白，再沿坡脚压上红色松林。
    u = x - 256 + 4 * fibers
    v = y - 326 + 4 * flecks
    edge = np.minimum(247 - abs(u), 162 - abs(v))
    paper = (u - 91)**2 + (v - 78)**2 < 25**2
    ridge = np.interp(u, [-187,-110,-79,-30,13,31,56,127,187],
                      [-63,58,39,119,55,64,29,9,-63])
    slope = -66 + .11*u + 9*np.sin(u/41) + 29*(u/187)**8
    paper |= (v < ridge) & (v > slope) & (abs(u) < 187)
    cut = np.interp(v, [-66,-15,13,26,51,92], [33,-16,0,-19,-20,-30])
    paper &= ~((u > cut) & (u < 65 - v) & (v < ridge - 25) & (v > slope + 8))
    for cx, height in ((-124, 112), (-77, 80), (101, 91), (143, 60)):
        t = (v + 71) / height
        width = height * (.069 + .185*(1-t) - .107*((t*5) % 1))
        tree = (t > 0) & (t < 1) & (abs(u - cx) < np.where(t < .17, 3, width))
        paper &= ~tree
    for i in range(6):
        paper |= (abs(v + 86 + i*7) < 1.5) & (abs(u + 9*sin(i*3)) < 135 - i*19)
    for side in (-1, 1):
        paper |= abs(u - side*185) + .55*abs(v-54) < 8
    paper |= (edge < 2) | ((edge > 10) & (edge < 13)) | ((edge > 17) & (edge < 18))
    wear = np.clip((flecks + fibers - .22) * 3 + np.maximum(0, 1 - edge/9), 0, .86)
    ink = (1 + flecks*1.95 + fibers)[..., None] * linear("b43422")
    label = ink + (stock - ink) * np.maximum(wear, paper)[..., None]

    sand = (1 + flecks*4 + fibers)[..., None] * linear("502f29")
    for _ in range(15):
        length = rng.uniform(48, 178)
        dx = x - rng.uniform(0, 512)
        dy = y - rng.uniform(18, 100) - dx*rng.uniform(-.24, .21)
        mark = np.maximum(0, 1 - (dy/rng.uniform(.7, 2.7))**2 - (dx/length)**2)
        sand += (stock - sand) * (mark * rng.uniform(.12, .53))[..., None]
    label[:124] = sand[:124]
    save("match-print", label)


def matchbox():
    """把三层长火柴摆在半开的内托里，露出药头和纸板折边。"""
    box = Part("Matchbox", (.991, .8506, 2.331), .17)
    # 纸套的开口朝 X 轴。内托靠纸套底板支撑，两边留出推拉的间隙。
    for h in (.0005, .0295):
        box.box((.022, h, 0), (.11, .001, .074), "Card", edge=.00019)
    for side in (-1, 1):
        box.box((.022, .015, side*.0365), (.11, .028, .001), "Card", edge=.00019)
        z = side*.03713
        box.batch("MatchPrint").add([(-.03, .004, z), (.074, .004, z),
                                     (.074, .026, z), (-.03, .026, z)],
                                    [(0, 1, 2, 3)[::side]], uv=[(0, 0), (1, 0), (1, .23), (0, .23)])
    box.batch("MatchPrint").add([(.077, .03011, -.037), (-.033, .03011, -.037),
                                 (-.033, .03011, .037), (.077, .03011, .037)],
                                [(0, 1, 2, 3)], uv=[(0, .303), (1, .303), (1, .97), (0, .97)])
    box.box((-.022, .0016, 0), (.108, .0012, .070), "Card", .59, .0002)
    for side in (-1, 1):
        box.box((-.022, .0137, side*.0344), (.108, .023, .0012), "Card", .88, .00026)
        x = -.022 + side*.0534
        box.box((x, .0137, 0), (.0012, .023, .0676), "Card", .87, .00024)
        box.box((x - side*.0011, .018, 0), (.001, .014, .0672), "Card", edge=.00032)
        for z in (-.0333, .0333):
            box.box((x - side*.0055, .0132, z), (.0076, .022, .001), "Card", .78, .00016)

    card = box.batch("Card")
    first_match = len(card.points)
    rng = random.Random(775)
    for row, count in enumerate((8, 7, 6)):
        for i in range(count):
            z = .0081 * (i - (count - 1) / 2) + rng.uniform(-.00025, .00025)
            x = rng.uniform(-.069, -.059)
            h = .0059 + row*.00618
            r = rng.uniform(.00336, .00356)
            tint = (.49, .71, .98)[row]
            drop = .00175 + row*.00245
            shaft = tuple(channel*tint for channel in linear("ffc68e"))
            box.box((x+.044, h-drop/2, z), (.086, .0035, .0035), "Card", shaft, .00019,
                    rot=(rng.uniform(-.14, .14), rng.uniform(-.023, .023), -drop/.086))
            cap = [(0, -.0047), (.64*r, -.004), (.96*r, -.0023), (r, .0006),
                   (.88*r, .003), (.71*r, .0042), (0, .0044)]
            red = linear(rng.choice(("c5371d", "ba341d", "db4b29", "a53120")))
            box.lathe((x, h, z), cap, "Card", tuple(c*tint for c in red), 12, (1, 0, 0), 5, .035)
    # 纸套挡住了火柴梗尾部的环境光。
    for i in range(first_match, len(card.points)):
        x = card.points[i][0]
        shade = min(1, max(.22, (.042-x)*10))
        card.colors[i] = tuple(c*shade for c in card.colors[i])
    # 纸板的纤维比家具上的松木纹细，缩短贴图的平铺间距。
    card.uv = [(18*u, 8*v) for u, v in card.uv]
    box.shadow((0, .0003, 0), .129, .074)
    box.finish()


def bark_maps(save, normals):
    """生成白桦皮上断续的深色皮孔和顺着皮孔翘起的浅色薄边。"""
    rng = np.random.default_rng(846)
    y, x = np.mgrid[:384, :512]
    grain = rng.normal(0, .041, x.shape)
    bands = rng.normal(0, .041, (384, 1)) + .089*np.sin(.05*y + .004*x)
    cracks = np.zeros_like(grain)
    for _ in range(520):
        i, j = rng.integers(512), rng.integers(384)
        width = int(rng.exponential(7) + 3)
        height = min(4, width//9 + 1)
        v, u = np.mgrid[-height:height+1, -width:width+1]
        tooth = np.maximum(0, 1 - (u/width)**2 - ((v + .5*np.sin(u*.41))/height)**2)
        cracks[(v+j) % 384, (u+i) % 512] += tooth * rng.uniform(.53, 1.55)
    lip = np.roll(cracks, 2, axis=0)
    base = 1 + grain + bands - .85*cracks + .33*lip
    save("birch", base[..., None]*linear("eddcc3"))
    normals("birch-peel", (grain + bands - cracks + .56*lip)[::2, ::2], 2.1)


def birch_roll():
    """卷起一张有厚度的桦皮，用两匝麻绳束住中段。"""
    roll = Part("BirchRoll", (1.427, .913, 2.422), -.41)
    surface = roll.batch("Birch")
    rng = random.Random(137)
    sections, width = 148, 9
    outer, inner, uv, colors, faces = [], [], [], [], []
    # 绳圈压紧最外一圈树皮。两头的皮边松开后会稍稍外翻。
    def bound_radius(angle):
        """返回束绳位置的桦皮外径的一半。"""
        return .062 + .0013*sin(3*angle) + .0008*sin(5*angle)

    length = 0
    for i in range(sections+1):
        t = i/sections
        a = TAU * (3.65*t + .69)
        r = bound_radius(a) - max(0, .78 - t)*.062
        length += r * TAU*3.65/sections
        for j in range(width):
            f = 2*j/(width-1) - 1
            z = f*.126 + abs(f)**4 * (rng.uniform(-.0024, .0024) + .003*sin(3*a+f))
            curl = f*f * (.003 + .002*cos(a*3 + 9*f))
            angle = a + f*.054 + t**16*.115*sin(f*5)
            radius = r + curl + .012*t**22*f*f
            for verts, depth in ((outer, 0), (inner, .0013)):
                verts.append(((radius-depth)*cos(angle), .94*(radius-depth)*sin(angle), z))
            uv.append((length/.36, z/.27+.5))
            shade = (.25 + .75*min(1, abs(f)**3 + 3*max(t-.69, 0)))
            colors.append((shade, shade, shade))
            if i and j:
                k = len(uv)-1
                faces.append((k-width-1, k-1, k, k-width))
    surface.add(outer, faces, colors, uv)
    lining = [tuple(channel * shade[0] for channel in linear("bb8659")) for shade in colors]
    surface.add(inner, [face[::-1] for face in faces], lining, uv)
    # 端面单独计算法线，薄边在斜光下形成一条连贯的亮线。
    for start, step, n in ((0, width, sections), (-1, -width, sections),
                           (width-1, -1, width-1), (-width, 1, width-1)):
        points = [sheet[start+i*step] for i in range(n+1) for sheet in (outer, inner)]
        surface.add(points, [(i, i+1, i+3, i+2) for i in range(0, n*2, 2)], "e3bd85",
                    [(i//2*.038, i%2*.01) for i in range(len(points))])

    for side in (-1, 1):
        path = []
        for i in range(45):
            a = TAU * i / 44
            r = bound_radius(a) + .0022
            path.append((r*cos(a), .94*r*sin(a), side*.003 + .0015*sin(2*a)))
        roll.tube(path, .0028, "Wool", "bc9566", n=7)
    knot = [(-.009, .06, .005), (.004, .065, .006), (.011, .06, -.003),
            (.003, .06, -.01), (-.007, .065, -.006), (.007, .065, .007)]
    roll.tube(knot, .003, "Wool", "bd935e", n=7)
    for side in (-1, 1):
        path = [knot[-1 if side == 1 else 0]]
        for i in range(1, 12):
            a = TAU/4 - side*(.125 + .076*i + .13*sin(.47*i + side))
            r = bound_radius(a) + .0036
            path.append((r*cos(a), .94*r*sin(a), side*(.011 + .0051*i)))
        roll.tube(path, .0028, "Wool", "bf905a", n=7)
        roll.pad(path[-1], (.0027, .0026, .0026), "Wool", "d4ac78", n=7, steps=4)
    roll.shadow((0, -.062, 0), .117, .212)
    roll.finish()
