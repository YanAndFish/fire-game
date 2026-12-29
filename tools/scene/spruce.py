"""用下垂的枝条、成束的针叶和有厚度的积雪生成冷杉。"""

from math import cos, pi, sin
from random import Random

from mathutils.bvhtree import BVHTree
from mesh import Part, TAU, UP, Vector, linear


def drift(batch, path, width, load, rng, sides):
    """将一层圆拱状的积雪铺在枝上，两端用密集的小截面收成圆头。"""
    verts, colors, faces = [], [], []
    phase = rng.uniform(0, TAU)
    for k, p in enumerate(path):
        theta = pi*k/(len(path)-1)
        t = (1-cos(theta))*.5
        forward = (path[min(k+1, len(path)-1)]-path[max(0, k-1)]).normalized()
        across = forward.cross(UP).normalized()
        upper = across.cross(forward)
        swell = width * (.018+.982*sin(theta)**.78) * (1.12-.25*t)
        swell *= 1+.15*sin(phase+t*14)+.09*cos(phase*4+t*22)
        center = p + UP*(width*.32) + across*(width*.23*sin(phase+5*t))
        for i in range(sides):
            a = TAU*i/sides
            x = cos(a)*(1+.075*sin(phase+3*a+13*t))
            y = sin(a)
            depth = (.63+.09*cos(phase+13*t+a) if y > 0 else .46+.15*sin(phase+17*t)) * load
            verts.append(center + swell*(x*across + upper*(y*depth)))
            # 下层枝条背光，树心周围还受到相邻枝条的遮挡。
            shade = (.29 + max(0,y)**.82*.54 + t*.14)*(.39+.61*sin(t*pi*.77))
            colors.append((shade*.74,shade*.88+.016,shade*.91+.08))
            if k:
                u,v = (k-1)*sides+i,(k-1)*sides+(i+1)%sides
                faces.append((u,u+sides,v+sides,v))
    faces.append(tuple(range(sides)))
    faces.append(tuple(range(len(verts)-1,len(verts)-sides-1,-1)))
    batch.add(verts,faces,colors)


def needles(batch, start, end, size, rng, count):
    """沿下垂的短枝交替布置针叶，枝梢和朝外的针尖略亮。"""
    axis = end-start
    across = axis.cross(UP).normalized()
    normal = across.cross(axis).normalized()
    shadow = Vector(linear("1a303a"))
    tip = Vector(linear(rng.choice(("375458","324b51","254055","486160"))))
    verts = [start-across*size*.27, start+across*size*.27, end, start+normal*size*.26]
    faces = [(0,1,2),(0,2,3),(3,2,1)]
    colors = [shadow,shadow,tip,shadow]
    for i in range(count):
        t = i/count
        base = start+axis*t
        length = size*(1.11-.62*t)*rng.uniform(.68,1.29)
        lateral = across*(1 if i%2 else -1)*rng.uniform(.41,1.12)
        point = base + axis*rng.uniform(.13,.28) + length*(lateral + normal*rng.uniform(-.83,.52))
        v = len(verts)
        spread = size*rng.uniform(.065,.17)
        verts.extend([base-across*spread, base+across*spread, point])
        faces.append((v,v+1,v+2))
        colors.extend((shadow,shadow,tip))
    batch.add(verts,faces,colors)


def bough(tree, origin, angle, length, rng, detail):
    """用一根弯曲的主枝承雪，侧枝向两侧伸出，枝梢垂在雪脊下。"""
    fir = tree.batch("Fir")
    forward = Vector((cos(angle),0,sin(angle)))
    across = forward.cross(UP)
    load = rng.uniform(.74,1.16)
    bow = rng.uniform(.056,.152)
    sag = load*rng.uniform(.37,.68)
    drift_angle = rng.uniform(-.17,.17)
    width = min(.026, length*.223)*rng.uniform(.81,1.19)

    def stem(t):
        """返回主枝上沿长度比例 t 的位置。"""
        y = bow*sin(t*pi) - sag*t**1.74
        return origin + length*(forward*t + UP*y + across*drift_angle*t*t)

    if detail == 2:
        tree.tube([stem(t) for t in (0,.3,.6,.85,1)], [.005,.004,.003,.002,.001], "Fir","534d44",n=4)
    steps = (4,8,16)[detail]
    snow_end = rng.uniform(.77,1.01)
    path = [stem(snow_end*(1-cos(pi*i/steps))*.5) for i in range(steps+1)]
    drift(fir,path,width*(1.05 if detail else 1.27),load,rng,(6,8,12)[detail])
    count = (2,5,9)[detail]
    for j in range(count):
        t = .18 + .74*(j+rng.random())/count
        p = stem(t)
        reach = (1-t*.48)*min(.069,length*.54)*rng.uniform(.63,1.25)
        direction = forward*rng.uniform(.56,1.04) + across*((-1)**j*rng.uniform(.61,1.15))
        bend = rng.uniform(.61,1.17)
        end = p + reach*(direction-UP*bend)
        needles(fir,p,end,width*.87,rng,(0,4,10)[detail])
        if detail == 2:
            for flip in (-1,1):
                base = p.lerp(end,rng.uniform(.33,.67))
                tail = end+width*(across*flip*rng.uniform(.36,1.06)-UP*rng.uniform(.36,1.08))
                needles(fir,base,tail,width*.38,rng,6)
        if detail and rng.random() < (.52 if detail == 1 else .86):
            start = stem(t*.83)
            steps = 8 if detail == 2 else 4
            length_ratio = rng.uniform(.71,.95)
            ridge = []
            for i in range(steps+1):
                u = (1-cos(pi*i/steps))*.5*length_ratio
                ridge.append(start.lerp(end,u) + UP*(reach*bend*.83*u*(1-u)))
            drift(fir,ridge,min(width*.79,reach*.43)*rng.uniform(.64,1.18),load,rng,9 if detail == 2 else 6)
            # 有些枝梢只留一小团残雪。小雪团朝侧枝伸展，下面露出针叶。
            if detail == 2 and rng.random() < .54:
                mid = ridge[4]+UP*(width*.18)
                offset = (across*(-1)**j*.78+forward*.57-UP*.42)*width
                drift(fir,[mid + offset*t for t in (0,.12,.36,.61,.83,.96,1)],
                      width*.46,load,rng,8)
    needles(fir,stem(.78),stem(1.11),width*.57,rng,5*detail)


def spruce(name, detail, seed):
    """生成单位高度的冷杉。细节等级从海边的 0 到窗边的 2。"""
    rng = Random(seed)
    tree = Part(name)

    def trunk(h):
        """树心随高度略向风向偏弯，细枝从实际树心长出。"""
        return Vector((.017*h*h+.003*sin(h*13),h,.005*sin(7*h)-.009*h))

    path = [trunk(i/14) for i in range(15)]
    tree.tube(path,[.014*(1-p.y)**.83+.001 for p in path],"Fir","524742",n=7)
    levels = (10,11,14)[detail]
    for j in range(levels):
        h = .11+.87*(j+rng.uniform(.45,.82))/levels
        radius = .22*(1-h)**.78+.005
        count = rng.randint(4+detail,5+detail)
        offset = rng.uniform(0,TAU)
        for i in range(count):
            angle = offset+TAU*(i+rng.uniform(-.23,.23))/count
            height = h + rng.uniform(-.021,.021)
            length = radius*rng.uniform(.69,1.23)
            bough(tree,trunk(height),angle,length,rng,detail)
    for ring in (.898,.939,.974,.993):
        for k in range(3):
            angle = k*TAU/3 + ring*39
            length = (.015 + (1-ring)*.48)*rng.uniform(.83,1.16)
            bough(tree,trunk(ring),angle,length,rng,0)
    # 主干上的短枝很少接到雪，树冠内侧可以看到一层暗色针叶。
    shoots = 38+55*detail
    for i in range(shoots):
        h = .16+.815*i/shoots
        angle = i*2.4 + rng.uniform(-.29,.29)
        reach = min(.073,.14*(1-h)**.78)*rng.uniform(.63,1.16)
        start = trunk(h)
        end = start+reach*Vector((cos(angle),-rng.uniform(.53,1.08),sin(angle)))
        needles(tree.batch("Fir"),start,end,reach*.31,rng,5)
    crown_shadow(tree.batch("Fir"))
    tree.finish()
    return tree.obj.children[0]


def crown_shadow(fir):
    """按上方枝条遮住的天光比例压暗积雪。每棵样树只需计算一次。"""
    # 网格中的点已转换到 Blender 坐标，朝上是 Z 轴。
    canopy = BVHTree.FromPolygons(fir.points, fir.faces)
    rays = [Vector((cos(i*2.4),sin(i*2.4),.43+.14*i)).normalized() for i in range(9)]
    for i,p in enumerate(fir.points):
        if fir.colors[i][2] < .12:
            continue
        point = Vector(p)
        visibility = 0
        for ray in rays:
            hit = canopy.ray_cast(point + ray*.0012, ray, .16)[3]
            visibility += 1 if hit is None else min(1,hit*8)
        fir.colors[i] = Vector(fir.colors[i])*(.21 + .9*visibility/len(rays))
