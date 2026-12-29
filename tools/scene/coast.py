"""具有独立视差的雪岸、针叶林、冰山和夜空。"""

from math import cos, exp, sin
from random import Random

import glacier
from mesh import Part, TAU, Vector, linear
from spruce import spruce

WATER = -3.54
ICE_CENTER = (7.8, WATER, -53)


def sky_and_sea():
    """用弧面包围海湾。天幕只取云层和星空，远山有独立的起伏。"""
    rng = Random(639)
    sky = Part("Horizon")
    # 靠窗仰望时能看到接近头顶的天空。只在高处收拢天幕，避免拉伸地平线附近的山脊。
    vertices, uv, faces = [(0,156,0)], [(.5,.99)], []
    rings = [(134,-19.37,.313), (134,68.77,.77), (134,93.63,.86), (65,142,.96)]
    for i in range(97):
        angle = (i/96-.5)*TAU
        for radius, height, v in rings:
            vertices.append((radius*sin(angle), height, -radius*cos(angle)))
            uv.append((angle/3.07+.5,v))
        if i:
            top = len(vertices)-1
            count = len(rings)
            for k in range(top-count+1,top):
                faces.append((k-count,k,k+1,k-count+1))
            faces.append((top-count,top,0))
    sky.batch("Sky").add(vertices,faces,uv=uv)
    for i in range(1890):
        a, h = rng.uniform(-1.5,1.5), rng.uniform(5,84)
        x,z = 129*sin(a),-129*cos(a)
        size = .036 + .098*rng.random()**5
        sky.batch("Fir").add([(x-size,h,z),(x,h-size,z),(x+size,h,z),(x,h+size,z)],[(0,1,2,3)],
                             rng.uniform(.26,1))
    mountains(sky, 116, 13, 12)
    mountains(sky, 85, 6.5, 23)
    sky.finish()
    sea = Part("Water",(0,WATER,0))
    sea.batch("Sea").add([(-146,0,5),(146,0,5),(146,0,-149),(-146,0,-149)],[(0,1,2,3)],
                         uv=[(0,0),(8,0),(8,8),(0,8)])
    floes(sea)
    sea.finish()


def mountains(sky, radius, height, seed):
    """沿海湾堆出背后的积雪山脊。小山沟随坡面向下延伸。"""
    near = radius < 100
    rock, snow, haze = (Vector(linear(c)) for c in (
        ("0b1c36","31537f","102c50") if near else ("0a2448","4c7eb2","1c4273")))
    verts, faces, colors = [], [], []
    rows = 14 if near else 21
    cols = 740 if near else 1420
    for i in range(cols+1):
        # 沿着主窗视线加密，山脊的起伏在远处也能辨认。
        t = i/cols*2-1
        angle = t*1.35 + .57*t**5
        u = angle*radius
        ridge = .64 + .51*glacier.grain(u*.071,1,seed) + .28*glacier.grain(u*.19,2,seed)
        ridge += .147*glacier.grain(u*.52,4,seed) + .066*glacier.grain(u*1.77,7,seed)
        crest = max(.16, ridge)*height
        for j in range(rows):
            t = j/(rows-1)
            y = t*crest
            slope = u + 1.3*glacier.grain(u*.17,y*.21,seed)
            fold = glacier.grain(slope*.52, y*.41, seed)
            facet = glacier.grain(slope*1.32, y*.94, seed+1)
            r = radius - (1-t)*height*.82 + 4.1*fold + 1.62*facet
            a = angle + (.63*fold + .33*facet + 1.31*sin(u*.42))*(1-t)/radius
            verts.append((r*sin(a), WATER-.17+y, -r*cos(a)))
            # 风从左面吹来，雪在山沟和山脊积聚，陡壁上露出岩石。
            fracture = glacier.grain(slope*2.93, y*1.7, seed+3)
            dust = min(1, max(0, (t-.78)*1.68 + fold*1.7 + 1.5*facet + .76*fracture))
            colors.append(rock.lerp(snow,dust).lerp(haze,(1-t)**2))
            k = len(verts)-1
            if i and j:
                faces.append((k-rows-1,k-1,k,k-rows))
    sky.batch("Ice").add(verts,faces,colors)


def floes(sea):
    """沿几条浮冰带放置碎冰。冰壳露出深色水线，顶部有偏向一侧的雪包。"""
    rng = Random(370)
    ice = sea.batch("Ice")
    for x,z,r in [(-8.1,-35.7,1.79), (10.9,-27.7,1.07), (17,-34,.8), (-4.6,-23.7,.57),
                  (-21,-32,1.42), (30,-45,1.56), (-31,-45,1.95), (3.5,-37.4,.48)]:
        for index in range(rng.randint(7,14)):
            scale = r if index == 0 else r*rng.uniform(.025,.32)
            cx = x if index == 0 else x+r*rng.uniform(-3.8,3.8)
            cz = z if index == 0 else z+r*rng.uniform(-1.46,.84)
            tilt = rng.uniform(-.21,.21)
            n = 22 if index == 0 else 9
            verts, colors, faces = [], [], []
            for i in range(n):
                a = TAU*i/n
                extent = rng.uniform(.83,1.14)
                dx, dz = cos(a)*extent, sin(a)*extent*.52
                height = rng.uniform(.047,.128)
                # 冰沿切入水下。雪面在断口前略微抬高，暗边能分清两片相叠的冰。
                for j,(width,h,color) in enumerate(((.96,-.042,"07305c"),(1,.024,"1a6080"),
                                          (1,height,"4589b4"),(.85,height+.027,"7aabe0"),
                                          (.44,height+.082+.11*max(0,-dx),"5996d0"))):
                    verts.append((cx+scale*(dx*width+tilt*j*.22),h*scale,
                                  cz+scale*width*(dz+dx*tilt)))
                    colors.append(Vector(linear(color))*(.68-.2*dx+rng.uniform(-.09,.09)))
                    if j:
                        k = len(verts)-1
                        other = (i+1)%n*5+j
                        faces.append((k-1,k,other,other-1))
            peak = len(verts)
            verts.append((cx+scale*tilt,scale*rng.uniform(.18,.36),cz))
            colors.append(linear("74ade0"))
            for i in range(n):
                faces.append((i*5+4,peak,(i+1)%n*5+4))
            ice.add(verts,faces,colors)


def iceberg():
    """将冰山放在海湾的水面上。"""
    glacier.iceberg(ICE_CENTER)


def snow_height(x,z):
    """返回雪地高度。近窗是风吹起的雪坡，岸边逐渐放缓并伸入水下。"""
    d = max(0,-z-3)
    bank = -.61 - .381*d + .013*d*d - .15*max(0,d-11)**2
    bank += .38*glacier.grain(x*.44,z*.56,3) + .24*glacier.grain(x*.86,z*.91,6)
    bank += .087*glacier.grain(x*1.91,z*2.3,9) + .023*glacier.grain(x*4,z*5.6,2)
    return min(-.19,bank)


def snowbank(trees):
    """让雪面连到海里。用树冠宽度估算遮挡，在松树根部压暗积雪。"""
    bank = Part("SnowBank")
    verts, colors, faces = [], [], []
    shade = Vector(linear("7195cc"))
    light = Vector(linear("cee7ff"))
    # 窗框下和近树附近的格子更密，两边延伸到侧窗视野以外。
    xs = [i*.118 + (i/104)**5*13 + (i/104)**21*55 for i in range(-104,105)]
    for j in range(98):
        z = -2.61 - j*.142 - (j/97)**11*5
        nearby = [(u,v,.31*h) for u,v,h in trees if abs(z-v) < h*.8]
        for i,x in enumerate(xs):
            y = snow_height(x,z)
            occlusion = 0
            for u,v,r in nearby:
                dx, dz = (x-u)/r, (z-v)/r
                if abs(dx) > 3:
                    continue
                occlusion += .96*exp(-2.1*(dx*dx + dz*dz))
                occlusion += .78*exp(-1.34*((dx-.76)**2 + .47*(dz+1)**2))
            verts.append((x,y,z))
            blend = .59 + .29*glacier.grain(x*1.71,z*1.62,1) + .16*glacier.grain(x*5,z*9,6)
            colors.append(shade.lerp(light,blend)*(.12+.88*exp(-occlusion)))
            if i and j:
                k = len(verts)-1
                faces.append((k-len(xs)-1,k-len(xs),k,k-1))
    bank.batch("Fir").add(verts,faces,colors)
    bank.finish()


def woods():
    """让近树框住冰山。中间留出海面，岸边的小树在雪坡上成丛分布。"""
    rng = Random(493)
    near = [(-2.22,-6.42,5.79),(3.55,-6.71,4.64),(-4.72,-7.57,5.07),(5.72,-7,6.24)]
    middle = [(-1.38,-8.54,2.13),(.37,-9.02,1.91),(1.96,-8.74,2.28),(2.59,-8.56,1.72)]
    far = [(-3.37,-10.1,3.17),(-2.7,-9.36,2.17),(-1.86,-9.68,2.26),(-.82,-9.29,2.38),
           (-.26,-11.7,1.85),(.89,-11.37,2.33),(1.59,-10.81,2.38),(2.47,-10.64,2.13)]
    for side in (-1,1):
        for i in range(11):
            x = side*(3.85 + i*.91 + rng.uniform(-.36,.36))
            z = rng.uniform(-11.7,-7.8)
            group = middle if i < 6 else far
            group.append((x,z,rng.uniform(3.26,6.53)))
        for i in range(39):
            x = side*(i*.51 + rng.uniform(.09,.66))
            z = rng.uniform(-13.8,-10.4)
            # 窗口中央的树尖低于冰山水线，左右两侧的林地高一些。
            growth = min(1,max(0,(abs(x)-3.23)*.39))
            height = rng.uniform(1.17,2.73) + growth*rng.uniform(.6,3.23)
            far.append((x,z,height))
    snowbank(near+middle+far)
    for name,detail,trees,seed in (("NearSpruce",2,near,791),("MidSpruce",1,middle,313),
                                  ("FarSpruce",0,far,557)):
        source = spruce(name,detail,seed)
        for i,(x,z,height) in enumerate(trees):
            obj = source if i == 0 else source.copy()
            if i:
                source.users_collection[0].objects.link(obj)
            obj.location = (x,-z,snow_height(x,z)-.19)
            obj.rotation_euler.z = rng.uniform(0,TAU)
            obj.scale = (height*rng.uniform(.9,1.17),height,height)
