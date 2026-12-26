"""用分叉枝条、针簇和压在枝条上方的积雪生成冷杉。"""

from math import cos, pi, sin
from random import Random
from mesh import Part, TAU, UP, Vector, linear


def drift(batch, path, width, load, rng, sides):
    """沿着受压的枝干铺雪。截面朝上鼓起，底部贴近枝条。"""
    verts, colors, faces = [], [], []
    shoulder = rng.uniform(.83,1.16)
    phase = rng.uniform(0,TAU)
    for k, p in enumerate(path):
        t = k/(len(path)-1)
        forward = (path[min(k+1,len(path)-1)]-path[max(0,k-1)]).normalized()
        across = forward.cross(UP).normalized()
        upper = across.cross(forward)
        swell = (.035 + sin(t*pi)**.43) * (.96+.108*sin(phase+t*10)) * rng.uniform(.92,1.06)
        center = p + UP*(width*.17) + across*(width*.18*sin(phase+5*t))
        for i in range(sides):
            a = TAU*i/sides
            x = cos(a)*swell*rng.uniform(.88,1.12)
            y = sin(a)
            relief = (.86 if y > 0 else .61) * load
            verts.append(center + width*(x*across + upper*(y*swell*relief*shoulder)))
            shade = max(0,y)**.75*.72 + .055 + t*.11
            colors.append((shade*.84,shade*.93+.024,shade*.89+.10))
            if k:
                u,v = (k-1)*sides+i,(k-1)*sides+(i+1)%sides
                faces.append((u,u+sides,v+sides,v))
    batch.add(verts,faces,colors)


def needles(batch, start, end, size, rng, detail):
    """沿下垂的枝梢交错排布针簇。针尖比根部略亮。"""
    axis = end-start
    across = axis.cross(UP).normalized()
    normal = across.cross(axis).normalized()
    verts, faces, colors = [], [], []
    shadow = Vector(linear("253c46"))
    tip = Vector(linear(rng.choice(("466362","3e5556","324854","507069"))))
    count = 8 if detail else 4
    for i in range(count):
        t = i/count
        base = start+axis*t
        length = size*(1.11-.62*t)*rng.uniform(.68,1.29)
        lateral = across*(1 if i%2 else -1)*rng.uniform(.41,1.12)
        point = base + axis*rng.uniform(.18,.37) + length*(lateral + normal*rng.uniform(-.83,.52))
        v = len(verts)
        spread = size*rng.uniform(.058,.181)
        verts.extend([base-across*spread, base+across*spread, point, base+normal*spread*1.7])
        faces.extend([(v,v+1,v+2),(v,v+2,v+3),(v+3,v+2,v+1)])
        colors.extend((shadow,shadow,tip,tip*.54))
    batch.add(verts,faces,colors)


def bough(tree, origin, angle, length, rng, detail):
    """让主枝按积雪厚度向下弯曲，侧枝交错伸展。"""
    fir = tree.batch("Fir")
    forward = Vector((cos(angle),0,sin(angle)))
    across = forward.cross(UP)
    load = rng.uniform(.66,1.08)
    bow = rng.uniform(.047,.153)
    sag = load*rng.uniform(.30,.61)
    drift_angle = rng.uniform(-.17,.17)
    width = min(.0195, length*.19)*rng.uniform(.83,1.14)
    def stem(t):
        """返回主枝上沿长度比例 t 的位置。"""
        y = bow*sin(t*pi) - sag*t**1.55
        return origin + length*(forward*t + UP*y + across*drift_angle*t*t)

    if detail:
        tree.tube([stem(t) for t in (0,.3,.6,.85,1)], [.005,.004,.003,.002,.001], "Fir","534d44",n=4)
    steps = 11 if detail else 6
    snow_start = rng.uniform(.013,.14)
    snow_end = rng.uniform(.91,1.023)
    drift(fir,[stem(snow_start+(snow_end-snow_start)*i/steps) for i in range(steps+1)],
          width*1.31,load,rng,9 if detail else 6)
    count = rng.randint(7,11) if detail else 4
    for j in range(count):
        side = (-1)**j
        t = .13 + .79*(j+rng.random())/count
        p = stem(t)
        reach = (1-t*.54)*min(.065,length*.51)*rng.uniform(.63,1.27)
        direction = forward*rng.uniform(.5,1.20) + across*(side*rng.uniform(.47,1.06))
        bend = rng.uniform(.55,1.05)
        mid = p+reach*(direction*.56-UP*bend*.31)
        end = p+reach*(direction-UP*bend)
        needles(fir,p,end,width*.86,rng,detail)
        if detail:
            for flip in (-1,1):
                base = mid.lerp(end,rng.uniform(-.22,.49))
                tail = end+width*(across*flip*rng.uniform(.36,1.19)-UP*rng.uniform(.34,1.27))
                needles(fir,base,tail,width*.46,rng,True)
        if rng.random() < (.88 if detail else .54):
            # 侧枝上的雪脊向内搭住主枝，末端留出没有积雪的细梢。
            start = stem(t*.82)
            end_t = rng.uniform(.77,.99)
            steps = 7 if detail else 3
            ridge = []
            for i in range(steps+1):
                u = i/steps*end_t
                ridge.append(start.lerp(end,u) + UP*(reach*bend*.77*u*(1-u)))
            drift(fir,ridge,min(width*.93,reach*.34)*rng.uniform(.78,1.23),load,rng,8 if detail else 5)
    needles(fir,stem(.82),stem(1.06),width*.71,rng,detail)


def spruce(name, detail, seed):
    """生成一棵单位高度的冷杉。每个实例单独调整高度、宽度和朝向。"""
    rng = Random(seed)
    tree = Part(name)
    def trunk(h):
        """树心随高度略向风向偏弯，细枝从实际树心长出。"""
        return Vector((.017*h*h+.003*sin(h*13),h,.005*sin(7*h)-.009*h))
    path = [trunk(i/18) for i in range(19)]
    tree.tube(path,[.016*(1-p.y)**.83+.001 for p in path],"Fir","6f5c50",n=8)
    levels = 14 if detail else 12
    for j in range(levels):
        h = .13+.864*(j+rng.uniform(.22,.66))/levels
        radius = .23*(1-h)**.76+.004
        count = rng.randint(5,8) if detail else rng.randint(4,6)
        offset = rng.uniform(0,TAU)
        for i in range(count):
            angle = offset+TAU*(i+rng.uniform(-.28,.28))/count
            height = h + rng.uniform(-.021,.021)
            length = radius*rng.uniform(.72,1.18)
            if rng.random()<.14:
                length *= .62
            bough(tree,trunk(height),angle,length,rng,detail)
    for ring in (.939,.971,.992):
        for k in range(5):
            angle = k*TAU/5 + ring*39
            length = (.012 + (1-ring)*.51)*rng.uniform(.83,1.16)
            bough(tree,trunk(ring),angle,length,rng,False)
    tree.finish()
    return tree.obj.children[0]
