"""手冲器具表面和玻璃罐里的烘焙豆。"""

from math import cos, sin, sqrt
from random import Random

import numpy as np
from mesh import TAU, UP, Vector, linear


def coffee_maps(save, normals):
    """生成带铁斑的陶釉和烘焙豆表面。颜色由器具和豆子的顶点分别控制。"""
    rng = np.random.default_rng(790)
    grain = rng.standard_normal((512,512))
    # 釉里的铁斑大小各异，边缘有一圈浅褐色晕染。
    spots = np.maximum(0,grain-2.15)
    halo = sum(np.roll(spots,k,axis) for axis in (0,1) for k in (-1,1))
    clay = (.94+.018*grain-.32*halo)[...,None] - spots[...,None]*[.74,.93,1.01]
    save("glaze",clay)
    normals("glaze-grain",.031*grain-.082*spots-.044*halo,1)
    roughness = .234+.017*grain+.094*spots+.047*halo
    save("Stoneware-finish",np.dstack((np.ones_like(grain),roughness,np.zeros_like(grain))),raw=True)
    pores = rng.standard_normal((128,128))
    wrinkles = sum(np.roll(pores,k,axis=1) for k in range(5))*.066
    save("roasted",(.78+.11*pores+wrinkles)[...,None]*[1,.96,.91])
    normals("roast-pores",pores*.04+wrinkles,.76)


def bean(batch, center, along, normal, length, width, rng, inner=False):
    """沿长轴放样扁圆的咖啡豆。正面的两瓣在弯曲的中缝处向里凹。"""
    across = normal.cross(along)
    thickness = width*rng.uniform(.58,.73)
    color = linear(rng.choice(("733e24","5d301d","82472d","63331b","6a351f","542b1b")))
    phase = rng.uniform(-1,1)
    section = [(0,.17,.17),(.115,.56,.81),(.43,.74,1),(.78,.59,1),
               (1,.08,.86),(.82,-.58,.86),(.44,-.9,.92),(-.18,-1,.95),
               (-.78,-.64,.86),(-1,.04,.83),(-.79,.61,1),(-.36,.72,1),(-.11,.54,.82)]
    rows = (-.99,-.83,-.47,0,.47,.83,.99)
    if inner:
        # 透过外层的缝隙只能看到第二层豆子的正面。
        section = [section[i] for i in (0,2,4,5,8,9,11)]
        rows = (-.94,-.59,0,.59,.94)
    n = len(section)
    verts, uv, colors, faces = [], [], [], []
    for row,u in enumerate(rows):
        scale = (1-u*u)**.46*(1+.055*u)
        seam = .18*sin(4*u+phase)
        for i,(side,h,shade) in enumerate(section):
            v = side + seam*max(0,1-abs(side)*1.8) if h>0 else side
            point = along*(u*length) + scale*(across*(v*width)+normal*(h*thickness))
            verts.append(center+point)
            uv.append((u*.23,v*.21))
            colors.append(tuple(c*shade for c in color))
            if row:
                k,t = (row-1)*n+i,(row-1)*n+(i+1)%n
                faces.append((k,k+n,t+n,t))
    faces.extend((tuple(range(n)), tuple(range(len(verts)-1,len(verts)-n-1,-1))))
    batch.add(verts,faces,colors,uv)


def pile(jar):
    """把贴着罐壁的豆子逐粒落到已有豆堆上，再铺出中间略高的顶面。"""
    rng = Random(32465)
    batch = jar.batch("Roast")
    radius = .058
    bins = 320
    heights = [.012]*bins
    for _ in range(360):
        length, width = rng.uniform(.0083,.011),rng.uniform(.0054,.0072)
        angle = rng.uniform(-1.24,1.24)
        c,s = cos(angle),sin(angle)
        # 将倾斜椭圆沿罐壁展开，按水平位置求出它的上下边缘。
        extent = sqrt((length*c)**2+(width*s)**2)
        slope = c*s*(length*length-width*width)/extent**2
        step = TAU*radius/bins
        half = int(extent/step)
        spans = []
        for j in range(-half,half+1):
            x = j*step
            dy = length*width/extent*sqrt(1-(x/extent)**2)
            spans.append((j,x*slope-dy,x*slope+dy))
        # 优先填低处的空隙，让长边靠向下一粒豆子的斜面。
        landings = []
        for k in rng.sample(range(bins),36):
            y = max(heights[(k+j)%bins]-low for j,low,_ in spans)
            gap = sum(y+low-heights[(k+j)%bins] for j,low,_ in spans)/len(spans)
            landings.append((y+gap*4,y,k))
        _, height, index = min(landings)
        if height > .148:
            continue
        for j,_,high in spans:
            heights[(index+j)%bins] = height+high-.00065
        a = TAU*index/bins
        outward = Vector((cos(a),0,sin(a)))
        along = Vector((-sin(a)*c,s,cos(a)*c))
        center = outward*(radius+rng.uniform(-.002,.001)) + UP*height
        normal = outward if rng.random()<.72 else -outward
        bean(batch,center,along,normal,length,width,rng)
    # 内层豆子斜放时，长轴下端最多比中心低约一厘米。
    for j in range(12):
        phase = rng.random()*TAU
        for i in range(19):
            a = phase + i*TAU/19 + rng.uniform(-.05,.05)
            angle = rng.uniform(-1.02,1.02)
            outward = Vector((cos(a),0,sin(a)))
            center = outward*.050 + UP*(.021+j*.0113+rng.uniform(-.0015,.0015))
            along = Vector((-sin(a)*cos(angle),sin(angle),cos(a)*cos(angle)))
            bean(batch,center,along,outward,.0103,.0069,rng,inner=True)
    jar.lathe((0,0,0),[(0,.011),(.045,.011),(.045,.137),(.041,.143),(0,.15)],
              "Roast","381c10",n=36)
    for r,count in ((.046,19),(.032,12),(.017,6),(0,1)):
        phase = rng.random()*TAU
        for i in range(count):
            a = phase+i*TAU/count+rng.uniform(-.06,.06)
            tilt = a+rng.uniform(-1.3,1.3)
            y = .156-.135*r+rng.uniform(-.001,.002)
            center = Vector((r*cos(a),y,r*sin(a)))
            bean(batch,center,Vector((cos(tilt),0,sin(tilt))),UP,.009,.006,rng)
